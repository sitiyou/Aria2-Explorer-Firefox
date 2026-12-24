import Utils from './utils.js';
import { reportError } from './logger.js';
import { takeConfirmation } from './services/ConfirmationService.js';
import { AriaNgOptionsKey, syncDefaultRpc } from './services/RpcSyncService.js';

async function loadTask() {
    const params = new URLSearchParams(location.search);
    const confirmation = params.has('confirm') ? await takeConfirmation(params.get('confirm')) : null;
    if (!confirmation && !params.has('rpc')) return {};

    const options = JSON.parse(localStorage.getItem(AriaNgOptionsKey));
    const servers = [options, ...options.extendRpcServers];
    const matches = [];
    for (const server of servers) {
        const endpoint = Utils.ariaNgEndpoint(server);
        if (confirmation ? endpoint === confirmation.rpc : await Utils.rpcKey(endpoint) === params.get('rpc')) {
            matches.push(server);
        }
    }
    if (matches.length !== 1) throw new Error('Task RPC server is missing or ambiguous');
    return { options, server: matches[0], confirmation };
}

async function init() {
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes.rpcList?.newValue) return;
        const oldValue = localStorage.getItem(AriaNgOptionsKey);
        syncDefaultRpc(changes.rpcList.newValue);
        const newValue = localStorage.getItem(AriaNgOptionsKey);
        if (newValue !== oldValue) {
            window.dispatchEvent(new StorageEvent('storage', { key: AriaNgOptionsKey, oldValue, newValue }));
        }
    });
    const { rpcList } = await chrome.storage.local.get('rpcList');
    if (rpcList) syncDefaultRpc(rpcList);
    const task = await loadTask();
    angular.module('ariaNg').constant('ariaNgTask', task);
    angular.bootstrap(document, ['ariaNg']);
}

init().catch(error => {
    document.body.textContent = chrome.i18n.getMessage('taskRpcError');
    reportError('AriaNg initialization failed', error);
});
