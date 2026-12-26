import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import Utils from '../js/utils.js';
import { DownloadManager } from '../js/background/DownloadManager.js';
import { MonitorManager } from '../js/background/MonitorManager.js';
import { TabContext } from '../js/background/TabContext.js';
import Aria2 from '../js/aria2.js';

function event() {
    const listeners = new Set();
    return {
        addListener(fn) { listeners.add(fn); },
        removeListener(fn) { listeners.delete(fn); },
        hasListener(fn) { return listeners.has(fn); },
        emit(...args) { return [...listeners].map(fn => fn(...args)); },
        get size() { return listeners.size; }
    };
}

let instance = 0;

async function start(t, firefox) {
    const storage = Promise.withResolvers();
    const tab = Promise.withResolvers();
    const calls = [];
    const menus = new Map();
    const session = {};
    const scripts = new Map();
    const downloads = {
        cancel: async id => calls.push(['cancel', id]),
        erase: async ({ id }) => calls.push(['erase', id]),
        onCreated: event(), onChanged: event(), onErased: event()
    };
    if (!firefox) downloads.onDeterminingFilename = event();
    const action = async () => {};
    globalThis.chrome = {
        downloads,
        webRequest: { onSendHeaders: event(), onHeadersReceived: event(), onBeforeRedirect: event(),
            onCompleted: event(), onErrorOccurred: event() },
        extension: { inIncognitoContext: false },
        runtime: { id: 'self', getURL: path => 'moz-extension://self/' + path, onInstalled: event(), onMessageExternal: event(), onMessage: event() },
        commands: { onCommand: event() },
        tabs: { query: () => tab.promise, onActivated: event(), onUpdated: event() },
        windows: { getAll: async () => [], onRemoved: event(), onFocusChanged: event() },
        notifications: { onClicked: event() },
        i18n: { getMessage: key => key },
        action: { onClicked: event(), setIcon: action, setTitle: action, setBadgeText: action, setPopup: action },
        contextMenus: {
            onClicked: event(),
            create(item, done) {
                assert.ok(!menus.has(item.id));
                menus.set(item.id, item);
                queueMicrotask(done);
            },
            removeAll(done) {
                assert.ok(firefox);
                queueMicrotask(() => {
                    menus.clear();
                    done();
                });
            },
            remove(id, done) {
                assert.ok(menus.delete(id));
                for (const item of menus.values()) if (item.parentId === id) menus.delete(item.id);
                queueMicrotask(done);
            },
            update(id, props, done) { Object.assign(menus.get(id), props); done(); }
        },
        scripting: {
            getRegisteredContentScripts: async () => [...scripts.values()],
            registerContentScripts: async items => {
                for (const item of items) {
                    assert.ok(!scripts.has(item.id));
                    scripts.set(item.id, item);
                }
            },
            unregisterContentScripts: async ({ ids }) => ids.forEach(id => scripts.delete(id))
        },
        storage: {
            local: { get: () => storage.promise, set: async updates => calls.push(['set', updates]) },
            session: { get: async () => session, set: async values => Object.assign(session, values) },
            onChanged: event()
        }
    };
    if (!firefox) chrome.sidePanel = { setPanelBehavior: action };
    globalThis.OffscreenCanvas = class { getContext() { return {}; } };
    Utils.isFirefox = firefox;
    t.mock.method(DownloadManager.prototype, 'download', async item => {
        calls.push(['dispatch', item]);
        return true;
    });
    await import('../background.js?test=' + ++instance);
    assert.equal(chrome.runtime.onMessage.size, 1);
    assert.equal(chrome.storage.onChanged.size, 1);
    const change = updates => chrome.storage.onChanged.emit(Object.fromEntries(
        Object.entries(updates).map(([key, newValue]) => [key, { newValue }])), 'local');
    return { tab, storage, calls, menus, scripts, downloads, change };
}

const item = { id: 3, filename: 'example.zip', url: 'https://example.test/a',
    state: 'in_progress', fileSize: 2048 };

