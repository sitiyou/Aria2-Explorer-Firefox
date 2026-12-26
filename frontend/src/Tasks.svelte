<script lang="ts">
    import { onDestroy, untrack } from 'svelte';
    import { MediaQuery } from 'svelte/reactivity';
    import { taskState } from './task-state';
    import { Pause, Play, Trash2, ListStart, RotateCcw, ArrowUp, ArrowDown } from '@lucide/svelte';
    import { Button, Checkbox, Dialog, IconButton, TaskRow } from './ui';
    import { type Task, taskName, taskLabels, finished } from './rpc';
    import { bytes, t, eta } from './text';
    import { failure, type Manager } from './manager.svelte';
    import { eligible, runBatch, sortTasks, sourceLinks, type Operation } from './transfers';
    import Empty from './Empty.svelte';
    import TaskTools from './TaskTools.svelte';
    import TaskJump from './TaskJump.svelte';
    import VirtualList from './VirtualList.svelte';

    let { app }: { app: Manager } = $props();
    const narrow = new MediaQuery('(max-width: 640px)');
    let containerEl = $state<HTMLElement>();
    let vlist = $state<{ jumpTo(index: number): void; cancelJump(): void }>();
    let jumper = $state<{ openPopover(from?: HTMLElement | null): void }>();
    let confirming = $state(false);
    let removing = $state.raw<Task[] | 'all'>([]);
    let selecting = $state(false);
    let selected = $state.raw<string[]>([]);
    const order = $derived(app.preview ? 'default:asc' : app.sortOrders[app.previous] ?? 'default:asc');
    const sort = $derived(order.split(':')[0]);
    const descending = $derived(order.endsWith(':desc'));
    let dragging = $state('');
    let target = $state('');
    let visibleFirst = $state(0);
    let scrollPulse = $state(0);
    let scrolled = $state(false);
    let highlightedGid = $state('');
    let highlightTimer: number | undefined;

    const disabled = $derived(app.busy || app.stale || app.scanning);
    const tasks = $derived(sortTasks(app.filtered, sort, descending, taskName));
    const ids = $derived(new Set(selected));
    const chosen = $derived(tasks.filter(task => ids.has(task.gid)));
    const queue = $derived(app.page === 'waiting' && !app.preview && !app.query && sort === 'default' && !descending && !selecting);
    const compactRows = $derived(app.preview || narrow.current);
    const rowDefaults = $derived(compactRows ? { active: 76, done: 64 } : { active: 90, done: 76 });
    const resetKey = $derived(`${app.page}\0${app.query}\0${sort}\0${descending}`);
    const canJump = $derived(!app.preview && !selecting && app.total > 80);

    $effect(() => {
        const expanded = sort !== 'default' || descending || selecting;
        untrack(() => app.setExpanded(expanded));
    });

    $effect(() => {
        if (app.total === 0) app.viewRange(0, 0);
    });

    onDestroy(() => {
        if (highlightTimer !== undefined) window.clearTimeout(highlightTimer);
    });

    function flashLanded(gid: string) {
        if (highlightTimer !== undefined) window.clearTimeout(highlightTimer);
        highlightedGid = gid;
        highlightTimer = window.setTimeout(() => {
            highlightTimer = undefined;
            highlightedGid = '';
        }, 1600);
    }

    $effect(() => {
        app.page;
        app.server;
        app.query;
        selected = [];
        selecting = false;
        confirming = false;
    });

    function speed(task: Task) {
        if (task.status !== 'active') return;
        const upload = !+task.downloadSpeed && +task.uploadSpeed;
        return (upload ? '↑ ' : '↓ ') + bytes(upload ? task.uploadSpeed : task.downloadSpeed) + '/s';
    }

    function ask(items: Task[] | 'all') {
        removing = items;
        confirming = true;
    }

    function run(items: Task[], action: Operation) {
        if (disabled || !items.length) return;
        app.run(async rpc => {
            const result = await runBatch(rpc, items, action, app.config.values.cleanRetry, app.config.values.managerPauseRetry);
            if (selecting) {
                selected = result.failed;
                selecting = !!selected.length;
            }
            if (result.failed.length) {
                app.error = t('Failed tasks', '操作失败的任务') + ' ' + result.failed.length + ' / ' + items.length + ' · ' + failure(result.firstError);
            } else if (action === 'retry') {
                app.notify(t('Download added', '已添加下载'));
                await app.afterTask('retry', result.gid);
            }
            if (result.cleanupFailures) app.error += ' ' + t('Retry succeeded but old records could not be removed.', '重试成功，但旧记录移除失败。');
        });
    }

    function remove() {
        confirming = false;
        if (removing === 'all') app.run(rpc => rpc.call('purgeDownloadResult'));
        else run(removing, 'remove');
    }

    function toggle(gid: string) {
        selected = ids.has(gid) ? selected.filter(id => id !== gid) : [...selected, gid];
    }

    function action(key: string) {
        if (disabled) return;
        switch (key) {
            case 'direction': void app.setOrder(app.previous, sort, !descending); break;
            case 'toggle': selecting = !selecting; selected = []; break;
            case 'all':
                if (!containerEl) return;
                selected = Array.from(containerEl.querySelectorAll<HTMLElement>('[data-gid]')).flatMap(row => {
                    const rect = row.getBoundingClientRect();
                    return rect.bottom > 0 && rect.top < innerHeight && row.dataset.gid ? [row.dataset.gid] : [];
                });
                selecting = true;
                break;
            case 'failed': case 'completed': case 'invert':
                selecting = true;
                selected = tasks.filter(task => key === 'invert' ? !ids.has(task.gid)
                    : task.status === (key === 'failed' ? 'error' : 'complete')).map(task => task.gid);
                break;
            case 'copy': app.copy([...new Set(chosen.flatMap(sourceLinks))].join('\n')); break;
            case 'pause': case 'resume': case 'retry':
                if (selecting) run(chosen.filter(task => eligible(task, key)), key);
                else if (key !== 'retry') app.run(rpc => rpc.call(key === 'pause' ? 'pauseAll' : 'unpauseAll'));
                break;
            case 'remove': if (chosen.length) ask(chosen); break;
            case 'clear': ask('all'); break;
        }
    }

    function shortcuts(event: KeyboardEvent) {
        if (!app.shortcuts(event) || app.preview || confirming || app.busy) return;
        if (event.key === 'Escape' && selecting) {
            selected = [];
            selecting = false;
            return;
        }
        if (disabled) return;
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && tasks.length) {
            event.preventDefault();
            action('all');
        } else if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === 'g' && canJump) {
            event.preventDefault();
            jumper?.openPopover();
        } else if (event.key === 'Delete' && selecting && chosen.length) {
            event.preventDefault();
            ask(chosen);
        }
    }

    function move(gid: string, index: number) {
        if (!disabled && gid && index >= 0) app.run(rpc => rpc.call('changePosition', gid, index, 'POS_SET'));
    }
    function drop(event: DragEvent, index: number) {
        if (!dragging || !queue) return;
        event.preventDefault();
        const item = tasks[index - app.offset];
        if (item && item.gid !== dragging) move(dragging, index);
        dragging = target = '';
    }
