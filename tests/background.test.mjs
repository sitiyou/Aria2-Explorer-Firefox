import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareConfirmation, takeConfirmation } from '../js/services/ConfirmationService.js';
import Utils from '../js/utils.js';
import { CaptureManager } from '../js/background/CaptureManager.js';
import { DownloadManager } from '../js/background/DownloadManager.js';
import { UIManager } from '../js/background/UIManager.js';
import { TabContext } from '../js/background/TabContext.js';
import { getCookies, getDownloadHeaders } from '../js/browser/cookies.js';

function background(firefox = true) {
    const calls = [];
    const session = {};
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
        storage: {
            local: { get: async () => ({}) },
            session: {
                get: async () => structuredClone(session),
                set: async values => Object.assign(session, structuredClone(values)),
                remove: async key => { delete session[key]; }
            }
        },
        windows: {
            getAll: async () => [{ id: 1, incognito: false, focused: true }, { id: 2, incognito: true }],
            create: async options => { calls.push(['window', options]); return { id: 4 }; },
            update: async (id, options) => calls.push(['updateWindow', id, options])
        },
        i18n: { getMessage: key => key }
    };
    globalThis.chrome = chrome;
    Utils.isFirefox = firefox;
    const tabs = new TabContext();
    const ui = new UIManager(Configs, tabs);
    const notifications = { notifyTaskStatus() {} };
    const downloads = new DownloadManager(Configs, ui, notifications);
    const capture = new CaptureManager(Configs, tabs, downloads, notifications);
    return { capture, downloads, ui, chrome, Configs, calls };
}

test('size and exclusion filtering remains effective', () => {
    const { capture, Configs } = background();
    const item = { url: 'https://example.com/file.zip', filename: 'file.zip', state: 'in_progress', fileSize: 1 };
    assert.equal(capture.shouldCapture(item), false);
    assert.equal(capture.shouldCapture({ ...item, fileSize: 11 * 1024 * 1024 }), true);
    Configs.blockedExts = ['zip'];
    assert.equal(capture.shouldCapture({ ...item, fileSize: 11 * 1024 * 1024 }), false);
    Configs.allowedSites = ['example.com'];
    assert.equal(capture.shouldCapture(item), true);
    assert.equal(capture.shouldCapture({ ...item, byExtensionId: 'self' }), false);
});

test('cancellation completes before handing off and only Firefox erases captured history', async () => {
    for (const firefox of [true, false]) {
        const { capture, downloads, calls } = background(firefox);
        downloads.download = async () => { calls.push(['handoff']); return true; };
        await capture.captureDownload({ id: 1, url: 'https://example.com/file.zip', filename: 'file.zip',
            state: 'in_progress', fileSize: 20 * 1024 * 1024 });
        assert.deepEqual(calls.map(call => call[0]), firefox ? ['cancel', 'handoff', 'erase'] : ['cancel', 'handoff']);
    }
});

test('failed cancellation does not hand off or erase the download', async () => {
    const { capture, downloads, chrome, calls } = background();
    chrome.downloads.cancel = async () => { throw new Error('already complete'); };
    downloads.download = async () => { calls.push(['handoff']); return true; };
    await assert.rejects(capture.captureDownload({ id: 1, url: 'https://example.com/file.zip', filename: 'file.zip',
        state: 'in_progress', fileSize: 20 * 1024 * 1024 }), /already complete/);
    assert.equal(calls.length, 0);
});

test('browser fallback preserves Firefox cookie store and private context', async () => {
    const { downloads, calls } = background();
    const result = await downloads.download({ type: 'DOWNLOAD_VIA_BROWSER', url: 'https://example.com/file.zip',
        filename: 'file.zip', incognito: true, cookieStoreId: 'firefox-private' });
    assert.equal(result, true);
    assert.equal(calls[0][1].cookieStoreId, 'firefox-private');
    assert.equal(calls[0][1].incognito, true);
});

test('Firefox cookies use the originating container and a scoped partition', async () => {
    const { calls } = background();
    await getCookies({ url: 'https://cdn.example.com/file.zip', referrer: 'https://example.com/page',
        cookieStoreId: 'firefox-container-2' });
    assert.equal(calls.length, 2);
    assert.equal(calls[0][1].storeId, 'firefox-container-2');
    assert.equal(calls[1][1].partitionKey.topLevelSite, 'https://example.com');
    assert.equal('firstPartyDomain' in calls[0][1], false);
});