test('Chromium cold wake holds the filename event and honors changes during initialization', async t => {
    const { storage, calls, tab, change, downloads } = await start(t, false);
    const suggest = t.mock.fn();
    assert.deepEqual(downloads.onDeterminingFilename.emit({ ...item }, suggest), [true]);
    change({ fileSize: '0' });
    storage.resolve({ fileSize: '500' });
    await settle();
    assert.deepEqual(calls, []);
    assert.equal(suggest.mock.callCount(), 0);
    tab.resolve([]);
    await settle();
    assert.deepEqual(calls.map(([key]) => key), ['cancel', 'dispatch']);
    assert.equal(suggest.mock.callCount(), 1);
    downloads.onDeterminingFilename.emit({ ...item, id: 4 }, suggest);
    assert.equal(suggest.mock.callCount(), 2);
    await settle();
    assert.equal(calls.filter(([key]) => key === 'dispatch').length, 2);
});

test('Firefox cold wake respects the stored threshold and drops completed or disabled downloads', async t => {
    const { storage, calls, tab, change, downloads } = await start(t, true);
    assert.equal(chrome.webRequest.onSendHeaders.size, 1);
    downloads.onCreated.emit({ ...item, id: 1, fileSize: -1 });
    downloads.onCreated.emit({ ...item, id: 2, fileSize: -1 });
    downloads.onChanged.emit({ id: 2, state: { current: 'complete' } });
    tab.resolve([]);
    storage.resolve({ fileSize: '1' });
    await settle();
    assert.deepEqual(calls, []);
    downloads.onChanged.emit({ id: 1, totalBytes: { current: 2000000 } });
    downloads.onChanged.emit({ id: 2, totalBytes: { current: 2000000 } });
    await settle();
    assert.deepEqual(calls.map(([key]) => key), ['cancel', 'dispatch', 'erase']);
    change({ integration: false });
    assert.equal(downloads.onCreated.size, 0);
    assert.equal(chrome.webRequest.onSendHeaders.size, 0);
    change({ integration: true, fileSize: '0' });
    assert.equal(downloads.onCreated.size, 1);
    downloads.onCreated.emit({ ...item, fileSize: -1 });
    await settle();
    assert.equal(calls.at(-1)[1], 3);
});

test('disabled capture on cold start leaves browser downloads alone and releases Chromium suggestions', async t => {
    const { storage, calls, tab, downloads } = await start(t, false);
    const suggest = t.mock.fn();
    downloads.onDeterminingFilename.emit(item, suggest);
    storage.resolve({ integration: false });
    tab.resolve([]);
    await settle();
    assert.equal(suggest.mock.callCount(), 1);
    assert.equal(downloads.onDeterminingFilename.size, 0);
    assert.deepEqual(calls, []);
});

test('messages wait for startup and use the originating tab while menus and scripts track changes', async t => {
    const { storage, calls, tab, menus, scripts, change } = await start(t, true);
    const sender = { tab: { id: 1, incognito: true, cookieStoreId: 'firefox-private' } };
    const reply = t.mock.fn();
    const result = chrome.runtime.onMessage.emit({ type: 'DOWNLOAD', data: { url: item.url } }, sender, reply);
    assert.deepEqual(result, [true]);
    chrome.runtime.onMessageExternal.emit(item);
    assert.equal(calls.length, 0);
    tab.resolve([{ id: 2, url: 'https://example.test/', windowId: 1 }]);
    storage.resolve({ checkClick: true, allowedSites: ['example.test'] });
    await settle();
    assert.equal(calls.length, 1);
    assert.equal(calls[0][1].cookieStoreId, 'firefox-private');
    assert.equal(calls[0][1].incognito, true);
    assert.equal(reply.mock.calls[0].arguments[0].success, true);
    assert.equal(scripts.size, 1);
    assert.match(menus.get('MENU_UPDATE_ALLOW_SITE').title, /removeFromWhiteList/);
    change({ captureMagnet: true, contextMenus: false });
    change({ checkClick: false, captureMagnet: false, exportAll: false });
    await settle();
    assert.equal(scripts.size, 0);
    assert.equal(menus.has('MENU_EXPORT_TO-0'), false);
    assert.equal(menus.has('MENU_EXPORT_ALL'), false);
    assert.equal(chrome.runtime.onMessage.size, 1);
    chrome.contextMenus.onClicked.emit({ menuItemId: 'MENU_CAPTURE_DOWNLOAD', checked: false });
    await settle();
    assert.deepEqual(calls.at(-1), ['set', { integration: false }]);
    assert.equal(menus.get('MENU_CAPTURE_DOWNLOAD').checked, false);
});

