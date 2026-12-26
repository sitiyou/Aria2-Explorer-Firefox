<script lang="ts">
    import type { Snippet } from 'svelte';
    import { MediaQuery } from 'svelte/reactivity';
    import { RefreshCw, Check, ChevronDown, Save, Search } from '@lucide/svelte';
    import { Button, EmptyState, Select, Switch, TextArea, TextInput } from './ui';
    import { t } from './text';

    export interface ServerSettingOption {
        value: string;
        label: string;
    }

    export interface ServerSettingField {
        key: string;
        label: string;
        hint?: string;
        value: string;
        kind: 'text' | 'switch' | 'select' | 'multiline' | 'password';
        options?: ServerSettingOption[];
        changed: boolean;
        toggleClear?: () => void;
        readonly: boolean;
        error?: string;
    }

    export interface ServerSettingGroup {
        id: string;
        label: string;
        fields: ServerSettingField[];
    }

    export interface ServerSettingCategory {
        id: string;
        label: string;
    }

    export interface Props {
        version: string;
        endpoint?: string;
        features?: string[];
        categories: ServerSettingCategory[];
        active: string;
        query: string;
        groups: ServerSettingGroup[];
        changedCount: number;
        disabled: boolean;
        identity: Snippet;
        preferences: Snippet;
        remember: boolean;
        onremember: (value: boolean) => void;
        memory: Snippet;
        reconnect: () => void;
        oncategory: (id: string) => void;
        onquery: (value: string) => void;
        onedit: (key: string, value: string) => void;
        onapply: () => void;
        onsession: () => void;
    }

    let {
        version,
        endpoint,
        features,
        categories,
        active,
        query,
        groups,
        changedCount,
        disabled,
        identity,
        preferences,
        remember,
        onremember,
        memory,
        reconnect,
        oncategory,
        onquery,
        onedit,
        onapply,
        onsession
    }: Props = $props();

    const uid = $props.id();
    const infoId = `ae-ss-info-${uid}`;
    const narrow = new MediaQuery('(max-width: 800px)');

    let tabListEl = $state<HTMLDivElement>();
    let contentEl = $state<HTMLDivElement>();
    let infoOpen = $state(false);
    let ssWidth = $state(900);
    let toolbarHeight = $state(52);
    let navHeight = $state(40);
    let barHeight = $state(48);
    let navFadeLeft = $state(false);
    let navFadeRight = $state(false);

    const hasInfo = $derived(Boolean(endpoint || features?.length));
    const searching = $derived(query.trim().length > 0);
    const stackedNav = $derived(narrow.current);
    const stickyOffset = $derived(toolbarHeight + (stackedNav && categories.length ? navHeight : 0));

    const searchPlaceholder = t('Search all options', '跨分类搜索参数');
    const clearSearchLabel = t('Clear search', '清除搜索');
    const serverInfoLabel = t('Server information', '服务器信息');
    const enabledFeaturesLabel = t('Enabled features', '已启用功能');

    function syncNavFade() {
        if (!tabListEl || !stackedNav) {
            navFadeLeft = false;
            navFadeRight = false;
            return;
        }
        const { scrollLeft, clientWidth, scrollWidth } = tabListEl;
        navFadeLeft = scrollLeft > 2;
        navFadeRight = scrollLeft + clientWidth < scrollWidth - 2;
    }

    function revealActiveTab() {
        if (!tabListEl || !stackedNav || searching) return;
        const activeBtn = tabListEl.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
        if (!activeBtn) return;
        const listRect = tabListEl.getBoundingClientRect();
        const btnRect = activeBtn.getBoundingClientRect();
        const viewWidth = tabListEl.clientWidth;
        const maxScroll = tabListEl.scrollWidth - viewWidth;
        if (!listRect.width || !btnRect.width || maxScroll <= 0) return;

        const btnLeft = btnRect.left - listRect.left + tabListEl.scrollLeft;
        const btnRight = btnLeft + btnRect.width;
        const clearance = 30;
        let next = tabListEl.scrollLeft;

        if (btnRect.width >= viewWidth - clearance * 2) {
            next = btnLeft - (viewWidth - btnRect.width) / 2;
        } else if (btnLeft < (next > 2 ? next + clearance : 0)) {
            next = btnLeft - clearance;
        } else if (btnRight > (next < maxScroll - 2 ? next + viewWidth - clearance : next + viewWidth)) {
            next = btnRight - viewWidth + clearance;
        }

        const rounded = Math.round(next);
        const target = rounded <= 2 ? 0 : rounded >= maxScroll - 2 ? maxScroll : rounded;
        if (target !== tabListEl.scrollLeft) tabListEl.scrollLeft = target;
    }

    $effect(() => {
        ssWidth;
        stackedNav;
        active;
        searching;
        categories.length;
        revealActiveTab();
        syncNavFade();
    });

    function scrollToContentStart() {
        if (!contentEl) return;
        const top = contentEl.getBoundingClientRect().top;
        if (top < stickyOffset) {
            window.scrollBy({ top: top - stickyOffset - 8, behavior: 'instant' });
        }
    }

    function selectCategory(id: string) {
        const same = !searching && id === active;
        oncategory(id);
        if (same) {
            revealActiveTab();
            syncNavFade();
        }
        scrollToContentStart();
    }

    function handleQuery(next: string) {
        const wasEmpty = !query.trim();
        onquery(next);
        if (wasEmpty && next.trim()) scrollToContentStart();
    }

    function handleCategoryKeydown(event: KeyboardEvent, index: number) {
        if (!categories.length) return;
        let next = -1;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % categories.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + categories.length) % categories.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = categories.length - 1;
        else return;

        event.preventDefault();
        const target = categories[next];
        if (!target) return;
        selectCategory(target.id);
        tabListEl?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus(
            stackedNav ? { preventScroll: true } : undefined
        );
    }

    function handleSubmit(event: SubmitEvent) {
        event.preventDefault();
        if (!disabled && changedCount > 0) onapply();
    }
