<script lang="ts">
    import { RefreshCw, Plus, Settings2 } from '@lucide/svelte';
    import { Button, EmptyState } from './ui';
    import type { Manager } from './manager.svelte';
    import { t } from './text';

    let { app }: { app: Manager } = $props();
    const empty = {
        all: t('No downloads yet', '还没有下载任务'),
        downloading: t('No active downloads', '没有正在下载的任务'),
        waiting: t('The queue is empty', '队列为空'),
        stopped: t('No download history', '暂无下载记录')
    };
</script>

{#if app.loading}
    <EmptyState compact={app.preview} illustration="loading" title={t('Connecting…', '正在连接…')}/>
{:else if app.offline || !app.rpc}
    <EmptyState class="offline" compact={app.preview} illustration="offline"
        title={t('Connection unavailable', '暂时无法连接')} description={app.offline || app.error}>
        {#snippet actions()}
            {#if app.rpc}<Button size="sm" onclick={() => app.reconnect()}><RefreshCw size={15}/>{t('Retry', '重试')}</Button>{/if}
            <Button variant="primary" size="sm" onclick={() => chrome.runtime.openOptionsPage()}><Settings2 size={15}/>{t('RPC settings', 'RPC 设置')}</Button>
        {/snippet}
    </EmptyState>
{:else if app.scanning}
    <EmptyState compact={app.preview} illustration="loading" title={t('Loading…', '加载中…')}/>
{:else if app.query}
    <EmptyState illustration="search" title={t('No matching tasks', '找不到匹配的任务')}>
        {#snippet actions()}
            <Button variant="link" onclick={() => app.query = ''}>{t('Clear search', '清除搜索')}</Button>
        {/snippet}
    </EmptyState>
{:else}
    <EmptyState compact={app.preview} title={empty[app.previous]}
        description={app.page === 'all' ? t('Add a link, torrent or Metalink to get started.', '添加链接、种子或 Metalink 开始下载。') : undefined}>
        {#snippet actions()}
            {#if !app.preview && app.page === 'all'}
                <Button onclick={() => app.go('new')}><Plus size={16}/>{t('New download', '新建下载')}</Button>
            {/if}
        {/snippet}
    </EmptyState>
{/if}
