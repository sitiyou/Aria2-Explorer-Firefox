import assert from 'node:assert/strict';
import { test } from 'node:test';
import DownloadCapture from '../js/browser/downloads.js';

function event() {
    const listeners = new Set();
    return {
        addListener: listener => listeners.add(listener),
        removeListener: listener => listeners.delete(listener),
        hasListener: listener => listeners.has(listener),
        emit: (...args) => [...listeners].forEach(listener => listener(...args)),
        get size() { return listeners.size; }
    };
}

function setup(minimum = 0, chromium = false) {
    globalThis.chrome = { runtime: { id: 'self' } };
    if (!chromium) chrome.webRequest = { onSendHeaders: event(), onHeadersReceived: event(), onBeforeRedirect: event(), onCompleted: event(), onErrorOccurred: event() };
    const downloads = { onCreated: event(), onChanged: event(), onErased: event() };
    if (chromium) downloads.onDeterminingFilename = event();
    const captured = [];
    const callback = (...args) => captured.push(args);
    const capture = new DownloadCapture(callback, () => minimum, downloads);
    capture.addListener();
    const item = { id: 1, url: 'https://example.com/file.zip', filename: '/tmp/file.zip',
        state: 'in_progress', fileSize: -1, totalBytes: -1 };
    return { downloads, capture, captured, item, callback };
}

test('Chromium retains the native filename event and suggest callback', () => {
    const { downloads, capture, captured, item, callback } = setup(0, true);
    const suggest = () => {};
    assert.equal(downloads.onDeterminingFilename.hasListener(callback), true);
    downloads.onDeterminingFilename.emit(item, suggest);
    assert.deepEqual(captured, [[item, suggest]]);
    assert.equal(downloads.onCreated.size, 0);
    capture.removeListener();
    assert.equal(capture.hasListener(), false);
});

test('Firefox captures unknown sizes without a size threshold and strips absolute paths', () => {
    const { downloads, captured, item } = setup();
    downloads.onCreated.emit({ ...item, filename: 'C:\\Users\\test\\file.zip' });
    assert.equal(captured.length, 1);
    assert.equal(captured[0][0].filename, 'file.zip');
    assert.equal(captured[0][0].fileSize, 0);
});

const page = 'https://example.com/private?item=1';
const source = { referrer: page, cookieStoreId: 'firefox-container-2', incognito: false };

function sendHeaders(url, referer, changes = {}) {
    const requestHeaders = referer ? [{ name: 'Referer', value: referer }] : [];
    chrome.webRequest.onSendHeaders.emit({ requestId: '1', url, originUrl: page,
        cookieStoreId: source.cookieStoreId, incognito: false, requestHeaders, ...changes });
}

test('Firefox uses the final request Referer while preserving the original page for cookies and filters', () => {
    for (const referer of ['', 'https://example.com/', page]) {
        const { capture, downloads, captured, item } = setup();
        const url = 'https://cdn.example.com/file?sign=abc%2F123';
        sendHeaders(item.url, page);
        sendHeaders(url, referer);
        downloads.onCreated.emit({ ...item, ...source, url });
        assert.equal(captured[0][0].requestReferrer, referer);
        assert.equal(captured[0][0].referrer, page);
        assert.equal(captured[0][0].url, url);
        assert.equal(capture.requests.size, 0);
        capture.removeListener();
    }
});

test('Firefox isolates identical URLs across stores, private browsing and initiating pages', () => {
    const { capture, downloads, captured, item } = setup();
    sendHeaders(item.url, page, { requestId: '2', cookieStoreId: 'firefox-container-3' });
    sendHeaders(item.url, page, { requestId: '3', incognito: true });
    sendHeaders(item.url, page, { requestId: '4', originUrl: 'https://another.example/' });
    sendHeaders(item.url, 'https://example.com/');
    downloads.onCreated.emit({ ...item, ...source });
    assert.equal(captured[0][0].requestReferrer, 'https://example.com/');
    assert.equal(capture.requests.size, 3);
    chrome.webRequest.onCompleted.emit({ requestId: '2' });
    chrome.webRequest.onErrorOccurred.emit({ requestId: '3' });
    assert.equal(capture.requests.size, 1);
    capture.removeListener();
    assert.equal(capture.requests.size, 0);
    assert.equal(chrome.webRequest.onSendHeaders.size, 0);
});

test('ambiguous or missing requests never disclose the original page as a Referer', t => {
    const warn = t.mock.method(console, 'warn', () => {});
    const { capture, downloads, captured, item } = setup();
    sendHeaders(item.url, page);
    sendHeaders(item.url, '', { requestId: '2' });
    downloads.onCreated.emit({ ...item, ...source });
    downloads.onCreated.emit({ ...item, ...source, id: 2 });
    assert.deepEqual(captured.map(([download]) => download.requestReferrer), ['', '']);
    assert.equal(warn.mock.callCount(), 2);
    capture.removeListener();
});

