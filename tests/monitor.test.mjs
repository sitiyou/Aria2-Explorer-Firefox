import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import Utils from '../js/utils.js';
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

function monitorFixture(t, poll, headers) {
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
    if (headers) {
        config.ariaNgOptions = Utils.exportRpcToAriaNg(config.rpcList);
        config.ariaNgOptions.rpcRequestHeaders = headers;
    }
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

test('manager, monitoring and direct downloads wait for the configured WebSocket and reject a retired connection', async t => {
    const original = globalThis.WebSocket;
    globalThis.WebSocket = class extends Socket {
        readyState = 0;
        connect() {
            this.readyState = Socket.OPEN;
            this.dispatchEvent(new Event('open'));
        }
    };
    t.after(() => { globalThis.WebSocket = original; });
    const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected HTTP request'));
    const client = new Aria2({ rpcUrl: 'ws://localhost:6800/jsonrpc' });
    const first = client.openSocket();
    const pending = client.request('aria2.getGlobalStat');
    assert.equal(first.id, undefined);
    first.connect();
    await settle();
    assert.equal(typeof first.id, 'number');
    first.reply();
    assert.equal(await pending, 'ok');
    client.closeSocket();
    for (const submit of [() => client.addUri('https://example.org/file', {}), () => client.getGlobalStat()]) {
        const response = submit();
        const connecting = client.openSocket();
        assert.equal(connecting.id, undefined);
        connecting.connect();
        await settle();
        assert.equal(typeof connecting.id, 'number');
        connecting.reply();
        assert.equal((await response).result, 'ok');
        client.closeSocket();
    }
    const second = client.openSocket();
    const retired = client.request('aria2.getGlobalStat');
    second.connect();
    client.closeSocket();
    await assert.rejects(retired, /WebSocket closed/);
    assert.equal(fetch.mock.callCount(), 0);
});

test('HTTP batches authenticate each call, preserve headers and validate IDs and partial failures', async t => {
    const server = new Aria2({ rpcUrl: 'http://localhost:6800/jsonrpc', secretKey: 'test', headers: { 'X-Test': 'ok' } });
    const commands = [['aria2.tellActive', ['gid']], ['aria2.getGlobalStat']];
    let invalid = false;
    t.mock.method(globalThis, 'fetch', async (_, { body, headers }) => {
        const [a, b] = JSON.parse(body);
        assert.equal(headers['X-Test'], 'ok');
        assert.deepEqual(a.params, ['token:test', ['gid']]);
        assert.deepEqual(b.params, ['token:test']);
        return { json: () => [{ id: b.id, error: { message: 'Rejected' } }, { id: invalid ? b.id : a.id, result: [] }] };
    });
    const [list, stat] = await server.requestBatch(commands);
    assert.deepEqual(list.result, []);
    assert.equal(stat.error.message, 'Rejected');
    invalid = true;
    await assert.rejects(server.requestBatch(commands), /Invalid RPC batch/);
    await assert.rejects(server.requestBatch([['system.listMethods']]), /Invalid RPC method/);
});

test('cancelling a read interrupts HTTP, including the response body', async t => {
    const server = new Aria2();
    const abort = new AbortController();
    t.mock.method(globalThis, 'fetch', async (_, { signal }) => ({
        json: () => new Promise((_, reject) => {
            signal.throwIfAborted();
            signal.addEventListener('abort', () => reject(signal.reason));
        })
    }));
    const reading = server.requestWithSignal('aria2.getGlobalStat', [], abort.signal);
    await settle();
    abort.abort();
    await assert.rejects(reading, { name: 'AbortError' });
});

test('WebSocket batches ignore cancelled replies without dropping events or concurrent reads', async t => {
    const original = globalThis.WebSocket;
    const sent = [];
    globalThis.WebSocket = class extends Socket {
        send(payload) { sent.push(JSON.parse(payload)); }
    };
    t.after(() => { globalThis.WebSocket = original; });
    const rpc = new Aria2({ rpcUrl: 'ws://localhost:6800/jsonrpc' });
    const socket = rpc.openSocket();
    const dispatch = message => socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
    const events = [];
    rpc.regMessageHandler(message => events.push(message.method));
    const commands = [['aria2.getGlobalStat'], ['aria2.tellActive', ['gid']]];
    const abort = new AbortController();
    const first = rpc.requestBatch(commands, abort.signal);
    const second = rpc.requestBatch(commands);
    abort.abort();
    await assert.rejects(first, { name: 'AbortError' });
    dispatch(sent[0].map(({ id }) => ({ id, result: 'old' })));
    dispatch({ method: 'aria2.onDownloadComplete' });
    dispatch(sent[1].map(({ id }, i) => ({ id, result: i })).reverse());
    assert.deepEqual(await second, [{ result: 0 }, { result: 1 }]);
    assert.deepEqual(events, ['aria2.onDownloadComplete']);
    rpc.closeSocket();
});

test('monitoring uses each server’s RPC headers without opening an unauthenticated socket', async t => {
    const requests = [];
    monitorFixture(t, function () {
        requests.push([this.name, this.headers]);
        return { result: { numActive: 0 } };
    }, 'X-Example: local');
    await settle();
    assert.deepEqual(requests, [['local', { 'X-Example': 'local' }], ['remote', {}]]);
    assert.equal(Aria2.prototype.openSocket.mock.callCount(), 1);
    assert.equal(Aria2.prototype.openSocket.mock.calls[0].this.name, 'remote');
});
