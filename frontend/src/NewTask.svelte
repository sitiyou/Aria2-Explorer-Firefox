<script lang="ts">
    import { commandLink, shareable, validTaskUrl } from './commands';
    import { getDownloadHeaders } from '../../js/browser/cookies.js';
    import { Button, TextInput, TextArea, SegmentedControl } from './ui';
    import { onMount, untrack, type Snippet } from 'svelte';
    import { FileUp, Link2, Play, Clock3, ArrowLeft, ChevronDown } from '@lucide/svelte';
    import type { Manager } from './manager.svelte';
    import { t } from './text';
    import OptionFields from './OptionFields.svelte';
    import { taskGroups, submissionOptions } from './task-options';
    import { optionError } from './server-options';
    import FileSelection from './FileSelection.svelte';
    import { torrentFiles } from './torrent';
    import type { FileInfo, Options } from './rpc';

    let { app, server }: { app: Manager; server: Snippet<[boolean]> } = $props();
    const original = untrack(() => app.confirmation);
    const multiple = !!original && (original.multiple || /[\r\n]/.test(original.url));
    const command = untrack(() => app.command);
    const initial = original?.options ?? command?.options ?? {};
    const paused = initial.pause === 'true';
    const draft = untrack(() => app.draft);
    const initialRpc = untrack(() => app.rpc);
    let links = $state(draft?.links ?? original?.url ?? command?.url ?? '');
    let files = $state.raw<FileList>();
    const file = $derived(files?.[0]);
    let selection = $state.raw<string[]>();
    let metadata = $state.raw<FileInfo[]>([]);
    let previewError = $state(false);
    let reading = $state(false);
    let restoredFile: File | undefined;
    $effect(() => {
        const current = file;
        let cancelled = false;
        metadata = [];
        selection = current && current === restoredFile ? draft?.file?.selection : undefined;
        previewError = false;
        const torrent = !!current?.name.match(/\.torrent$/i);
        reading = torrent;
        if (!torrent || !current) return;
        current.arrayBuffer().then(buffer => {
            if (!cancelled) metadata = torrentFiles(new Uint8Array(buffer));
        }).catch(() => {
            if (!cancelled) previewError = true;
        }).finally(() => {
            if (!cancelled) reading = false;
        });
        return () => { cancelled = true; };
    });
    let mode = $state<'url' | 'file'>(draft?.mode ?? 'url');
    let dir = $derived(draft && app.rpc === initialRpc ? draft.dir :
        initial.dir || app.rpc?.server.location || String(app.rpc?.defaults('direct').dir ?? ''));
    let out = $state(draft?.out ?? initial.out ?? '');
    let referer = $state(draft?.referer ?? initial.referer ?? '');
    let headers = $state(draft?.headers ?? initial.header ?? '');
    let split = $state<number | string>(draft?.split ?? initial.split ?? '');
    let limit = $state(draft?.limit ?? initial['max-download-limit'] ?? '');
    const limitPattern = /^[0-9]+[kKmM]?$/;
    let checksum = $state(draft?.checksum ?? initial.checksum ?? '');
    let issue = $state('');
    const historyId = $props.id();
    const directories = $derived(app.rpc?.profile.settingHistory?.dir ?? []);
    let advanced = $state(draft?.advanced ?? (!!command && Object.keys(initial).length > 0));
    const urls = $derived(links.split(/\r?\n/).map(line => line.trim()).filter(Boolean));
    const changed = $derived(!!original && links.trim() !== original.url.trim());

    let edits = $state<Record<string, string>>(draft?.edits ?? { ...initial });
    const bt = $derived(mode === 'file' ? !!file?.name.match(/\.torrent$/i) : urls.some(url => /^magnet:/i.test(url)));
    const http = $derived(mode === 'url' && (!urls.length || urls.some(url => !/^magnet:/i.test(url))));
    const extra = $derived(taskGroups({
        status: 'new', bt, http, credentials: !changed && !multiple && urls.length === 1 && /^https?:/i.test(urls[0])
    }, {}, edits, t));

    onMount(() => {
        if (draft?.file) {
            const transfer = new DataTransfer();
            const bytes = Uint8Array.from(atob(draft.file.data), char => char.charCodeAt(0));
            transfer.items.add(new File([bytes], draft.file.name));
            restoredFile = transfer.files[0];
            files = transfer.files;
        }
        if (app.preview) document.querySelector<HTMLTextAreaElement>('textarea[name=urls]')?.focus();
    });

    async function useBrowser() {
        if (app.busy || app.stale || !urls.length || !urls.every(url => /^https?:\/\//i.test(url) && URL.canParse(url))) return;
        await app.run(async () => {
            const pending = [...urls];
            while (pending.length) {
                const result = await chrome.runtime.sendMessage({ type: 'DOWNLOAD_VIA_BROWSER', data: {
                    ...original?.context, url: pending[0], filename: urls.length === 1 ? out : ''
                } });
                if (!result?.success) throw new Error('Browser download failed');
                pending.shift();
                links = pending.join('\n');
            }
            app.confirmation = undefined;
            app.go(app.previous);
        });
    }

    export function expand() {
        return app.expand('new', async () => ({
            mode, links, dir, out, headers, referer, split, limit, checksum, advanced, edits: $state.snapshot(edits),
            file: mode === 'file' && file ? { name: file.name, data: await fileData(file), selection } : undefined
        }));
    }

    function fileData(input: File) {
        return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(reader.error);
            reader.onload = () => resolve(String(reader.result).split(',')[1]);
            reader.readAsDataURL(input);
        });
    }

    function parameters(defaults: Options, explicit: Options) {
        const result = { ...defaults, ...explicit };
        if (!dir.trim()) delete result.dir;
        return result;
    }

    async function submit(later: boolean) {
        if (app.stale) return;
        issue = '';
        if (mode === 'url' && (!urls.length || !urls.every(validTaskUrl))) {
            issue = t('Enter one HTTP, FTP, SFTP or magnet link per line.', '每行请输入一个 HTTP、FTP、SFTP 或磁力链接。');
            return;
        }
        if (mode === 'file' && (!file || !/\.(torrent|metalink|meta4)$/i.test(file.name))) {
            issue = t('Choose a torrent or Metalink file.', '请选择种子或 Metalink 文件。');
            return;
        }
        if (mode === 'file' && (reading || selection?.length === 0)) {
            issue = t('Select at least one file', '请至少选择一个文件');
            return;
        }
        if (extra.invalid || http && urls.length === 1 && optionError('checksum', checksum.trim(), t)) {
            advanced = true;
            issue = t('Check download options.', '请检查下载参数。');
            return;
        }
        const options: Options = {};
        if (dir) options.dir = dir.trim();
        if (later) options.pause = 'true';
        if (limit && !limitPattern.test(limit)) {
            advanced = true;
            issue = t('Enter a speed limit such as 512K or 2M.', '请输入有效的限速值，例如 512K 或 2M。');
            return;
        }
        if (limit) options['max-download-limit'] = limit;
        if (http) {
            if (split != null && split !== '') {
                const connections = Number(split);
                if (!Number.isInteger(connections) || connections < 1 || connections > 64) {
                    advanced = true;
                    issue = t('Enter a whole number of connections from 1 to 64.', '连接数必须是 1 到 64 之间的整数。');
                    return;
                }
                options.split = String(connections);
            }
            if (urls.length === 1 && out) options.out = out;
            if (urls.length === 1 && checksum) options.checksum = checksum.trim();
            if (!changed) {
                if (referer) options.referer = referer;
                if (headers && !multiple) options.header = headers.split(/\r?\n/).filter(Boolean);
            }
        }
        const useCaptured = multiple && !changed;
        await app.run(async rpc => {
            let created: string | undefined;
            if (mode === 'file' && file) {
                const data = await fileData(file);
                const torrent = /\.torrent$/i.test(file.name);
                const params = parameters(rpc.defaults(torrent ? 'torrent' : 'metalink'), { ...options, ...extra.changes });
                if (torrent && selection && selection.length < metadata.length) params['select-file'] = selection.join(',');
                if (torrent) created = await rpc.call('addTorrent', data, [], params);
                else {
                    const ids = await rpc.call<string[]>('addMetalink', data, params);
                    if (ids.length === 1) created = ids[0];
                }
            } else {
                const pending = [...urls];
                const single = pending.length === 1;
                const batches = submissionOptions(options, extra.changes, bt && http);
                while (pending.length) {
                    const url = pending[0];
                    const magnet = /^magnet:/i.test(url);
                    const params = parameters(rpc.defaults(magnet ? 'torrent' : 'direct'), magnet ? batches.magnet : batches.direct);
                    if (useCaptured && original && !magnet && /^https?:/i.test(url)) {
                        params.header = await getDownloadHeaders({ ...original.context, url }, rpc.server, rpc.profile.rpcOptions?.header);
                    }
                    const gid = await rpc.call('addUri', [url], params);
                    if (!gid) throw new Error('Missing task ID');
                    if (single) created = gid;
                    pending.shift();
                    links = pending.join('\n');
                    if (original?.captureId != null && original.url === url) {
                        await chrome.downloads.erase({ id: original.captureId });
                    }
                }
            }
            if (dir.trim() && !chrome.extension.inIncognitoContext && !original?.context?.incognito) {
                await app.recordDirectory(rpc, dir.trim());
            }
            app.confirmation = undefined;
            await app.afterTask('new', created, later);
        }, t('Download added', '已添加下载'));
    }
