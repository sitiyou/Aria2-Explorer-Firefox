import { matchesDownload, readRequest, readResponse, selectRequest } from './downloadRequest.js';
import Utils from '../utils.js';
import { reportError } from '../logger.js';

function browserDownloadOptions(downloadItem, url = downloadItem.url) {
    const options = { url };
    if (!downloadItem.multiTask && downloadItem.filename) options.filename = downloadItem.filename;
    if (Utils.isFirefox) {
        options.incognito = downloadItem.incognito ?? chrome.extension.inIncognitoContext;
        if (downloadItem.cookieStoreId) options.cookieStoreId = downloadItem.cookieStoreId;
    }
    return options;
}

export async function downloadInBrowser(item) {
    const urls = item.multiTask ? item.url.split('\n') : [item.url];
    for (const url of urls) {
        await chrome.downloads.download(browserDownloadOptions(item, url));
    }
    return true;
}

export default class DownloadCapture {
    constructor(onDownload, getMinimumSize, downloads = chrome.downloads) {
        this.downloads = downloads;
        this.onDownload = onDownload;
        this.getMinimumSize = getMinimumSize;
        this.event = downloads.onDeterminingFilename || downloads.onCreated;
        this.pending = new Map();
        this.requests = new Map();
        this.onSendHeaders = details => {
            const { requestId, cookieStoreId, incognito } = details;
            const previous = this.requests.get(requestId);
            this.forgetRequest(requestId);
            if (!cookieStoreId) return;
            const sameContext = previous?.cookieStoreId === cookieStoreId && previous.incognito === incognito;
            const request = readRequest(details, sameContext ? previous : undefined);
            if (this.requests.size >= 128) this.forgetRequest(this.requests.keys().next().value);
            request.requestId = requestId;
            request.timer = setTimeout(() => this.forgetRequest(requestId), 30000);
            this.requests.set(requestId, request);
        };
        this.onHeadersReceived = details => {
            const request = this.requests.get(details.requestId);
            if (request && request.url === details.url) Object.assign(request, readResponse(details));
        };
        this.onBeforeRedirect = details => {
            const request = this.requests.get(details.requestId);
            if (request && request.url === details.url) {
                request.redirectUrl = details.redirectUrl;
                request.statusCode = details.statusCode;
            }
        };
        this.onRequestEnd = details => this.forgetRequest(details.requestId);
        this.pollTimer = null;
        this.listener = downloads.onDeterminingFilename ? onDownload : item => this.capture(item);
        this.onChanged = delta => {
            const item = this.pending.get(delta.id)?.item;
            if (!item) return;
            for (const [key, value] of Object.entries(delta)) {
                if (key !== 'id') item[key] = value.current;
            }
            this.capture(item);
        };
        this.onErased = id => this.pending.delete(id);
    }

    forgetRequest(id) {
        clearTimeout(this.requests.get(id)?.timer);
        this.requests.delete(id);
    }

    hasListener() {
        return this.event.hasListener(this.listener);
    }

    addListener() {
        if (this.hasListener()) return;
        if (!this.downloads.onDeterminingFilename) {
            const filter = { urls: ['http://*/*', 'https://*/*'], types: ['main_frame', 'sub_frame', 'other'] };
            chrome.webRequest.onSendHeaders.addListener(this.onSendHeaders, filter, ['requestHeaders']);
            chrome.webRequest.onHeadersReceived.addListener(this.onHeadersReceived, filter, ['responseHeaders']);
            chrome.webRequest.onBeforeRedirect.addListener(this.onBeforeRedirect, filter);
            chrome.webRequest.onCompleted.addListener(this.onRequestEnd, filter);
            chrome.webRequest.onErrorOccurred.addListener(this.onRequestEnd, filter);
            this.downloads.onChanged.addListener(this.onChanged);
            this.downloads.onErased.addListener(this.onErased);
        }
        this.event.addListener(this.listener);
    }

