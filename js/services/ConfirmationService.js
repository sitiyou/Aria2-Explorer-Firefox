import Utils from '../utils.js';
import { getDownloadHeaders } from '../browser/cookies.js';

const prefix = 'confirmation:';

export async function prepareConfirmation(item, server, captureId) {
    const headers = await getDownloadHeaders(item);
    const options = { header: headers.join('\n') };
    const referer = item.requestReferrer ?? item.referrer;
    if (referer) options.referer = referer;
    if (item.filename) options.out = item.filename;
    if (server.location) options.dir = server.location;

    const entries = await chrome.storage.session.get(null);
    const expired = Object.keys(entries).filter(key => key.startsWith(prefix) && entries[key].expires <= Date.now());
    if (expired.length) await chrome.storage.session.remove(expired);
    const token = crypto.randomUUID();
    const key = prefix + token;
    const rpc = Utils.parseUrl(server.url).rpcUrl;
    const pending = { rpc, url: item.url, options, captureId, expires: Date.now() + 60000 };
    await chrome.storage.session.set({ [key]: pending });
    return token;
}

export function discardConfirmation(token) {
    return chrome.storage.session.remove(prefix + token);
}

export async function takeConfirmation(token) {
    const key = prefix + token;
    const pending = (await chrome.storage.session.get(key))[key];
    if (!pending) throw new Error('Missing download confirmation');
    await discardConfirmation(token);
    if (pending.expires <= Date.now()) throw new Error('Expired download confirmation');
    return pending;
}
