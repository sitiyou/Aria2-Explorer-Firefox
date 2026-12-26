import { readCommand } from './commands';
import { ConfigService } from '../../js/services/ConfigService.js';
import { takeConfirmation, takeDraft } from '../../js/services/ConfirmationService.js';
import { recordDirectory, rpcProfiles, saveServerOptions, syncRpcToAriaNg } from '../../js/services/RpcSyncService.js';
import { profileFor } from '../../js/services/ServerOptions.js';
import Utils from '../../js/utils.js';
import { endpoint, finished, Rpc, taskName, type Confirmation, type Task, type Peer, type Server, type Stat, type Profile } from './rpc';
import { blockSize, counts, liveWindow, readTasks, type List, type ListCache } from './task-list';
import { labels, t } from './text';

export type Page = keyof typeof labels;
export type { List };
export const lists: List[] = ['all', 'downloading', 'waiting', 'stopped'];

export interface TaskDraft {
    mode: 'url' | 'file';
    file?: { name: string; data: string; selection?: string[] };
    links: string;
    dir: string;
    out: string;
    referer: string;
    headers: string;
    split: number | string;
    limit: string;
    checksum: string;
    advanced: boolean;
    edits: Record<string, string>;
}

export function failure(error: unknown) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'Cannot reuse headers across origins') return t('Cannot reuse headers across origins', '来源不同，无法安全复用请求头。');
    if (message === 'WebSocket does not support custom headers') return t('Use HTTP or HTTPS for custom RPC headers.', '自定义 RPC 请求头需要使用 HTTP 或 HTTPS。');
    if (/unauthorized/i.test(message)) return t('Check the RPC secret.', '请检查 RPC 密钥。');
    if (/fetch|network|websocket|timeout|aborted/i.test(message)) return t('Check the RPC address and whether aria2 is running.', '请检查 RPC 地址，确认 aria2 已启动。');
    return t('The request failed. Check the server and parameters.', '请求失败，请检查服务器和参数。');
}

export class Manager {
    config = new ConfigService();
    servers = $state.raw<Server[]>([]);
    server = $state.raw<Server>();
    rpc = $state.raw<Rpc>();
    page = $state<Page>('all');
    previous = $state<List>('all');
    gid = $state('');
    confirmation = $state.raw<Confirmation>();
    draft?: TaskDraft;
    command?: { url: string; options: Record<string, string> };
    tasks = $state.raw<Task[]>([]);
    stat = $state.raw<Stat>();
    samples = $state.raw<number[][]>([]);
    detail = $state.raw<Task>();
    peers = $state.raw<Peer[]>([]);
    peerError = $state('');
    showPeers = false;
    detailError = $state('');
    private search = $state('');
    private expanded = $state(false);
    private cache: ListCache = new Map();
    private range = { start: 0, end: blockSize };
    private rangeTimer?: number;
    private nextPoll = 0;
    private reading?: AbortController;
    private events = false;
    private changed = false;
    private live?: { start: number; end: number };
    private firstVisible = 0;
    private endVisible = 0;
    offset = $state(0);
    scanning = $state(false);
    complete = $derived(!!this.search.trim() || this.expanded);
    busy = $state(false);
    loading = $state(true);
    offline = $state('');
    error = $state('');
    stale = $state(false);
    notice = $state('');
    counts = $derived(counts(this.stat));
    filtered = $derived.by(() => {
        const query = this.search.trim().toLowerCase();
        return query ? this.tasks.filter(task => taskName(task).toLowerCase().includes(query) ||
            task.gid.toLowerCase() === query) : this.tasks;
    });
    total = $derived.by(() => this.preview || !!this.search.trim() ? this.filtered.length : this.counts[this.previous]);
    finishedFrom = $derived.by(() => {
        if (this.previous !== 'all') return this.previous === 'stopped' ? 0 : this.total;
        if (!this.search.trim() && !this.preview) return this.counts.downloading + this.counts.waiting;
        const first = this.filtered.findIndex(finished);
        return first < 0 ? this.total : first;
    });
    private timer?: number;
    private toast?: number;
    private version = 0;
    private savingOptions?: string;
    sortOrders = $state.raw<Record<string, string>>({});
    titleFormat = $state('');
    private checkSession = false;
    private unsubscribe?: () => void;
    private disposed = false;

    constructor(readonly preview: boolean) {}

    get query() { return this.search; }
    set query(value: string) {
        const wasComplete = this.complete;
        this.search = value;
        if (wasComplete !== this.complete) this.resetRange(false);
    }

    setExpanded(value: boolean) {
        const wasComplete = this.complete;
        this.expanded = value;
        if (wasComplete !== this.complete) this.resetRange(true);
    }

