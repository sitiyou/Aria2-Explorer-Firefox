<script lang="ts">
    import { onMount, untrack } from 'svelte';
    import { RefreshCw, ArrowLeft, ArrowUpRight, Clock3, Download, History, Layers, Maximize2, Plus, Search, Settings2, SlidersHorizontal } from '@lucide/svelte';
    import { Banner, BrandMark, Button, IconButton, NavList, ServerChip, SpeedMeter, Tabs, TextInput, Toast } from './ui';
    import { Manager, lists, type List } from './manager.svelte';
    import { labels, t, bytes } from './text';
    import Tasks from './Tasks.svelte';
    import NewTask from './NewTask.svelte';
    import Details from './Details.svelte';
    import Settings from './Settings.svelte';
    import SpeedLimits from './SpeedLimits.svelte';
    import Empty from './Empty.svelte';

    let { preview }: { preview: boolean } = $props();
    const app = untrack(() => new Manager(preview));
    const icons = { all: Layers, downloading: Download, waiting: Clock3, stopped: History };
    let editor = $state<ReturnType<typeof NewTask>>();
    const serverSettings = $derived(app.page === 'settings' && !!app.rpc);
    const quick = $derived(preview && app.page === 'new');
    const listing = $derived(lists.includes(app.page as List));
    const filters = $derived(lists.map(id => ({
        id, label: labels[id], shortLabel: id === 'all' ? t('All', '全部') : labels[id], icon: icons[id], count: app.counts[id]
    })));
    const settings = t('Extension settings', '扩展设置');
    const search = t('Search downloads', '搜索任务');
    const openSettings = () => chrome.runtime.openOptionsPage();
    const down = $derived(rate(app.stat?.downloadSpeed));
    const up = $derived(rate(app.stat?.uploadSpeed));

    const pageTitle = $derived((app.titleFormat.trim() || '${title}').replace(/\$\{(title|server|downspeed|upspeed)\}/g,
        (_, key: string) => {
            if (key === 'title') return 'Aria2 Explorer';
            if (key === 'server') return app.server?.name ?? '';
            const rate = key === 'downspeed' ? down : up;
            return rate.value + ' ' + rate.unit;
        }));

    function rate(speed?: string) {
        const [value, unit] = speed ? bytes(speed).split(' ') : ['—', 'B'];
        return { value, unit: unit + '/s' };
    }
    function shortcut(event: KeyboardEvent) {
        if (!listing || !app.shortcuts(event)) return;
        const command = event.ctrlKey || event.metaKey;
        if (!preview && ((command && event.key.toLowerCase() === 'f') || (!command && event.key === '/'))) {
            event.preventDefault();
            document.querySelector<HTMLInputElement>('header input[type=search]')?.focus();
        } else if (!command && event.key === 'n' && app.rpc) {
            event.preventDefault();
            app.go('new');
        }
    }

    onMount(() => {
        void app.start();
        return () => app.dispose();
    });
</script>

<svelte:head><title>{pageTitle}</title></svelte:head>
<svelte:window onkeydown={shortcut}/>

