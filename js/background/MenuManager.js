import Utils from '../utils.js';
import { isMissingMenu, replaceMenus, updateMenu } from '../browser/contextMenus.js';
import { exportAllLinks } from '../content/exportAll.js';

const message = key => chrome.i18n.getMessage(key);

export class MenuManager {
    #task = Promise.resolve();
    #hostname;

    constructor(settings, tabs, downloads, ui) {
        this.settings = settings;
        this.config = settings.values;
        this.tabs = tabs;
        this.downloads = downloads;
        this.ui = ui;
    }

    #enqueue(operation) {
        this.#task = this.#task.then(operation, operation);
        return this.#task;
    }

    sync() {
        return this.#enqueue(() => this.#rebuild());
    }

    async #update(updates) {
        const results = await Promise.allSettled(updates);
        const failures = results.filter(result => result.status === 'rejected');
        for (const { reason } of failures) {
            if (!isMissingMenu(reason)) throw reason;
        }
        if (failures.length) await this.#rebuild();
    }

    updateChecks() {
        return this.#enqueue(() => this.#update([
            updateMenu('MENU_CAPTURE_DOWNLOAD', { checked: this.config.integration }),
            updateMenu('MENU_MONITOR_ARIA2', { checked: this.config.monitorAria2 })
        ]));
    }

    async #rebuild() {
        const config = this.config;
        const items = [];
        const action = (id, title, props = {}) => items.push({ id, title, contexts: ['action'], ...props });
        action('MENU_CAPTURE_DOWNLOAD', '📥 ' + message('downloadCaptureStr'), { type: 'checkbox', checked: config.integration });
        action('MENU_MONITOR_ARIA2', '🩺 ' + message('monitorAria2Str'), { type: 'checkbox', checked: config.monitorAria2 });
        if (!Utils.isFirefox) items.push({ id: 'MENU_SEPARATOR', type: 'separator', contexts: ['action'] });
        const primary = Utils.compactRpcList(config.rpcList)[0];
        if (Utils.getPlatform() === 'Windows' && Utils.isLocalhost(primary.url)) {
            action('MENU_START_ARIA2', '⚡️ ' + message('startAria2Str'));
        } else {
            action('MENU_OPEN_WEB_UI', '🪟 ' + message('openWebUIStr'));
        }
        if (Utils.isFirefox) action('MENU_OPTIONS', '⚙️ Aria2 Explorer ' + message('settingsTitle'));
        action('MENU_WEBSITE_FILTER', '🔛 ' + message('websiteFilterStr'));
        this.#hostname = this.tabs.hostname;
        for (const [id, title] of this.#siteTitles()) {
            action(id, title, { parentId: 'MENU_WEBSITE_FILTER' });
        }
        const defaults = config.rpcList.map((rpc, i) => ({ ...rpc, i }))
            .filter(rpc => !rpc.pattern || rpc.pattern === '*');
        if (defaults.length) {
            action('MENU_RPC_LIST', '🔘 ' + message('selectDefaultRpcStr'));
            for (const rpc of defaults) {
                action('MENU_RPC_LIST-' + rpc.i, rpc.name, {
                    parentId: 'MENU_RPC_LIST', type: 'radio', checked: config.rpcList[rpc.i] === primary
                });
            }
        }
        if (config.exportAll) {
            items.push({ id: 'MENU_EXPORT_ALL', title: message('exportAllDes'), contexts: ['page'] });
        }
        if (config.contextMenus) {
            const title = message('contextmenuTitle');
            const contexts = ['link', 'selection'];
            if (config.askBeforeExport) {
                items.push({ id: 'MENU_EXPORT_TO', title: title + 'Aria2 Explorer', contexts });
            } else {
                for (const [i, rpc] of config.rpcList.entries()) {
                    const label = config.rpcList.length === 1 ? title + rpc.name + '  📥' : '📥 ' + title + rpc.name;
                    items.push({ id: 'MENU_EXPORT_TO-' + i, title: label, contexts });
                }
            }
        }
        await replaceMenus(items);
    }

    #siteTitles() {
        const allowed = this.config.allowedSites.includes(this.#hostname);
        const blocked = this.config.blockedSites.includes(this.#hostname);
        return [
            ['MENU_UPDATE_ALLOW_SITE', '✅ ' + message(allowed ? 'removeFromWhiteListStr' : 'addToWhiteListStr')],
            ['MENU_UPDATE_BLOCK_SITE', '🚫 ' + message(blocked ? 'removeFromBlackListStr' : 'addToBlackListStr')]
        ];
    }

    updateSites(force = false) {
        return this.#enqueue(() => {
            if (!force && this.#hostname === this.tabs.hostname) return;
            this.#hostname = this.tabs.hostname;
            return this.#update(this.#siteTitles().map(([id, title]) => updateMenu(id, { title })));
        });
    }

    #toggleSite(key, tab) {
        if (!tab?.active || !tab.url || tab.url.startsWith('chrome')) return;
        const sites = new Set(this.config[key]);
        const { hostname } = new URL(tab.url);
        if (!sites.delete(hostname)) sites.add(hostname);
        return this.settings.set({ [key]: [...sites] });
    }

    onClick(info, tab) {
        const id = info.menuItemId;
        switch (id) {
            case 'MENU_OPTIONS':
                return chrome.runtime.openOptionsPage();
            case 'MENU_OPEN_WEB_UI':
                return this.ui.launchUI(tab);
            case 'MENU_START_ARIA2':
                return chrome.tabs.create({ url: chrome.runtime.getURL('aria2.html') });
            case 'MENU_CAPTURE_DOWNLOAD':
                return this.settings.set({ integration: info.checked });
            case 'MENU_MONITOR_ARIA2':
                return this.settings.set({ monitorAria2: info.checked });
            case 'MENU_UPDATE_BLOCK_SITE':
                return this.#toggleSite('blockedSites', tab);
            case 'MENU_UPDATE_ALLOW_SITE':
                return this.#toggleSite('allowedSites', tab);
            case 'MENU_EXPORT_ALL':
                if (tab.url.startsWith('chrome')) return;
                return chrome.scripting.executeScript({
                    target: { tabId: tab.id, allFrames: !info.frameId, frameIds: info.frameId ? [info.frameId] : undefined },
                    func: exportAllLinks,
                    args: [this.config.allowedExts, this.config.blockedExts]
                });
        }

        const index = Number(id.split('-')[1]);
        if (id.startsWith('MENU_RPC_LIST-')) {
            const rpcList = structuredClone(this.config.rpcList);
            for (const rpc of rpcList) if (rpc.pattern === '*') rpc.pattern = '';
            rpcList[index].pattern = '*';
            return this.settings.set({ rpcList });
        }
        if (id.startsWith('MENU_EXPORT_TO')) {
            const item = {
                url: info.linkUrl || info.selectionText, referrer: info.frameUrl || info.pageUrl, filename: '',
                tabId: tab.id, windowId: tab.windowId, incognito: tab.incognito, cookieStoreId: tab.cookieStoreId, topLevelUrl: tab.url
            };
            item.multiTask = item.url.includes('\n');
            if (this.config.askBeforeExport) {
                return this.ui.launchUI(item, this.downloads.getRpcServer(item.url));
            }
            const server = this.config.rpcList[index];
            if (item.multiTask) return this.ui.launchUI(item, server);
            item.dir = server.location;
            return this.downloads.send2Aria(item, server);
        }
    }
}