test('a late initial tab query cannot replace a newer tab', async () => {
    const query = Promise.withResolvers();
    globalThis.chrome = { tabs: { query: () => query.promise } };
    const tabs = new TabContext();
    const startup = tabs.refresh();
    tabs.update({ windowId: 2, url: 'https://second.test/' });
    query.resolve([{ windowId: 1, url: 'https://first.test/' }]);
    await startup;
    assert.equal(tabs.hostname, 'second.test');
    assert.equal(tabs.windowId, 2);
});

test('a stale monitor poll cannot change capture state after shutdown', async t => {
    const poll = Promise.withResolvers();
    const closed = t.mock.method(Aria2.prototype, 'closeSocket', () => {});
    t.mock.method(Aria2.prototype, 'openSocket', () => {});
    t.mock.method(Aria2.prototype, 'getGlobalStat', () => poll.promise);
    const config = { monitorAria2: true, rpcList: [{ url: 'http://localhost:6800/jsonrpc', pattern: '' }] };
    const capture = { setAvailable: t.mock.fn() };
    globalThis.chrome = { action: { setBadgeText() {}, setTitle() {} } };
    const monitor = new MonitorManager(config, capture, { notifyTaskStatus() {} }, {});
    monitor.sync();
    config.monitorAria2 = false;
    await monitor.sync();
    poll.reject(new Error('disconnected'));
    await settle();
    assert.equal(closed.mock.callCount(), 1);
    assert.equal(capture.setAvailable.mock.calls.at(-1).arguments[0], true);
});

test('external downloads require a permitted sender, and invalid rules cannot be saved', async t => {
    const { storage, calls, tab } = await start(t, true);
    storage.resolve({ allowExternalRequest: true, blockedSites: ['*'], allowedSites: ['approved'] });
    tab.resolve([]);
    await settle();
    chrome.runtime.onMessageExternal.emit({ ...item, byExtensionId: 'approved' }, { id: 'blocked' });
    chrome.runtime.onMessageExternal.emit(item, {});
    chrome.runtime.onMessageExternal.emit(item, { id: 'approved' });
    await settle();
    assert.deepEqual(calls, [['dispatch', item]]);
    const { ConfigService } = await import('../js/services/ConfigService.js');
    const config = new ConfigService();
    await config.ready;
    await assert.rejects(config.set({ blockedSites: ['['] }), SyntaxError);
    await assert.rejects(config.set({ rpcList: [{ ...config.values.rpcList[0], pattern: 'ok,(' }] }), SyntaxError);
    assert.equal(calls.length, 1);
});

test('missing context menus are rebuilt once and other API errors are surfaced', async t => {
    const { storage, tab, menus, change } = await start(t, true);
    storage.resolve({});
    tab.resolve([]);
    await settle();
    const count = menus.size;
    const original = chrome.contextMenus;
    const fail = (message, done) => {
        chrome.runtime.lastError = { message };
        done();
        delete chrome.runtime.lastError;
    };
    chrome.contextMenus = {
        ...original,
        remove(id, done) {
            if (menus.has(id)) return original.remove(id, done);
            fail('Cannot find menu item with id ' + id, done);
        },
        update(id, props, done) {
            if (menus.has(id)) return original.update(id, props, done);
            fail('Could not find any menu item with id ' + id, done);
        }
    };
    const create = t.mock.method(chrome.contextMenus, 'create');
    menus.clear();
    change({ integration: false });
    await settle();
    assert.equal(create.mock.callCount(), count);
    assert.equal(menus.get('MENU_CAPTURE_DOWNLOAD').checked, false);
    chrome.contextMenus.update = (id, props, done) => fail('Permission denied', done);
    const error = t.mock.method(console, 'error', () => {});
    change({ integration: true });
    await settle();
    assert.equal(error.mock.callCount(), 1);
    assert.equal(create.mock.callCount(), count);
});

