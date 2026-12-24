import { DefaultConfigs } from '../config.js';
import { validateSettings } from '../services/ConfigService.js';
import { AriaNgOptionsKey, syncRpcToAriaNg } from '../services/RpcSyncService.js';

export function snapshot(config) {
    const data = validateSettings(config.values);
    const stored = localStorage.getItem(AriaNgOptionsKey);
    if (stored) data.ariaNgOptions = JSON.parse(stored);
    return data;
}

export async function restore(config, data, fromFile) {
    if (!data || typeof data !== 'object' || !Object.keys(data).some(key => Object.hasOwn(DefaultConfigs, key))) {
        throw new TypeError('Invalid extension settings');
    }
    const input = { ...data };
    if (typeof input.ariaNgOptions === 'string') input.ariaNgOptions = JSON.parse(input.ariaNgOptions);
    const values = validateSettings(input);
    const ariaNgOptions = values.ariaNgOptions;
    if (fromFile) delete values.ariaNgOptions;
    await config.set(fromFile ? { ...DefaultConfigs, ...values } : values);
    if (ariaNgOptions) {
        syncRpcToAriaNg(config.values.rpcList, ariaNgOptions);
    }
}

export function exportFile(config) {
    const configData = snapshot(config);
    const dataStr = JSON.stringify(configData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `aria2-explorer-config-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

export async function upgradeStorage() {
    let configs = await chrome.storage.local.get("rpcList");
    if (configs.rpcList) return;
    let convertMap = {
        white_site: "allowedSites",
        black_site: "blockedSites",
        white_ext: "allowedExts",
        black_ext: "blockedExts",
        rpc_list: "rpcList",
        newwindow: "window",
        newtab: "tab"
    }
    for (let [k, v] of Object.entries(localStorage)) {
        if (convertMap[k])
            k = convertMap[k]

        if (convertMap[v])
            v = convertMap[v]

        if (k.startsWith("AriaNg"))
            continue;

        if (v == "true")
            configs[k] = true;
        else if (v == "false")
            configs[k] = false;
        else if (/\[.*\]|\{.*\}/.test(v))
            configs[k] = JSON.parse(v);
        else
            configs[k] = v;
    }
    await chrome.storage.local.set(validateSettings(configs));
}