test('RPC and download confirmations honor an omitted or trimmed Referer without changing the cookie partition', async t => {
    for (const requestReferrer of ['', 'https://example.com/', undefined]) {
        const { downloads, ui, Configs, calls } = background();
        Configs.webUIOpenStyle = 'tab';
        t.mock.method(globalThis, 'fetch', async (url, { body }) => {
            calls.push(['rpc', JSON.parse(body).params.at(-1)]);
            return { json: async () => ({ result: 'gid' }) };
        });
        const item = { url: 'https://cdn.example.net/file.zip', referrer: 'https://example.com/private?id=1',
            filename: 'file.zip', cookieStoreId: 'firefox-container-2', requestReferrer };
        const expected = requestReferrer ?? item.referrer;
        await downloads.send2Aria(item, Configs.rpcList[0]);
        await ui.launchUI(item, Configs.rpcList[0]);
        const options = calls.find(([name]) => name === 'rpc')[1];
        assert.equal(options.referer, expected || undefined);
        const url = calls.find(([name]) => name === 'tab')[1].url;
        const pending = await takeConfirmation(new URL(url).searchParams.get('confirm'));
        assert.equal(pending.options.referer, expected || undefined);
        const queries = calls.filter(([name, query]) => name === 'cookies' && query.partitionKey);
        assert.equal(queries.length, 2);
        for (const [, query] of queries) assert.equal(query.partitionKey.topLevelSite, 'https://example.com');
    }
});

test('observed headers retain the browser request without adding cookies from storage', async () => {
    const { ui, Configs, calls } = background();
    const item = { url: 'https://cdn.example.net/file.zip', filename: 'file.zip', requestReferrer: '',
        requestHeaders: [{ name: 'user-agent', value: 'Observed' }, { name: 'Accept-Language', value: 'ja' },
            { name: 'X-File', value: 'test' }, { name: 'Cookie', value: 'file=demo' }] };
    const headers = await getDownloadHeaders(item, Configs.rpcList[0]);
    assert.deepEqual([...headers], ['user-agent: Observed', 'Accept-Language: ja', 'X-File: test', 'Cookie: file=demo']);
    Configs.webUIOpenStyle = 'tab';
    await ui.launchUI(item, Configs.rpcList[0]);
    const url = calls.find(([name]) => name === 'tab')[1].url;
    assert.doesNotMatch(url, /Cookie|demo|file.zip/);
    const pending = await takeConfirmation(new URL(url).searchParams.get('confirm'));
    assert.equal(pending.options.header, headers.join('\n'));
    const empty = await getDownloadHeaders({ ...item, requestHeaders: [] }, Configs.rpcList[0]);
    assert.deepEqual([...empty], ['User-Agent: ' + navigator.userAgent]);
    assert.equal(calls.some(([name]) => name === 'cookies'), false);
});

test('RPC trust and explicit custom headers are respected for captured requests', async t => {
    const { downloads, chrome, calls } = background();
    const rpc = { url: 'http://example.org:6800/jsonrpc' };
    chrome.storage.local.get = async () => ({ ariaNgOptions: {
        protocol: 'http', rpcHost: 'example.org', rpcPort: '6800', rpcInterface: 'jsonrpc', extendRpcServers: [],
        rpcOptions: { header: 'x-file: custom\nX-Extra: 1' }
    } });
    t.mock.method(globalThis, 'fetch', async (url, { body }) => {
        const request = JSON.parse(body);
        if (request.method === 'aria2.addUri') calls.push(['rpc', request.params.at(-1).header]);
        return { json: async () => ({ result: 'gid' }) };
    });
    const item = { url: 'https://cdn.example.net/file.zip', filename: 'file.zip', requestHeaders: [
        { name: 'Authorization', value: 'example' }, { name: 'X-File', value: 'test' },
        { name: 'Cookie', value: 'file=demo' }, { name: 'Origin', value: 'https://example.com' }] };
    await downloads.send2Aria(item, rpc);
    const expected = ['Origin: https://example.com', 'User-Agent: ' + navigator.userAgent, 'x-file: custom', 'X-Extra: 1'];
    assert.deepEqual([...calls[0][1]], expected);
    await downloads.send2Aria(item, { ...rpc, ignoreInsecure: true });
    assert.deepEqual([...calls[1][1]], ['Authorization: example', 'Cookie: file=demo', ...expected]);
});

