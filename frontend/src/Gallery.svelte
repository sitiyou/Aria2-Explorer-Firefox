<script lang="ts">
    import { Download, Clock3, History, Layers, Link2, Moon, Pause, Play, Plus, Sun, Trash2 } from '@lucide/svelte';
    import {
        applyTheme, Banner, BrandMark, Button, Checkbox, CountBadge, Dialog, Disclosure, Divider, EmptyState,
        Field, FileStamp, IconButton, Kbd, KeyValueList, NavList, ProgressBar, SegmentedControl, Select,
        ServerChip, SpeedMeter, StatusBadge, Surface, Switch, Tabs, TaskRow, TextArea, TextInput, Toast
    } from './ui';

    let dark = $state(matchMedia('(prefers-color-scheme: dark)').matches);
    let section = $state('tasks');
    let filter = $state('all');
    let compact = $state(false);
    let paused = $state(false);
    let selected = $state(0);
    let url = $state('');
    let folder = $state('downloads');
    let description = $state('');
    let later = $state(true);
    let confirm = $state(false);
    let removed = $state(false);
    let notified = $state(false);
    const servers = [{ name: 'Studio NAS' }, { name: 'Localhost' }];
    const samples = [0, 1, 4, 9, 10, 7, 9, 10, 12, 8, 5, 6, 7, 12, 11, 10, 12, 10, 13, 14, 12, 10, 11, 12, 9, 11, 10, 9, 9, 8, 10, 12, 12]
        .map((speed, i) => [speed, Math.abs(Math.sin(i / 4)) * 2]);
    const count = $derived(Number(!removed));
    const lists = $derived([
        { id: 'all', label: '全部任务', shortLabel: '全部', icon: Layers, count: 2 + count },
        { id: 'active', label: '下载中', icon: Download, count: paused ? 0 : count },
        { id: 'waiting', label: '队列', icon: Clock3, count: paused ? count + 1 : 1 },
        { id: 'history', label: '历史记录', icon: History, count: 1 }
    ]);
    $effect(() => { applyTheme(dark ? 'dark' : 'light'); });
</script>

