import Utils from './utils.js';
import { profileFor, rememberedOptions } from './services/ServerOptions.js';

const globalOnly = new Set([
    'bt-max-open-files', 'download-result', 'keep-unfinished-download-result', 'log', 'log-level',
    'max-concurrent-downloads', 'max-download-result', 'max-overall-download-limit', 'max-overall-upload-limit',
    'optimize-concurrent-downloads', 'save-cookies', 'save-session', 'server-stat-of', 'rpc-save-upload-metadata'
]);

export function taskDefaults(profile, kind) {
    const options = profile?.rpcOptions ?? {};
    const remembered = rememberedOptions(options);
    const skipDefaults = profile?.rpcOptionsRevision || profile?.saveRpcOptions === false;
    return Object.fromEntries(Object.entries(options).filter(([key]) => {
        if (globalOnly.has(key) || (skipDefaults && Object.hasOwn(remembered, key))) return false;
        if (kind !== 'capture' && !Object.hasOwn(remembered, key)) return false;
        if (/^(bt-|seed-|pause-metadata|max-upload-limit)/.test(key)) return kind === 'torrent';
        if (key.startsWith('metalink-')) return kind === 'metalink';
        if (kind === 'torrent' && /^(http-|ftp-|split$|min-split-size$|max-connection-per-server$|header$|referer$)/.test(key)) return false;
        return true;
    }));
}

export function rpcHeaders(profile) {
    const headers = {};
    for (const line of profile?.rpcRequestHeaders?.split(/\r?\n/) ?? []) {
        if (!line.trim()) continue;
        const split = line.indexOf(':');
        if (split < 1) throw new Error('Invalid RPC header');
        headers[line.slice(0, split).trim()] = line.slice(split + 1).trim();
    }
    return headers;
}

export default class Aria2Options {
    static async profile(rpcUrl) {
        const { ariaNgOptions } = await chrome.storage.local.get('ariaNgOptions');
        return profileFor(ariaNgOptions, Utils.parseUrl(rpcUrl).rpcUrl);
    }

    static async getUriTaskOptions(rpcUrl) {
        return taskDefaults(await this.profile(rpcUrl), 'capture');
    }
}
