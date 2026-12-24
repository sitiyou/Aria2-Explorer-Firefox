import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import Aria2 from '../js/aria2.js';
import { MonitorManager } from '../js/background/MonitorManager.js';

class Socket extends EventTarget {
    static OPEN = 1;
    readyState = 1;
    constructor(url) { super(); this.url = url; }
    send(message) { this.id = JSON.parse(message).id; }
    reply(id = this.id) {
        this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ id, result: 'ok' }) }));
    }
    close() { this.readyState = 2; }
}

test('a retired socket cannot settle new requests and settled timers are cleared', async t => {
    const original = globalThis.WebSocket;
    globalThis.WebSocket = Socket;
    t.after(() => { globalThis.WebSocket = original; });
    const clear = t.mock.method(globalThis, 'clearTimeout');
    const server = new Aria2();
    const first = server.openSocket();
    const pending = server.getGlobalStat();
    first.close();
    const second = server.openSocket();
    await assert.rejects(pending, /closed/);
    const current = server.getGlobalStat();
    first.dispatchEvent(new Event('error'));
    first.dispatchEvent(new Event('close'));
    first.reply(second.id);
    second.reply();
    assert.equal((await current).result, 'ok');
    assert.equal(server.openSocket(), second);
    second.send = () => { throw new Error('send failed'); };
    await assert.rejects(server.getGlobalStat(), /send failed/);
    assert.equal(clear.mock.callCount(), 3);
    server.closeSocket();
});

function monitorFixture(t, poll) {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    t.mock.method(Aria2.prototype, 'openSocket', () => {});
    t.mock.method(Aria2.prototype, 'getGlobalStat', poll);
    const badges = [], availability = [];
    globalThis.chrome = { i18n: { getMessage: key => key }, action: {
        setTitle() {}, setBadgeBackgroundColor() {}, setBadgeText({ text }) { badges.push(text); }
    } };
    const config = { monitorAll: true, monitorAria2: true, badgeText: true, rpcList: [
        { name: 'local', url: 'http://localhost:6800/jsonrpc', pattern: '' },
        { name: 'remote', url: 'https://example.org/jsonrpc', pattern: '' }
    ] };
    const monitor = new MonitorManager(config, { setAvailable: state => availability.push(state) },
        { notifyTaskStatus() {} }, { start() {} });
    monitor.sync();
    return { availability, badges, tick: async ms => { t.mock.timers.tick(ms); await settle(); } };
}

test('a slow secondary server does not delay primary status or overlap its own polls', async t => {
    const slow = Promise.withResolvers();
    const calls = [];
    const { badges, tick } = monitorFixture(t, function () {
        calls.push(this.name);
        return this.isLocalhost ? { result: { numActive: 2 } } : slow.promise;
    });
    await settle();
    await tick(30);
    assert.deepEqual(badges, ['2']);
    await tick(970);
    assert.deepEqual(calls, ['local', 'remote', 'local']);
    slow.resolve({ result: { numActive: 1 } });
    await settle();
    await tick(30);
    assert.deepEqual(badges, ['2', '3']);
});

test('retry delays double independently up to 15s local and 30s remote, then reset', async t => {
    const calls = { local: [], remote: [] };
    const { tick, availability } = monitorFixture(t, function () {
        calls[this.name].push(Date.now());
        if (this.isLocalhost && calls.local.length === 6) return { result: { numActive: 1 } };
        throw new Error('offline');
    });
    await settle();
    for (const ms of [3000, 6000, 12000, 15000, 9000, 6000, 1000, 3000, 6000, 12000, 2000]) await tick(ms);
    assert.deepEqual(calls.local, [0, 3000, 9000, 21000, 36000, 51000, 52000, 55000, 61000, 73000]);
    assert.deepEqual(calls.remote, [0, 3000, 9000, 21000, 45000, 75000]);
    assert.equal(availability.length, calls.local.length + 1);
    assert.equal(availability[6], true);
});

test('HTTP RPC applies the eight-second deadline to response parsing', async t => {
    const controller = new AbortController();
    const timeout = t.mock.method(AbortSignal, 'timeout', () => controller.signal);
    t.mock.method(globalThis, 'fetch', async (_url, { signal }) => ({
        async json() {
            assert.equal(signal, controller.signal);
            controller.abort(new DOMException('deadline', 'TimeoutError'));
            signal.throwIfAborted();
        }
    }));
    await assert.rejects(new Aria2().getGlobalStat(), { name: 'TimeoutError' });
    assert.deepEqual(timeout.mock.calls[0].arguments, [8000]);
});