test('first-party isolation is retried without querying unrelated first parties', async () => {
    const { chrome, calls } = background();
    chrome.cookies.getAll = async details => {
        calls.push(['cookies', details]);
        if (!details.firstPartyDomain) throw new Error('firstPartyDomain required');
        return [];
    };
    await getCookies({ url: 'https://example.com/file.zip', incognito: true });
    assert.equal(calls[1][1].storeId, 'firefox-private');
    assert.equal(calls[1][1].firstPartyDomain, 'example.com');
});

test('sidebars use the native API on each browser', async () => {
    for (const firefox of [true, false]) {
        const { ui, calls } = background(firefox);
        await ui.launchUI({ id: 3 });
        assert.deepEqual(calls.map(call => call[0]), firefox ? ['openSidebar', 'setPanel'] : ['openSidePanel', 'setOptions']);
        if (firefox) assert.equal(calls[1][1].tabId, 3);
    }
});

test('private UI requests do not reuse a normal browsing tab', async () => {
    const { ui, chrome, Configs, calls } = background();
    Configs.webUIOpenStyle = 'tab';
    chrome.tabs.query = async () => [{ id: 7, windowId: 1, incognito: false }];
    await ui.launchUI({ incognito: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls[0][0], 'tab');
    assert.equal(calls[0][1].windowId, 2);
});

test('closing a window during creation never creates a replacement', async () => {
    for (const firefox of [true, false]) {
        for (const bounds of [undefined, { left: 10, top: 20, width: 800, height: 600 }]) {
            const { ui, chrome, Configs, calls } = background(firefox);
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
            const opening = ui.launchUI();
            await starting;
            rejectCreation(new Error('window closed during creation'));
            await assert.rejects(opening, /window closed during creation/);
            assert.equal(calls.filter(call => call[0] === 'window').length, 1);
        }
    }
});

test('saved window bounds are restored without retrying window creation', async () => {
    for (const firefox of [true, false]) {
        const { ui, chrome, Configs, calls } = background(firefox);
        Configs.webUIOpenStyle = 'window';
        const bounds = { left: 10, top: 20, width: 800, height: 700 };
        chrome.storage.local.get = async () => ({ uiWindowBounds: bounds });
        await ui.launchUI({ incognito: true });
        assert.deepEqual(calls.map(call => call[0]), ['window', 'updateWindow']);
        assert.equal(calls[0][1].width, 1024);
        assert.equal(calls[0][1].incognito, firefox ? true : undefined);
        assert.equal(calls[1][1], 4);
        assert.equal(calls[0][1].focused, true);
        assert.deepEqual({ ...calls[1][2] }, bounds);
    }
});

test('a bounds update failure does not reopen the window', async () => {
    const { ui, chrome, Configs, calls } = background();
    Configs.webUIOpenStyle = 'window';
    chrome.storage.local.get = async () => ({ uiWindowBounds: { width: 800, height: 700 } });
    chrome.windows.update = async () => { throw new Error('window already closed'); };
    await ui.launchUI();
    assert.equal(calls.filter(call => call[0] === 'window').length, 1);
});

test('Firefox sidebar requests without user activation fall back to a tab', async () => {
    const { ui, chrome, calls } = background();
    chrome.sidebarAction.open = () => { throw new Error('user activation required'); };
    await ui.launchUI('NID_TASK_STOPPED123');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls[0][0], 'tab');
    assert.equal(calls[0][1].url.endsWith('/task/detail/123'), true);
});

test('Firefox waits for cancellation and keeps history when the remote server rejects a task', async () => {
    const { capture, downloads, chrome, Configs, calls } = background();
    Configs.rpcList[0].url = 'https://rpc.example.org/jsonrpc';
    const cancel = Promise.withResolvers();
    chrome.downloads.cancel = () => cancel.promise;
    downloads.download = async () => { calls.push(['handoff']); return false; };
    const task = capture.captureDownload({ id: 1, url: 'https://example.org/a.zip', filename: 'a.zip',
        state: 'in_progress', fileSize: 20 * 1024 * 1024 });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, []);
    cancel.resolve();
    assert.equal(await task, false);
    assert.deepEqual(calls, [['handoff']]);
});

