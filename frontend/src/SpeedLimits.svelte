<script lang="ts">
    import { Gauge } from '@lucide/svelte';
    import { IconButton, Button, Dialog, TextInput } from './ui';
    import { displayOption, optionError, changedOptions } from './server-options';
    import { saveGlobal } from './save-global';
    import type { Manager } from './manager.svelte';
    import { t } from './text';

    let { app }: { app: Manager } = $props();
    const title = t('Global speed limits', '全局限速');
    const fields = [
        ['max-overall-download-limit', t('Download limit', '总下载限速')],
        ['max-overall-upload-limit', t('Upload limit', '总上传限速')]
    ];
    let open = $state(false);
    let original = $state.raw<Record<string, string>>({});
    let values = $state<Record<string, string>>({});
    const changes = $derived(changedOptions(original, values));
    const disabled = $derived(app.busy || !app.rpc || app.stale || !!app.offline);

    function show() {
        app.run(async rpc => {
            const data = await rpc.call<Record<string, string>>('getGlobalOption');
            original = Object.fromEntries(fields.map(([key]) => [key, displayOption(key, data[key])]));
            values = { ...original };
            open = true;
        });
    }

    function save(event: SubmitEvent) {
        event.preventDefault();
        if (disabled || !Object.keys(changes).length || fields.some(([key]) => optionError(key, values[key], t))) return;
        app.run(async rpc => {
            const { different } = await saveGlobal(app, rpc, changes, rpc.profile.saveRpcOptions !== false);
            if (different.length) {
                app.error = t('Server returned different values', '服务器返回的值与提交值不同') + ' · ' + different.join(', ');
                return;
            }
            open = false;
            app.notify(t('Server settings updated', '已更新服务器设置'));
        });
    }
</script>

<IconButton data-limits label={title} {disabled} onclick={show}><Gauge size={17}/></IconButton>
<Dialog bind:open {title} closeLabel={t('Close', '关闭')} description={t('Bytes/s · 0 for unlimited, e.g. 2M', '字节/秒，0 不限速，可填 2M')}>
    <form class="editor" onsubmit={save}>
        {#each fields as [key, label]}
            <label>{label}
                <TextInput name={key} required pattern="[0-9]+[kKmM]?" bind:value={values[key]} {disabled}/>
            </label>
        {/each}
        {#if app.error || app.offline || app.stale}
            <p role="alert">{app.error || app.offline || t('RPC settings changed. Reload to use them.', 'RPC 设置已更改，请重新加载。')}</p>
        {/if}
        <div class="form-actions">
            <Button onclick={() => open = false}>{t('Cancel', '取消')}</Button>
            <Button type="submit" variant="primary" disabled={disabled || !Object.keys(changes).length}>
                {app.rpc?.profile.saveRpcOptions === false ? t('Apply changes', '应用更改') : t('Save', '保存')}
            </Button>
        </div>
    </form>
</Dialog>