test('deferred metadata keeps the matched Referer across polling and concurrent requests', async () => {
    const { capture, downloads, captured, item } = setup(10);
    sendHeaders(item.url, 'https://example.com/');
    downloads.onCreated.emit({ ...item, ...source });
    sendHeaders(item.url, page, { requestId: '2' });
    downloads.search = async () => [{ ...item, ...source, totalBytes: 20 * 1024 * 1024 }];
    await capture.pollMetadata();
    assert.equal(captured[0][0].requestReferrer, 'https://example.com/');
    capture.removeListener();
});

test('Firefox waits for size metadata and dispatches only once', () => {
    const { downloads, captured, item } = setup(10);
    downloads.onCreated.emit(item);
    assert.equal(captured.length, 0);
    downloads.onChanged.emit({ id: 1, totalBytes: { current: 20 * 1024 * 1024 } });
    downloads.onChanged.emit({ id: 1, filename: { current: '/tmp/renamed.zip' } });
    assert.equal(captured.length, 1);
    assert.equal(captured[0][0].fileSize, 20 * 1024 * 1024);
});

test('unknown-size downloads that finish stay in the browser', () => {
    const { downloads, capture, captured, item } = setup(10);
    downloads.onCreated.emit(item);
    downloads.onChanged.emit({ id: 1, state: { current: 'complete' }, fileSize: { current: 50_000_000 } });
    assert.equal(captured.length, 0);
    assert.equal(capture.pending.size, 0);
});

test('Firefox waits for filenames without dropping container and private context', () => {
    const { downloads, captured, item } = setup();
    downloads.onCreated.emit({ ...item, filename: '', cookieStoreId: 'firefox-container-2', incognito: true });
    downloads.onChanged.emit({ id: 1, filename: { current: '/tmp/actual.zip' } });
    assert.equal(captured[0][0].filename, 'actual.zip');
    assert.equal(captured[0][0].cookieStoreId, 'firefox-container-2');
    assert.equal(captured[0][0].incognito, true);
});

test('self downloads and non-network downloads are never captured', () => {
    const { downloads, capture, captured, item } = setup(10);
    downloads.onCreated.emit({ ...item, byExtensionId: 'self' });
    downloads.onCreated.emit({ ...item, url: 'blob:https://example.com/id' });
    assert.equal(captured.length, 0);
    assert.equal(capture.pending.size, 0);
});

test('Firefox discovers size metadata even when no change event is emitted', async () => {
    const { downloads, capture, captured, item } = setup(10);
    downloads.search = async () => [{ ...item, totalBytes: 20 * 1024 * 1024 }];
    downloads.onCreated.emit(item);
    await capture.pollMetadata();
    capture.removeListener();
    assert.equal(captured.length, 1);
    assert.equal(captured[0][0].fileSize, 20 * 1024 * 1024);
});

test('disabling capture while metadata is queried prevents late handoffs', async () => {
    const { downloads, capture, captured, item } = setup(10);
    let resolve;
    downloads.search = () => new Promise(done => { resolve = done; });
    downloads.onCreated.emit(item);
    const polling = capture.pollMetadata();
    capture.removeListener();
    resolve([{ ...item, totalBytes: 20 * 1024 * 1024 }]);
    await polling;
    assert.equal(captured.length, 0);
});

test('listener lifecycle is idempotent and clears deferred downloads', () => {
    const { downloads, capture, item } = setup(10);
    capture.addListener();
    assert.equal(downloads.onCreated.size, 1);
    downloads.onCreated.emit(item);
    downloads.onErased.emit(item.id);
    assert.equal(capture.pending.size, 0);
    downloads.onCreated.emit(item);
    capture.removeListener();
    assert.equal(capture.pending.size, 0);
    assert.equal(downloads.onChanged.size, 0);
    assert.equal(downloads.onErased.size, 0);
    assert.equal(capture.hasListener(), false);
});

function response(url, headers, statusCode = 200, requestId = '1') {
    const responseHeaders = Object.entries(headers).map(([name, value]) => ({ name, value }));
    chrome.webRequest.onHeadersReceived.emit({ url, requestId, statusCode, responseHeaders });
}

