import assert from 'node:assert/strict';
import { test } from 'node:test';
import Utils from '../js/utils.js';
import { showNotification } from '../js/browser/notifications.js';
import { ConfigService, validateSettings } from '../js/services/ConfigService.js';
import Aria2Options, { taskDefaults } from '../js/aria2Options.js';
import { rememberedOptions, profileFor, restoreServerOptions, updateServerOptions } from '../js/services/ServerOptions.js';
import { watchRpcChanges, saveSettings, recordDirectory, saveServerOptions, syncDefaultRpc, AriaNgOptionsKey } from '../js/services/RpcSyncService.js';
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
    if (!navigator.locks) {
        const locks = new Map();
        Object.defineProperty(navigator, 'locks', { value: { request(name, operation) {
            const next = (locks.get(name) ?? Promise.resolve()).then(operation);
            locks.set(name, next.catch(() => {}));
            return next;
        } } });
    }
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

test('server settings persist per endpoint through default changes, missing mirrors, backups and import', async () => {
    const { config, local, writes } = storage();
    const a = { name: 'First', url: 'https://example.test/rpc', pattern: '' };
    const b = { name: 'Second', url: 'https://example.test/b', pattern: '' };
    await saveSettings(config, { rpcList: [a, b] });
    await saveServerOptions(config, b.url, undefined, { split: '6', 'max-concurrent-downloads': '4' }, true, () => {});
    const current = () => profileFor(snapshot(config).ariaNgOptions, b.url);
    const id = current().rpcOptionsRevision;
    assert.ok(id);
    assert.equal(current().saveRpcOptions, true);
    assert.deepEqual(current().rpcOptions, { split: '6', 'max-concurrent-downloads': '4' });
    assert.equal(profileFor(snapshot(config).ariaNgOptions, a.url).rpcOptionsRevision, undefined);
    local.clear();
    await saveSettings(config, { rpcList: [a, { ...b, pattern: '*' }] });
    assert.equal(snapshot(config).ariaNgOptions.rpcOptionsRevision, id);
    const backup = snapshot(config);
    await saveSettings(config, { rpcList: [a, b] });
    assert.equal(snapshot(config).ariaNgOptions.rpcOptionsRevision, undefined);
    assert.equal(current().rpcOptionsRevision, id);
    const before = writes.length;
    await assert.rejects(saveServerOptions(config, b.url, undefined, { split: '5' }, false, () => {}), /changed/);
    assert.equal(writes.length, before);
    await saveServerOptions(config, b.url, id, { split: '7' }, true, () => {});
    assert.deepEqual(current().rpcOptions, { split: '7', 'max-concurrent-downloads': '4' });
    await saveServerOptions(config, b.url, current().rpcOptionsRevision, { split: '9' }, false, () => {});
    assert.equal(current().rpcOptions.split, '7');
    assert.equal(current().saveRpcOptions, false);
    await restore(config, backup, true);
    assert.equal(current().rpcOptionsRevision, id);
    assert.equal(current().rpcOptions.split, '6');
    await saveSettings(config, { rpcList: [a] });
    assert.equal(profileFor(snapshot(config).ariaNgOptions, b.url), undefined);
});

test('remembered options exclude credentials, RPC controls, event hooks and injected lines but preserve unrelated profile data', () => {
    const profile = { rpcOptions: { header: 'X-Example: demo', split: '6' }, settingHistory: { dir: ['/downloads'] } };
    const values = { split: '8', dir: '/data', 'rpc-secret': 'secret', 'http-passwd': 'password', header: 'unsafe',
        'on-download-complete': 'command', 'rpc-listen-all': 'true', 'user-agent': 'x\nkey=value', 'bt-tracker': 'https://a.test/passkey' };
    assert.deepEqual(rememberedOptions(values), { split: '8', dir: '/data' });
    assert.deepEqual(taskDefaults(profile, 'direct'), { split: '6' });
    assert.deepEqual(taskDefaults(profile, 'torrent'), {});
    updateServerOptions(profile, values, true);
    assert.deepEqual(taskDefaults(profile, 'direct'), {});
    assert.deepEqual(taskDefaults(profile, 'capture'), { header: 'X-Example: demo' });
    updateServerOptions(profile, {}, false);
    assert.deepEqual(profile.rpcOptions, { header: 'X-Example: demo', split: '8', dir: '/data' });
    assert.deepEqual(profile.settingHistory.dir, ['/downloads']);
});

