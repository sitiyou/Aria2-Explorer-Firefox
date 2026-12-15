import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

function background(firefox = true) {
    const calls = [];
    const Configs = {
        integration: true, fileSize: 10, allowedSites: [], blockedSites: [], allowedExts: [], blockedExts: [],
        rpcList: [{ url: 'http://localhost:6800/jsonrpc', location: '' }], webUIOpenStyle: 'sidePanel'
    };
    const chrome = {
        runtime: { id: 'self', getURL: path => `moz-extension://test/${path}` },
        extension: { inIncognitoContext: false },
        downloads: {
            cancel: async id => calls.push(['cancel', id]),
            erase: async query => calls.push(['erase', query]),
            download: async options => { calls.push(['browserDownload', options]); return 2; }
        },
        sidebarAction: {
            open: async () => calls.push(['openSidebar']),
            setPanel: async options => calls.push(['setPanel', options])
        },
        sidePanel: {
            open: async options => calls.push(['openSidePanel', options]),
            setOptions: async options => calls.push(['setOptions', options])
        },
        cookies: { getAll: async details => { calls.push(['cookies', details]); return []; } },
        tabs: { query: async () => [], create: async options => calls.push(['tab', options]) },
        storage: { local: { get: async () => ({}) } },
        windows: {
            getAll: async () => [{ id: 1, incognito: false, focused: true }, { id: 2, incognito: true }],
            create: async options => { calls.push(['window', options]); return { id: 4 }; },
            update: async (id, options) => calls.push(['updateWindow', id, options])
        },
        i18n: { getMessage: key => key }
    };
    const context = vm.createContext({
        chrome, Configs, URL, console, navigator: { userAgent: 'Firefox' },
        btoa: value => Buffer.from(value, 'binary').toString('base64'),
        Utils: { isFirefox: firefox, isLocalhost: url => url.includes('localhost') },
        DownloadCapture: class {}, AnimationController: class {}, ContextMenu: class {},
        setInterval, clearInterval
    });
    const source = readFileSync(new URL('../background.js', import.meta.url), 'utf8')
        .replace(/^import .*;\r?$/gm, '')
        .replace(/\(function main\(\) \{\s*init\(\);\s*registerAllListeners\(\);\s*\}\)\(\)/, '');
    vm.runInContext(source, context);
    return { context, chrome, Configs, calls };
}

test('size and exclusion filtering remains effective', () => {
    const { context, Configs } = background();
    const item = { url: 'https://example.com/file.zip', filename: 'file.zip', state: 'in_progress', fileSize: 1 };
    assert.equal(context.shouldCapture(item), false);
    assert.equal(context.shouldCapture({ ...item, fileSize: 11 * 1024 * 1024 }), true);
    Configs.blockedExts = ['zip'];
    assert.equal(context.shouldCapture({ ...item, fileSize: 11 * 1024 * 1024 }), false);
    Configs.allowedSites = ['example.com'];
    assert.equal(context.shouldCapture(item), true);
    assert.equal(context.shouldCapture({ ...item, byExtensionId: 'self' }), false);
});

test('cancellation completes before handing off and only Firefox erases captured history', async () => {
    for (const firefox of [true, false]) {
        const { context, calls } = background(firefox);
        context.download = async () => { calls.push(['handoff']); return true; };
        await context.captureDownload({ id: 1, url: 'https://example.com/file.zip', filename: 'file.zip',
            state: 'in_progress', fileSize: 20 * 1024 * 1024 });
        assert.deepEqual(calls.map(call => call[0]), firefox ? ['cancel', 'handoff', 'erase'] : ['cancel', 'handoff']);
    }
});

test('failed cancellation does not hand off or erase the download', async () => {
    const { context, chrome, calls } = background();
    context.console = { warn() {} };
    chrome.downloads.cancel = async () => { throw new Error('already complete'); };
    context.download = async () => { calls.push(['handoff']); return true; };
    await context.captureDownload({ id: 1, url: 'https://example.com/file.zip', filename: 'file.zip',
        state: 'in_progress', fileSize: 20 * 1024 * 1024 });
    assert.equal(calls.length, 0);
});

test('browser fallback preserves Firefox cookie store and private context', async () => {
    const { context, calls } = background();
    const result = await context.download({ type: 'DOWNLOAD_VIA_BROWSER', url: 'https://example.com/file.zip',
        filename: 'file.zip', incognito: true, cookieStoreId: 'firefox-private' });
    assert.equal(result, true);
    assert.equal(calls[0][1].cookieStoreId, 'firefox-private');
    assert.equal(calls[0][1].incognito, true);
});

