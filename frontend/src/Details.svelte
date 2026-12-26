<script lang="ts">
    import { Banner, Button, ProgressBar, KeyValueList, IconButton, StatusBadge, SegmentedControl, Dialog } from './ui';
    import { Pause, Play, Copy, Trash2, RotateCcw, ArrowDown, ArrowUp } from '@lucide/svelte';
    import type { Manager } from './manager.svelte';
    import { finished, taskName, taskLabels, type Task } from './rpc';
    import { taskState } from './task-state';
    import { eligible, perform, sourceLinks, type Operation } from './transfers';
    import { differentOptions, writeOnly } from './server-options';
    import { pieces, peerRows, swarmHealth } from './bittorrent';
    import { taskGroups } from './task-options';
    import { bytes, t, errorDescription } from './text';
    import FileSelection from './FileSelection.svelte';
    import PeerList from './PeerList.svelte';
    import PieceMap from './PieceMap.svelte';
    import OptionFields from './OptionFields.svelte';

    let { app, task }: { app: Manager; task: Task } = $props();
    const display = $derived(taskState(task));
    const disabled = $derived(app.busy || app.stale);
    let confirming = $state(false);
    let tab = $state('files');
    let peerSort = $state('download');
    let selection = $state.raw<string[]>();
    const files = $derived(task.files ?? []);
    const health = $derived(swarmHealth(app.peers, task.numPieces));
    const paths = $derived(sourceLinks(task));
    const tabs = $derived([
        ['files', t('Files', '文件') + ' · ' + files.length],
        ['sources', t('Sources', '来源')],
        ...(task.bittorrent ? [['peers', t('Peers', '节点')], ['pieces', t('Pieces', '分片')]] : []),
        ...(!finished(task) ? [['options', t('Options', '参数')]] : [])
    ].map(([value, label]) => ({ value, label, disabled: app.busy })));
    const current = $derived(tabs.some(item => item.value === tab) ? tab : 'files');
    let initial = $state.raw<Record<string, string>>();
    let edits = $state<Record<string, string>>({});
    const options = $derived(taskGroups({
        status: task.status, bt: !!task.bittorrent, http: !task.bittorrent,
        credentials: paths.length === 1 && /^https?:/i.test(paths[0])
    }, initial ?? {}, edits, t));

    function publicOptions(values: Record<string, string>) {
        return Object.fromEntries(Object.entries(values).filter(([key]) => !writeOnly(key) && !/secret|cookie/.test(key)));
    }

    function switchTab(id: string) {
        tab = id;
        app.showPeers = id === 'peers';
        if (app.showPeers) void app.refresh();
        if (id === 'options' && !initial) app.run(async rpc => {
            const values = await rpc.call<Record<string, string>>('getOption', task.gid);
            initial = publicOptions(values);
        });
    }
    function change(action: Operation) {
        confirming = false;
        if (disabled) return;
        app.run(async rpc => {
            const result = await perform(rpc, task, action, app.config.values.cleanRetry, app.config.values.managerPauseRetry);
            if (action === 'remove') app.go(app.previous);
            if (action === 'retry') {
                if (result.cleanupFailed) app.error = t('Retry succeeded but old records could not be removed.', '重试成功，但旧记录移除失败。');
                await app.afterTask('retry', result.gid);
            }
        });
    }
    function save(event: SubmitEvent) {
        event.preventDefault();
        if (disabled || options.invalid || !initial || !Object.keys(options.changes).length) return;
        app.run(async rpc => {
            const changes = options.changes;
            if (await rpc.call('changeOption', task.gid, changes) !== 'OK') throw new Error('Options rejected');
            const live = await rpc.call<Record<string, string>>('getOption', task.gid);
            initial = publicOptions(live);
            const different = differentOptions(changes, live);
            edits = Object.fromEntries(different.filter(key => !writeOnly(key)).map(key => [key, edits[key]]));
            if (different.length) {
                app.error = t('Server returned different values', '服务器返回的值与提交值不同') + ' · ' + different.join(', ');
            } else app.notify(t('Saved', '已保存'));
        });
    }
</script>

