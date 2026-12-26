<script lang="ts">
    import type { Snippet } from 'svelte';
    import { Button } from './ui';
    import { saveGlobal } from './save-global';
    import ServerSettings from './ServerSettings.svelte';
    import type { Manager } from './manager.svelte';
    import { endpoint, type Rpc } from './rpc';
    import { t, zh } from './text';
    import { writeOnly, globalOptions, displayOption, optionError, rpcOptions, changedOptions, settingsCatalog, settingsView } from './server-options';
    import { rememberedOptions } from '../../js/services/ServerOptions.js';

    type Values = Record<string, string>;
    let { app, identity, preferences }: { app: Manager; identity: Snippet; preferences: Snippet } = $props();
    let initial = $state.raw<Values>({});
    let values = $state<Values>({});
    let cleared = $state<Values>({});
    let version = $state('');
    let features = $state.raw<string[]>([]);
    const address = $derived(app.server ? new URL(endpoint(app.server)).origin : '');
    let query = $state('');
    let selected = $state('basic');
    const catalog = $derived(settingsCatalog(initial, zh, t));
    const categories = $derived(catalog.map(({ id, label }) => ({ id, label })));
    const active = $derived(categories.some(item => item.id === selected) ? selected : categories[0]?.id ?? '');
    const groups = $derived(settingsView(catalog, active, query, initial, values).map(group => ({
        ...group, fields: group.fields.map(field => ({ ...field, error: errors[field.key],
            changed: field.changed || field.key in cleared,
            toggleClear: writeOnly(field.key) ? () => {
                if (field.key in cleared) delete cleared[field.key];
                else {
                    values[field.key] = '';
                    cleared[field.key] = '';
                }
            } : undefined }))
    })));
    const delta = $derived({ ...changedOptions(initial, values), ...cleared });
    const errors = $derived(Object.fromEntries(Object.entries(delta)
        .map(([key, value]) => [key, optionError(key, value, t)]).filter(([, error]) => error)));
    let remember = $state(true);
    let originalRemember = $state(true);
    const changedCount = $derived(Object.keys(delta).length + Number(remember !== originalRemember));
    const disabled = $derived(app.busy || app.stale || !version);

    async function readOptions(rpc: Rpc) {
        return globalOptions(await rpc.call<Record<string, unknown>>('getGlobalOption'));
    }

    function displayValues(options: Values) {
        return Object.fromEntries(Object.entries(options).map(([key, value]) => [key, displayOption(key, value)]));
    }

    let hasMemory = $state(false);
    let clearPending = $state(false);
    let requested = $state(false);
    $effect(() => {
        if (app.offline) {
            if (!version) requested = false;
            return;
        }
        if (requested || app.busy || !app.rpc || !app.stat) return;
        requested = true;
        void app.run(async rpc => {
            const info = await rpc.call<{version: string; enabledFeatures?: string[]}>('getVersion');
            initial = displayValues(await readOptions(rpc));
            hasMemory = Object.keys(rememberedOptions(rpc.profile.rpcOptions)).length > 0 || !!rpc.profile.settingHistory?.dir?.length;
            values = { ...initial };
            originalRemember = remember = rpc.profile.saveRpcOptions !== false;
            version = info.version;
            features = info.enabledFeatures ?? [];
        });
    });

    function save() {
        if (disabled || !changedCount) return;
        const invalidKey = Object.keys(errors)[0];
        if (invalidKey) {
            query = invalidKey;
            return;
        }
        const changes = rpcOptions(delta);
        app.run(async rpc => {
            const { live, temporary, different } = await saveGlobal(app, rpc, changes, remember);
            if (live) initial = displayValues(live);
            originalRemember = remember;
            hasMemory = Object.keys(rememberedOptions(rpc.profile.rpcOptions)).length > 0 || !!rpc.profile.settingHistory?.dir?.length;
            values = { ...initial, ...Object.fromEntries(different.map(key => [key, values[key]])) };
            cleared = Object.fromEntries(Object.entries(cleared).filter(([key]) => different.includes(key)));
            if (different.length) {
                app.error = t('Server returned different values', '服务器返回的值与提交值不同') + ' · ' + different.join(', ');
            } else if (remember && temporary.length) {
                app.notify(t('Applied for this session only', '仅本次运行生效') + ' · ' + temporary.join(', '));
            } else app.notify(t('Server settings updated', '已更新服务器设置'));
        });
    }
</script>

{#snippet memory()}
    {#if hasMemory}
        <Button size="sm" variant={clearPending ? 'danger' : 'ghost'} {disabled} onclick={() => {
            if (!clearPending) { clearPending = true; return; }
            app.run(async rpc => {
                await app.storeOptions(rpc, {}, originalRemember, true);
                clearPending = hasMemory = false;
            }, t('Saved settings cleared', '已清除记忆'));
        }}>{clearPending ? t('Clear', '清除') : t('Forget server settings', '清除本服务器的记忆')}</Button>
        {#if clearPending}
            <Button size="sm" onclick={() => clearPending = false}>{t('Cancel', '取消')}</Button>
        {/if}
    {/if}
{/snippet}

<ServerSettings reconnect={() => app.reconnect()} {memory} {identity} {preferences} {remember} onremember={value => remember = value} {version} endpoint={address} {features} {categories} {active} {query} {groups}
    {changedCount} {disabled}
    oncategory={id => { selected = id; query = ''; }}
    onquery={value => query = value}
    onedit={(key, value) => { delete cleared[key]; values[key] = value; }}
    onapply={save}
    onsession={() => app.run(rpc => rpc.call('saveSession'), t('Session saved', '会话已保存'))}/>