test('remembered settings restore once per aria2 session and retry on rejection', async () => {
    const { config } = storage();
    await config.ready;
    const profile = config.values.ariaNgOptions;
    const endpoint = Utils.ariaNgEndpoint(profile);
    const session = {};
    chrome.storage.session = { get: async () => session, set: async updates => Object.assign(session, updates) };
    chrome.storage.local.get = async () => ({ ariaNgOptions: profile });
    let sessionId = 'one';
    let writes = 0;
    const call = async (method, options) => {
        if (method === 'getSessionInfo') return { sessionId };
        if (method === 'getGlobalOption') return { split: writes >= (sessionId === 'one' ? 1 : 2) ? '6' : '5' };
        assert.equal(method, 'changeGlobalOption');
        assert.deepEqual(options, { split: '6' });
        writes++;
        return 'OK';
    };
    updateServerOptions(profile, { split: '6' }, false);
    await restoreServerOptions(profile, endpoint, () => assert.fail('Disabled settings applied'));
    updateServerOptions(profile, { split: '6' }, true);
    const apply = () => restoreServerOptions(profile, endpoint, call);
    await Promise.all([apply(), apply()]);
    assert.equal(writes, 1);
    sessionId = 'two';
    await assert.rejects(restoreServerOptions(profile, endpoint, async method =>
        method === 'getSessionInfo' ? { sessionId } : method === 'getGlobalOption' ? {} : 'FAIL'), /rejected/);
    await assert.rejects(restoreServerOptions(profile, endpoint, async method =>
        method === 'getSessionInfo' ? { sessionId } : method === 'getGlobalOption' ? { split: '5' } : 'OK'), /not applied/);
    await apply();
    assert.equal(writes, 2);
    await apply();
    assert.equal(writes, 2);
});

test('the original saveRpcOptions flag follows the endpoint and equal settings skip global writes', async () => {
    storage();
    const servers = [{ name: 'A', url: 'http://a.test/rpc' }, { name: 'B', url: 'http://b.test/rpc' }];
    const original = Utils.exportRpcToAriaNg(servers);
    original.saveRpcOptions = false;
    original.rpcOptions = { split: '5' };
    original.extendRpcServers[0].rpcOptions = { split: '7' };
    const profiles = Utils.exportRpcToAriaNg(servers.toReversed(), original);
    assert.equal(profiles.saveRpcOptions, true);
    assert.equal(profiles.extendRpcServers[0].saveRpcOptions, false);
    assert.deepEqual(taskDefaults(profiles.extendRpcServers[0], 'capture'), {});
    chrome.storage.session = { get: async () => ({}), set: async () => {} };
    const methods = [];
    const call = async method => {
        methods.push(method);
        return method === 'getSessionInfo' ? { sessionId: 'one' } : { split: '7' };
    };
    await restoreServerOptions(profiles.extendRpcServers[0], servers[0].url, call);
    assert.deepEqual(methods, []);
    await restoreServerOptions(profiles, servers[1].url, call);
    assert.deepEqual(methods, ['getSessionInfo', 'getGlobalOption']);
});

test('directory history is bounded and forgetting a server leaves other profiles intact', async () => {
    const { config } = storage();
    const a = { name: 'A', url: 'https://example.test/a', pattern: '' };
    const b = { name: 'B', url: 'https://example.test/b', pattern: '' };
    await saveSettings(config, { rpcList: [a, b] });
    await recordDirectory(config, a.url, '/other');
    const saved = await saveServerOptions(config, b.url, undefined, { split: '7' }, true, () => {});
    for (let i = 0; i < 13; i++) await recordDirectory(config, b.url, '/' + i);
    const history = await recordDirectory(config, b.url, '/5');
    assert.equal(history.length, 12);
    assert.deepEqual(history.slice(0, 2), ['/5', '/12']);
    assert.equal(new Set(history).size, 12);
    assert.ok(!history.includes('/0'));
    const cleared = await saveServerOptions(config, b.url, saved.rpcOptionsRevision, {}, true, () => {}, true);
    assert.equal(cleared.settingHistory.dir, undefined);
    assert.deepEqual(cleared.rpcOptions, {});
    assert.deepEqual(profileFor(snapshot(config).ariaNgOptions, a.url).settingHistory.dir, ['/other']);
});
