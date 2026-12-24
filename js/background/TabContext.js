export class TabContext {
    url = 'about:blank';
    windowId;
    #revision = 0;

    get hostname() {
        return new URL(this.url).hostname;
    }

    async refresh(windowId) {
        const revision = ++this.#revision;
        const filter = windowId == null ? { lastFocusedWindow: true } : { windowId };
        const [tab] = await chrome.tabs.query({ ...filter, active: true });
        if (tab && this.#revision === revision) this.update(tab);
    }

    async activate(tabId) {
        const revision = ++this.#revision;
        const tab = await chrome.tabs.get(tabId);
        if (this.#revision === revision) this.update(tab);
    }

    update(tab) {
        this.#revision++;
        this.tabId = tab.id;
        this.incognito = tab.incognito;
        this.cookieStoreId = tab.cookieStoreId;
        this.url = tab.url || 'about:blank';
        this.windowId = tab.windowId;
    }
}