</script>

<svelte:window onkeydown={event => {
    if (!app.config.values.managerShortcuts || event.isComposing || event.repeat || event.defaultPrevented ||
        event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || app.busy || app.stale) return;
    event.preventDefault();
    document.getElementById(paused ? 'later' : 'start')?.click();
}}/>

<form class="panel editor" onsubmit={event => { event.preventDefault(); submit(event.submitter?.id === 'later'); }}>
    <fieldset disabled={app.busy}>
        {#snippet source()}
            <SegmentedControl bind:value={mode} ariaLabel={t('Source', '下载来源')} options={[
                { value: 'url', label: t('Links', '链接'), icon: Link2 },
                { value: 'file', label: t('Torrent / Metalink', '种子 / Metalink'), icon: FileUp }
            ]}/>
        {/snippet}
        {#if app.preview}
            <div class="quick-source">{@render source()}{@render server(true)}</div>
        {:else if !original}
            {@render source()}
        {/if}
        {#if mode === 'url'}
            <label>{t('Download links', '下载链接')}
                <TextArea name="urls" rows={app.preview ? 3 : 4} required bind:value={links} spellcheck="false" placeholder={t('One URL or magnet link per line', '每行一个网址或磁力链接')}/>
            </label>
        {:else}
            <label>{t('Choose a local file', '选择本地文件')}
                <input type="file" required accept=".torrent,.metalink,.meta4" bind:files/>
            </label>
            {#if reading}
                <p>{t('Loading…', '加载中…')}</p>
            {:else if previewError}
                <p role="alert">{t('Preview unavailable. Submitting sends the whole torrent.', '无法预览，提交时会发送整个种子。')}</p>
            {:else if metadata.length > 1}
                <FileSelection files={metadata} disabled={app.busy} selectable bind:selection/>
            {/if}
        {/if}
        <div class="fields">
            <label>{t('Destination folder', '下载目录')}
                <TextInput name="dir" bind:value={dir} list={historyId} autocomplete="off" placeholder={t('Server default', '服务器默认目录')}/>
                <datalist id={historyId}>{#each directories as path}<option value={path}></option>{/each}</datalist>
            </label>
            {#if http && urls.length <= 1}
                <label>{t('File name', '文件名')}<TextInput name="out" bind:value={out} placeholder={t('Automatic', '自动识别')}/></label>
            {/if}
        </div>
        <Button variant="link" type="button" aria-expanded={advanced} onclick={() => advanced = !advanced}>
            {t('Download options', '下载参数')}<ChevronDown size={15}/>
        </Button>
        {#if advanced}
            <div class="fields">
                <label>{t('Speed limit', '限速')}<TextInput bind:value={limit} placeholder="2M" pattern={limitPattern.source}/></label>
                {#if http}
                    <label>{t('Connections', '连接数')}<TextInput type="number" min={1} max={64} bind:value={split}/></label>
                    {#if urls.length <= 1}
                        <label>{t('Checksum', '校验值')}<TextInput bind:value={checksum} placeholder="sha-256=…"/></label>
                    {/if}
                    {#if !changed}
                        <label>Referer<TextInput bind:value={referer}/></label>
                    {/if}
                {/if}
            </div>
            {#if http && !changed && !multiple}
                <label>{t('Request headers', '请求头')}
                    <TextArea rows={3} bind:value={headers} spellcheck="false" placeholder="User-Agent: …"/>
                </label>
            {/if}
            {#if mode === 'url' && !original && urls.length === 1 && shareable(urls[0])}
                <Button variant="link" type="button" onclick={() => app.copy(commandLink(chrome.runtime.getURL('ui/manager/index.html'), urls[0]))}>
                    {t('Copy task link', '复制新建任务链接')}
                </Button>
            {/if}
            <OptionFields groups={extra.groups} disabled={app.busy || app.stale} onedit={(key, value) => edits[key] = value}/>
        {/if}
        {#if changed}<p role="status">{t('Original headers and referrer will be omitted for changed links.', '链接已修改，提交时将移除原请求头和来源页。')}</p>{/if}
        {#if original?.options.header && !multiple && !advanced}<p>{t('Check captured headers under Download options before submitting.', '提交前可在下载参数中检查捕获的请求头。')}</p>{/if}
        {#if issue}<p role="alert">{issue}</p>{/if}
        <div class="form-actions">
            <Button type="button" onclick={() => app.go(app.previous)}><ArrowLeft size={16}/>{t('Cancel', '取消')}</Button>
            {#if app.offline && mode === 'url' && urls.length && urls.every(url => /^https?:\/\//i.test(url) && URL.canParse(url))}
                <Button variant="primary" disabled={app.stale} onclick={useBrowser}>{t('Download in browser', '浏览器下载')}</Button>
            {:else}
                <Button type="submit" variant={paused ? 'primary' : 'secondary'} disabled={app.stale} id="later"><Clock3 size={15}/>{t('Start later', '稍后下载')}</Button>
                <Button type="submit" disabled={app.stale} variant={paused ? 'secondary' : 'primary'} id="start"><Play size={15}/>{t('Download', '立即下载')}</Button>
            {/if}
        </div>
    </fieldset>
</form>