test('Chromium scopes cookie queries to the referring site and surfaces cookie access failures', async () => {
    const { chrome, calls } = background(false);
    const item = { url: 'https://cdn.example.net/a', referrer: 'https://example.org/private', incognito: true };
    await getCookies(item);
    assert.equal(calls[1][1].storeId, '1');
    assert.deepEqual(calls[1][1].partitionKey, { topLevelSite: 'https://example.org' });
    chrome.cookies.getAll = async () => { throw new Error('permission denied'); };
    await assert.rejects(getCookies(item), /permission denied/);
});

test('download IDs are not used for sidebar tab scoping and unrelated errors reach the caller', async () => {
    const { ui, chrome, calls } = background();
    await ui.launchUI({ id: 500, tabId: 9, url: 'https://example.org/file', filename: 'file' });
    assert.equal(calls.find(([key]) => key === 'setPanel')[1].tabId, 9);
    chrome.sidebarAction.open = async () => { throw new Error('invalid window'); };
    await assert.rejects(ui.launchUI(), /invalid window/);
    assert.equal(calls.some(([key]) => key === 'tab'), false);
});

test('source filters include the final CDN, group alternatives and prioritize extension IDs', () => {
    const { capture, Configs } = background();
    const item = { url: 'https://cdn.test/file', referrer: 'https://source.test/', state: 'in_progress',
        filename: 'file.zip', fileSize: 20 * 1024 * 1024 };
    Configs.blockedSites = [' OTHER|CDN.TEST '];
    assert.equal(capture.shouldCapture(item), false);
    assert.equal(capture.shouldCapture({ ...item, url: 'https://notcdn.test/' }), true);
    Configs.blockedSites = ['*'];
    Configs.allowedSites = ['approved', '*.test'];
    assert.equal(capture.shouldCapture({ ...item, byExtensionId: 'blocked' }), false);
    assert.equal(capture.shouldCapture({ ...item, byExtensionId: 'approved' }), true);
    assert.equal(capture.shouldCapture(item), true);
});

test('an invalid RPC pattern leaves the browser download untouched', async () => {
    const { capture, Configs, calls } = background();
    Configs.rpcList.push({ pattern: '[' });
    await assert.rejects(capture.captureDownload({ url: 'https://cdn.test/file', filename: 'file.zip',
        state: 'in_progress', fileSize: 20 * 1024 * 1024 }), SyntaxError);
    assert.deepEqual(calls, []);
});

test('Alt bypass is single-use, expires after eight seconds and belongs to its tab', t => {
    t.mock.timers.enable({ apis: ['Date'] });
    const { capture, Configs } = background();
    Configs.checkClick = true;
    const item = { tabId: 4, url: 'https://cdn.test/file', filename: 'file.zip',
        state: 'in_progress', fileSize: 20 * 1024 * 1024 };
    capture.recordClick(4, true);
    assert.equal(capture.shouldCapture({ ...item, tabId: 5 }), true);
    assert.equal(capture.shouldCapture(item), false);
    assert.equal(capture.shouldCapture(item), true);
    capture.recordClick(4, true);
    t.mock.timers.tick(8000);
    assert.equal(capture.shouldCapture(item), true);
});

test('notification IDs distinguish servers with the same GID and leave existing tabs alone', async () => {
    const { taskNotificationId } = await import('../js/background/NotificationManager.js');
    for (const firefox of [true, false]) {
        const { ui, chrome, calls } = background(firefox);
        const gid = '0123456789abcdef';
        const id = await taskNotificationId('http://token:hidden@localhost:6800/jsonrpc', gid);
        assert.equal(id, await taskNotificationId('http://localhost:6800/jsonrpc', gid));
        assert.notEqual(id, await taskNotificationId('http://localhost:6801/jsonrpc', gid));
        chrome.tabs.query = async () => assert.fail('must not reuse the draft tab');
        await ui.launchUI(id);
        assert.equal(calls[0][0], 'tab');
        const url = new URL(calls[0][1].url);
        assert.equal(url.hash, '#!/task/detail/' + gid);
        assert.match(url.search, /^\?rpc=[a-f0-9]{64}$/);
        assert.doesNotMatch(id + url, /hidden|localhost/);
    }
});

