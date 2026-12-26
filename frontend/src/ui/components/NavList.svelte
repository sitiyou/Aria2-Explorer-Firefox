<script lang="ts" generics="T extends string">
    import type { Component } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';
    import CountBadge from './CountBadge.svelte';

    export interface NavItem<K extends string = string> {
        id: K;
        label: string;
        count?: number;
        icon?: Component<{ size?: number | string; 'aria-hidden'?: boolean | 'true' }>;
        trailingIcon?: Component<{ size?: number | string; 'aria-hidden'?: boolean | 'true' }>;
        disabled?: boolean;
    }

    export interface Props<K extends string = string> extends Omit<HTMLAttributes<HTMLElement>, 'onselect'> {
        items: readonly NavItem<K>[];
        value?: K;
        heading?: string;
        ariaLabel?: string;
        onselect?: (id: K) => void;
    }

    let {
        items,
        value,
        heading,
        ariaLabel,
        onselect,
        class: className = '',
        ...rest
    }: Props<T> = $props();
</script>

<nav aria-label={ariaLabel ?? heading} class={['ae-nav', className]} {...rest}>
    {#if heading}
        <div class="ae-nav__heading">{heading}</div>
    {/if}
    <div class="ae-nav__list">
        {#each items as item (item.id)}
            {const active = $derived(value === item.id)}
            {const Icon = $derived(item.icon)}
            {const TrailingIcon = $derived(item.trailingIcon)}
            <button
                type="button"
                class={['ae-nav__item', { 'ae-nav__item--active': active }]}
                aria-current={active ? 'page' : undefined}
                disabled={item.disabled}
                data-nav-id={item.id}
                onclick={() => onselect?.(item.id)}
            >
                {#if Icon}
                    <span class="ae-nav__icon" aria-hidden="true">
                        <Icon size={16} aria-hidden="true" />
                    </span>
                {/if}
                <span class="ae-nav__label ae-ellipsis">{item.label}</span>
                {#if item.count !== undefined}
                    <CountBadge count={item.count} variant={active ? 'accent' : 'quiet'} />
                {/if}
                {#if TrailingIcon}
                    <span class="ae-nav__trailing" aria-hidden="true">
                        <TrailingIcon size={14} aria-hidden="true" />
                    </span>
                {/if}
            </button>
        {/each}
    </div>
</nav>

<style>
    .ae-nav {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }

    .ae-nav__heading {
        padding: 2px 10px 4px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--ae-ink-subtle);
    }

    .ae-nav__list {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .ae-nav__item {
        position: relative;
        display: flex;
        align-items: center;
        gap: 9px;
        width: 100%;
        height: 36px;
        padding: 0 10px;
        border: 1px solid transparent;
        border-radius: var(--ae-radius-sm);
        background-color: transparent;
        color: var(--ae-ink-2);
        font-family: var(--ae-font-sans);
        font-size: 13px;
        font-weight: 560;
        text-align: left;
        cursor: pointer;
        transition:
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-nav__item:hover:not(:disabled) {
        background-color: var(--ae-well);
        color: var(--ae-ink);
    }

    .ae-nav__item--active,
    .ae-nav__item--active:hover:not(:disabled) {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
        font-weight: 650;
        box-shadow: 0 1px 0 var(--ae-accent-line);
    }

    .ae-nav__item--active::before {
        content: "";
        position: absolute;
        left: -1px;
        top: 6px;
        bottom: 6px;
        width: 3px;
        border-radius: 0 2px 2px 0;
        background-color: var(--ae-accent);
    }

    .ae-nav__item:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 1px;
    }

    .ae-nav__item:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .ae-nav__icon {
        display: inline-flex;
        flex: none;
        color: var(--ae-ink-muted);
    }

    .ae-nav__item--active .ae-nav__icon {
        color: var(--ae-accent-ink);
    }

    .ae-nav__label {
        flex: 1;
    }

    .ae-nav__trailing {
        display: inline-flex;
        flex: none;
        color: var(--ae-ink-muted);
    }

    @media (forced-colors: active) {
        .ae-nav__item--active {
            border: 2px solid Highlight;
        }
    }
</style>
