import assert from 'node:assert/strict';
import { test } from 'node:test';
import Utils from '../js/utils.js';
import { showNotification } from '../js/browser/notifications.js';
import { ConfigService, validateSettings } from '../js/services/ConfigService.js';
import Aria2Options from '../js/aria2Options.js';
import { watchRpcChanges, saveSettings, syncDefaultRpc, AriaNgOptionsKey } from '../js/services/RpcSyncService.js';
import { DefaultConfigs } from '../js/config.js';
import { restore, snapshot } from '../js/options/ConfigTransfer.js';

test('Firefox notifications retain details without unsupported options', async () => {
    Utils.isFirefox = true;
    globalThis.chrome = { notifications: { create: async (id, options) => options } };
    const options = await showNotification({ title: 'Download', message: 'Complete', contextMessage: 'file.zip',
        buttons: [{ title: 'Dismiss' }], silent: true, requireInteraction: true });
    assert.equal(options.message, 'Complete\nfile.zip');
    for (const key of ['contextMessage', 'buttons', 'silent', 'requireInteraction']) {
        assert.equal(key in options, false);
    }
});

test('Chromium notification options are unchanged', async () => {
    Utils.isFirefox = false;
    globalThis.chrome = { notifications: { create: async (id, options) => options } };
    const options = await showNotification({ message: 'Complete', buttons: [{ title: 'Dismiss' }], silent: true });
    assert.equal(options.buttons.length, 1);
    assert.equal(options.silent, true);
});

test('platform detection works without userAgentData', () => {
    const agent = { userAgent: 'Mozilla Firefox Linux' };
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: agent, configurable: true });
    try {
        assert.equal(Utils.getPlatform(), 'Linux');
        agent.userAgent = 'Mozilla Windows';
        assert.equal(Utils.getPlatform(), 'Windows');
        agent.userAgent = 'Mozilla Macintosh';
        assert.equal(Utils.getPlatform(), 'macOS');
        agent.userAgentData = { platform: 'Native platform' };
        assert.equal(Utils.getPlatform(), 'Native platform');
    } finally {
        Object.defineProperty(globalThis, 'navigator', descriptor);
    }
});

function storage(get = async () => ({})) {
    let changed;
    const writes = [];
    globalThis.chrome = { storage: {
        local: { get, set: async data => writes.push(structuredClone(data)) },
        onChanged: { addListener(fn) { changed = fn; } }
    } };
    const local = new Map();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
        getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value)
    } });
    const config = new ConfigService();
    return { config, changed, local, writes };
}

test('settings persistence excludes functions required only by the options UI', async () => {
    const { config, writes } = storage();
    await config.set({ rpcList: [{ name: 'Test', url: 'http://localhost:6800/jsonrpc', pattern: '' }],
        integration: true, save() {} });
    assert.equal(writes[0].integration, true);
    assert.equal(writes[0].rpcList[0].name, 'Test');
    assert.equal('save' in writes[0], false);
    assert.equal(DefaultConfigs.rpcList[0].name, 'Aria2');
});

test('changes during initialization override stale reads and reset keys use independent defaults', async () => {
    const pending = Promise.withResolvers();
    const { config, changed } = storage(() => pending.promise);
    changed({ integration: { newValue: false } }, 'local');
    changed({ fileSize: { newValue: '99' } }, 'sync');
    pending.resolve({ integration: true, fileSize: '0' });
    await config.ready;
    assert.equal(config.values.integration, false);
    assert.equal(config.values.fileSize, '0');
    const notifications = [];
    config.subscribe(diff => notifications.push(diff));
    changed({ integration: { newValue: false } }, 'local');
    changed({ integration: {}, fileSize: {} }, 'local');
    assert.equal(notifications.length, 1);
    assert.equal(config.values.integration, true);
    assert.equal(config.values.fileSize, '100');
});

test('RPC changes synchronize AriaNg automatically, including initial settings', async () => {
    const { config, changed, local } = storage();
    await config.ready;
    watchRpcChanges(config);
    const read = () => JSON.parse(local.get(AriaNgOptionsKey));
    const first = [{ name: 'First', url: 'http://token:secret@localhost:6801/jsonrpc', pattern: '' }];
    changed({ rpcList: { newValue: first }, ariaNgOptions: { newValue: {} } }, 'local');
    assert.equal(read().rpcAlias, 'First');
    assert.equal(read().rpcPort, '6801');
    assert.equal(read().secret, btoa('secret'));
    local.set(AriaNgOptionsKey, JSON.stringify({ ...read(), language: 'zh_Hans' }));
    const second = [...first, { name: 'Second', url: 'http://localhost:6802/jsonrpc', pattern: '*' }];
    changed({ rpcList: { newValue: second } }, 'local');
    assert.equal(read().rpcAlias, 'Second');
    assert.equal(read().extendRpcServers[0].rpcAlias, 'First');
    assert.equal(read().language, 'zh_Hans');
    const reverted = second.map(server => ({ ...server, pattern: '' }));
    changed({ rpcList: { newValue: reverted } }, 'local');
    assert.equal(read().rpcAlias, 'First');
    local.delete(AriaNgOptionsKey);
    await saveSettings(config, { rpcList: reverted });
    assert.equal(read().rpcPort, '6801');
    assert.equal(DefaultConfigs.ariaNgOptions.rpcPort, '6800');
});

