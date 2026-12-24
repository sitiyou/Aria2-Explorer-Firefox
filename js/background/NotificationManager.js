import Utils from '../utils.js';
import Aria2 from '../aria2.js';
import { showNotification } from '../browser/notifications.js';
import { reportError } from '../logger.js';

const NID_DEFAULT = "NID_DEFAULT";
export const NID_TASK_NEW = "NID_TASK_NEW";
export const NID_TASK_STOPPED = "NID_TASK_STOPPED";
const NID_CAPTURED_OTHERS = "NID_CAPTURED_OTHERS";

export async function taskNotificationId(rpcUrl, gid) {
    const endpoint = Utils.parseUrl(rpcUrl).rpcUrl;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
    const key = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
    return NID_TASK_STOPPED + gid + ':' + key;
}

export class NotificationManager {
    constructor(config, animation) {
        this.config = config;
        this.animation = animation;
    }

    remindCapture() {
        const title = chrome.i18n.getMessage('RemindCaptureTip');
        const message = chrome.i18n.getMessage('RemindCaptureTipDes');
        const buttons = ['Dismiss', 'NeverRemind'].map(key => ({ title: chrome.i18n.getMessage(key) }));
        showNotification({ title, message, buttons, requireInteraction: true }, NID_CAPTURED_OTHERS)
            .catch(error => reportError('Capture reminder failed', error));
    }

    async onClick(id, ui) {
        if (id.startsWith(NID_TASK_NEW) || id.startsWith(NID_TASK_STOPPED)) await ui.launchUI(id);
        if (Utils.isFirefox && id === NID_CAPTURED_OTHERS) await chrome.runtime.openOptionsPage();
        await chrome.notifications.clear(id);
    }

    async onButton(id, index, settings) {
        if (id === NID_CAPTURED_OTHERS && index === 1) await settings.set({ remindCaptureTip: false });
        await chrome.notifications.clear(id);
    }

    notifyTaskStatus = data => {
        this.#notify(data).catch(error => reportError('Task notification failed', error));
    };

    async #notify(data) {
        const events = ['aria2.onDownloadComplete', 'aria2.onBtDownloadComplete',
            'aria2.onDownloadError', 'aria2.onExportSuccess', 'aria2.onExportError'];
        if (!events.includes(data?.method)) return;
        let event = data.method;
        this.animation.start(event.endsWith('ExportSuccess') ? 'Download' : event.endsWith('Complete') ? 'Complete' : 'Error');
        if (!this.config.allowNotification) return;

        const aria2 = data.source;
        const gid = data.params?.length ? data.params[0]["gid"] : data.gid ?? '';
        let contextMessage = data.contextMessage ?? '';
        if (!contextMessage && gid) {
            try {
                const response = await aria2.tellStatus(gid, ["dir", "files", "bittorrent"]);
                if (response?.result) {
                    const dir = Utils.formatFilepath(response.result.dir);
                    const bittorrent = response.result.bittorrent;
                    const files = response.result.files ?? [];
                    if (bittorrent?.info?.name) {
                        contextMessage = dir + bittorrent.info.name;
                    } else if (files.length && files[0].path) {
                        contextMessage = Utils.formatFilepath(files[0].path, false);
                    } else if (files[0]?.uris?.[0]?.uri) {
                        contextMessage = dir + Utils.getFileNameFromUrl(files[0].uris[0].uri);
                    }
                    if (event == "aria2.onDownloadComplete" && bittorrent && !(contextMessage.startsWith("[METADATA]") || contextMessage.endsWith(".torrent"))) {
                        event = "aria2.onSeedingComplete";
                    }
                }
            } catch {
                console.warn("NotifyStatus: Can not get context message");
            }
        }

        const [title, message, sign, id] = notificationText[event];
        const notificationId = gid && event !== 'aria2.onExportError'
            ? await taskNotificationId(aria2.rpcUrl, gid)
            : id + (event === 'aria2.onExportError' ? Aria2.RequestId : gid);
        return showNotification({
            title: chrome.i18n.getMessage(title),
            message: chrome.i18n.getMessage(message, aria2.name) + sign,
            contextMessage,
            silent: this.config.keepSilent
        }, notificationId);
    }
}

const notificationText = {
    'aria2.onDownloadComplete': ['taskNotification', 'DownloadComplete', ' ✅', NID_TASK_STOPPED],
    'aria2.onBtDownloadComplete': ['taskNotification', 'DownloadComplete', ' ✅', NID_TASK_STOPPED],
    'aria2.onSeedingComplete': ['taskNotification', 'SeedingOver', ' ⬆️ ✅', NID_DEFAULT],
    'aria2.onDownloadError': ['taskNotification', 'DownloadError', ' ❌', NID_TASK_STOPPED],
    'aria2.onExportSuccess': ['ExportSucceedStr', 'ExportSucceedDes', ' ⬇️', NID_DEFAULT],
    'aria2.onExportError': ['ExportFailedStr', 'ExportFailedDes', ' ❌', NID_DEFAULT]
};
