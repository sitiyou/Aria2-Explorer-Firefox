const transportHeaders = new Set([
    'host', 'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection',
    'te', 'trailer', 'transfer-encoding', 'upgrade', 'content-length', 'accept-encoding', 'range',
    'if-range', 'if-modified-since', 'if-none-match', 'expect', 'referer'
]);

function header(headers, name) {
    return headers.find(h => h.name.toLowerCase() === name)?.value ?? '';
}

function attachmentName(disposition) {
    const encoded = /(?:^|;)\s*filename\*\s*=\s*utf-8'[^']*'([^;]+)/i.exec(disposition);
    const plain = /(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i.exec(disposition);
    let name = plain?.[1] ?? plain?.[2]?.trim();
    if (encoded) {
        try {
            name = decodeURIComponent(encoded[1].trim());
        } catch {
            console.warn('Invalid UTF-8 in Content-Disposition filename.');
        }
    }
    name = name?.split(/[\\/]/).pop()?.trim();
    if (name && !/^[.]+$|[\x00-\x1f\x7f]/.test(name)) return name;
}

export function readResponse({ responseHeaders = [], statusCode }) {
    const mime = header(responseHeaders, 'content-type').split(';')[0].trim().toLowerCase();
    const filename = attachmentName(header(responseHeaders, 'content-disposition'));
    const range = /^bytes \d+-\d+\/(\d+)$/i.exec(header(responseHeaders, 'content-range'));
    const length = statusCode === 206 ? range?.[1] : header(responseHeaders, 'content-length');
    const size = /^\d+$/.test(length) && Number.isSafeInteger(Number(length)) ? Number(length) : -1;
    return { statusCode, mime, filename, size };
}

export function readRequest({ url, method, originUrl, cookieStoreId, incognito, tabId, requestHeaders = [] }, previous) {
    const excluded = header(requestHeaders, 'connection').toLowerCase().split(',').map(name => name.trim());
    const headers = [];
    for (const { name, value } of requestHeaders) {
        const key = name.toLowerCase();
        if (transportHeaders.has(key) || excluded.includes(key) || key.startsWith(':')) continue;
        if (typeof value !== 'string' || /[\r\n\0]/.test(value)) {
            console.warn('Ignoring a request header that aria2 cannot represent.');
            continue;
        }
        headers.push({ name, value });
    }
    const redirects = previous?.redirects ?? [];
    if (previous?.redirectUrl) {
        redirects.push({ url: previous.url, method: previous.method, statusCode: previous.statusCode,
            headers: previous.headers, referrer: previous.referrer });
    }
    return { url, method, originUrl: previous?.originUrl ?? originUrl, cookieStoreId, incognito, tabId,
        headers, referrer: header(requestHeaders, 'referer'), redirects };
}

export function matchesDownload(request, item) {
    const source = item.referrer === 'about:blank' ? '' : item.referrer;
    return !request.redirectUrl && (request.url === item.url || request.redirects[0]?.url === item.url) &&
        request.cookieStoreId === item.cookieStoreId && request.incognito === item.incognito &&
        (request.originUrl || '') === (source || '') &&
        (item.tabId == null || request.tabId === item.tabId);
}

export function selectRequest(candidates, item, size) {
    if (candidates.length <= 1) return candidates[0];
    const filename = item.filename?.split(/[\\/]/).pop();
    const mime = item.mime?.split(';')[0].trim().toLowerCase();
    let best = 0, selected;
    for (const request of candidates) {
        if (size >= 0 && request.size >= 0 && request.size !== size) continue;
        const score = Number(!!filename && request.filename === filename) +
            Number(size >= 0 && request.size === size) + Number(!!mime && request.mime === mime);
        if (score > best) {
            selected = request;
            best = score;
        } else if (score === best) {
            selected = undefined;
        }
    }
    return selected;
}