    private cancelRange() {
        clearTimeout(this.rangeTimer);
        this.rangeTimer = undefined;
    }

    private windowFor(first: number, end: number) {
        return {
            start: Math.max(0, Math.floor((first - 16) / blockSize) * blockSize),
            end: Math.ceil((end + 16) / blockSize) * blockSize
        };
    }

    private resetRange(preservePosition: boolean) {
        this.cancelRange();
        this.range = preservePosition ? this.windowFor(this.firstVisible, this.endVisible) : { start: 0, end: blockSize };
        this.scanning = this.complete && (this.offset !== 0 || this.tasks.length !== this.counts[this.previous]);
        void this.refresh(this.complete && this.live ? 'poll' : 'view');
    }

    private listRequest() {
        return { page: this.previous, ...this.range, complete: this.complete, preview: this.preview,
            first: this.firstVisible, last: this.endVisible };
    }

    private needsCounters() {
        const active = this.counts.downloading;
        if (!liveWindow(this.listRequest(), active)) return false;
        return !this.live || this.firstVisible < this.live.start || Math.min(this.endVisible, active) > this.live.end;
    }

    viewRange(first: number, end: number) {
        this.firstVisible = first;
        this.endVisible = end;
        if (this.complete || !this.stat || !this.rpc || this.disposed || end <= first) return;
        const range = this.windowFor(first, end);
        const moved = !this.preview && (range.start !== this.range.start || range.end !== this.range.end);
        if (moved) this.range = range;
        if (!moved && !this.needsCounters()) return;
        this.rangeTimer ??= window.setTimeout(() => {
            this.rangeTimer = undefined;
            void this.refresh('view');
        }, 50);
    }

    private invalidate() {
        clearTimeout(this.timer);
        this.reading?.abort();
        this.reading = undefined;
        this.changed = false;
        return ++this.version;
    }