test('invalid settings and unsuccessful saves do not update RPC state', async () => {
    const { config, local, writes } = storage();
    await config.ready;
    watchRpcChanges(config);
    for (const data of [{ rpcList: [] }, { fileSize: '-1' }, { webUIOpenStyle: 'x' }, { integration: 1 }]) {
        assert.throws(() => validateSettings(data), /Invalid setting/);
    }
    chrome.storage.local.set = async () => { throw new Error('write failed'); };
    await assert.rejects(saveSettings(config, { integration: false }), /write failed/);
    assert.equal(config.values.integration, true);
    assert.equal(writes.length, 0);
    assert.equal(local.size, 0);
});

test('file import and sync retain AriaNg preferences and keep local state out of exports', async () => {
    const { config, local } = storage();
    await config.ready;
    watchRpcChanges(config);
    await restore(config, { integration: false, uiWindowBounds: {}, ariaNgOptions: { language: 'ja_JP' } }, true);
    assert.equal(snapshot(config).integration, false);
    assert.equal('uiWindowBounds' in snapshot(config), false);
    assert.equal(snapshot(config).ariaNgOptions.language, 'ja_JP');
    await restore(config, { ariaNgOptions: '{"language":"en"}' }, false);
    assert.equal(JSON.parse(local.get(AriaNgOptionsKey)).language, 'en');
    assert.equal(config.values.integration, false);
});

test('unchanged saves preserve additional RPC IDs and preferences', async () => {
    const { config, local } = storage();
    await config.ready;
    watchRpcChanges(config);
    const rpcList = [...config.values.rpcList, { name: 'Other', url: 'http://localhost:6900/jsonrpc', pattern: '' }];
    await saveSettings(config, { rpcList });
    const options = JSON.parse(local.get(AriaNgOptionsKey));
    options.extendRpcServers[0].rpcOptions = { split: '3' };
    local.set(AriaNgOptionsKey, JSON.stringify(options));
    await saveSettings(config, { rpcList });
    assert.deepEqual(JSON.parse(local.get(AriaNgOptionsKey)), options);
});

test('failed import leaves both settings and AriaNg preferences untouched', async () => {
    const { config, local } = storage();
    await config.ready;
    local.set(AriaNgOptionsKey, '{"language":"en"}');
    chrome.storage.local.set = async () => { throw new Error('write failed'); };
    await assert.rejects(restore(config, { integration: false, ariaNgOptions: { language: 'ja_JP' } }, true), /write failed/);
    assert.equal(config.values.integration, true);
    assert.equal(local.get(AriaNgOptionsKey), '{"language":"en"}');
});

test('default switches keep per-endpoint headers, options and history isolated', async () => {
    const { config, local } = storage();
    const first = { name: 'First', url: 'https://example.test/rpc', pattern: '' };
    const second = { name: 'Second', url: 'http://example.test/rpc', pattern: '' };
    await saveSettings(config, { rpcList: [first, second] });
    const read = () => JSON.parse(local.get(AriaNgOptionsKey));
    const original = read();
    const preferences = name => ({
        rpcOptions: { dir: '/' + name }, rpcRequestHeaders: 'X-Test: ' + name,
        settingHistory: { dir: [name] }, httpMethod: name === 'First' ? 'GET' : 'POST'
    });
    Object.assign(original, preferences('First'));
    Object.assign(original.extendRpcServers[0], preferences('Second'));
    local.set(AriaNgOptionsKey, JSON.stringify(original));
    for (const pattern of ['*', '']) {
        const rpcList = [first, { ...second, pattern }];
        await config.set({ rpcList });
        syncDefaultRpc(config.values.rpcList);
        const current = read();
        assert.equal(current.rpcAlias, pattern ? 'Second' : 'First');
        for (const server of [current, ...current.extendRpcServers]) {
            for (const [key, expected] of Object.entries(preferences(server.rpcAlias))) {
                assert.deepEqual(server[key], expected);
            }
        }
    }
    await saveSettings(config, { rpcList: [{ ...first, url: 'https://new.test/rpc' }] });
    assert.equal(read().rpcRequestHeaders, '');
    assert.deepEqual(read().rpcOptions, {});
    assert.deepEqual(read().settingHistory, {});
});

test('malformed RPC credentials are rejected before storage and Unicode secrets round-trip', async () => {
    const { config, local, writes } = storage();
    const bad = { name: 'Bad', url: 'http://token:%@localhost:1234/rpc', pattern: '' };
    await assert.rejects(saveSettings(config, { rpcList: [bad] }), /Invalid RPC URL/);
    await assert.rejects(restore(config, { rpcList: [bad] }, true), /Invalid setting/);
    assert.equal(local.size, 0);
    assert.equal(writes.length, 0);
    const secret = '中文é%';
    const url = Utils.combineUrl(secret, 'http://localhost:1234/rpc');
    await saveSettings(config, { rpcList: [{ ...bad, url }] });
    assert.equal(Buffer.from(JSON.parse(local.get(AriaNgOptionsKey)).secret, 'base64').toString(), secret);
    assert.equal(Utils.parseUrl(config.values.rpcList[0].url).secretKey, secret);
});

test('file restore supplies captured task options only to the matching RPC', async () => {
    const { config, writes } = storage();
    await config.ready;
    const data = snapshot(config);
    data.ariaNgOptions.rpcOptions = { split: '7' };
    await restore(config, data, true);
    chrome.storage.local.get = async () => structuredClone(writes.at(-1));
    assert.deepEqual(await Aria2Options.getUriTaskOptions('http://localhost:6800/jsonrpc'), { split: '7' });
    assert.deepEqual(await Aria2Options.getUriTaskOptions('https://localhost:6800/jsonrpc'), {});
    assert.deepEqual(snapshot(config).ariaNgOptions.rpcOptions, { split: '7' });
});