    removeListener() {
        this.event.removeListener(this.listener);
        if (!this.downloads.onDeterminingFilename) {
            chrome.webRequest.onSendHeaders.removeListener(this.onSendHeaders);
            chrome.webRequest.onHeadersReceived.removeListener(this.onHeadersReceived);
            chrome.webRequest.onBeforeRedirect.removeListener(this.onBeforeRedirect);
            chrome.webRequest.onCompleted.removeListener(this.onRequestEnd);
            chrome.webRequest.onErrorOccurred.removeListener(this.onRequestEnd);
            for (const id of this.requests.keys()) this.forgetRequest(id);
            this.downloads.onChanged.removeListener(this.onChanged);
            this.downloads.onErased.removeListener(this.onErased);
            this.pending.clear();
            clearTimeout(this.pollTimer);
            this.pollTimer = null;
        }
    }

    resumePending() {
        for (const { item } of [...this.pending.values()]) this.capture(item);
    }

    scheduleMetadataPoll() {
        if (this.pollTimer !== null || !this.pending.size) return;
        this.pollTimer = setTimeout(() => this.pollMetadata(), 100);
    }

    async pollMetadata() {
        this.pollTimer = null;
        if (!this.pending.size || !this.hasListener()) return;
        try {
            const items = await this.downloads.search({ state: 'in_progress' });
            if (!this.hasListener()) return;
            const active = new Map(items.map(item => [item.id, item]));
            for (const id of this.pending.keys()) {
                if (active.has(id)) this.capture({ ...this.pending.get(id).item, ...active.get(id) });
                else this.pending.delete(id);
            }
        } catch (error) {
            reportError('Download metadata lookup failed', error);
        }
        this.scheduleMetadataPoll();
    }

    capture(item) {
        if (item.state !== 'in_progress' || item.error || item.byExtensionId === chrome.runtime.id ||
            !/^(https?|s?ftp):/i.test(item.url)) {
            this.pending.delete(item.id);
            return;
        }
        const pending = this.pending.get(item.id);
        const waitingForRequest = Date.now() - Date.parse(item.startTime) < 250 && item.cookieStoreId;
        const candidates = (pending?.candidates ?? [...this.requests.values()])
            .filter(r => !r.claimed && matchesDownload(r, item));
        const size = item.fileSize >= 0 ? item.fileSize : item.totalBytes;
        const request = selectRequest(candidates, item, size);
        const possible = request ? [request] : candidates;
        if (possible.some(r => (r.method && r.method !== 'GET') ||
            (r.statusCode && ![200, 206].includes(r.statusCode)))) {
            this.pending.delete(item.id);
            console.warn('Keeping download in Firefox because aria2 cannot replay the request or response.');
            return;
        }
        const fileSize = size >= 0 ? size : request?.size;
        const filename = item.filename?.split(/[\\/]/).pop() || request?.filename;
        const minimum = this.getMinimumSize();
        if (minimum === null || !filename || (minimum > 0 && !(fileSize >= 0)) || (!request && waitingForRequest)) {
            this.pending.set(item.id, { item: { ...item }, candidates: !candidates.length && waitingForRequest ? undefined : candidates });
            if (minimum !== null) this.scheduleMetadataPoll();
            return;
        }
        this.pending.delete(item.id);
        if (request) {
            request.claimed = true;
            this.forgetRequest(request.requestId);
        } else if (item.referrer) {
            console.warn('Firefox download request could not be uniquely matched. Omitting request headers.');
        }
        const downloadItem = {
            ...item,
            filename,
            fileSize: fileSize >= 0 ? fileSize : 0,
            tabId: item.tabId ?? request?.tabId,
            sourceUrl: request?.originUrl,
            requestReferrer: request?.referrer ?? '',
            requestHeaders: request?.headers,
            mime: item.mime || request?.mime,
            originalUrl: request?.redirects[0]?.url ?? item.url,
            finalUrl: request?.url ?? item.finalUrl
        };
        Promise.resolve(this.onDownload(downloadItem)).catch(error => reportError('Download capture failed', error));
    }
}
