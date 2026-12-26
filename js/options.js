import { createPreferences } from '../ui/manager/options.js';
import Utils from './utils.js';
import { ConfigService } from './services/ConfigService.js';
import { saveSettings, watchRpcChanges } from './services/RpcSyncService.js';
import { UIController } from './options/UIController.js';
import { exportFile, restore, snapshot, upgradeStorage } from './options/ConfigTransfer.js';
import { reportError } from './logger.js';

const byId = id => document.getElementById(id);

function notify(target, message, success) {
    const output = document.querySelector(target);
    output.className = success ? 'success' : 'error';
    output.textContent = message;
}

function transfer(target, successKey, failureKey, operation) {
    return async event => {
        try {
            if (await operation(event) === false) return;
            notify(target, chrome.i18n.getMessage(successKey), true);
        } catch (error) {
            reportError('Settings transfer failed', error);
            const quota = error.message.includes('QUOTA_BYTES_PER_ITEM');
            const detail = quota ? 'Exceeded Quota (8KB). Please refine the Aria2 BT trackers.' : error.message;
            notify(target, chrome.i18n.getMessage(failureKey) + ' (' + detail + ')', false);
        }
    };
}

async function init() {
    Utils.localizeHtmlPage();
    byId('settings').onsubmit = event => event.preventDefault();
    if (location.search.endsWith('upgrade-storage')) await upgradeStorage();
    const config = new ConfigService();
    let initialized = false;
    byId('reset').onclick = async () => {
        if (!confirm(chrome.i18n.getMessage('ClearSettingsDes'))) return;
        try {
            await config.reset();
            localStorage.clear();
            if (initialized) location.reload();
            else chrome.runtime.reload();
        } catch (error) {
            alert(error.message);
        }
    };

    await config.ready;
    initialized = true;
    watchRpcChanges(config);
    const ui = new UIController(config, createPreferences(config.values));
    config.subscribe(changes => ui.render(changes));
    ui.render();
    if (location.search === '?rpc-import') {
        const entry = JSON.parse(sessionStorage.getItem('rpcImport'));
        sessionStorage.removeItem('rpcImport');
        history.replaceState(null, '', location.pathname);
        if (!entry || Utils.validateRpcUrl(entry.url) === 'INVALID') throw new Error('Invalid RPC server');
        const endpoint = Utils.parseUrl(entry.url);
        const index = config.values.rpcList.findIndex(item => Utils.parseUrl(item.url).rpcUrl === endpoint.rpcUrl);
        if (index < 0) ui.rpc.add({ name: entry.name, url: entry.url }).focus();
        else {
            const secret = byId('secretKey-' + index);
            if (endpoint.secretKey) {
                secret.value = endpoint.secretKey;
                secret.dispatchEvent(new Event('input', { bubbles: true }));
            }
            secret.focus();
        }
        ui.rpc.changed();
    }

    byId('save').disabled = false;
    byId('settings').onsubmit = async event => {
        event.preventDefault();
        byId('save').disabled = true;
        try {
            const data = ui.collect();
            const submitted = ui.snapshot();
            await saveSettings(config, data);
            if (submitted === ui.snapshot()) {
                ui.render();
                ui.status(chrome.i18n.getMessage('saved'), 'success');
            }
        } catch (error) {
            ui.status(error instanceof SyntaxError ? chrome.i18n.getMessage('invalidRule') : error.message, 'error');
        } finally {
            byId('save').disabled = false;
        }
    };
    byId('upload').onclick = transfer('#sync-result', 'uploadConfigSucceed', 'uploadConfigFailed',
        () => chrome.storage.sync.set(snapshot(config)));
    byId('download').onclick = transfer('#sync-result', 'downloadConfigSucceed', 'downloadConfigFailed', async () => {
        if (ui.dirty && !confirm(chrome.i18n.getMessage('importConfigConfirm'))) return false;
        await restore(config, await chrome.storage.sync.get(), false);
        ui.render();
    });
    byId('exportConfig').onclick = transfer('#import-export-result', 'exportConfigSuccess', 'exportFailedStr',
        () => exportFile(config));
    byId('importConfig').onclick = () => byId('configFileInput').click();
    byId('configFileInput').onchange = transfer('#import-export-result', 'importConfigSuccess', 'importConfigFailed',
        async event => {
            const file = event.target.files[0];
            if (!file) return false;
            event.target.value = '';
            const data = JSON.parse(await file.text());
            if (!confirm(chrome.i18n.getMessage('importConfigConfirm'))) return false;
            await restore(config, data, true);
            ui.render();
        });

    const shortcuts = { s: 'save', r: 'reset', u: 'upload', j: 'download', e: 'exportConfig', i: 'importConfig' };
    window.onkeyup = event => {
        if (!event.altKey || !Object.hasOwn(shortcuts, event.key)) return;
        const button = document.getElementById(shortcuts[event.key]);
        button.click();
        button.focus({ focusVisible: true });
    };
}

init().catch(error => {
    reportError('Options initialization failed', error);
    alert(error.message);
});