test('restored popup tracking validates bounds and protects drafts and unrelated windows on blur', async () => {
    const { ui, Configs, chrome, calls } = background();
    Configs.webUIOpenStyle = 'window';
    const index = chrome.runtime.getURL('ui/manager/index.html');
    const popup = { id: 8, type: 'popup', width: 870, height: 600, tabs: [{ url: index + '#!/waiting' }] };
    const windows = [popup, { ...popup, id: 9, tabs: [{ url: index + '#!/new' }] },
        { ...popup, id: 10, tabs: [{ url: 'https://example.org/' }] },
        { ...popup, id: 11, tabs: [...popup.tabs, ...popup.tabs] }, { ...popup, id: 12, focused: true }];
    chrome.windows.getAll = async () => windows;
    chrome.windows.remove = async id => calls.push(['close', id]);
    chrome.storage.local.set = async data => calls.push(['bounds', data.uiWindowBounds]);
    await ui.restoreWindows();
    await ui.focusChanged(1);
    assert.deepEqual(calls, []);
    Configs.windowBlurClose = true;
    await ui.focusChanged(-1);
    assert.deepEqual(calls, [['close', 8]]);
    ui.boundsChanged({ id: 8, width: -1, height: 700 });
    await ui.windowRemoved(8);
    assert.deepEqual(calls[1], ['bounds', { width: 870, height: 600 }]);
    chrome.storage.local.get = async () => ({ uiWindowBounds: { width: 960, height: 0, focused: false } });
    await ui.openInWindow(index, false);
    assert.equal(calls.length, 3);
    assert.equal(calls[2][0], 'window');
});

test('an overlapping focus event cancels stale popup closure', async () => {
    const { ui, Configs, chrome } = background();
    Object.assign(Configs, { webUIOpenStyle: 'window', windowBlurClose: true });
    const win = { id: 8, type: 'popup', tabs: [{ url: chrome.runtime.getURL('ui/manager/index.html') }] };
    chrome.windows.getAll = async () => [win];
    await ui.restoreWindows();
    const query = Promise.withResolvers();
    chrome.windows.getAll = () => query.promise;
    chrome.windows.remove = async () => assert.fail('the user returned to this popup');
    const lost = ui.focusChanged(-1);
    const regained = ui.focusChanged(8);
    query.resolve([win]);
    await Promise.all([lost, regained]);
});

test('a tab in another Firefox store cannot grant site or Alt exceptions', () => {
    const { capture, Configs } = background();
    Configs.checkClick = true;
    Configs.allowedSites = ['allowed.test'];
    capture.tabs.update({ id: 7, url: 'https://allowed.test/', cookieStoreId: 'firefox-container-1' });
    const item = { url: 'https://cdn.test/file', filename: 'file.zip', state: 'in_progress',
        fileSize: 1, cookieStoreId: 'firefox-container-2' };
    assert.equal(capture.shouldCapture(item), false);
    capture.recordClick(7, true);
    assert.equal(capture.shouldCapture({ ...item, fileSize: 20 * 1024 * 1024 }), true);
    item.cookieStoreId = 'firefox-container-1';
    assert.equal(capture.shouldCapture(item), false);
    assert.equal(capture.shouldCapture(item), true);
});

test('confirmation retains the matched RPC, directory and Firefox history until submission', async () => {
    for (const firefox of [true, false]) {
        const { Configs, capture, calls } = background(firefox);
        Configs.askBeforeDownload = true;
        Configs.webUIOpenStyle = 'tab';
        Configs.rpcList.push({ url: 'https://token:secret@second.test/jsonrpc', pattern: '*.iso', location: '/iso/' });
        await capture.captureDownload({ id: 17, url: 'https://example.org/file.iso', filename: 'file.iso',
            state: 'in_progress', fileSize: 20 * 1024 * 1024 });
        assert.equal(calls[0][0], 'cancel');
        assert.ok(!calls.some(([event]) => event === 'erase'));
        const url = new URL(calls.find(([event]) => event === 'tab')[1].url);
        assert.equal(url.hash, '#!/new');
        assert.doesNotMatch(url.href, /secret|second.test|file.iso/);
        const token = url.searchParams.get('confirm');
        const pending = await takeConfirmation(token);
        assert.equal(pending.captureId, firefox ? 17 : undefined);
        assert.equal(pending.rpc, 'https://second.test/jsonrpc');
        assert.equal(pending.options.dir, '/iso/');
        assert.equal(pending.options.out, 'file.iso');
        await assert.rejects(takeConfirmation(token), /Missing/);
    }
});

