<script lang="ts" generics="T extends string">
    import type { Component } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';
    import CountBadge from './CountBadge.svelte';

    export interface TabItem<K extends string = string> {
        id: K;
        label: string;
        shortLabel?: string;
        count?: number;
        icon?: Component<{ size?: number | string; 'aria-hidden'?: boolean | 'true' }>;
        disabled?: boolean;
    }

    export interface Props<K extends string = string> extends Omit<HTMLAttributes<HTMLDivElement>, 'onselect'> {
        items: readonly TabItem<K>[];
        value: K;
        variant?: 'ledger' | 'folder';
        compact?: boolean;
        stretch?: boolean;
        ariaLabel?: string;
        idPrefix?: string;
        panelId?: string;
        onselect?: (id: K) => void;
    }

    let {
        items,
        value = $bindable(),
        variant = 'ledger',
        compact = false,
        stretch = false,
        ariaLabel,
        idPrefix,
        panelId,
        onselect,
        class: className = '',
        ...rest
    }: Props<T> = $props();

    let listEl: HTMLDivElement | undefined;

    function choose(id: T) {
        value = id;
        onselect?.(id);
    }

    function handleKeydown(event: KeyboardEvent, currentIndex: number) {
        const enabledIndices = items
            .map((item, idx) => (item.disabled ? -1 : idx))
            .filter((idx) => idx >= 0);
        if (!enabledIndices.length) return;

        const pos = enabledIndices.indexOf(currentIndex);
        let targetIndex = -1;

        if (event.key === 'ArrowRight') {
            targetIndex = enabledIndices[(pos + 1) % enabledIndices.length];
        } else if (event.key === 'ArrowLeft') {
            targetIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
        } else if (event.key === 'Home') {
            targetIndex = enabledIndices[0];
        } else if (event.key === 'End') {
            targetIndex = enabledIndices[enabledIndices.length - 1];
        } else {
            return;
        }

        event.preventDefault();
        const targetItem = items[targetIndex];
        if (!targetItem) return;
        choose(targetItem.id);
        const buttons = listEl?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
        buttons?.[targetIndex]?.focus();
    }
</script>

<div
    bind:this={listEl}
    role="tablist"
    aria-label={ariaLabel}
    class={[
        'ae-tabs',
        `ae-tabs--${variant}`,
        { 'ae-tabs--compact': compact, 'ae-tabs--stretch': stretch },
        className
    ]}
    {...rest}
>
    {#each items as item, index (item.id)}
        {const selected = $derived(value === item.id)}
        {const Icon = $derived(item.icon)}
        <button
            type="button"
            role="tab"
            id={idPrefix ? `${idPrefix}-tab-${item.id}` : undefined}
            aria-controls={panelId}
            aria-selected={selected}
            tabindex={selected ? 0 : -1}
            disabled={item.disabled}
            data-tab-id={item.id}
            class={['ae-tab', { 'ae-tab--active': selected }]}
            onclick={() => choose(item.id)}
            onkeydown={(e) => handleKeydown(e, index)}
        >
            {#if Icon && !compact}
                <Icon size={14} aria-hidden="true" />
            {/if}
            <span class="ae-tab__label">{compact && item.shortLabel ? item.shortLabel : item.label}</span>
            {#if item.count !== undefined}
                <CountBadge count={item.count} variant={selected ? 'accent' : 'quiet'} size={compact ? 'xs' : 'sm'} />
            {/if}
        </button>
    {/each}
</div>

<style>
    .ae-tabs {
        display: flex;
        align-items: flex-end;
        gap: 2px;
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
    }

    .ae-tabs::-webkit-scrollbar {
        display: none;
    }

    .ae-tabs--ledger {
        border-bottom: 1.5px solid var(--ae-border);
        padding-inline: 2px;
    }

    .ae-tabs--folder {
        border-bottom: 1.5px solid var(--ae-edge);
        gap: 4px;
        padding-top: 2px;
    }

    .ae-tabs--stretch .ae-tab {
        flex: 1 0 auto;
    }

    .ae-tab {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        flex: none;
        height: 34px;
        padding-inline: 11px;
        border: 0;
        background-color: transparent;
        color: var(--ae-ink-muted);
        font-family: var(--ae-font-sans);
        font-size: 13px;
        font-weight: 580;
        white-space: nowrap;
        cursor: pointer;
        transition:
            color var(--ae-dur-fast) var(--ae-ease),
            background-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-tabs--compact .ae-tab {
        height: 32px;
        padding-inline: 8px;
        font-size: 12px;
        gap: 5px;
    }

    .ae-tab:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: -2px;
        border-radius: var(--ae-radius-xs);
    }

    .ae-tab:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }

    .ae-tabs--ledger .ae-tab:hover:not(:disabled) {
        color: var(--ae-ink);
        background-color: var(--ae-well);
        border-radius: var(--ae-radius-xs) var(--ae-radius-xs) 0 0;
    }

    .ae-tabs--ledger .ae-tab--active {
        color: var(--ae-accent-ink);
        font-weight: 660;
    }

    .ae-tabs--ledger .ae-tab--active::after {
        content: "";
        position: absolute;
        left: 2px;
        right: 2px;
        bottom: -1.5px;
        height: 3px;
        background-color: var(--ae-accent);
    }

    .ae-tabs--folder .ae-tab {
        height: 32px;
        border-radius: var(--ae-radius-sm) var(--ae-radius-md) 0 0;
        background-color: transparent;
    }

    .ae-tabs--folder .ae-tab:hover:not(:disabled) {
        background-color: var(--ae-well);
        color: var(--ae-ink);
    }

    .ae-tabs--folder .ae-tab--active {
        background-color: var(--ae-paper);
        color: var(--ae-accent-ink);
        font-weight: 680;
        box-shadow:
            inset 0 2.5px 0 var(--ae-accent),
            inset 1.5px 0 0 var(--ae-edge),
            inset -1.5px 0 0 var(--ae-edge);
    }

    @media (forced-colors: active) {
        .ae-tab--active {
            border-bottom: 3px solid Highlight;
        }
    }
</style>