<div class="ae-root ae-ground">
    <div class="book">
        <header>
            <BrandMark subtitle="组件预览"/>
            <IconButton label={dark ? '切换浅色' : '切换深色'} variant="secondary" onclick={() => dark = !dark}>
                {#if dark}<Sun size={17}/>{:else}<Moon size={17}/>{/if}
            </IconButton>
        </header>
        <div class="row controls">
            <SegmentedControl ariaLabel="组件分类" bind:value={section} options={[
                { value: 'tasks', label: '任务与导航' }, { value: 'form', label: '表单与操作' }, { value: 'states', label: '状态与反馈' }
            ]}/>
            {#if section === 'tasks'}<Switch bind:checked={compact} label="紧凑模式"/>{/if}
        </div>
        {#if section === 'tasks'}
            <div class={['demo', {compact}]}>
                <div class="sidebar ae-rail ae-rail--card">
                    <ServerChip name={servers[selected].name} {servers} selectedIndex={selected} onselect={id => selected = id} selectAriaLabel="服务器"/>
                    <NavList heading="任务管理" items={lists} value={filter} onselect={id => filter = id}/>
                    <Divider/>
                    <KeyValueList dense items={[{ label: '协议', value: 'HTTPS' }, { label: '端口', value: 6800, mono: true }]}/>
                </div>
                <div class="stack">
                    <SpeedMeter downloadValue={paused || removed ? '0' : '12.4'} downloadUnit="MB/s" uploadValue="1.9" uploadUnit="MB/s"
                        downloadLabel="下载速度" uploadLabel="上传速度" samples={paused || removed ? [] : samples} {compact}/>
                    <div>
                        <Tabs ariaLabel="任务分类" items={lists} bind:value={filter} variant="folder" compact stretch/>
                        <div class="paper">
                            {#if !removed && (filter === 'all' || filter === (paused ? 'waiting' : 'active'))}
                                <TaskRow name="Night train — field recording.flac" status={paused ? 'paused' : 'active'} statusLabel={paused ? '已暂停' : '下载中'}
                                    progress={62} percentText="62%" sizeText="62 / 100 MB" speedText={paused ? '' : '↓ 12.4 MB/s'} {compact}>
                                    {#snippet actions()}
                                        <IconButton size="sm" variant={compact ? 'secondary' : 'ghost'} label={paused ? '继续' : '暂停'} onclick={() => paused = !paused}>
                                            {#if paused}<Play size={15}/>{:else}<Pause size={15}/>{/if}
                                        </IconButton>
                                        <IconButton size="sm" label="移除任务" variant="danger" onclick={() => confirm = true}><Trash2 size={15}/></IconButton>
                                    {/snippet}
                                </TaskRow>
                            {/if}
                            {#if filter === 'all' || filter === 'waiting'}
                                <TaskRow name="Type specimens.zip" status="waiting" statusLabel="等待中" progress={0} sizeText="184 MB" {compact}/>
                            {/if}
                            {#if filter === 'all' || filter === 'history'}
                                <TaskRow name="山间路线图.pdf" status="complete" statusLabel="已完成" showProgress={false} sizeText="8.2 MB" {compact}/>
                            {/if}
                            {#if filter === 'active' && (paused || removed)}<EmptyState title="没有正在下载的任务" {compact}/>{/if}
                        </div>
                    </div>
                    {#if removed}<Button onclick={() => removed = false}>恢复示例任务</Button>{/if}
                </div>
            </div>
            <Surface>
                <div class="row"><b>文件类型</b>
                    {#each ['zip','flac','mp4','png','pdf','torrent','txt'] as ext}<FileStamp name={'sample.' + ext}/>{/each}
                </div>
            </Surface>
        {:else if section === 'form'}
            <Surface>
                <div class="stack">
                    <Field label="下载链接" forId="url" required>
                        <TextInput id="url" bind:value={url} clearable placeholder="https://example.org/file.zip" clearLabel="清空">
                            {#snippet leading()}<Link2 size={16}/>{/snippet}
                        </TextInput>
                    </Field>
                    <Field label="目录" forId="dir">
                        <Select id="dir" bind:value={folder} options={[{ value: 'downloads', label: '下载' }, { value: 'audio', label: '音频' }]}/>
                    </Field>
                    <Checkbox bind:checked={later} label="稍后下载"/>
                    <Disclosure label="请求头"><TextArea bind:value={description} mono aria-label="请求头" placeholder="User-Agent: …"/></Disclosure>
                    <Divider/>
                    <div class="row">
                        <Button variant="primary" disabled={!url} onclick={() => notified = true}><Plus size={16}/>新建下载</Button>
                        <Button onclick={() => { url = ''; description = ''; notified = false; }}>重置</Button>
                        <Button disabled>不可用</Button><Button loading>提交中</Button>
                    </div>
                    {#if notified}<Toast inline message="已更新示例，未发送请求"/>{/if}
                </div>
            </Surface>
        {:else}
            <Surface>
                <div class="stack">
                    <div class="row">
                        <StatusBadge status="active" label="下载中"/><StatusBadge status="seeding" label="做种中"/>
                        <StatusBadge status="paused" label="已暂停"/><StatusBadge status="complete" label="已完成"/>
                        <StatusBadge status="error" label="失败"/><CountBadge count={28}/>
                    </div>
                    <ProgressBar value={62} label="下载中" readout="62%"/>
                    <ProgressBar value={36} tone="paused" label="已暂停" readout="36%"/>
                    <ProgressBar value={null} label="正在连接"/>
                    <Banner tone="warn">RPC 设置已更改，请重新加载。</Banner>
                    <Banner tone="error">无法连接到服务器。</Banner>
                    <div class="row">
                        <Button variant="danger" onclick={() => confirm = true}>移除示例任务</Button>
                        <span>按 <Kbd>Esc</Kbd> 关闭对话框</span>
                    </div>
                    <Toast inline message="已保存设置"/>
                </div>
            </Surface>
        {/if}
        <Dialog bind:open={confirm} title="移除此任务？" description="只会移除示例列表中的任务。" closeLabel="关闭" tone="danger">
            Night train — field recording.flac
            {#snippet actions()}
                <Button onclick={() => confirm = false}>取消</Button>
                <Button variant="danger" onclick={() => { removed = true; confirm = false; section = 'tasks'; }}>移除</Button>
            {/snippet}
        </Dialog>
    </div>
</div>

<style>
    :global(*) { box-sizing: border-box }
    :global(body) { margin: 0 }
    .ae-root { min-height: 100dvh; padding: clamp(12px, 4vw, 55px) }
    .book, .stack { display: grid; gap: 18px; min-width: 0; align-content: start; grid-template-columns: minmax(0,1fr) }
    .book { max-width: 960px; margin: auto; container-type: inline-size }
    header, .row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap }
    header, .controls { justify-content: space-between }
    .demo { display: grid; grid-template-columns: 225px minmax(0,1fr); gap: 24px }
    .stack { container-type: inline-size }
    .paper { border: 1.5px solid var(--ae-edge); border-top: 0; border-radius: 0 0 var(--ae-radius-lg) var(--ae-radius-lg); background: var(--ae-paper); overflow: hidden; box-shadow: var(--ae-shadow-sheet) }
    .compact { display: block; width: min(100%,416px); margin: auto }
    .compact .sidebar { display: none }
    @container (max-width: 730px) {
        .demo { display: block }
        .sidebar { display: none }
    }
</style>
