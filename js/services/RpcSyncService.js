import Utils from '../utils.js';
import { profileFor, rememberedOptions, updateServerOptions } from './ServerOptions.js';

export const AriaNgOptionsKey = 'AriaNg.Options';
const defaultKey = 'Aria2Explorer.DefaultRpcIndex';

function defaultIndex(rpcList) {
    return String(rpcList.indexOf(Utils.defaultRpc(rpcList)));
}

function storeOptions(rpcList, options) {
    const updated = JSON.stringify(options);
    if (updated !== localStorage.getItem(AriaNgOptionsKey)) localStorage.setItem(AriaNgOptionsKey, updated);
    localStorage.setItem(defaultKey, defaultIndex(rpcList));
}

export function syncRpcToAriaNg(rpcList, imported) {
    const stored = imported ?? JSON.parse(localStorage.getItem(AriaNgOptionsKey));
    storeOptions(rpcList, Utils.exportRpcToAriaNg(rpcList, stored));
}

export function syncDefaultRpc(rpcList) {
    if (!localStorage.getItem(AriaNgOptionsKey) || localStorage.getItem(defaultKey) !== defaultIndex(rpcList)) {
        syncRpcToAriaNg(rpcList);
    }
}

export function watchRpcChanges(config) {
    return config.subscribe(({ rpcList, ariaNgOptions }) => {
        if (ariaNgOptions) {
            syncRpcToAriaNg(config.values.rpcList, ariaNgOptions.newValue);
            return;
        }
        if (!rpcList) return;
        const { oldValue, newValue } = rpcList;
        if (oldValue.length !== newValue.length || newValue.some((server, i) =>
            server.name !== oldValue[i].name || server.url !== oldValue[i].url ||
            server.pattern !== oldValue[i].pattern)) {
            syncRpcToAriaNg(newValue);
        }
    });
}

function sourceOptions(ariaNgOptions) {
    const stored = JSON.parse(localStorage.getItem(AriaNgOptionsKey));
    const managed = [ariaNgOptions, stored].some(options => options &&
        [options, ...(options.extendRpcServers ?? [])].some(item => item.rpcOptionsRevision));
    return managed ? ariaNgOptions : stored ?? ariaNgOptions;
}

export function rpcProfiles(config) {
    return Utils.exportRpcToAriaNg(config.values.rpcList, sourceOptions(config.values.ariaNgOptions));
}

async function write(config, data, options) {
    await config.set({ ...data, ariaNgOptions: options });
    storeOptions(config.values.rpcList, options);
}

export async function saveSettings(config, data) {
    await config.ready;
    return navigator.locks.request('aria2-settings', async () => {
        const source = data.ariaNgOptions ?? sourceOptions(
            (await chrome.storage.local.get('ariaNgOptions')).ariaNgOptions ?? config.values.ariaNgOptions);
        await write(config, data, Utils.exportRpcToAriaNg(data.rpcList ?? config.values.rpcList, source));
    });
}

export async function saveServerOptions(config, endpoint, expectedId, values, auto, beforeWrite, clear = false) {
    await config.ready;
    return navigator.locks.request('aria2-settings', async () => {
        const stored = await chrome.storage.local.get(['rpcList', 'ariaNgOptions']);
        const list = stored.rpcList ?? config.values.rpcList;
        if (JSON.stringify(list) !== JSON.stringify(config.values.rpcList)) throw new Error('RPC settings changed');
        const options = Utils.exportRpcToAriaNg(list, sourceOptions(stored.ariaNgOptions ?? config.values.ariaNgOptions));
        const profile = profileFor(options, endpoint);
        if (!profile || profile.rpcOptionsRevision !== expectedId) throw new Error('Server settings changed');
        if (clear) {
            if (profile.settingHistory) delete profile.settingHistory.dir;
            for (const key of Object.keys(rememberedOptions(profile.rpcOptions))) delete profile.rpcOptions[key];
        }
        updateServerOptions(profile, values, auto);
        beforeWrite(profile.rpcOptionsRevision);
        await write(config, {}, options);
        return profile;
    });
}

export async function recordDirectory(config, endpoint, dir) {
    return navigator.locks.request('aria2-settings', async () => {
        const stored = await chrome.storage.local.get(['rpcList', 'ariaNgOptions']);
        const list = stored.rpcList ?? config.values.rpcList;
        const options = Utils.exportRpcToAriaNg(list, sourceOptions(stored.ariaNgOptions ?? config.values.ariaNgOptions));
        const profile = profileFor(options, endpoint);
        if (!profile) throw new Error('Server settings changed');
        const history = profile.settingHistory.dir ?? [];
        if (history[0] !== dir) {
            profile.settingHistory.dir = [dir, ...history.filter(value => value !== dir)].slice(0, 12);
            await write(config, {}, options);
        }
        return profile.settingHistory.dir;
    });
}
