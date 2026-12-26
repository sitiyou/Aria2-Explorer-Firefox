import { AnimationController } from './js/IconUtils/AnimationController.js';
import { ConfigService } from './js/services/ConfigService.js';
import { CaptureManager } from './js/background/CaptureManager.js';
import { DownloadManager } from './js/background/DownloadManager.js';
import { EventHandler } from './js/background/EventHandler.js';
import { MenuManager } from './js/background/MenuManager.js';
import { MonitorManager } from './js/background/MonitorManager.js';
import { NotificationManager } from './js/background/NotificationManager.js';
import { TabContext } from './js/background/TabContext.js';
import { UIManager } from './js/background/UIManager.js';
import { reportError } from './js/logger.js';

const settings = new ConfigService();
const config = settings.values;
const tabs = new TabContext();
const animation = new AnimationController();
const notifications = new NotificationManager(config, animation);
const ui = new UIManager(config, tabs);
const downloads = new DownloadManager(config, ui, notifications);
const capture = new CaptureManager(config, tabs, downloads, notifications);
const monitor = new MonitorManager(config, capture, notifications, animation);
const menus = new MenuManager(settings, tabs, downloads, ui);
const events = new EventHandler({ settings, tabs, capture, downloads, notifications, menus, ui });

let scripts = Promise.resolve();

function reconcile(changes) {
    const changed = (...keys) => !changes || keys.some(key => Object.hasOwn(changes, key));
    const tasks = [];
    if (changed('integration', 'iconOffStyle', 'fileSize')) tasks.push(capture.sync());
    const headers = options => [options, ...(options?.extendRpcServers ?? [])].map(item => item?.rpcRequestHeaders ?? '');
    const profiles = changes?.ariaNgOptions;
    if (changed('monitorAria2', 'rpcList', 'monitorAll') || (profiles &&
        JSON.stringify(headers(profiles.oldValue)) !== JSON.stringify(headers(profiles.newValue)))) tasks.push(monitor.sync());
    if (changed('webUIOpenStyle', 'previewOnClick')) tasks.push(ui.syncAction());
    if (changed('integration', 'checkClick', 'captureMagnet') && !chrome.extension.inIncognitoContext) {
        const sync = () => capture.syncClickChecker();
        scripts = scripts.then(sync, sync);
        tasks.push(scripts);
    }
    if (changed('rpcList', 'contextMenus', 'askBeforeExport', 'exportAll')) {
        tasks.push(menus.sync());
    } else {
        if (changed('integration', 'monitorAria2')) tasks.push(menus.updateChecks());
        if (changed('allowedSites', 'blockedSites')) tasks.push(menus.updateSites(true));
    }
    Promise.all(tasks).catch(error => reportError('Applying browser settings failed', error));
}

const restored = ui.restoreWindows().catch(error => reportError('Restoring UI windows failed', error));
const ready = Promise.all([settings.ready, tabs.refresh(), restored]).then(() => {
    settings.subscribe(reconcile);
    reconcile();
    events.initialized();
});
events.register(ready);
ready.catch(error => {
    capture.setAvailable(false);
    reportError('Background initialization failed', error);
});
