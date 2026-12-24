import Utils from '../utils.js';
import { getDownloadHeaders } from '../browser/cookies.js';
import { indexPage, openSidebar, resetSidebar, setSidebar, syncSidebar } from '../browser/sidebar.js';
import { reportError } from '../logger.js';
import { NID_TASK_STOPPED } from './NotificationManager.js';

const popupPage = 'ui/popup.html';

export class UIManager {
    #windowId;
    #bounds;

    constructor(config, tabs) {
        this.config = config;
        this.tabs = tabs;
    }

    syncAction() {
        const style = this.config.webUIOpenStyle;
        const popup = style === 'popup' ? chrome.runtime.getURL(popupPage) : '';
        return Promise.all([chrome.action.setPopup({ popup }), syncSidebar(style === 'sidePanel')]);
    }

    resetSidebar(tabId) {
        if (this.config.webUIOpenStyle === 'sidePanel') return resetSidebar(tabId);
    }

    async launchUI(info) {
        const incognito = info?.incognito ?? chrome.extension.inIncognitoContext;
        const index = chrome.runtime.getURL(indexPage);
        const style = this.config.webUIOpenStyle;
        const tabId = info?.filename !== undefined ? info.tabId : info?.id;
        const windowId = info?.windowId ?? this.tabs.windowId;
        const opened = style === 'sidePanel' && await openSidebar(tabId, windowId);
        const url = await buildUrl(index, info);
        if (opened) return setSidebar(url, tabId, windowId);
        if (style === 'popup') {
            const popup = chrome.runtime.getURL(popupPage);
            await chrome.action.setPopup({ popup: popup + url.slice(index.length) });
            try {
                await chrome.action.openPopup();
            } catch (error) {
                reportError('Opening popup failed, opening a tab', error);
                await createUITab(url, incognito);
            } finally {
                await chrome.action.setPopup({ popup });
            }
            return;
        }
        const tabs = await chrome.tabs.query({ url: index });
        const tab = tabs.find(tab => !Utils.isFirefox || tab.incognito === incognito);
        if (tab) {
            await chrome.windows.update(tab.windowId, { focused: true });
            const props = { active: true };
            if (url !== index) props.url = url;
            return chrome.tabs.update(tab.id, props);
        }
        if (style === 'window') return this.openInWindow(url, incognito);
        return createUITab(url, incognito);
    }

    async openInWindow(url, incognito) {
        const { uiWindowBounds } = await chrome.storage.local.get('uiWindowBounds');
        const props = { url, type: 'popup', focused: true, width: 1024, height: 600 };
        if (Utils.isFirefox) props.incognito = incognito;
        const win = await chrome.windows.create(props);
        this.#windowId = win.id;
        this.#bounds = null;
        if (uiWindowBounds) {
            try {
                await chrome.windows.update(win.id, uiWindowBounds);
            } catch (error) {
                reportError('UI window bounds could not be restored', error);
            }
        }
    }

    boundsChanged({ id, left, top, width, height }) {
        if (id === this.#windowId) this.#bounds = { left, top, width, height };
    }

    windowRemoved(id) {
        if (id !== this.#windowId) return;
        this.#windowId = null;
        const uiWindowBounds = this.#bounds;
        this.#bounds = null;
        if (uiWindowBounds) return chrome.storage.local.set({ uiWindowBounds });
    }
}

async function buildUrl(index, info) {
    if (info?.filename !== undefined && info.url) {
        let url = index + '#!/new?url=' + encodeURIComponent(btoa(encodeURI(info.url)));
        const referer = info.requestReferrer ?? info.referrer;
        if (referer && referer !== 'about:blank') url += '&referer=' + encodeURIComponent(referer);
        const headers = await getDownloadHeaders(info);
        url += '&header=' + encodeURIComponent(headers.join('\n'));
        if (info.filename) url += '&filename=' + encodeURIComponent(info.filename);
        if (info.dir) url += '&dir=' + encodeURIComponent(info.dir);
        return url;
    }
    if (typeof info === 'string' && info.startsWith(NID_TASK_STOPPED)) {
        const gid = info.slice(NID_TASK_STOPPED.length);
        return index + '#!' + (gid ? '/task/detail/' + gid : '/stopped');
    }
    return index;
}

async function createUITab(url, incognito) {
    if (!Utils.isFirefox) return chrome.tabs.create({ url });
    const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
    const matchingWindows = windows.filter(window => window.incognito === incognito);
    const window = matchingWindows.find(window => window.focused) || matchingWindows[0];
    if (window) return chrome.tabs.create({ url, windowId: window.id });
    return chrome.windows.create({ url, incognito });
}
