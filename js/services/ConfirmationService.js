import Utils from '../utils.js';
import Aria2Options from '../aria2Options.js';
import { getDownloadHeaders } from '../browser/cookies.js';

const confirmation = 'confirmation:';
const draft = 'managerDraft:';

export async function prepareConfirmation(item, server, captureId) {
    const multiple = item.multiTask || item.url.includes('\n');
    const options = {};
    const context = {
        incognito: item.incognito, cookieStoreId: item.cookieStoreId,
        referrer: item.referrer, topLevelUrl: item.topLevelUrl
    };
    if (!multiple && !/^magnet:/i.test(item.url)) {
        const defaults = await Aria2Options.getUriTaskOptions(server.url);
        options.header = (await getDownloadHeaders(item, server, defaults.header)).join('\n');
    }
    const referer = item.requestReferrer ?? item.referrer;
    if (referer) options.referer = referer;
    if (item.filename) options.out = item.filename;
    if (server.location) options.dir = server.location;

    for (const [key, value] of Object.entries(item.options ?? {})) {
        if (key === 'header' && !multiple) options.header = [value].flat().join('\n');
        else if (key !== 'header' && /^[a-z][a-z0-9-]*$/.test(key) && ['string', 'number', 'boolean'].includes(typeof value)) {
            options[key] = String(value);
        }
    }
    const rpc = Utils.parseUrl(server.url).rpcUrl;
    return storePending(confirmation, { rpc, url: item.url, options, captureId, context, multiple });
}

async function storePending(prefix, data) {
    const entries = await chrome.storage.session.get(null);
    const expired = Object.keys(entries).filter(key =>
        (key.startsWith(confirmation) || key.startsWith(draft)) && entries[key].expires <= Date.now());
    if (expired.length) await chrome.storage.session.remove(expired);
    const token = crypto.randomUUID();
    await chrome.storage.session.set({ [prefix + token]: { ...data, expires: Date.now() + 60000 } });
    return token;
}

async function takePending(prefix, token) {
    const key = prefix + token;
    const pending = (await chrome.storage.session.get(key))[key];
    if (!pending) throw new Error('Missing pending download');
    await chrome.storage.session.remove(key);
    if (pending.expires <= Date.now()) throw new Error('Expired pending download');
    return pending;
}

export function discardConfirmation(token) {
    return chrome.storage.session.remove(confirmation + token);
}

export function takeConfirmation(token) {
    return takePending(confirmation, token);
}

export function prepareDraft(rpc, fields) {
    return storePending(draft, { rpc, fields });
}

export function discardDraft(token) {
    return chrome.storage.session.remove(draft + token);
}

export async function takeDraft(token, rpc) {
    const pending = await takePending(draft, token);
    if (pending.rpc !== rpc) throw new Error('Download draft server mismatch');
    return pending.fields;
}
