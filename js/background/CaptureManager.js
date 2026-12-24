import { pendingConfirmation } from './DownloadManager.js';
import Utils from '../utils.js';
import DownloadCapture from '../browser/downloads.js';
import { IconManager } from '../IconUtils/IconManager.js';
import { reportError } from '../logger.js';

export class CaptureManager {
    #altClicks = new Map();
    #listeningAllowed = true;
    #initialized = false;

    constructor(config, tabs, downloads, notifications) {
        this.config = config;
        this.tabs = tabs;
        this.downloads = downloads;
        this.notifications = notifications;
    }

    register(ready) {
        this.events = new DownloadCapture((item, suggest) => {
            if (!suggest) return this.captureDownload(item);
            const start = () => {
                this.captureDownload(item).catch(error => reportError('Download capture failed', error));
                suggest();
            };
            if (this.#initialized) {
                start();
                return;
            }
            ready.then(start, () => suggest());
            return true;
        }, () => this.#initialized ? Number(this.config.fileSize) : null);
        this.events.addListener();
    }

    sync() {
        this.#initialized = true;
        this.setAvailable(this.#listeningAllowed);
        this.events.resumePending();
        return this.config.integration ? IconManager.turnOn() : IconManager.turnOff(this.config.iconOffStyle);
    }

    setAvailable(available) {
        this.#listeningAllowed = available;
        if (available && this.config.integration) this.events.addListener();
        else this.events.removeListener();
    }

    recordClick(tabId, pressed) {
        if (tabId == null) return;
        const now = Date.now();
        for (const [id, until] of this.#altClicks) {
            if (until <= now) this.#altClicks.delete(id);
        }
        if (pressed) this.#altClicks.set(tabId, now + 8000);
        else this.#altClicks.delete(tabId);
    }

    shouldCapture(item) {
        const config = this.config;
        if (item.byExtensionId === chrome.runtime.id || item.error ||
            item.state !== 'in_progress' || !/^(https?|s?ftp):/i.test(item.url)) return false;
        const sameContext = ['incognito', 'cookieStoreId'].every(key =>
            item[key] == null || this.tabs[key] == null || item[key] === this.tabs[key]);
        const tabId = item.tabId ?? (sameContext ? this.tabs.tabId : undefined);
        const until = this.#altClicks.get(tabId);
        if (this.#altClicks.delete(tabId) && config.checkClick && until > Date.now()) return false;

        const activePage = sameContext && tabId === this.tabs.tabId && this.tabs.url;
        const hosts = [activePage, item.sourceUrl, item.referrer, item.requestReferrer, item.url]
            .filter(Boolean).map(url => new URL(url).hostname);
        const decision = Utils.siteDecision(config, item.byExtensionId, hosts);
        if (decision !== 'none') return decision === 'allow';
        const matchesExt = ext => ext === '*' || item.filename.endsWith(ext);
        if (config.allowedExts.some(matchesExt)) return true;
        if (config.blockedExts.some(matchesExt)) return false;
        return item.fileSize >= Number(config.fileSize) * 1024 * 1024;
    }

    async captureDownload(item) {
        if (!this.config.integration || !this.#listeningAllowed) return;
        if (item.byExtensionId && item.byExtensionId !== chrome.runtime.id && this.config.remindCaptureTip) {
            this.notifications.remindCapture();
        }
        if (item.finalUrl && item.finalUrl !== 'about:blank') item.url = item.finalUrl;
        if (!this.shouldCapture(item)) return;

        if (item.referrer === 'about:blank') item.referrer = '';
        const server = this.downloads.getRpcServer(item.url + item.filename);
        await chrome.downloads.cancel(item.id);
        let successful = await this.downloads.download(item, server, Utils.isFirefox ? item.id : undefined);
        if (successful === pendingConfirmation) return true;
        if (!successful && Utils.isLocalhost(server.url)) {
            successful = await this.downloads.download({ ...item, type: 'DOWNLOAD_VIA_BROWSER' });
        }
        if (Utils.isFirefox && successful) await chrome.downloads.erase({ id: item.id });
        return successful;
    }

    async syncClickChecker() {
        const id = 'ALT_CLICK_CHECKER';
        const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
        const { integration, checkClick, captureMagnet } = this.config;
        if (!integration || !checkClick) this.#altClicks.clear();
        const needed = (integration && checkClick) || captureMagnet;
        if (needed && !scripts.length) {
            await chrome.scripting.registerContentScripts([{
                id, matches: ['<all_urls>'], js: ['js/content/clickChecker.js'],
                runAt: 'document_end', allFrames: true
            }]);
        } else if (!needed && scripts.length) {
            await chrome.scripting.unregisterContentScripts({ ids: [id] });
        }
    }
}
