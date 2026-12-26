import Utils from '../utils.js';
import { reportError } from '../logger.js';

export async function getCookies(item) {
    const privateMode = item.incognito || chrome.extension.inIncognitoContext;
    const storeId = Utils.isFirefox
        ? item.cookieStoreId || (privateMode ? 'firefox-private' : 'firefox-default')
        : privateMode ? '1' : '0';
    if (item.multiTask || /[\r\n]/.test(item.url)) throw new Error('Cookie lookup requires a single target');
    const url = item.url;
    if (!/^https?:/i.test(url)) return [];
    const site = new URL(item.topLevelUrl || item.referrer || url);
    const details = { url, storeId };
    let cookies;
    try {
        cookies = await chrome.cookies.getAll(details);
    } catch (error) {
        if (!Utils.isFirefox || !/firstPartyDomain/i.test(error.message)) throw error;
        details.firstPartyDomain = site.hostname;
        cookies = await chrome.cookies.getAll(details);
    }
    let partitioned = [];
    if (site.protocol === 'http:' || site.protocol === 'https:') {
        const partitionKey = { topLevelSite: site.origin };
        try {
            partitioned = await chrome.cookies.getAll({ ...details, partitionKey });
        } catch (error) {
            if (Utils.isFirefox || !/unexpected property.*partitionKey/i.test(error.message)) throw error;
            reportError('This Chromium version cannot query partitioned cookies', error);
        }
    }
    const values = new Map([...cookies, ...partitioned].map(cookie => [cookie.name, cookie.value]));
    return Array.from(values, ([name, value]) => name + '=' + value);
}

export async function getDownloadHeaders(item, rpcItem, custom) {
    const trusted = rpcItem.ignoreInsecure || Utils.isLocalhost(rpcItem.url) || /^(https|wss)/i.test(rpcItem.url);
    const headers = [];
    if (item.requestHeaders) {
        for (const { name, value } of item.requestHeaders) {
            if (!trusted && /^(cookie|authorization|proxy-authorization)$/i.test(name.trim())) continue;
            headers.push(name + ": " + value);
        }
    } else if (trusted) {
        const cookies = await getCookies(item);
        if (cookies.length) headers.push("Cookie: " + cookies.join("; "));
    }
    if (!headers.some(header => /^user-agent:/i.test(header))) headers.push("User-Agent: " + navigator.userAgent);
    if (!custom) return headers;
    const configured = [custom].flat().flatMap(line => line.split(/\r?\n/)).map(line => line.trim()).filter(line => {
        const name = line.split(':', 1)[0].trim().toLowerCase();
        if (!name || !line.includes(':') || ['cookie', 'user-agent', 'connection'].includes(name)) return false;
        return trusted || !['authorization', 'proxy-authorization'].includes(name);
    });
    const names = new Set(configured.map(line => line.split(':', 1)[0].trim().toLowerCase()));
    return headers.filter(line => !names.has(line.split(':', 1)[0].trim().toLowerCase())).concat(configured);
}