</script>

<svelte:window onkeydown={shortcuts} ondragend={() => dragging = target = ''}/>

{#if !app.preview && (app.tasks.length || app.total)}
    <TaskTools count={app.total} {selecting} selectedCount={chosen.length} {sort} {descending} {disabled}
        canPause={selecting ? chosen.some(task => eligible(task, 'pause')) : !app.query && !!app.counts.downloading}
        canResume={selecting ? chosen.some(task => eligible(task, 'resume')) :
            !app.query && app.counts.waiting > 0 && (app.tasks.some(task => eligible(task, 'resume')) ||
            app.tasks.filter(task => task.status === 'waiting').length < app.counts.waiting)}
        canRetry={selecting && chosen.some(task => eligible(task, 'retry'))}
        canClear={!selecting && !app.query && app.page === 'stopped' && !!app.counts.stopped}
        {canJump} onjump={anchor => jumper?.openPopover(anchor)}
        onaction={action} onsort={key => app.setOrder(app.previous, key, ['size', 'progress', 'download', 'upload'].includes(key))}/>
{/if}
<section id="downloads" class="tasks" bind:this={containerEl} aria-label={t('Downloads', '下载任务')}>
    {#if app.total > 0}
        <VirtualList
            bind:this={vlist}
            total={app.total}
            offset={app.offset}
            items={tasks}
            finishedFrom={app.finishedFrom}
            keyOf={task => task.gid}
            kindOf={task => finished(task) ? 0 : 1}
            defaults={rowDefaults}
            scrollContainer={app.preview ? containerEl : null}
            {resetKey}
            onrange={(first, end) => app.viewRange(first, end)}
            onscrollstate={(first, _end, isScrolled) => {
                visibleFirst = first;
                scrolled = isScrolled;
                scrollPulse += 1;
            }}
            onland={flashLanded}
        >
            {#snippet row(task, index)}
                {const name = $derived(taskName(task))}
                {const display = $derived(taskState(task))}
                {const running = $derived(task.status === 'active')}
                {const paused = $derived(task.status === 'paused')}
                {const size = $derived(bytes(task.completedLength) + (+task.totalLength ? ' / ' + bytes(task.totalLength) : ''))}
                {#snippet checkmark()}
                    <Checkbox aria-label={name} checked={ids.has(task.gid)} {disabled} onchange={() => toggle(task.gid)}/>
                {/snippet}
                <TaskRow {name} status={display.status} compact={compactRows}
                    data-index={index} data-gid={task.gid}
                    class={highlightedGid === task.gid ? 'ae-task--jumped' : ''}
                    statusLabel={taskLabels[display.status]}
                    progress={display.progress} showProgress={!finished(task)}
                    percentText={!finished(task) && display.progress !== null ? Math.floor(display.progress) + '%' : undefined}
                    sizeText={task.status === 'complete' ? bytes(task.totalLength) : size}
                    speedText={speed(task)} etaText={running && !app.preview ? eta((+task.totalLength - +task.completedLength) / +task.downloadSpeed) : undefined}
                    leading={selecting ? checkmark : undefined}
                    selected={selecting && ids.has(task.gid)} draggable={queue && !disabled}
                    dragging={dragging === task.gid} dropTarget={target === task.gid}
                    ondragstart={event => {
                        if (!queue || disabled) { event.preventDefault(); return; }
                        dragging = task.gid;
                        event.dataTransfer?.setData('text/plain', task.gid);
                    }}
                    ondragover={event => { if (queue && dragging) { event.preventDefault(); target = task.gid; } }}
                    ondrop={event => drop(event, index)} ondragend={() => dragging = target = ''}
                    onclick={() => selecting ? toggle(task.gid) : app.go('task/detail/' + task.gid)}>
                    {#snippet actions()}
                        {#if !selecting && !finished(task)}
                            <IconButton size="sm" variant={app.preview ? 'secondary' : 'ghost'} {disabled}
                                label={(paused ? t('Resume', '继续') : t('Pause', '暂停')) + ' ' + name}
                                onclick={() => app.run(rpc => rpc.call(paused ? 'unpause' : 'pause', task.gid))}>
                                {#if paused}<Play size={15}/>{:else}<Pause size={15}/>{/if}
                            </IconButton>
                            {#if queue && !narrow.current}
                                <IconButton size="sm" disabled={disabled || !index} label={t('Move up', '上移')} onclick={() => move(task.gid, index - 1)}><ArrowUp size={15}/></IconButton>
                                <IconButton size="sm" disabled={disabled || index + 1 >= app.counts.waiting} label={t('Move down', '下移')} onclick={() => move(task.gid, index + 1)}><ArrowDown size={15}/></IconButton>
                            {/if}
                            {#if !app.preview && !running}
                                <IconButton size="sm" class="move" {disabled} label={t('Move to front', '移到队首') + ' ' + name}
                                    onclick={() => move(task.gid, 0)}><ListStart size={16}/></IconButton>
                            {/if}
                        {:else if !selecting && eligible(task, 'retry')}
                            <IconButton size="sm" {disabled} label={t('Retry', '重试') + ' ' + name} onclick={() => run([task], 'retry')}><RotateCcw size={16}/></IconButton>
                        {/if}
                        {#if !app.preview && !selecting}
                            <IconButton size="sm" variant="danger" label={t('Remove', '移除') + ' ' + name} {disabled} onclick={() => ask([task])}><Trash2 size={16}/></IconButton>
                        {/if}
                    {/snippet}
                </TaskRow>
            {/snippet}
            {#snippet placeholder(index, kind, height)}
                <div
                    class={['ae-task-ph', { 'ae-task-ph--compact': compactRows }]}
                    data-index={index}
                    style:height={`${Math.round(height)}px`}
                    aria-hidden="true"
                >
                    <span class="ae-task-ph__stamp"></span>
                    <span class="ae-task-ph__body">
                        <span class="ae-task-ph__line ae-task-ph__line--title"></span>
                        {#if kind === 1}
                            <span class="ae-task-ph__bar"></span>
                        {/if}
                        <span class="ae-task-ph__line ae-task-ph__line--meta"></span>
                    </span>
                </div>
            {/snippet}
        </VirtualList>
    {:else}
        <Empty {app}/>
    {/if}
</section>
<TaskJump
    bind:this={jumper}
    total={app.total}
    current={visibleFirst + 1}
    active={canJump}
    {scrollPulse}
    {scrolled}
    {resetKey}
    onjump={idx => vlist?.jumpTo(idx)}
/>

<Dialog bind:open={confirming} tone="danger" closeLabel={t('Close', '关闭')}
    title={removing === 'all' ? t('Clear download history?', '清空下载记录？') : t('Remove selected tasks?', '移除所选任务？')}
    description={t('Downloaded files will stay on the server.', '已下载的文件会保留在服务器上。')}>
    {#if removing !== 'all'}<strong>{removing.length === 1 ? taskName(removing[0]) : removing.length}</strong>{/if}
    {#snippet actions()}
        <Button onclick={() => confirming = false}>{t('Cancel', '取消')}</Button>
        <Button variant="danger" onclick={remove}>{t('Remove', '移除')}</Button>
    {/snippet}
</Dialog>
