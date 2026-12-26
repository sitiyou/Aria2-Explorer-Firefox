<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        size?: 'sm' | 'md' | 'lg';
        showLabel?: boolean;
        label?: string;
        subtitle?: string;
    }

    let {
        size = 'md',
        showLabel = true,
        label = 'Aria2 Explorer',
        subtitle,
        class: className = '',
        ...rest
    }: Props = $props();

    const iconSize = $derived(size === 'sm' ? 26 : size === 'lg' ? 36 : 30);
</script>

<div class={['ae-brand', `ae-brand--${size}`, className]} {...rest}>
    <svg
        class="ae-brand__mark"
        width={iconSize}
        height={iconSize}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
    >
        <path
            d="M6.5 5.5H20.8L28.5 13.2V28.5H6.5V5.5Z"
            fill="var(--ae-accent-ledge)"
            fill-opacity="0.3"
        />
        <path
            d="M4 3H19.5L26.5 10V27H4V3Z"
            fill="var(--ae-accent)"
            stroke="var(--ae-accent-ledge)"
            stroke-width="1.6"
            stroke-linejoin="round"
        />
        <path
            d="M19.5 3V10H26.5L19.5 3Z"
            fill="var(--ae-accent-fg)"
            fill-opacity="0.28"
            stroke="var(--ae-accent-ledge)"
            stroke-width="1.2"
            stroke-linejoin="round"
        />
        <path
            d="M15.2 10.2V18.6M11 14.8L15.2 19L19.4 14.8"
            stroke="var(--ae-accent-fg)"
            stroke-width="2.2"
            stroke-linecap="square"
            stroke-linejoin="miter"
        />
        <path
            d="M9.5 22.6H21"
            stroke="var(--ae-accent-fg)"
            stroke-opacity="0.92"
            stroke-width="2.1"
            stroke-linecap="square"
        />
    </svg>
    {#if showLabel}
        <span class="ae-brand__text">
            <span class="ae-brand__name">{label}</span>
            {#if subtitle}
                <span class="ae-brand__sub">{subtitle}</span>
            {/if}
        </span>
    {/if}
</div>

<style>
    .ae-brand {
        display: inline-flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
        color: var(--ae-ink);
        user-select: none;
    }

    .ae-brand__mark {
        flex: none;
    }

    .ae-brand__text {
        display: flex;
        flex-direction: column;
        min-width: 0;
        line-height: 1.18;
    }

    .ae-brand__name {
        font-weight: 700;
        letter-spacing: -0.02em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .ae-brand--sm .ae-brand__name {
        font-size: 14.5px;
    }

    .ae-brand--md .ae-brand__name {
        font-size: 16px;
    }

    .ae-brand--lg .ae-brand__name {
        font-size: 18px;
    }

    .ae-brand__sub {
        font-size: 11px;
        font-weight: 500;
        color: var(--ae-ink-muted);
        margin-top: 1px;
    }
</style>