</script>

<div
    class="ae-ss"
    bind:clientWidth={ssWidth}
    style={`--ss-sticky-top: ${toolbarHeight}px; --ss-scroll-pad: ${stickyOffset + 16}px; --ss-bar-pad: ${barHeight + 16}px`}
>
    <div class="ae-ss__toolbar" bind:clientHeight={toolbarHeight}>
        <div class="ae-ss__toolbar-inner">
            <div class="ae-ss__identity">
                {@render identity()}
                {#if hasInfo}
                    <button
                        type="button"
                        class={['ae-ss__version ae-ss__version--btn ae-mono', { 'ae-ss__version--open': infoOpen }]}
                        aria-expanded={infoOpen}
                        aria-controls={infoId}
                        title={serverInfoLabel}
                        aria-label={version ? `${serverInfoLabel} · aria2 ${version}` : serverInfoLabel}
                        onclick={() => {
                            infoOpen = !infoOpen;
                        }}
                    >
                        <span>{version ? `aria2 ${version}` : serverInfoLabel}</span>
                        <ChevronDown class="ae-ss__version-chev" size={12} aria-hidden="true" />
                    </button>
                {:else if version}
                    <span class="ae-ss__version ae-mono">aria2 {version}</span>
                {/if}
            </div>

            <div class="slim ae-ss__prefs">
                {@render preferences()}
            </div>

            <div class="ae-ss__search">
                <TextInput
                    type="search"
                    size="sm"
                    clearable
                    clearLabel={clearSearchLabel}
                    aria-label={searchPlaceholder}
                    placeholder={searchPlaceholder}
                    value={query}
                    oninput={(event) => handleQuery(event.currentTarget.value)}
                    onclear={() => handleQuery('')}
                >
                    {#snippet leading()}<Search size={14} aria-hidden="true" />{/snippet}
                </TextInput>
            </div>
        </div>

        {#if hasInfo && infoOpen}
            <div id={infoId} class="ae-ss__info" role="region" aria-label={serverInfoLabel}>
                {#if endpoint}
                    <div class="ae-ss__info-row">
                        <span class="ae-ss__info-label">{serverInfoLabel}</span>
                        <code class="ae-ss__info-endpoint ae-mono">{endpoint}</code>
                    </div>
                {/if}
                {#if features?.length}
                    <div class="ae-ss__info-row">
                        <span class="ae-ss__info-label">{enabledFeaturesLabel}</span>
                        <div class="ae-ss__features">
                            {#each features as feature (feature)}
                                <span class="ae-ss__feature ae-mono">{feature}</span>
                            {/each}
                        </div>
                    </div>
                {/if}
                <div class="ae-ss__info-row">
                    <Button type="button" variant="ghost" size="sm" onclick={reconnect}><RefreshCw size={14}/>{t('Reconnect', '重新连接')}</Button>
                    {@render memory()}
                    <Button type="button" variant="ghost" size="sm" {disabled} onclick={onsession}
                        title={t('Save download progress, not settings', '保存下载进度，不包括服务器设置')}
                        aria-label={t('Save session', '保存会话')}>
                        <Save size={14} aria-hidden="true" />
                        <span>{t('Save session', '保存会话')}</span>
                    </Button>
                </div>
            </div>
        {/if}
    </div>

    <form class="ae-ss__form" onsubmit={handleSubmit}>
        <div class={['ae-ss__layout', { 'ae-ss__layout--no-nav': !categories.length }]}>
            {#if categories.length}
                <div
                    class={[
                        'ae-ss__nav-rail',
                        { 'ae-ss__nav-rail--fade-l': navFadeLeft, 'ae-ss__nav-rail--fade-r': navFadeRight }
                    ]}
                    bind:clientHeight={navHeight}
                >
                    <div
                        bind:this={tabListEl}
                        role="tablist"
                        aria-orientation={stackedNav ? 'horizontal' : 'vertical'}
                        aria-label={t('Option categories', '参数分类')}
                        class={['ae-ss__nav', { 'ae-ss__nav--searching': searching }]}
                        onscroll={syncNavFade}
                    >
                        {#each categories as cat, idx (cat.id)}
                            {const selected = $derived(!searching && active === cat.id)}
                            <button
                                type="button"
                                role="tab"
                                title={cat.label}
                                aria-selected={selected}
                                tabindex={selected || (searching && idx === 0) ? 0 : -1}
                                class={['ae-ss__cat', { 'ae-ss__cat--active': selected }]}
                                onclick={() => selectCategory(cat.id)}
                                onkeydown={(event) => handleCategoryKeydown(event, idx)}
                            >
                                <span class="ae-ellipsis">{cat.label}</span>
                            </button>
                        {/each}
                    </div>
                </div>
            {/if}

            <div class="ae-ss__content" bind:this={contentEl}>
                {#if groups.length}
                    {#each groups as group (group.id)}
                        <section class="ae-ss__group" aria-labelledby={`ae-ss-g-${uid}-${group.id}`}>
                            <div class="ae-ss__group-head">
                                <h3 id={`ae-ss-g-${uid}-${group.id}`} class="ae-ss__group-title">{group.label}</h3>
                            </div>
                            <div class="ae-ss__list">
                                {#each group.fields as field (field.key)}
                                    {const fieldId = $derived(`ae-ss-f-${uid}-${field.key}`)}
                                    {const errorId = $derived(`ae-ss-e-${uid}-${field.key}`)}
                                    <div
                                        class={[
                                            'ae-ss__row',
                                            {
                                                'ae-ss__row--changed': field.changed,
                                                'ae-ss__row--readonly': field.readonly,
                                                'ae-ss__row--switch': field.kind === 'switch',
                                                'ae-ss__row--multiline': field.kind === 'multiline',
                                                'ae-ss__row--error': !!field.error
                                            }
                                        ]}
                                    >
                                        <div class="ae-ss__meta">
                                            <div class="ae-ss__label-line">
                                                {#if field.kind === 'switch'}
                                                    <span class="ae-ss__label">{field.label}</span>
                                                {:else}
                                                    <label class="ae-ss__label" for={fieldId}>{field.label}</label>
                                                {/if}
                                                {#if field.changed}
                                                    <span class="ae-ss__flag ae-ss__flag--changed">{t('Modified', '已修改')}</span>
                                                {/if}
                                                {#if field.readonly}
                                                    <span class="ae-ss__flag">{t('Read-only', '只读')}</span>
                                                {/if}
                                            </div>
                                            {#if field.label !== field.key}
                                                <code class="ae-ss__key ae-mono">{field.key}</code>
                                            {/if}
                                            {#if field.hint}
                                                <p class="ae-ss__hint">{field.hint}</p>
                                            {/if}
                                        </div>

                                        <div class={['ae-ss__control', { 'ae-ss__control--switch': field.kind === 'switch' }]}>
                                            {#if field.kind === 'switch'}
                                                <input type="hidden" name={field.key} value={field.value} {disabled} />
                                                <Switch
                                                    checked={field.value === 'true'}
                                                    disabled={disabled || field.readonly}
                                                    aria-label={field.label}
                                                    aria-invalid={!!field.error || undefined}
                                                    aria-describedby={field.error ? errorId : undefined}
                                                    onchange={(next) => onedit(field.key, next ? 'true' : 'false')}
                                                />
                                            {:else if field.kind === 'select'}
                                                <Select
                                                    id={fieldId}
                                                    name={field.key}
                                                    options={field.options ?? []}
                                                    value={field.value}
                                                    disabled={disabled || field.readonly}
                                                    invalid={!!field.error}
                                                    ariaLabel={field.label}
                                                    aria-describedby={field.error ? errorId : undefined}
                                                    onchange={(next) => onedit(field.key, next)}
                                                />
                                            {:else if field.kind === 'multiline'}
                                                <TextArea
                                                    id={fieldId}
                                                    name={field.key}
                                                    rows={3}
                                                    mono
                                                    spellcheck={false}
                                                    {disabled}
                                                    readonly={field.readonly}
                                                    invalid={!!field.error}
                                                    aria-describedby={field.error ? errorId : undefined}
                                                    value={field.value}
                                                    oninput={(event) => onedit(field.key, event.currentTarget.value)}
                                                />
                                            {:else}
                                                <TextInput
                                                    type={field.kind === 'password' ? 'password' : 'text'}
                                                    autocomplete={field.kind === 'password' ? 'new-password' : 'off'}
                                                    id={fieldId}
                                                    name={field.key}
                                                    spellcheck={false}
                                                    {disabled}
                                                    readonly={field.readonly}
                                                    invalid={!!field.error}
                                                    aria-describedby={field.error ? errorId : undefined}
                                                    value={field.value}
                                                    oninput={(event) => onedit(field.key, event.currentTarget.value)}
                                                />
                                            {/if}
                                            {#if field.toggleClear && !field.readonly}
                                                <Button size="sm" variant={field.changed && !field.value ? 'danger' : 'ghost'} {disabled} onclick={field.toggleClear}>
                                                    {field.changed && !field.value ? t('Cancel', '取消') : t('Clear', '清除')}
                                                </Button>
                                            {/if}
                                            {#if field.error}
                                                <p id={errorId} class="ae-ss__error" role="alert">{field.error}</p>
                                            {/if}
                                        </div>
                                    </div>
                                {/each}
                            </div>
                        </section>
                    {/each}
                {:else}
                    <div class="ae-ss__empty">
                        <EmptyState
                            illustration="search"
                            compact
                            title={searching ? t('No matching options', '没有匹配的参数') : t('No options available', '暂无可配置参数')}
                            description={searching ? t('Try another keyword or clear the search filter.', '请尝试其他关键词或清除筛选。') : undefined}
                        >
                            {#snippet actions()}
                                {#if searching}
                                    <Button variant="secondary" size="sm" onclick={() => handleQuery('')}>
                                        {clearSearchLabel}
                                    </Button>
                                {/if}
                            {/snippet}
                        </EmptyState>
                    </div>
                {/if}
            </div>
        </div>

        <div class={['ae-ss__bar', { 'ae-ss__bar--dirty': changedCount > 0 }]} bind:clientHeight={barHeight}>
            <div class="ae-ss__bar-inner">
                <Switch data-remember checked={remember} {disabled} onchange={onremember}
                    label={t('Remember settings', '记住设置')}
                    title={t('Restore these settings on connection', '重新连接时自动恢复这些设置')}/>
                {#if changedCount > 0}
                    <span class="ae-ss__pending ae-num">
                        {changedCount} {t(changedCount === 1 ? 'unsaved change' : 'unsaved changes', '项未保存')}
                    </span>
                {/if}
                <div class="ae-ss__bar-actions">
                    <Button
                        type="submit"
                        title={remember ? undefined : t('Apply until aria2 restarts', '仅在 aria2 重启前生效')}
                        variant={changedCount > 0 ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={disabled || changedCount === 0}
                    >
                        <Check size={14} aria-hidden="true" />
                        <span>{remember ? t('Save', '保存') : t('Apply changes', '应用更改')}</span>
                        {#if changedCount > 0}
                            <span class="ae-ss__apply-count ae-num">{changedCount}</span>
                        {/if}
                    </Button>
                </div>
            </div>
        </div>
    </form>
</div>

<style>
    :global(html:has(.workspace.settings-page)) {
        scroll-padding-top: 112px;
        scroll-padding-bottom: 64px;
    }

    :global(.workspace.settings-page) {
        background-color: var(--ae-paper);
        max-width: none;
        padding: 0;
        display: flex;
        flex-direction: column;
        min-height: 100dvh;
    }

    :global(.workspace.settings-page > .banner) {
        margin: 10px clamp(12px, 3vw, 36px) 0;
    }

    .ae-ss {
        container-type: inline-size;
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        background-color: var(--ae-paper);
    }

    .ae-ss__toolbar {
        position: sticky;
        top: 0;
        z-index: 20;
        background-color: var(--ae-paper);
        border-bottom: 1.5px solid var(--ae-edge);
        padding: 10px clamp(12px, 3vw, 36px);
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .ae-ss__toolbar-inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px 14px;
        flex-wrap: wrap;
        max-width: 1080px;
        width: 100%;
    }

    .ae-ss__identity {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1 1 auto;
    }

    .ae-ss__identity :global(h1) {
        margin: 0;
        font-size: 18px;
        font-weight: 680;
        letter-spacing: -0.02em;
        color: var(--ae-ink);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
    }

    .ae-ss__identity :global(.slim) {
        min-width: 0;
        flex: 0 1 auto;
        overflow: hidden;
    }

    .ae-ss__identity :global(.ae-server) {
        max-width: 100%;
        min-width: 0;
    }

    .ae-ss__prefs {
        flex: none;
        margin-left: auto;
    }

    .ae-ss__version {
        display: inline-flex;
        align-items: center;
        padding: 2px 7px;
        border: 1px solid var(--ae-border);
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-ground);
        font-size: 12px;
        font-weight: 560;
        color: var(--ae-ink-2);
        white-space: nowrap;
        flex: none;
    }

    .ae-ss__version--btn {
        gap: 4px;
        padding: 3px 8px;
        border: 1.5px solid var(--ae-edge);
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-paper);
        box-shadow: var(--ae-shadow-key);
        cursor: pointer;
        transition:
            transform var(--ae-dur-fast) var(--ae-ease),
            background-color var(--ae-dur-fast) var(--ae-ease),
            color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-ss__version--btn:hover {
        background-color: var(--ae-paper-hover);
        border-color: var(--ae-accent);
        color: var(--ae-accent-ink);
        transform: translateY(-1px);
        box-shadow: var(--ae-shadow-key-hover);
    }

    .ae-ss__version--open {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
        box-shadow: 0 1px 0 var(--ae-accent-line);
    }

    .ae-ss__version--btn:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 2px;
    }

    .ae-ss__version--btn :global(.ae-ss__version-chev) {
        flex: none;
        transition: transform var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-ss__version--open :global(.ae-ss__version-chev) {
        transform: rotate(180deg);
    }

    .ae-ss__search {
        width: min(260px, 100%);
        flex: 0 1 260px;
    }

    .ae-ss__info {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 9px 12px;
        max-width: 1080px;
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-ground);
        border: 1.5px solid var(--ae-border);
        font-size: 12px;
        color: var(--ae-ink-2);
        min-width: 0;
    }

    .ae-ss__info-row {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 4px 10px;
        min-width: 0;
    }

    .ae-ss__info-label {
        font-size: 11.5px;
        font-weight: 650;
        color: var(--ae-ink-muted);
        white-space: nowrap;
        flex: none;
    }

    .ae-ss__info-endpoint {
        font-size: 12px;
        color: var(--ae-ink);
        overflow-wrap: anywhere;
    }

    .ae-ss__features {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 6px;
        min-width: 0;
    }

    .ae-ss__feature {
        display: inline-flex;
        align-items: center;
        padding: 1px 6px;
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-paper);
        border: 1px solid var(--ae-edge);
        color: var(--ae-ink-2);
        font-size: 11px;
        line-height: 1.45;
        overflow-wrap: anywhere;
    }

    .ae-ss__form {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
    }

    .ae-ss__layout {
        display: grid;
        grid-template-columns: 184px minmax(0, 1fr);
        align-items: stretch;
        gap: 0 28px;
        flex: 1;
        width: 100%;
        max-width: 1152px;
        padding: 0 clamp(12px, 3vw, 36px);
        min-width: 0;
    }

    .ae-ss__layout--no-nav {
        grid-template-columns: minmax(0, 1fr);
    }

    .ae-ss__nav-rail {
        border-right: 1.5px solid var(--ae-border);
        padding-right: 14px;
        min-width: 0;
    }

    .ae-ss__nav {
        position: sticky;
        top: var(--ss-sticky-top, 52px);
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 16px 0 24px;
        max-height: calc(100dvh - var(--ss-sticky-top, 52px) - var(--ss-bar-pad, 52px));
        overflow-y: auto;
        scrollbar-width: thin;
        min-width: 0;
    }

    .ae-ss__nav--searching .ae-ss__cat {
        opacity: 0.72;
    }

    .ae-ss__cat {
        position: relative;
        display: flex;
        align-items: center;
        width: 100%;
        min-height: 34px;
        padding: 5px 10px 5px 11px;
        border: 1px solid transparent;
        border-radius: var(--ae-radius-sm);
        background: transparent;
        color: var(--ae-ink-muted);
        font-family: var(--ae-font-sans);
        font-size: 13.5px;
        font-weight: 560;
        text-align: left;
        cursor: pointer;
        transition:
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-ss__cat:hover {
        background-color: var(--ae-well);
        color: var(--ae-ink);
    }

    .ae-ss__cat--active,
    .ae-ss__cat--active:hover {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
        font-weight: 660;
        box-shadow: 0 1px 0 var(--ae-accent-line);
    }

    .ae-ss__cat--active::before {
        content: "";
        position: absolute;
        left: -1px;
        top: 5px;
        bottom: 5px;
        width: 3px;
        border-radius: 0 2px 2px 0;
        background-color: var(--ae-accent);
    }

    .ae-ss__cat:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: -2px;
    }

    .ae-ss__content {
        display: flex;
        flex-direction: column;
        gap: 28px;
        padding: 18px 0 36px;
        min-width: 0;
        max-width: 860px;
    }

    .ae-ss__group {
        display: flex;
        flex-direction: column;
        min-width: 0;
        scroll-margin-top: var(--ss-scroll-pad, 68px);
    }

    .ae-ss__group-head {
        padding: 0 0 8px;
        border-bottom: 1.5px solid var(--ae-edge);
    }

    .ae-ss__group-title {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        margin: 0;
        font-size: 15px;
        font-weight: 700;
        letter-spacing: -0.01em;
        color: var(--ae-ink);
    }

    .ae-ss__group-title::before {
        content: "";
        display: inline-block;
        width: 6px;
        height: 6px;
        border-radius: 1.5px;
        background-color: var(--ae-accent);
        flex: none;
    }

    .ae-ss__list {
        display: flex;
        flex-direction: column;
    }

    .ae-ss__row {
        display: grid;
        grid-template-columns: minmax(0, 1.15fr) minmax(210px, 0.85fr);
        align-items: center;
        gap: 10px 28px;
        padding: 15px 10px;
        margin-inline: -10px;
        border-bottom: 1px dashed var(--ae-stitch);
        scroll-margin-top: var(--ss-scroll-pad, 68px);
        scroll-margin-bottom: var(--ss-bar-pad, 64px);
        transition: background-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-ss__row :global(:is(input, textarea, button, [tabindex])) {
        scroll-margin-top: var(--ss-scroll-pad, 68px);
        scroll-margin-bottom: var(--ss-bar-pad, 64px);
    }

    .ae-ss__row:last-child {
        border-bottom: 0;
    }

    .ae-ss__row--multiline {
        align-items: start;
    }

    .ae-ss__row--changed {
        background-color: var(--ae-accent-wash);
        box-shadow: inset 3px 0 0 var(--ae-accent);
    }

    .ae-ss__row--error {
        background-color: var(--ae-danger-wash);
        box-shadow: inset 3px 0 0 var(--ae-danger);
    }

    .ae-ss__meta {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }

    .ae-ss__label-line {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 4px 8px;
    }

    .ae-ss__label {
        font-size: 14px;
        font-weight: 600;
        color: var(--ae-ink);
        line-height: 1.4;
        overflow-wrap: anywhere;
    }

    .ae-ss__flag {
        display: inline-flex;
        align-items: center;
        padding: 1px 5px;
        border: 1px solid var(--ae-border);
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-well);
        font-size: 11.5px;
        font-weight: 640;
        line-height: 1.3;
        color: var(--ae-ink-muted);
    }

    .ae-ss__flag--changed {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
    }

    .ae-ss__key {
        width: fit-content;
        max-width: 100%;
        font-size: 12.5px;
        line-height: 1.35;
        color: var(--ae-ink-subtle);
        overflow-wrap: anywhere;
    }

    .ae-ss__hint {
        margin: 2px 0 0;
        font-size: 13px;
        line-height: 1.5;
        color: var(--ae-ink-muted);
        overflow-wrap: anywhere;
    }

    .ae-ss__control {
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 0;
    }

    .ae-ss__control--switch {
        align-items: flex-end;
    }

    .ae-ss__error {
        margin: 0;
        font-size: 12px;
        font-weight: 560;
        line-height: 1.4;
        color: var(--ae-danger-ink);
        overflow-wrap: anywhere;
    }

    .ae-ss__empty {
        padding: 20px 0;
    }

    .ae-ss__bar {
        position: sticky;
        bottom: 0;
        z-index: 18;
        margin-top: auto;
        background-color: var(--ae-paper);
        border-top: 1.5px solid var(--ae-edge);
        padding: 8px clamp(12px, 3vw, 36px);
    }

    .ae-ss__bar--dirty {
        border-top-color: var(--ae-accent);
    }

    .ae-ss__bar-inner {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 8px 12px;
        max-width: 1080px;
        width: 100%;
    }

    .ae-ss__pending {
        margin-right: auto;
        font-size: 12.5px;
        font-weight: 650;
        color: var(--ae-accent-ink);
        white-space: nowrap;
    }

    .ae-ss__bar-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        align-items: center;
        gap: 6px;
        margin-left: auto;
    }

    @container (max-width: 520px) {
        .ae-ss__pending { display: none; }
    }

    .ae-ss__apply-count {
        display: inline-grid;
        place-items: center;
        min-width: 17px;
        height: 17px;
        padding-inline: 4px;
        border-radius: var(--ae-radius-xs);
        background-color: rgba(255, 255, 255, 0.24);
        font-family: var(--ae-font-mono);
        font-size: 11px;
        font-weight: 700;
    }

    @container manager (max-width: 800px) {
        .ae-ss__toolbar {
            padding: 8px 12px;
            gap: 8px;
        }

        .ae-ss__toolbar-inner {
            gap: 8px 6px;
        }

        .ae-ss__identity {
            flex: 1 1 0;
            gap: 6px;
        }

        .ae-ss__identity :global(h1) {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }

        .ae-ss__search {
            order: 3;
            flex: 1 0 100%;
            width: 100%;
        }

        .ae-ss__layout {
            grid-template-columns: minmax(0, 1fr);
            gap: 0;
            padding: 0;
        }

        .ae-ss__nav-rail {
            position: sticky;
            top: var(--ss-sticky-top, 52px);
            z-index: 15;
            padding: 0;
            border-right: 0;
            border-bottom: 1.5px solid var(--ae-edge);
            background-color: var(--ae-paper);
        }

        .ae-ss__nav-rail::before,
        .ae-ss__nav-rail::after {
            content: "";
            position: absolute;
            top: 0;
            bottom: 0;
            width: 24px;
            pointer-events: none;
            z-index: 2;
            opacity: 0;
            transition: opacity var(--ae-dur-fast) var(--ae-ease);
        }

        .ae-ss__nav-rail::before {
            left: 0;
            background: linear-gradient(90deg, var(--ae-paper) 20%, transparent);
        }

        .ae-ss__nav-rail::after {
            right: 0;
            background: linear-gradient(270deg, var(--ae-paper) 20%, transparent);
        }

        .ae-ss__nav-rail--fade-l::before,
        .ae-ss__nav-rail--fade-r::after {
            opacity: 1;
        }

        .ae-ss__nav {
            position: static;
            flex-direction: row;
            align-items: center;
            gap: 4px;
            padding: 7px 12px;
            max-height: none;
            overflow-x: auto;
            overflow-y: hidden;
            scrollbar-width: none;
        }

        .ae-ss__nav::-webkit-scrollbar {
            display: none;
        }

        .ae-ss__cat {
            width: auto;
            flex: none;
            min-height: 28px;
            padding: 4px 10px;
            font-size: 12.5px;
            white-space: nowrap;
        }

        .ae-ss__cat--active::before {
            display: none;
        }

        .ae-ss__cat--active,
        .ae-ss__cat--active:hover {
            box-shadow: inset 0 -2px 0 var(--ae-accent);
        }

        .ae-ss__content {
            padding: 14px 12px 28px;
            max-width: none;
        }
    }

    @container (max-width: 680px) {
        .ae-ss__group-title {
            font-size: 14.5px;
        }

        .ae-ss__meta {
            gap: 2px;
        }

        .ae-ss__label {
            font-size: 13.5px;
        }

        .ae-ss__key {
            font-size: 12px;
        }

        .ae-ss__hint {
            font-size: 12.5px;
            line-height: 1.45;
        }

        .ae-ss__row:not(.ae-ss__row--switch) {
            grid-template-columns: minmax(0, 1fr);
            gap: 7px;
            padding: 11px 8px;
            margin-inline: -8px;
        }

        .ae-ss__row--switch {
            grid-template-columns: minmax(0, 1fr) auto;
            gap: 12px;
            padding: 11px 8px;
            margin-inline: -8px;
        }

        .ae-ss__bar {
            padding: 8px 12px;
        }
    }
</style>