test('Firefox cookies use the originating container and a scoped partition', async () => {
    const { context, calls } = background();
    await context.getCookies({ url: 'https://cdn.example.com/file.zip', referrer: 'https://example.com/page',
        cookieStoreId: 'firefox-container-2' });
    assert.equal(calls.length, 2);
    assert.equal(calls[0][1].storeId, 'firefox-container-2');
    assert.equal(calls[1][1].partitionKey.topLevelSite, 'https://example.com');
    assert.equal('firstPartyDomain' in calls[0][1], false);
});

test('RPC and AriaNg honor an omitted or trimmed Referer without changing the cookie partition', async () => {
    for (const requestReferrer of ['', 'https://example.com/', undefined]) {
        const { context, calls, Configs } = background();
        Configs.webUIOpenStyle = 'tab';
        context.Utils.parseUrl = () => ({});
        context.Utils.formatFilepath = () => '';
        context.notifyTaskStatus = () => {};
        context.Aria2Options = { getUriTaskOptions: async () => ({}), getGlobalOptions: async () => ({}) };
        context.Aria2 = class {
            async addUri(url, options) {
                calls.push(['rpc', options]);
                return { result: 'gid' };
            }
        };
        const item = { url: 'https://cdn.example.net/file.zip', referrer: 'https://example.com/private?id=1',
            filename: 'file.zip', cookieStoreId: 'firefox-container-2', requestReferrer };
        const expected = requestReferrer ?? item.referrer;
        await context.send2Aria(item, Configs.rpcList[0]);
        await context.launchUI(item);
        const options = calls.find(([name]) => name === 'rpc')[1];
        assert.equal(options.referer, expected || undefined);
        const ui = calls.find(([name]) => name === 'tab')[1].url;
        assert.equal(new URLSearchParams(ui.split('?')[1]).get('referer'), expected || null);
        const queries = calls.filter(([name, query]) => name === 'cookies' && query.partitionKey);
        assert.equal(queries.length, 2);
        for (const [, query] of queries) assert.equal(query.partitionKey.topLevelSite, 'https://example.com');
    }
});

test('observed headers retain the browser request without adding cookies from storage', async () => {
    const { context, calls, Configs } = background();
    const item = { url: 'https://cdn.example.net/file.zip', filename: 'file.zip', requestReferrer: '',
        requestHeaders: [{ name: 'user-agent', value: 'Observed' }, { name: 'Accept-Language', value: 'ja' },
            { name: 'X-File', value: 'test' }, { name: 'Cookie', value: 'file=demo' }] };
    const headers = await context.getDownloadHeaders(item, Configs.rpcList[0]);
    assert.deepEqual([...headers], ['user-agent: Observed', 'Accept-Language: ja', 'X-File: test', 'Cookie: file=demo']);
    Configs.webUIOpenStyle = 'tab';
    await context.launchUI(item);
    const ui = calls.find(([name]) => name === 'tab')[1].url;
    assert.equal(new URLSearchParams(ui.split('?')[1]).get('header'), headers.join('\n'));
    const empty = await context.getDownloadHeaders({ ...item, requestHeaders: [] }, Configs.rpcList[0]);
    assert.deepEqual([...empty], ['User-Agent: Firefox']);
    assert.equal(calls.some(([name]) => name === 'cookies'), false);
});

test('RPC trust and explicit custom headers are respected for captured requests', async () => {
    const { context, calls } = background();
    const rpc = { url: 'http://example.org/jsonrpc' };
    context.Utils.parseUrl = () => ({});
    context.Utils.formatFilepath = () => '';
    context.notifyTaskStatus = () => {};
    context.Aria2Options = { getUriTaskOptions: async () => ({ header: 'x-file: custom\nX-Extra: 1' }),
        getGlobalOptions: async () => ({}) };
    context.Aria2 = class {
        async addUri(url, options) {
            calls.push(['rpc', options.header]);
            return { result: 'gid' };
        }
    };
    const item = { url: 'https://cdn.example.net/file.zip', filename: 'file.zip', requestHeaders: [
        { name: 'Authorization', value: 'example' }, { name: 'X-File', value: 'test' },
        { name: 'Cookie', value: 'file=demo' }, { name: 'Origin', value: 'https://example.com' }] };
    await context.send2Aria(item, rpc);
    const expected = ['Origin: https://example.com', 'User-Agent: Firefox', 'x-file: custom', 'X-Extra: 1'];
    assert.deepEqual([...calls[0][1]], expected);
    await context.send2Aria(item, { ...rpc, ignoreInsecure: true });
    assert.deepEqual([...calls[1][1]], ['Authorization: example', 'Cookie: file=demo', ...expected]);
});

