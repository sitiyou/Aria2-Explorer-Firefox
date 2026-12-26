import { popupPage } from './UIManager.js';
import Utils from '../utils.js';
import { reportError } from '../logger.js';

export class EventHandler {
    #initialized = false;

    constructor({ settings, tabs, capture, downloads, notifications, menus, ui }) {
        Object.assign(this, { settings, tabs, capture, downloads, notifications, menus, ui });
    }

    register(ready) {
        this.ready = ready;
        const { capture, menus, ui, notifications, settings, tabs } = this;
        capture.register(ready);
        const listen = (name, event, handler) => event.addListener((...args) => {
            this.#run(() => handler(...args)).catch(error => reportError(name + ' failed', error));
        });

        listen('action.onClicked', chrome.action.onClicked, tab => ui.launchUI(tab));
        listen('contextMenus.onClicked', chrome.contextMenus.onClicked, (info, tab) => menus.onClick(info, tab));
        listen('commands.onCommand', chrome.commands.onCommand, command => this.#command(command));
        listen('runtime.onInstalled', chrome.runtime.onInstalled, details => this.#installed(details));
        listen('notifications.onClicked', chrome.notifications.onClicked, id => notifications.onClick(id, ui));
        if (chrome.notifications.onButtonClicked) {
            listen('notifications.onButtonClicked', chrome.notifications.onButtonClicked, (id, index) => notifications.onButton(id, index, settings));
        }
        if (chrome.windows.onBoundsChanged) listen('windows.onBoundsChanged', chrome.windows.onBoundsChanged, win => ui.boundsChanged(win));
        listen('windows.onRemoved', chrome.windows.onRemoved, id => ui.windowRemoved(id));
        listen('windows.onFocusChanged', chrome.windows.onFocusChanged, async id => {
            await ui.focusChanged(id);
            if (id === chrome.windows.WINDOW_ID_NONE) return;
            await tabs.refresh(id);
            await menus.updateSites();
        });
        listen('tabs.onActivated', chrome.tabs.onActivated, async ({ tabId }) => {
            await Promise.all([tabs.activate(tabId), ui.resetSidebar(tabId)]);
            await menus.updateSites();
        });
        listen('tabs.onUpdated', chrome.tabs.onUpdated, async (id, changes, tab) => {
            if (tab.active && (changes.url || changes.status === 'loading') &&
                (tabs.windowId == null || tabs.windowId === tab.windowId)) {
                tabs.update(tab);
                await menus.updateSites();
            }
            await ui.resetSidebar(id);
        });

        listen('runtime.onMessageExternal', chrome.runtime.onMessageExternal, (item, sender) => {
            if (!settings.values.allowExternalRequest || !sender?.id) return;
            if (Utils.siteDecision(settings.values, sender.id) !== 'block') return this.downloads.download(item);
        });
        chrome.runtime.onMessage.addListener((message, sender, respond) => {
            if (message?.type === 'CLICK_EVENT') {
                capture.recordClick(sender.tab?.id, message.data?.altKeyPressed);
                return false;
            }
            if (message?.type === 'EXPAND_MANAGER') {
                if (sender.url?.split('#')[0] !== chrome.runtime.getURL(popupPage)) return false;
                this.#run(() => this.ui.expand(message.data, sender.tab?.incognito ?? message.data.incognito))
                    .then(() => respond({ success: true }), error => {
                        reportError('Opening the task manager failed', error);
                        respond({ success: false });
                    });
                return true;
            }
            if (!['DOWNLOAD', 'EXPORT_ALL', 'DOWNLOAD_VIA_BROWSER', 'QUERY_WINDOW_STATE'].includes(message?.type)) {
                return false;
            }
            this.#run(() => this.#message(message, sender.tab)).then(respond, error => {
                reportError('Extension message failed', error);
                respond({ success: false, error: 'Extension request failed' });
            });
            return true;
        });
    }

    initialized() {
        this.#initialized = true;
    }

    async #run(handler) {
        if (!this.#initialized) await this.ready;
        return handler();
    }

    #command(command) {
        if (command === 'toggle-capture') {
            return this.settings.set({ integration: !this.settings.values.integration });
        }
        if (command === 'launch-aria2') return chrome.tabs.create({ url: chrome.runtime.getURL('aria2.html') });
    }

    async #installed({ reason }) {
        if (reason !== 'install' || chrome.extension.inIncognitoContext) return;
        await this.settings.set(this.settings.values);
        await chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
    }

    async #message({ type, data }, tab) {
        if (type === 'QUERY_WINDOW_STATE') return { data: await chrome.windows.get(data) };
        const item = { ...data };
        const incognito = tab?.incognito ?? chrome.extension.inIncognitoContext;
        if (type === 'DOWNLOAD_VIA_BROWSER') {
            item.type = type;
            item.incognito ??= incognito;
            item.cookieStoreId ??= tab?.cookieStoreId;
        } else {
            item.incognito = incognito;
            item.cookieStoreId = tab?.cookieStoreId;
            item.topLevelUrl = tab?.url;
            item.tabId = tab?.id;
            item.windowId = tab?.windowId;
        }
        return { success: Boolean(await this.downloads.download(item)) };
    }
}
