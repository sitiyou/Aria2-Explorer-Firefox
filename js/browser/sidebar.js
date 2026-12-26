import Utils from '../utils.js';

export const indexPage = 'ui/manager/index.html';

export async function openSidebar(tabId, windowId) {
    try {
        if (Utils.isFirefox) await chrome.sidebarAction.open();
        else await chrome.sidePanel.open(tabId != null ? { tabId } : { windowId });
        return true;
    } catch (error) {
        if (/user (activation|gesture|input|action)/i.test(error.message)) return false;
        throw error;
    }
}

export function setSidebar(url, tabId, windowId) {
    if (Utils.isFirefox) {
        const scope = tabId != null ? { tabId } : { windowId };
        return chrome.sidebarAction.setPanel({ ...scope, panel: url });
    }
    return chrome.sidePanel.setOptions(tabId != null ? { tabId, path: url } : { path: url });
}

export async function resetSidebar(tabId) {
    if (Utils.isFirefox) {
        const panel = await chrome.sidebarAction.getPanel({ tabId });
        if (!panel.endsWith(indexPage)) await chrome.sidebarAction.setPanel({ tabId, panel: null });
    } else {
        const { path } = await chrome.sidePanel.getOptions({ tabId });
        if (!path.endsWith(indexPage)) await chrome.sidePanel.setOptions({ tabId, path: indexPage });
    }
}

export function syncSidebar(enabled) {
    if (!Utils.isFirefox) return chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: enabled });
}