test('a failed confirmation launch discards pending request data', async () => {
    const { ui, chrome, Configs } = background();
    Configs.webUIOpenStyle = 'tab';
    chrome.tabs.create = async () => { throw new Error('Tab creation failed'); };
    await assert.rejects(ui.launchUI({ url: 'https://a.test/file', filename: 'file' }, Configs.rpcList[0]), /Tab creation/);
    assert.deepEqual(await chrome.storage.session.get(null), {});
});

test('direct and confirmed downloads respect insecure RPC boundaries and legacy task defaults without global writes', async t => {
    const { downloads, ui, chrome, calls, Configs } = background();
    Configs.webUIOpenStyle = 'tab';
    const server = { name: 'Remote', url: 'http://example.org:6800/jsonrpc' };
    chrome.storage.local.get = async () => ({ ariaNgOptions: {
        protocol: 'http', rpcHost: 'example.org', rpcPort: '6800', rpcInterface: 'jsonrpc',
        rpcOptions: { split: '5', 'max-concurrent-downloads': '9', header: ['X-Test: configured', 'Authorization: private'] }
    } });
    const sent = [];
    t.mock.method(globalThis, 'fetch', async (_, { body }) => {
        sent.push(JSON.parse(body));
        return { json: async () => ({ result: 'gid' }) };
    });
    const item = { filename: 'a.zip', url: 'https://example.test/a.zip', requestHeaders: [
        { name: 'Cookie', value: 'private' }, { name: 'Authorization', value: 'private' },
        { name: 'X-Test', value: 'old' }, { name: 'User-Agent', value: 'Browser' }
    ] };
    await downloads.send2Aria(item, server);
    await ui.launchUI(item, server);
    const url = calls.find(([name]) => name === 'tab')[1].url;
    const confirmation = await takeConfirmation(new URL(url).searchParams.get('confirm'));
    assert.deepEqual(sent.map(r => r.method), ['aria2.addUri']);
    const options = sent[0].params.at(-1);
    assert.equal(options.split, '5');
    assert.equal(options['max-concurrent-downloads'], undefined);
    assert.deepEqual(options.header, ['User-Agent: Browser', 'X-Test: configured']);
    assert.equal(confirmation.options.header, options.header.join('\n'));
});

test('batch confirmation defers cookies to each target and preserves container and partition', async () => {
    const { Configs, chrome } = background();
    const server = Configs.rpcList[0];
    const urls = ['https://a.test/1', 'https://b.test/2'];
    const seen = [];
    chrome.cookies.getAll = async query => {
        seen.push(query);
        return [{ name: 'id', value: new URL(query.url).host }];
    };
    const item = { url: urls.join('\n'), multiTask: true, cookieStoreId: 'firefox-container-3',
        referrer: 'https://iframe.test/', topLevelUrl: 'https://origin.test/page',
        options: { split: 5, pause: true, header: 'Cookie: shared' } };
    const pending = await takeConfirmation(await prepareConfirmation(item, server));
    assert.equal(seen.length, 0);
    assert.equal(pending.multiple, true);
    assert.equal(pending.options.header, undefined);
    assert.equal(pending.options.split, '5');
    assert.equal(pending.options.pause, 'true');
    await assert.rejects(getCookies(item), /single target/);
    for (const url of urls) {
        const headers = await getDownloadHeaders({ ...pending.context, url }, server);
        assert.deepEqual(headers.filter(h => h.startsWith('Cookie:')), ['Cookie: id=' + new URL(url).host]);
    }
    assert.deepEqual(seen.map(q => q.url), [urls[0], urls[0], urls[1], urls[1]]);
    assert.ok(seen.every(q => q.storeId === item.cookieStoreId));
    assert.deepEqual(seen.filter(q => q.partitionKey).map(q => q.partitionKey.topLevelSite), ['https://origin.test', 'https://origin.test']);
});
