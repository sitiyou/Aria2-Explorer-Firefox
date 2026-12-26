import Utils from '../utils.js';
import { discardConfirmation, discardDraft, prepareConfirmation, prepareDraft } from '../services/ConfirmationService.js';
import { indexPage, openSidebar, resetSidebar, setSidebar, syncSidebar } from '../browser/sidebar.js';
import { reportError } from '../logger.js';
import { NID_TASK_STOPPED } from './NotificationManager.js';

export const popupPage = indexPage + '?preview=1';

export class UIManager {
    #windows = new Map();
    #focusRevision = 0;

    constructor(config, tabs) {
        this.config = config;
        this.tabs = tabs;
    }

    syncAction() {
        const style = this.config.webUIOpenStyle;
        const preview = style === 'popup' || (style === 'window' && this.config.previewOnClick);
        const popup = preview ? chrome.runtime.getURL(popupPage) : '';
        return Promise.all([chrome.action.setPopup({ popup }), syncSidebar(style === 'sidePanel')]);
    }

    resetSidebar(tabId) {
        if (this.config.webUIOpenStyle === 'sidePanel') return resetSidebar(tabId);
    }

    async launchUI(info, server, captureId) {
        const incognito = info?.incognito ?? chrome.extension.inIncognitoContext;
        const index = chrome.runtime.getURL(indexPage);
        if (typeof info === 'string' && info.startsWith(NID_TASK_STOPPED) && info.includes(':')) {
            const [gid, key] = info.slice(NID_TASK_STOPPED.length).split(':');
            if (!/^[a-f0-9]{1,16}$/i.test(gid) || !/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid task notification');
            return createUITab(index + '?rpc=' + key + '#!/task/detail/' + gid, incognito);
        }
        const style = this.config.webUIOpenStyle;
        const tabId = info?.filename !== undefined ? info.tabId : info?.id;
        const windowId = info?.windowId ?? this.tabs.windowId;
        const opened = style === 'sidePanel' && await openSidebar(tabId, windowId);
        const token = server && await prepareConfirmation(info, server, captureId);
        const url = token ? index + '?confirm=' + token + '#!/new' : buildUrl(index, info);
        try {
            return await this.#open(url, { index, style, incognito, opened, tabId, windowId });
        } catch (error) {
            if (token) await discardConfirmation(token);
            throw error;
        }
    }

    async #open(url, { index, style, incognito, opened, tabId, windowId }) {
        if (opened) return setSidebar(url, tabId, windowId);
        if (style === 'popup') return this.openInWindow(url, incognito);
        const tabs = await chrome.tabs.query({ url: index });
        const tab = tabs.find(tab => (!Utils.isFirefox || tab.incognito === incognito) &&
            (url === index || isIdlePage(tab.url)));
        if (tab) {
            await chrome.windows.update(tab.windowId, { focused: true });
            const props = { active: true };
            if (url !== index) props.url = url;
            return chrome.tabs.update(tab.id, props);
        }
        if (style === 'window') return this.openInWindow(url, incognito);
        return createUITab(url, incognito);
    }

    async expand({ rpc, route, draft }, incognito) {
        if (!/^[a-f0-9]{64}$/.test(rpc) || !/^(all|downloading|waiting|stopped|new|settings|task\/detail\/[a-f0-9]{1,16})$/i.test(route)) {
            throw new Error('Invalid manager request');
        }
        if (draft && route !== 'new') throw new Error('Invalid draft route');
        const token = draft && await prepareDraft(rpc, draft);
        const url = chrome.runtime.getURL(indexPage) + '?rpc=' + rpc + (token ? '&draft=' + token : '') + '#!/' + route;
        try {
            return await this.openInWindow(url, incognito);
        } catch (error) {
            if (token) await discardDraft(token);
            throw error;
        }
    }

    async restoreWindows() {
        const windows = await chrome.windows.getAll({ populate: true, windowTypes: ['popup'] });
        for (const win of windows) {
            if (isUIWindow(win)) this.#windows.set(win.id, validBounds(win));
        }
    }

    async focusChanged(id) {
        const revision = ++this.#focusRevision;
        if (!this.#windows.size || !this.config.windowBlurClose || this.config.webUIOpenStyle !== 'window') return;
        const windows = await chrome.windows.getAll({ populate: true, windowTypes: ['popup'] });
        for (const win of windows) {
            if (revision !== this.#focusRevision || !this.config.windowBlurClose) return;
            if (win.id === id || win.focused || !this.#windows.has(win.id)) continue;
            if (isUIWindow(win) && isIdlePage(win.tabs[0].url)) await chrome.windows.remove(win.id);
        }
    }

    async openInWindow(url, incognito) {
        const { uiWindowBounds } = await chrome.storage.local.get('uiWindowBounds');
        const props = { url, type: 'popup', focused: true, width: 1024, height: 600 };
        if (Utils.isFirefox) props.incognito = incognito;
        const win = await chrome.windows.create(props);
        this.#windows.set(win.id, validBounds(win));
        const bounds = validBounds(uiWindowBounds);
        if (bounds) {
            try {
                const updated = await chrome.windows.update(win.id, bounds);
                if (this.#windows.has(win.id)) this.#windows.set(win.id, validBounds(updated) || bounds);
            } catch (error) {
                reportError('UI window bounds could not be restored', error);
            }
        }
    }

    boundsChanged(win) {
        const bounds = validBounds(win);
        if (bounds && this.#windows.has(win.id)) this.#windows.set(win.id, bounds);
    }

    windowRemoved(id) {
        const uiWindowBounds = this.#windows.get(id);
        this.#windows.delete(id);
        if (uiWindowBounds) return chrome.storage.local.set({ uiWindowBounds });
    }
}

function isUIWindow(win) {
    return win.type === 'popup' && win.tabs?.length === 1 &&
        (Utils.isFirefox || win.incognito === chrome.extension.inIncognitoContext) &&
        win.tabs[0].url?.split(/[?#]/)[0] === chrome.runtime.getURL(indexPage);
}

function isIdlePage(url) {
    return url && /^(?:#!\/(?:downloading|waiting|stopped|all))?$/.test(new URL(url).hash);
}

function validBounds(win) {
    if (!win || win.state && win.state !== 'normal') return;
    const { left, top, width, height } = win;
    if (!Number.isInteger(width) || width < 320 || width > 16384 ||
        !Number.isInteger(height) || height < 240 || height > 16384) return;
    if (left == null && top == null) return { width, height };
    if (![left, top].every(value => Number.isInteger(value) && Math.abs(value) <= 32768)) return;
    return { left, top, width, height };
}

function buildUrl(index, info) {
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
