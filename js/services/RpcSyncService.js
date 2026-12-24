import Utils from '../utils.js';

export const AriaNgOptionsKey = 'AriaNg.Options';

export function syncRpcToAriaNg(rpcList, imported) {
    const stored = localStorage.getItem(AriaNgOptionsKey);
    const options = Utils.exportRpcToAriaNg(rpcList, imported ?? JSON.parse(stored));
    const updated = JSON.stringify(options);
    if (updated !== stored) localStorage.setItem(AriaNgOptionsKey, updated);
}

export function watchRpcChanges(config) {
    return config.subscribe(({ rpcList }) => {
        if (!rpcList) return;
        const { oldValue, newValue } = rpcList;
        if (oldValue.length !== newValue.length || newValue.some((server, i) =>
            server.name !== oldValue[i].name || server.url !== oldValue[i].url ||
            server.pattern !== oldValue[i].pattern)) {
            syncRpcToAriaNg(newValue);
        }
    });
}

export async function saveSettings(config, data) {
    await config.set(data);
    syncRpcToAriaNg(config.values.rpcList);
}