test('ordinary clicks stay local, Alt expires on blur after release and magnets retain their bypass', async t => {
    t.after(() => {
        delete globalThis.document;
        delete globalThis.window;
        delete globalThis.Node;
    });
    const handlers = {};
    const calls = [];
    globalThis.document = globalThis.window = {
        addEventListener(name, listener) { handlers[name] = listener; },
        location: { href: 'https://example.org/' }
    };
    globalThis.Node = { ELEMENT_NODE: 1 };
    globalThis.chrome = {
        storage: {
            local: { get: async () => ({ checkClick: true, integration: true, captureMagnet: true }) },
            onChanged: event()
        },
        runtime: { sendMessage: async message => { calls.push(message); return { success: true }; } }
    };
    await import('../js/content/clickChecker.js');
    const ordinary = { altKey: false };
    handlers.click(ordinary);
    handlers.click(ordinary);
    assert.equal(calls.length, 0);
    handlers.click({ altKey: true });
    handlers.blur();
    assert.equal(calls.length, 1);
    handlers.keyup({ key: 'Alt' });
    handlers.blur();
    handlers.click(ordinary);
    assert.deepEqual(calls.map(message => message.data.altKeyPressed), [true, false]);
    const magnet = { composedPath: () => [{ nodeType: 1, href: 'magnet:?xt=urn:btih:example' }] };
    handlers.click({ ...magnet, altKey: true });
    assert.equal(calls.length, 2);
    handlers.click({ ...magnet, preventDefault() {}, stopPropagation() {} });
    assert.equal(calls.at(-1).type, 'DOWNLOAD');
});

test('Firefox replaces persisted menus after a restart with empty session storage', async t => {
    const { storage, tab, menus } = await start(t, true);
    menus.set('MENU_CAPTURE_DOWNLOAD', { checked: false });
    menus.set('MENU_SEPARATOR', { type: 'separator' });
    menus.set('MENU_EXPORT_TO-2', { title: 'Removed server' });
    storage.resolve({ integration: true });
    tab.resolve([]);
    await settle();
    assert.equal(menus.get('MENU_CAPTURE_DOWNLOAD').checked, true);
    assert.equal(menus.has('MENU_SEPARATOR'), false);
    assert.equal(menus.has('MENU_EXPORT_TO-2'), false);
    assert.equal(menus.has('MENU_OPTIONS'), true);
    assert.equal(menus.has('MENU_RPC_LIST-0'), true);
});

test('the Firefox toolbar menu opens settings within the six-item limit and keeps the RPC picker', async t => {
    for (const firefox of [true, false]) {
        const { storage, tab, menus } = await start(t, firefox);
        chrome.runtime.openOptionsPage = t.mock.fn(async () => {});
        storage.resolve({ contextMenus: false });
        tab.resolve([]);
        await settle();
        const roots = [...menus.values()].filter(item => item.contexts.includes('action') && !item.parentId);
        assert.equal(roots.length, 6);
        assert.equal(roots.some(item => item.id === 'MENU_RPC_LIST'), true);
        assert.equal(roots.some(item => item.id === 'MENU_OPTIONS'), firefox);
        assert.equal(menus.has('MENU_SEPARATOR'), !firefox);
        if (firefox) {
            chrome.contextMenus.onClicked.emit({ menuItemId: 'MENU_OPTIONS' });
            await settle();
            assert.equal(chrome.runtime.openOptionsPage.mock.callCount(), 1);
        }
    }
});
