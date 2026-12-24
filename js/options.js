import { ConfigService } from './services/ConfigService.js';
import { saveSettings, watchRpcChanges } from './services/RpcSyncService.js';
import { UIController } from './options/UIController.js';
import { exportFile, restore, snapshot, upgradeStorage } from './options/ConfigTransfer.js';
import { reportError } from './logger.js';

function notify(target, message, success) {
    const style = success ? 'alert-success' : 'alert-danger';
    $(target).addClass(style).text(message);
    setTimeout(() => $(target).removeClass(style).text(''), success ? 2000 : 5000);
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
    $('form').on('submit reset', event => event.preventDefault());
    if (location.search.endsWith('upgrade-storage')) await upgradeStorage();
    const config = new ConfigService();
    await config.ready;
    watchRpcChanges(config);
    const ui = new UIController(config);
    config.subscribe(changes => ui.render(changes));
    ui.render();

    $('#save').on('click', async () => {
        try {
            await saveSettings(config, ui.collect());
        } catch (error) {
            alert(error.message);
        }
    });
    $('#reset').on('click', async () => {
        if (!confirm(chrome.i18n.getMessage('ClearSettingsDes'))) return;
        try {
            await config.reset();
            localStorage.clear();
            ui.render();
        } catch (error) {
            alert(error.message);
        }
    });

    $('#upload').on('click', transfer('#sync-result', 'uploadConfigSucceed', 'uploadConfigFailed',
        () => chrome.storage.sync.set(snapshot(config))));
    $('#download').on('click', transfer('#sync-result', 'downloadConfigSucceed', 'downloadConfigFailed',
        async () => restore(config, await chrome.storage.sync.get(), false)));
    $('#exportConfig').on('click', transfer('#import-export-result', 'exportConfigSuccess', 'exportFailedStr',
        () => exportFile(config)));
    $('#importConfig').on('click', () => document.getElementById('configFileInput').click());
    $('#configFileInput').on('change', transfer('#import-export-result', 'importConfigSuccess', 'importConfigFailed',
        async event => {
            const file = event.target.files[0];
            if (!file) return false;
            event.target.value = '';
            const data = JSON.parse(await file.text());
            if (!confirm(chrome.i18n.getMessage('importConfigConfirm'))) return false;
            await restore(config, data, true);
            ui.render();
        }));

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