    private taskChanged() {
        if (this.disposed || document.hidden || this.changed || (!this.gid && !lists.includes(this.page as List))) return;
        this.changed = true;
        if (this.reading) return;
        clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.refresh(), 100);
    }

    async start() {
        try {
            await this.config.ready;
            if (this.disposed) return;
            this.sortOrders = this.config.values.managerSort;
            this.titleFormat = this.config.values.managerTitle;
            this.theme();
            this.colorScheme.addEventListener('change', this.theme);
            const params = new URLSearchParams(location.search);
            const draft = params.get('draft');
            const token = params.get('confirm');
            if (!draft && !token && !this.preview && /^#!\/(?:new[/?]|settings\/rpc\/set)/.test(location.hash)) {
                const hash = location.hash;
                history.replaceState(null, '', location.pathname + location.search);
                try {
                    const command = readCommand(hash);
                    if (command?.type === 'rpc') {
                        sessionStorage.setItem('rpcImport', JSON.stringify(command));
                        location.replace(chrome.runtime.getURL('options.html?rpc-import'));
                        return;
                    }
                    if (!command) throw new Error('Invalid command');
                    this.command = command;
                    history.replaceState(null, '', location.pathname + location.search + '#!/new');
                } catch {
                    this.loading = false;
                    this.error = t('Invalid or unsupported command link.', '命令链接无效或包含不支持的参数。');
                    return;
                }
            }
            if (draft) {
                const rpc = params.get('rpc');
                if (!rpc || token || this.preview || location.hash !== '#!/new') throw new Error('Invalid draft');
                this.draft = await takeDraft(draft, rpc) as TaskDraft;
                params.delete('draft');
                history.replaceState(null, '', location.pathname + '?' + params + location.hash);
            }
            if (token) {
                this.confirmation = await takeConfirmation(token) as Confirmation;
                history.replaceState(null, '', location.pathname + '#!/new');
            }
            this.unsubscribe = this.config.subscribe((changes: Record<string, unknown>) => {
                if (changes.managerSort) this.sortOrders = this.config.values.managerSort;
                if (changes.managerTitle) this.titleFormat = this.config.values.managerTitle;
                if (changes.colorModeId) this.theme();
                if (changes.rpcList || changes.ariaNgOptions) {
                    if (this.rpc && (!changes.rpcList || !lists.includes(this.page as List))) {
                        const incoming = profileFor(rpcProfiles(this.config), endpoint(this.rpc.server));
                        const current = this.rpc.profile;
                        if (this.savingOptions && incoming?.rpcOptionsRevision === this.savingOptions) return;
                        if (incoming?.rpcOptionsRevision === current.rpcOptionsRevision &&
                            incoming?.rpcRequestHeaders === current.rpcRequestHeaders &&
                            JSON.stringify(incoming?.rpcOptions) === JSON.stringify(current.rpcOptions) &&
                            incoming?.saveRpcOptions === current.saveRpcOptions) {
                            const servers: Server[] = Utils.compactRpcList(this.config.values.rpcList);
                            const selected = servers.find(item => item.url === this.server?.url);
                            if (selected && selected.location === this.server?.location &&
                                Boolean(selected.ignoreInsecure) === Boolean(this.server?.ignoreInsecure)) {
                                this.servers = servers;
                                this.server = selected;
                                return;
                            }
                        }
                    }
                    if (!lists.includes(this.page as List) || this.busy) this.stale = true;
                    else this.connect(null, changes.rpcList ? undefined : this.server).catch(() => this.unavailable());
                }
            });
            this.route();
            await this.connect(params.get('rpc'));
            window.addEventListener('hashchange', this.route);
            document.addEventListener('visibilitychange', this.visibility);
        } catch {
            this.unavailable();
        }
    }

    private colorScheme = matchMedia('(prefers-color-scheme: dark)');
    private theme = () => {
        document.documentElement.dataset.theme = ['light', 'dark', this.colorScheme.matches ? 'dark' : 'light'][this.config.values.colorModeId];
    }

    private resetServer() {
        this.cancelRange();
        this.range = { start: 0, end: blockSize };
        this.firstVisible = this.endVisible = 0;
        this.live = undefined;
        this.cache.clear();
        this.offset = 0;
        this.expanded = false;
        this.scanning = false;
        this.tasks = [];
        this.samples = [];
    }

    private unavailable() {
        this.invalidate();
        this.rpc?.close();
        this.server = this.rpc = this.stat = this.detail = undefined;
        this.servers = [];
        this.resetServer();
        this.offline = '';
        this.loading = false;
        this.error = t('This task or its server is no longer available. Check your RPC settings.', '任务或服务器已不可用，请检查 RPC 设置。');
    }

    private async connect(key?: string | null, selection?: Server) {
        this.cancelRange();
        const generation = this.invalidate();
        const list = this.config.values.rpcList;
        const profiles = rpcProfiles(this.config);
        syncRpcToAriaNg(list, profiles);
        const servers: Server[] = Utils.compactRpcList(list);
        const requested = this.confirmation?.rpc ?? (selection && endpoint(selection));
        const matches = requested ? servers.filter(server => endpoint(server) === requested) : key ? [] : [servers[0]];
        if (key && !requested) {
            for (const server of servers) if (await Utils.rpcKey(endpoint(server)) === key) matches.push(server);
        }
        if (generation !== this.version || this.disposed) return;
        if (matches.length !== 1 || !matches[0]) throw new Error('Ambiguous server');
        const server = matches[0];
        const profile: Profile = profileFor(profiles, endpoint(server));
        this.rpc?.close();
        this.servers = servers;
        this.server = server;
        const rpc = this.rpc = new Rpc(server, profile);
        this.events = rpc.watch(() => {
            if (rpc === this.rpc) this.taskChanged();
        });
        this.resetServer();
        this.detail = this.stat = undefined;
        this.stale = false;
        this.error = this.offline = '';
        this.loading = true;
        this.checkSession = false;
        if (profile.saveRpcOptions && Object.keys(profile.rpcOptions ?? {}).length) {
            this.busy = true;
            try { await rpc.restore(); }
            catch (err) {
                if (this.rpc === rpc) this.error = t('Could not restore server settings.', '无法恢复服务器设置。') + ' ' + failure(err);
            } finally { this.busy = false; }
            if (this.rpc !== rpc || this.disposed) return;
        }
        void this.refresh();
    }

    async storeOptions(rpc: Rpc, values: Record<string, string>, auto: boolean, clear = false) {
        if (this.rpc !== rpc || this.stale) throw new Error('Server settings changed');
        try {
            rpc.profile = await saveServerOptions(this.config, endpoint(rpc.server), rpc.profile.rpcOptionsRevision, values, auto,
                (id: string) => this.savingOptions = id, clear);
        } finally {
            this.savingOptions = undefined;
        }
    }

    async recordDirectory(rpc: Rpc, dir: string) {
        try {
            if ((await chrome.windows.getCurrent()).incognito) return;
            const paths = await recordDirectory(this.config, endpoint(rpc.server), dir);
            rpc.profile.settingHistory = { ...rpc.profile.settingHistory, dir: paths };
        } catch {
            this.error = t('Could not save folder history.', '无法保存目录历史。');
        }
    }

    async setOrder(page: List, sort: string, descending: boolean) {
        const order = sort + (descending ? ':desc' : ':asc');
        try {
            await navigator.locks.request('aria2-sort', async () => {
                const { managerSort } = await chrome.storage.local.get({ managerSort: {} });
                await this.config.set({ managerSort: { ...managerSort as Record<string, string>, [page]: order } });
            });
        } catch (error) { this.error = failure(error); }
    }

    async reconnect() {
        if (!this.rpc || this.busy) return;
        this.invalidate();
        this.rpc.close();
        this.checkSession = true;
        this.loading = true;
        await this.refresh();
    }

    afterTask(action: 'new' | 'retry', gid?: string, later = false) {
        const destination = action === 'new' ? this.config.values.managerAfterNew : this.config.values.managerAfterRetry;
        if (destination === 'detail' && gid) {
            const route = 'task/detail/' + gid;
            if (!this.preview) return this.go(route);
            if (action === 'new') this.go(later ? 'waiting' : 'all');
            return this.openManager(route);
        }
        if (destination !== 'default' && destination !== 'detail') return this.go(destination);
        if (action === 'new') this.go(later ? 'waiting' : 'all');
        else if (gid && this.page === 'detail') this.go('task/detail/' + gid);
    }

    async select(server: Server) {
        if (this.busy || this.disposed) return;
        this.search = '';
        try { await this.connect(null, server); }
        catch { this.unavailable(); }
    }

    private route = () => {
        const oldPage = this.page;
        if (/^#!\/(?:new[/?]|settings\/rpc\/set)/.test(location.hash)) {
            location.reload();
            return;
        }
        const route = location.hash.slice(3) || this.config.values.managerStartPage;
        const detail = route.match(/^task\/detail\/([a-f0-9]{1,16})$/i);
        this.showPeers = false;
        this.peers = [];
        this.peerError = '';
        this.gid = detail?.[1] ?? '';
        this.detail = undefined;
        this.detailError = '';
        if (route !== 'new') {
            this.draft = undefined;
            this.command = undefined;
        }
        this.page = detail ? 'detail' : Object.hasOwn(labels, route) && route !== 'detail' ? route as Page : 'all';
        if (lists.includes(this.page as List)) {
            this.previous = this.page as List;
            this.confirmation = undefined;
            if (this.stale) {
                this.connect().catch(() => this.unavailable());
                return;
            }
        }
        if (this.rpc && (this.page !== oldPage || this.page === 'detail')) {
            this.cancelRange();
            this.range = { start: 0, end: blockSize };
            this.live = undefined;
            this.offset = this.firstVisible = this.endVisible = 0;
            this.tasks = [];
            this.loading = true;
            if (!lists.includes(this.page as List)) this.expanded = false;
            void this.refresh();
        }
    };

    go(route: string) {
        if (this.preview && route !== 'new' && !lists.includes(route as List)) return this.expand(route);
        location.hash = '!/' + route;
    }

    async expand(route: string = this.page, snapshot?: () => Promise<TaskDraft>) {
        if (this.busy) return;
        this.busy = true;
        try {
            await this.openManager(route, snapshot);
        } finally {
            this.busy = false;
        }
    }

    private async openManager(route: string, snapshot?: () => Promise<TaskDraft>) {
        try {
            if (!this.server) throw new Error('No server');
            const rpc = await Utils.rpcKey(endpoint(this.server));
            const draft = await snapshot?.();
            const { incognito } = await chrome.windows.getCurrent();
            const result = await chrome.runtime.sendMessage({ type: 'EXPAND_MANAGER', data: { rpc, route, incognito, draft } });
            if (!result?.success) throw new Error('Window unavailable');
            window.close();
        } catch {
            this.error = t('Could not open the manager.', '无法打开管理窗口。');
        }
    }

    private visibility = () => {
        if (!document.hidden) {
            this.checkSession = true;
            void this.refresh();
        } else {
            this.cancelRange();
            if (this.rpc) this.invalidate();
        }
    };

    async refresh(reason: 'poll' | 'view' = 'poll') {
        if (!this.rpc || this.disposed) return;
        const forced = this.changed;
        const current = this.invalidate();
        const controller = this.reading = new AbortController();
        const rpc = this.rpc.reader(controller.signal);
        const gid = this.gid;
        let retry = false;
        try {
            const valid = () => current === this.version;
            if ((this.checkSession || this.offline) && this.rpc.profile.saveRpcOptions) {
                try { await this.rpc.restore(); }
                catch (err) {
                    if (valid()) this.error = t('Could not restore server settings.', '无法恢复服务器设置。') + ' ' + failure(err);
                }
                if (!valid()) return;
            }
            this.checkSession = false;
            const request = this.listRequest();
            const reuse = reason === 'view' && !forced && !this.needsCounters() && !!this.stat && Date.now() < this.nextPoll;
            let stat: Stat;
            if (lists.includes(this.page as List)) {
                const previous = this.cache.size || reuse ? this.stat : undefined;
                let result = await readTasks(rpc, previous, request, this.cache, valid, reuse);
                if (!result || !valid()) return;
                if (!result.consistent) {
                    result = await readTasks(rpc, undefined, request, new Map(), valid);
                    if (!result || !valid()) return;
                    if (!result.consistent) {
                        this.notify(t('The list changed. Refreshing…', '列表有变化，正在刷新…'));
                        this.nextPoll = Date.now() + 1000;
                        retry = true;
                        return;
                    }
                }
                stat = result.stat;
                if (!reuse) this.live = liveWindow(request, Number(stat.numActive));
                this.cache = result.cache;
                this.offset = result.start;
                this.tasks = result.tasks;
            } else {
                stat = await rpc.call<Stat>('getGlobalStat');
                if (!valid()) return;
            }
            this.stat = stat;
            if (!reuse) {
                const interval = Number(this.config.values.managerRefreshInterval);
                this.nextPoll = Date.now() + (this.events && !Number(stat.numActive) ? Math.max(interval, 5000) : interval);
                this.samples = [...this.samples.slice(-59), [+stat.downloadSpeed, +stat.uploadSpeed]];
            }
            this.offline = '';
            if (gid && gid === this.gid) {
                try {
                    const task = await rpc.call<Task>('tellStatus', gid);
                    if (current === this.version && this.gid === gid) {
                        this.detail = task;
                        this.detailError = '';
                        if (this.showPeers && task.bittorrent && task.status === 'active') {
                            try {
                                const peers = await rpc.call<Peer[]>('getPeers', gid);
                                if (current === this.version && this.showPeers && this.gid === gid) {
                                    this.peers = peers;
                                    this.peerError = '';
                                }
                            } catch (err) {
                                if (current === this.version && this.showPeers && this.gid === gid) {
                                    this.peers = [];
                                    this.peerError = failure(err);
                                }
                            }
                        } else {
                            this.peers = [];
                            this.peerError = '';
                        }
                    }
                } catch {
                    if (current === this.version) this.detailError = t('Task unavailable', '任务已不可用');
                }
            }
        } catch (err) {
            if (current !== this.version) return;
            controller.abort();
            this.offline = failure(err);
            this.stat = undefined;
            this.tasks = [];
            this.samples = [];
        } finally {
            if (current === this.version && !this.disposed) {
                this.reading = undefined;
                this.loading = false;
                this.scanning = retry;
                if (this.changed) this.nextPoll = Date.now() + 100;
                if (!document.hidden) this.timer = window.setTimeout(() => this.refresh(), this.offline ? 5000 : Math.max(0, this.nextPoll - Date.now()));
            }
        }
    }

    shortcuts(event: KeyboardEvent) {
        return this.config.values.managerShortcuts && !event.defaultPrevented && !event.altKey &&
            !event.isComposing && !event.repeat && !document.querySelector('dialog[open]') &&
            !(event.target instanceof Element && event.target.closest('input:not([type=checkbox]), textarea, select, [contenteditable], [role=combobox]'));
    }

    async copy(text: string) {
        if (!text) {
            this.error = t('No links to copy', '没有可复制的链接');
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            this.notify(t('Copied', '已复制'));
        } catch {
            this.error = t('Could not copy to clipboard.', '无法复制到剪贴板。');
        }
    }

    notify(message: string) {
        clearTimeout(this.toast);
        this.notice = message;
        this.toast = window.setTimeout(() => this.notice = '', 3000);
    }

    async run(action: (rpc: Rpc) => Promise<unknown>, success?: string) {
        if (this.busy || !this.rpc) return;
        this.busy = true;
        this.error = '';
        try {
            const rpc = this.rpc;
            await action(rpc);
            if (this.rpc !== rpc || this.disposed) return;
            if (success) this.notify(success);
            await this.refresh();
        } catch (err) {
            this.error = failure(err);
        } finally {
            this.busy = false;
        }
    }

    dispose() {
        this.disposed = true;
        this.invalidate();
        clearTimeout(this.toast);
        this.cancelRange();
        this.colorScheme.removeEventListener('change', this.theme);
        this.unsubscribe?.();
        this.rpc?.close();
        window.removeEventListener('hashchange', this.route);
        document.removeEventListener('visibilitychange', this.visibility);
    }
}