<div class="panel detail">
    <div class="section-head">
        <h2>{taskName(task)}</h2>
        <div class="actions">
            {#if !finished(task)}
                <Button {disabled} onclick={() => change(task.status === 'paused' ? 'resume' : 'pause')}>
                {#if task.status === 'paused'}<Play size={15}/>{t('Resume', '继续')}{:else}<Pause size={15}/>{t('Pause', '暂停')}{/if}
                </Button>
            {:else if eligible(task, 'retry')}
                <Button {disabled} onclick={() => change('retry')}><RotateCcw size={15}/>{t('Retry', '重试')}</Button>
            {/if}
            <IconButton {disabled} label={t('Remove', '移除')} onclick={() => confirming = true}><Trash2 size={16}/></IconButton>
        </div>
    </div>
    <ProgressBar value={display.progress} ariaLabel={taskName(task)} tone={display.progressTone}/>
    <div class="stats">
        <StatusBadge status={display.status} label={taskLabels[display.status]}/>
        {#if display.progress !== null}<span>{display.progress.toFixed(1)}%</span>{/if}
        <span>{task.status === 'complete' ? bytes(task.totalLength) : bytes(task.completedLength) + (+task.totalLength ? ' / ' + bytes(task.totalLength) : '')}</span>
        <span><ArrowDown size={14}/>{bytes(task.downloadSpeed)}/s</span><span><ArrowUp size={14}/>{bytes(task.uploadSpeed)}/s</span>
    </div>
    {#if task.status === 'error'}
        <Banner tone="error">{errorDescription(task.errorCode)} {task.errorMessage ?? ''}</Banner>
    {/if}
    <KeyValueList items={[
        { label: 'GID', value: task.gid, mono: true },
        { label: t('Directory', '目录'), value: task.dir },
        { label: t('Connections', '连接数'), value: task.connections },
        { label: t('Uploaded', '已上传'), value: bytes(task.uploadLength) },
        ...(task.infoHash ? [{ label: 'Info hash', value: task.infoHash, mono: true },
            { label: t('Seed ratio', '分享率'), value: +task.completedLength ? (+task.uploadLength / +task.completedLength).toFixed(2) : '—' },
            { label: t('Seeds', '种子数'), value: task.numSeeders ?? '0' }] : [])
    ]}/>
    <SegmentedControl size="sm" options={tabs} value={current} ariaLabel={t('Task details', '任务详情')} onchange={switchTab}/>
    {#if current === 'files'}
        <FileSelection {files} dir={task.dir} {disabled} selectable={!!task.bittorrent && !finished(task)}
            onapply={selected => app.run(async rpc => {
                await rpc.call('changeOption', task.gid, { 'select-file': selected.join(',') });
                selection = undefined;
            }, t('File selection updated', '文件选择已更新'))} bind:selection/>
    {:else if current === 'sources'}
        {#each paths as path}<div class="file"><span>{path}</span><IconButton label={t('Copy link', '复制链接')} onclick={() => app.copy(path)}><Copy size={16}/></IconButton></div>
        {:else}<p>{t('No sources available', '暂无来源')}</p>{/each}
    {:else if current === 'peers'}
        {#if app.peerError}<Banner tone="error">{app.peerError}</Banner>
        {:else}
            {#if health != null}
                <p class="ae-num">{t('Swarm health', '种群健康度')} · {health.toFixed(1)}%</p>
            {/if}
            <PeerList rows={peerRows(app.peers, task.numPieces, peerSort, bytes)} sort={peerSort} onsort={key => peerSort = key}/>{/if}
    {:else if current === 'pieces'}
        <PieceMap {...pieces(task.bitfield, task.numPieces)} trackers={task.bittorrent?.announceList?.flat() ?? []}
            pieceSize={task.pieceLength ? bytes(task.pieceLength) : '—'}/>
    {:else if current === 'options' && initial}
        <form class="editor" onsubmit={save}>
            <OptionFields groups={options.groups} {disabled} onedit={(key, value) => edits[key] = value}/>
            <Button type="submit" variant="primary" disabled={disabled || options.invalid || !Object.keys(options.changes).length}>{t('Save', '保存')}</Button>
        </form>
    {/if}
</div>

<Dialog bind:open={confirming} tone="danger" closeLabel={t('Close', '关闭')} title={t('Remove selected tasks?', '移除所选任务？')}
    description={t('Downloaded files will stay on the server.', '已下载的文件会保留在服务器上。')}>
    <strong>{taskName(task)}</strong>
    {#snippet actions()}
        <Button onclick={() => confirming = false}>{t('Cancel', '取消')}</Button>
        <Button variant="danger" onclick={() => change('remove')}>{t('Remove', '移除')}</Button>
    {/snippet}
</Dialog>
