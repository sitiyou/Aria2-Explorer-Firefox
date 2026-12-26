<script lang="ts">
    import { Select, Switch, TextInput } from './ui';
    import { t, labels } from './text';

    export interface LanguageOption {
        value: string;
        label: string;
    }

    export interface Props {
        language: string;
        languages: LanguageOption[];
        interval: string;
        shortcuts: boolean;
        cleanRetry: boolean;
        pauseRetry?: boolean;
        startPage?: string;
        afterNew?: string;
        afterRetry?: string;
        title?: string;
        onedit: (key: string, value: string | boolean) => void;
    }

    let {
        language,
        languages,
        interval,
        shortcuts,
        cleanRetry,
        pauseRetry = false,
        startPage = 'all',
        afterNew = 'default',
        afterRetry = 'default',
        title = '${title}',
        onedit
    }: Props = $props();

    const pages = (['all', 'downloading', 'waiting', 'stopped'] as const).map(value => ({ value, label: labels[value] }));
    const destinations = [
        { value: 'default', label: t('Default', '默认') },
        ...(['all', 'downloading', 'waiting', 'detail'] as const).map(value => ({ value, label: labels[value] }))
    ];
    const intervalOptions = [
        { value: '1000', label: t('1s', '1 秒') },
        { value: '1500', label: t('1.5s', '1.5 秒') },
        { value: '3000', label: t('3s', '3 秒') },
        { value: '5000', label: t('5s', '5 秒') },
        { value: '10000', label: t('10s', '10 秒') }
    ];
</script>

<div class="ae-pref">
    <div class="ae-pref__row ae-pref__row--select">
        <span class="ae-pref__label">{t('Interface language', '界面语言')}</span>
        <div class="ae-pref__select">
            <Select
                size="sm"
                value={language}
                options={languages}
                ariaLabel={t('Interface language', '界面语言')}
                onchange={(next) => onedit('language', next)}
            />
        </div>
    </div>

    <div class="ae-pref__row ae-pref__row--select">
        <span class="ae-pref__label">{t('Refresh interval', '刷新间隔')}</span>
        <div class="ae-pref__select">
            <Select
                size="sm"
                value={interval}
                options={intervalOptions}
                ariaLabel={t('Refresh interval', '刷新间隔')}
                onchange={(next) => onedit('interval', next)}
            />
        </div>
    </div>

    {#each [
        { key: 'startPage', label: t('Initial task list', '默认任务列表'), value: startPage },
        { key: 'afterNew', label: t('After adding a task', '新建任务后'), value: afterNew },
        { key: 'afterRetry', label: t('After retrying', '重试任务后'), value: afterRetry }
    ] as item}
        <div class="ae-pref__row ae-pref__row--select">
            <span class="ae-pref__label">{item.label}</span>
            <div class="ae-pref__select">
                <Select value={item.value} options={item.key === 'startPage' ? pages : destinations} ariaLabel={item.label} onchange={value => onedit(item.key, value)}/>
            </div>
        </div>
    {/each}
    <div class="ae-pref__row ae-pref__row--select">
        <label class="ae-pref__label" for="manager-title">{t('Window title', '窗口标题')}</label>
        <div class="ae-pref__select">
            <TextInput id="manager-title" value={title} maxlength={160} placeholder="Aria2 Explorer"
                oninput={event => onedit('title', event.currentTarget.value)}/>
        </div>
    </div>
    <div class="variables">
        {#each ['downspeed', 'upspeed', 'server', 'title'] as variable}
            <button type="button" onclick={() => onedit('title', (title + ' ${' + variable + '}').trim().slice(0,160))}>{'${' + variable + '}'}</button>
        {/each}
    </div>
    <div class="ae-pref__row ae-pref__row--switch">
        <span class="ae-pref__label">{t('Keyboard shortcuts', '启用快捷键')}</span>
        <Switch
            checked={shortcuts}
            aria-label={t('Keyboard shortcuts', '启用快捷键')}
            onchange={(next) => onedit('shortcuts', next)}
        />
    </div>

    <div class="ae-pref__row ae-pref__row--switch">
        <span class="ae-pref__label">{t('Pause retried tasks', '重试后先暂停')}</span>
        <Switch checked={pauseRetry} aria-label={t('Pause retried tasks', '重试后先暂停')}
            onchange={next => onedit('pauseRetry', next)}/>
    </div>
    <div class="ae-pref__row ae-pref__row--switch">
        <span class="ae-pref__label">{t('Remove old task after retry', '重试成功后移除旧任务')}</span>
        <Switch
            checked={cleanRetry}
            aria-label={t('Remove old task after retry', '重试成功后移除旧任务')}
            onchange={(next) => onedit('cleanRetry', next)}
        />
    </div>
</div>

<style>
    .variables { display: flex; flex-wrap: wrap; gap: 6px 10px; justify-content: end; }
    .variables button { font: 12px var(--ae-font-mono); color: var(--ae-accent-ink); background: none; border: 0; padding: 2px; cursor: pointer; }
    .variables button:hover { text-decoration: underline; }
    .ae-pref {
        container-type: inline-size;
        display: flex;
        flex-direction: column;
        border-top: 1px dashed var(--ae-stitch);
        margin-top: 4px;
        padding-top: 2px;
    }

    .ae-pref__row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        min-height: 38px;
        padding: 6px 0;
        border-bottom: 1px dashed var(--ae-stitch);
        font-size: 13px;
        color: var(--ae-ink);
    }

    .ae-pref__row:last-child {
        border-bottom: 0;
        padding-bottom: 0;
    }

    .ae-pref__row--switch :global(.ae-switch-field) {
        flex: none;
    }

    .ae-pref__label {
        min-width: 0;
        flex: 1 1 0;
        line-height: 1.4;
        overflow-wrap: anywhere;
    }

    .ae-pref__select {
        flex: 0 1 176px;
        min-width: 124px;
        max-width: 100%;
    }

    @container (max-width: 340px) {
        .ae-pref__row--select {
            flex-wrap: wrap;
            gap: 6px 10px;
        }

        .ae-pref__row--select .ae-pref__label {
            flex: 1 0 100%;
        }

        .ae-pref__select {
            flex: 1 0 100%;
            width: 100%;
        }
    }
</style>