test('redirect chains keep the original URL but only replay the final GET headers', () => {
    const { capture, downloads, captured, item } = setup(10);
    const middle = 'https://download.example.com/step';
    const final = 'https://cdn.example.net/file?sign=ab%2Fcd%2Bef';
    sendHeaders(item.url, '', { method: 'POST', requestHeaders: [{ name: 'Cookie', value: 'first=1' }] });
    chrome.webRequest.onBeforeRedirect.emit({ requestId: '1', url: item.url, redirectUrl: middle, statusCode: 303 });
    sendHeaders(middle, page, { method: 'GET' });
    chrome.webRequest.onBeforeRedirect.emit({ requestId: '1', url: middle, redirectUrl: final, statusCode: 307 });
    const forwarded = [{ name: 'User-Agent', value: 'Test' }, { name: 'Accept-Language', value: 'ja' },
        { name: 'X-File', value: 'demo' }, { name: 'Cookie', value: 'last=2' }];
    const excluded = ['Host', 'Accept-Encoding', 'Range', 'If-Range', 'Content-Length', 'Proxy-Authorization',
        'Connection', 'X-Hop'].map(name => ({ name, value: 'X-Hop' }));
    sendHeaders(final, '', { method: 'GET', requestHeaders: forwarded.concat(excluded) });
    response(final, { 'content-type': 'application/zip; charset=binary',
        'Content-Disposition': "attachment; filename=fallback.zip; filename*=UTF-8''..%2F%E6%B5%8B%E8%AF%95.zip",
        'Content-Length': '25000000' });
    assert.deepEqual(capture.requests.get('1').redirects.map(r => r.url), [item.url, middle]);
    downloads.onCreated.emit({ ...item, ...source, filename: '' });
    const task = captured[0][0];
    assert.equal(task.originalUrl, item.url);
    assert.equal(task.finalUrl, final);
    assert.equal(task.requestReferrer, '');
    assert.deepEqual(task.requestHeaders, forwarded);
    assert.equal(task.mime, 'application/zip');
    assert.equal(task.filename, '测试.zip');
    assert.equal(task.fileSize, 25000000);
    capture.removeListener();
});

test('partial responses use the full range size and never override the browser filename', () => {
    const { downloads, captured, item, capture } = setup(10);
    sendHeaders(item.url, '');
    response(item.url, { 'Content-Length': '10', 'Content-Range': 'bytes 0-9/*' }, 206);
    downloads.onCreated.emit({ ...item, ...source });
    assert.equal(captured.length, 0);
    downloads.onErased.emit(item.id);
    sendHeaders(item.url, '');
    response(item.url, { 'Content-Length': '10', 'Content-Range': 'bytes 0-9/25000000',
        'Content-Disposition': 'attachment; filename="changed.zip"' }, 206);
    downloads.onCreated.emit({ ...item, ...source, id: 2 });
    assert.equal(captured[0][0].fileSize, 25000000);
    assert.equal(captured[0][0].filename, 'file.zip');
    capture.removeListener();
});

test('POST and unsuccessful responses stay in the browser', t => {
    const warn = t.mock.method(console, 'warn', () => {});
    const { downloads, captured, item, capture } = setup();
    for (const [method, status] of [['POST', 200], ['GET', 403], ['GET', 204]]) {
        sendHeaders(item.url, '', { method });
        response(item.url, {}, status);
        downloads.onCreated.emit({ ...item, ...source });
    }
    assert.equal(captured.length, 0);
    assert.equal(warn.mock.callCount(), 3);
    capture.removeListener();
});

test('concurrent identical URLs match by response metadata even in reverse order', () => {
    const { downloads, captured, item, capture } = setup();
    for (const id of ['1', '2']) {
        sendHeaders(item.url, page + id, { requestId: id });
        response(item.url, { 'Content-Disposition': 'attachment; filename="' + id + '.zip"',
            'Content-Type': 'application/zip', 'Content-Length': '1000' }, 200, id);
    }
    for (const id of [2, 1]) downloads.onCreated.emit({ ...item, ...source, id, filename: id + '.zip',
        totalBytes: 1000, mime: 'application/zip' });
    assert.deepEqual(captured.map(([task]) => task.requestReferrer), [page + '2', page + '1']);
    assert.equal(capture.requests.size, 0);
    capture.removeListener();
});

test('Firefox can deliver the download event before the network metadata', async () => {
    const { downloads, captured, item, capture } = setup();
    const initial = { ...item, ...source, startTime: new Date().toISOString() };
    downloads.onCreated.emit(initial);
    assert.equal(captured.length, 0);
    sendHeaders(item.url, page);
    response(item.url, { 'Content-Length': '25000000' });
    downloads.search = async () => [initial];
    await capture.pollMetadata();
    assert.equal(captured[0][0].requestReferrer, page);
    capture.removeListener();
});