{#snippet server(compact: boolean)}
    <ServerChip name={app.server?.name ?? 'aria2'} {compact}
        status={app.loading ? 'loading' : app.offline || !app.rpc ? 'offline' : 'connected'}
        statusLabel={app.loading ? t('Connecting', '连接中') : app.offline || !app.rpc ? t('Offline', '离线') : t('Connected', '已连接')}
        servers={app.confirmation || app.page === 'detail' ? [] : app.servers}
        selectedIndex={app.servers.indexOf(app.server!)} selectAriaLabel={t('RPC server', 'RPC 服务器')}
        disabled={app.busy || app.stale} onselect={index => app.select(app.servers[index])}/>
{/snippet}

{#snippet prefs()}
    <IconButton label={settings} onclick={openSettings}><Settings2 size={17}/></IconButton>
{/snippet}

{#snippet settingsIdentity()}
    <IconButton onclick={() => app.go(app.previous)} label={t('Back', '返回')}><ArrowLeft size={18}/></IconButton>
    <h1>{labels.settings}</h1>
    <div class="slim">{@render server(true)}</div>
{/snippet}

{#snippet add()}
    <Button variant="primary" class="add" onclick={() => app.go('new')} disabled={!app.rpc} aria-label={labels.new} title={labels.new}>
        <Plus size={17}/><span class="add-label">{preview ? t('New', '新建') : labels.new}</span>
    </Button>
{/snippet}

<div class={['shell ae-root ae-ground', {compact: preview}]}>
    {#if !preview}
        <aside class="ae-rail ae-rail--dock">
            <BrandMark/>
            {@render server(false)}
            <NavList items={filters} value={listing ? app.previous : undefined} heading={t('Library', '任务管理')} onselect={id => app.go(id)}/>
            <div class="side-foot">
                <NavList items={[
                    { id: 'settings', label: labels.settings, icon: SlidersHorizontal },
                    { id: 'preferences', label: settings, icon: Settings2, trailingIcon: ArrowUpRight }
                ]} value={app.page === 'settings' ? 'settings' : undefined} ariaLabel={settings}
                    onselect={id => id === 'settings' ? app.go(id) : openSettings()}/>
            </div>
        </aside>
    {/if}
    <div class={['workspace', { 'settings-page': serverSettings }]}>
        {#if quick}
            <header class="quick-head">
                <IconButton label={t('Back', '返回')} disabled={app.busy} onclick={() => app.go(app.previous)}><ArrowLeft size={18}/></IconButton>
                <h1>{labels.new}</h1>
                <Button variant="link" id="expand" disabled={!editor || app.busy || app.stale} onclick={() => editor?.expand()}>
                    {t('Open manager', '展开大窗口')}<Maximize2 size={14}/>
                </Button>
            </header>
        {:else if preview}
            <header><BrandMark size="sm"/><div class="actions"><SpeedLimits {app}/>{@render prefs()}{@render add()}</div></header>
        {:else if !serverSettings}
            <header>
                {#if !listing}
                    <IconButton onclick={() => app.go(app.previous)} label={t('Back', '返回')}><ArrowLeft size={19}/></IconButton>
                {/if}
                <h1>{labels[app.page]}</h1>
                {#if listing}
                    <TextInput type="search" class="search" clearable clearLabel={t('Clear search', '清除搜索')} placeholder={search} aria-label={search} bind:value={app.query}>
                        {#snippet leading()}<Search size={16}/>{/snippet}
                    </TextInput>
                    <SpeedLimits {app}/>
                    {@render add()}
                {/if}
                <div class="slim">{@render prefs()}</div>
            </header>
            <div class="slim mobile-bar">
                {@render server(true)}
                {#if listing}
                    <IconButton label={labels.settings} onclick={() => app.go('settings')}><SlidersHorizontal size={17}/></IconButton>
                {/if}
            </div>
        {/if}
        {#if !listing && app.offline && app.rpc}
            <Banner tone="warn" class="banner">
                {app.offline}
                {#snippet action()}<Button size="sm" disabled={app.busy || app.loading} onclick={() => app.reconnect()}>
                    <RefreshCw size={14}/>{t('Reconnect', '重新连接')}
                </Button>{/snippet}
            </Banner>
        {/if}
        {#if app.stale}
            <Banner tone="warn" class="banner">
                {t('RPC settings changed. Reload to use them.', 'RPC 设置已更改，请重新加载。')}
                {#snippet action()}<Button size="sm" onclick={() => location.reload()}>{t('Reload', '重新加载')}</Button>{/snippet}
            </Banner>
        {/if}
        {#if app.error && app.rpc}
            <Banner tone="error" class="banner" dismissible dismissLabel={t('Dismiss', '关闭')} ondismiss={() => app.error = ''}>{app.error}</Banner>
        {/if}
        {#if listing}
            <SpeedMeter compact={preview} samples={app.samples} downloadValue={down.value} downloadUnit={down.unit}
                uploadValue={up.value} uploadUnit={up.unit} ariaLabel={t('Transfer speeds', '传输速度')}
                downloadLabel={t('Download', '下载速度')} uploadLabel={t('Upload', '上传速度')}/>
            <div class="slim filters">
                <Tabs compact stretch variant={preview ? 'folder' : 'ledger'} items={filters} value={app.previous} onselect={id => app.go(id)}
                    ariaLabel={t('Filter downloads', '筛选下载')} panelId="downloads"/>
            </div>
            {#key app.rpc}<Tasks {app}/>{/key}
        {:else if !app.rpc}
            <Empty {app}/>
        {:else if app.page === 'new'}
            <NewTask bind:this={editor} {app} {server}/>
        {:else if app.page === 'detail'}
            {#if app.detailError}<Banner tone="error">{app.detailError}</Banner>
            {:else if app.detail}{#key app.detail.gid}<Details {app} task={app.detail}/>{/key}
            {:else}<Empty {app}/>{/if}
        {:else}
            {#key app.rpc}<Settings {app} identity={settingsIdentity} preferences={prefs}/>{/key}
        {/if}
        {#if preview && !quick}
            <footer>
                {@render server(true)}
                <Button variant="link" id="expand" disabled={!app.server} onclick={() => app.expand()}>
                    {t('Open manager', '展开大窗口')}<Maximize2 size={14}/>
                </Button>
            </footer>
        {/if}
    </div>
    {#if app.notice}<Toast message={app.notice}/>{/if}
</div>
