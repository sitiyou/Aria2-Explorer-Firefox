import Utils from '../utils.js';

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
        if (!rpcList) return;
        const { oldValue, newValue } = rpcList;
        if (oldValue.length !== newValue.length || newValue.some((server, i) =>
            server.name !== oldValue[i].name || server.url !== oldValue[i].url ||
            server.pattern !== oldValue[i].pattern)) {
            syncRpcToAriaNg(newValue, ariaNgOptions?.newValue);
        }
    });
}

export async function saveSettings(config, data) {
    await config.ready;
    const rpcList = data.rpcList ?? config.values.rpcList;
    const source = data.ariaNgOptions ?? JSON.parse(localStorage.getItem(AriaNgOptionsKey));
    const options = Utils.exportRpcToAriaNg(rpcList, source);
    await config.set({ ...data, ariaNgOptions: options });
    storeOptions(rpcList, options);
}
