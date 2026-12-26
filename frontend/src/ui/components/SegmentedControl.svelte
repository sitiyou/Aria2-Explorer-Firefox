<script lang="ts" generics="T extends string">
    import type { Component } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';

    export interface SegmentOption<K extends string = string> {
        value: K;
        label: string;
        icon?: Component<{ size?: number | string; 'aria-hidden'?: boolean | 'true' }>;
        disabled?: boolean;
    }

    export interface Props<K extends string = string> extends Omit<HTMLAttributes<HTMLDivElement>, 'onchange'> {
        options: readonly SegmentOption<K>[];
        value: K;
        size?: 'sm' | 'md';
        block?: boolean;
        ariaLabel?: string;
        onchange?: (value: K) => void;
    }

    let {
        options,
        value = $bindable(),
        size = 'md',
        block = false,
        ariaLabel,
        onchange,
        class: className = '',
        ...rest
    }: Props<T> = $props();

    let groupEl: HTMLDivElement | undefined;

    function select(next: T) {
        value = next;
        onchange?.(next);
    }

    function handleKeydown(event: KeyboardEvent, currentIndex: number) {
        const enabledIndices = options
            .map((opt, idx) => (opt.disabled ? -1 : idx))
            .filter((idx) => idx >= 0);
        if (!enabledIndices.length) return;

        const pos = enabledIndices.indexOf(currentIndex);
        let targetIndex = -1;

        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            targetIndex = enabledIndices[(pos + 1) % enabledIndices.length];
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            targetIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
        } else if (event.key === 'Home') {
            targetIndex = enabledIndices[0];
        } else if (event.key === 'End') {
            targetIndex = enabledIndices[enabledIndices.length - 1];
        } else {
            return;
        }

        event.preventDefault();
        const nextOpt = options[targetIndex];
        if (!nextOpt) return;
        select(nextOpt.value);
        const radios = groupEl?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
        radios?.[targetIndex]?.focus();
    }
</script>

<div
    bind:this={groupEl}
    role="radiogroup"
    aria-label={ariaLabel}
    class={['ae-seg', `ae-seg--${size}`, { 'ae-seg--block': block }, className]}
    {...rest}
>
    {#each options as opt, index (opt.value)}
        {const checked = $derived(value === opt.value)}
        {const Icon = $derived(opt.icon)}
        <button
            type="button"
            role="radio"
            aria-checked={checked}
            tabindex={checked ? 0 : -1}
            disabled={opt.disabled}
            class={['ae-seg__item', { 'ae-seg__item--active': checked }]}
            onclick={() => select(opt.value)}
            onkeydown={(e) => handleKeydown(e, index)}
        >
            {#if Icon}
                <Icon size={size === 'sm' ? 13 : 15} aria-hidden="true" />
            {/if}
            <span class="ae-ellipsis">{opt.label}</span>
        </button>
    {/each}
</div>

<style>
    .ae-seg {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 3px;
        width: fit-content;
        justify-self: start;
        max-width: 100%;
        padding: 3px;
        border-radius: var(--ae-radius-md);
        background-color: var(--ae-well);
        border: 1.5px solid var(--ae-border);
        box-shadow: inset 0 1px 0 rgba(18, 28, 45, 0.06);
    }

    .ae-seg--block {
        display: grid;
        width: 100%;
        justify-self: stretch;
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
    }

    .ae-seg__item {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-width: 0;
        border: 1px solid transparent;
        border-radius: var(--ae-radius-xs);
        background-color: transparent;
        color: var(--ae-ink-muted);
        font-family: var(--ae-font-sans);
        font-weight: 580;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        transition:
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-seg--sm .ae-seg__item {
        height: 26px;
        padding-inline: 10px;
        font-size: 12px;
    }

    .ae-seg--md .ae-seg__item {
        height: 30px;
        padding-inline: 12px;
        font-size: 13px;
    }

    .ae-seg__item:hover:not(:disabled) {
        color: var(--ae-ink);
    }

    .ae-seg__item--active {
        background-color: var(--ae-paper);
        border-color: var(--ae-edge);
        color: var(--ae-accent-ink);
        font-weight: 660;
        box-shadow: var(--ae-shadow-key);
    }

    .ae-seg__item--active :global(svg) {
        color: var(--ae-accent-ink);
    }

    .ae-seg__item:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 1px;
    }

    .ae-seg__item:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }

    @media (forced-colors: active) {
        .ae-seg__item--active {
            border: 2px solid Highlight;
        }
    }
</style>
