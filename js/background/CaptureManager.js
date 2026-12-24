import Utils from '../utils.js';
import DownloadCapture from '../browser/downloads.js';
import { IconManager } from '../IconUtils/IconManager.js';
import { reportError } from '../logger.js';

export class CaptureManager {
    altKeyPressed = false;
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

    shouldCapture(item) {
        const config = this.config;
        if (item.byExtensionId === chrome.runtime.id) return false;
        if (item.byExtensionId && !config.allowedSites.includes(item.byExtensionId) &&
            (config.blockedSites.includes('*') || config.blockedSites.includes(item.byExtensionId))) return false;

        if (this.altKeyPressed) {
            this.altKeyPressed = false;
            return false;
        }
        if (item.error || item.state !== 'in_progress' || !/^(https?|s?ftp):/i.test(item.url)) return false;

        const hosts = [this.tabs.url, item.referrer || item.url].map(url => new URL(url).hostname);
        const matchesSite = rule => hosts.some(host => Utils.matchRule(host, rule));
        if (config.allowedSites.some(matchesSite)) return true;
        if (config.blockedSites.some(matchesSite)) return false;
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

        await chrome.downloads.cancel(item.id);
        if (item.referrer === 'about:blank') item.referrer = '';
        const server = this.downloads.getRpcServer(item.url + item.filename);
        let successful = await this.downloads.download(item, server);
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