test('first-party isolation is retried without querying unrelated first parties', async () => {
    const { context, chrome, calls } = background();
    chrome.cookies.getAll = async details => {
        calls.push(['cookies', details]);
        if (!details.firstPartyDomain) throw new Error('firstPartyDomain required');
        return [];
    };
    await context.getCookies({ url: 'https://example.com/file.zip', incognito: true });
    assert.equal(calls[1][1].storeId, 'firefox-private');
    assert.equal(calls[1][1].firstPartyDomain, 'example.com');
});

test('sidebars use the native API on each browser', async () => {
    for (const firefox of [true, false]) {
        const { context, calls } = background(firefox);
        await context.launchUI({ id: 3 });
        assert.deepEqual(calls.map(call => call[0]), firefox ? ['openSidebar', 'setPanel'] : ['openSidePanel', 'setOptions']);
        if (firefox) assert.equal(calls[1][1].tabId, 3);
    }
});

test('private UI requests do not reuse a normal browsing tab', async () => {
    const { context, chrome, Configs, calls } = background();
    Configs.webUIOpenStyle = 'tab';
    chrome.tabs.query = async () => [{ id: 7, windowId: 1, incognito: false }];
    await context.launchUI({ incognito: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls[0][0], 'tab');
    assert.equal(calls[0][1].windowId, 2);
});

test('closing a window during creation never creates a replacement', async () => {
    for (const firefox of [true, false]) {
        for (const bounds of [undefined, { left: 10, top: 20, width: 800, height: 600 }]) {
            const { context, chrome, Configs, calls } = background(firefox);
            Configs.webUIOpenStyle = 'window';
            chrome.storage.local.get = async () => ({ uiWindowBounds: bounds });
            let rejectCreation;
            const creation = new Promise((resolve, reject) => { rejectCreation = reject; });
            let started;
            const starting = new Promise(resolve => { started = resolve; });
            chrome.windows.create = options => {
                calls.push(['window', options]);
                started();
                return creation;
            };
            const opening = context.launchUI();
            await starting;
            rejectCreation(new Error('window closed during creation'));
            await assert.rejects(opening, /window closed during creation/);
            assert.equal(calls.filter(call => call[0] === 'window').length, 1);
        }
    }
});

test('saved window bounds are restored without retrying window creation', async () => {
    for (const firefox of [true, false]) {
        const { context, chrome, Configs, calls } = background(firefox);
        Configs.webUIOpenStyle = 'window';
        const bounds = { left: 10, top: 20, width: 800, height: 700 };
        chrome.storage.local.get = async () => ({ uiWindowBounds: bounds });
        await context.launchUI({ incognito: true });
        assert.deepEqual(calls.map(call => call[0]), ['window', 'updateWindow']);
        assert.equal(calls[0][1].width, 1024);
        assert.equal(calls[0][1].incognito, firefox ? true : undefined);
        assert.equal(calls[1][1], 4);
        assert.equal(calls[0][1].focused, true);
        assert.deepEqual({ ...calls[1][2] }, bounds);
    }
});

test('a bounds update failure does not reopen the window', async () => {
    const { context, chrome, Configs, calls } = background();
    Configs.webUIOpenStyle = 'window';
    chrome.storage.local.get = async () => ({ uiWindowBounds: { width: 800, height: 700 } });
    context.console = { warn() {} };
    chrome.windows.update = async () => { throw new Error('window already closed'); };
    await context.launchUI();
    assert.equal(calls.filter(call => call[0] === 'window').length, 1);
});

test('Firefox sidebar requests without user activation fall back to a tab', async () => {
    const { context, chrome, calls } = background();
    chrome.sidebarAction.open = () => { throw new Error('user activation required'); };
    await context.launchUI('NID_TASK_STOPPED123');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls[0][0], 'tab');
    assert.equal(calls[0][1].url.endsWith('/task/detail/123'), true);
});
