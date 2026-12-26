<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';
    import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from '@lucide/svelte';

    export type BannerTone = 'info' | 'warn' | 'error' | 'ok';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        tone?: BannerTone;
        title?: string;
        dismissible?: boolean;
        dismissLabel?: string;
        ondismiss?: () => void;
        action?: Snippet;
        children?: Snippet;
    }

    let {
        tone = 'info',
        title,
        dismissible = false,
        dismissLabel = 'Dismiss',
        ondismiss,
        action,
        children,
        class: className = '',
        ...rest
    }: Props = $props();

    const icons = {
        info: Info,
        warn: TriangleAlert,
        error: CircleAlert,
        ok: CircleCheck
    } as const;

    const Icon = $derived(icons[tone]);
</script>

<div
    role={tone === 'error' ? 'alert' : 'status'}
    class={['ae-banner', `ae-banner--${tone}`, className]}
    {...rest}
>
    <span class="ae-banner__icon" aria-hidden="true">
        <Icon size={15} aria-hidden="true" />
    </span>
    <div class="ae-banner__content">
        {#if title}
            <strong class="ae-banner__title">{title}</strong>
        {/if}
        {#if children}
            <div class="ae-banner__body">{@render children()}</div>
        {/if}
    </div>
    {#if action}
        <div class="ae-banner__action">{@render action()}</div>
    {/if}
    {#if dismissible}
        <button
            type="button"
            class="ae-banner__close"
            aria-label={dismissLabel}
            onclick={() => ondismiss?.()}
        >
            <X size={14} aria-hidden="true" />
        </button>
    {/if}
</div>

<style>
    .ae-banner {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 9px 12px;
        border-radius: var(--ae-radius-sm);
        border: 1.5px solid var(--banner-line);
        border-left: 3.5px solid var(--banner-bar);
        background-color: var(--banner-bg);
        color: var(--banner-fg);
        box-shadow: var(--ae-shadow-stamp);
        font-size: 12.5px;
        line-height: 1.45;
        min-width: 0;
    }

    .ae-banner--info {
        --banner-bg: var(--ae-dl-wash);
        --banner-fg: var(--ae-dl-ink);
        --banner-line: var(--ae-dl-line);
        --banner-bar: var(--ae-dl);
    }

    .ae-banner--warn {
        --banner-bg: var(--ae-warn-wash);
        --banner-fg: var(--ae-warn-ink);
        --banner-line: var(--ae-warn-line);
        --banner-bar: var(--ae-warn);
    }

    .ae-banner--error {
        --banner-bg: var(--ae-danger-wash);
        --banner-fg: var(--ae-danger-ink);
        --banner-line: var(--ae-danger-line);
        --banner-bar: var(--ae-danger);
    }

    .ae-banner--ok {
        --banner-bg: var(--ae-ok-wash);
        --banner-fg: var(--ae-ok-ink);
        --banner-line: var(--ae-ok-line);
        --banner-bar: var(--ae-ok);
    }

    .ae-banner__icon {
        display: inline-flex;
        flex: none;
    }

    .ae-banner__content {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .ae-banner__title {
        display: block;
        font-weight: 650;
    }

    .ae-banner__action {
        flex: none;
        display: inline-flex;
        align-items: center;
    }

    .ae-banner__close {
        display: inline-grid;
        place-items: center;
        width: 24px;
        height: 24px;
        padding: 0;
        border: 0;
        border-radius: var(--ae-radius-xs);
        background: transparent;
        color: inherit;
        cursor: pointer;
        flex: none;
    }

    .ae-banner__close:hover {
        background-color: rgba(15, 23, 42, 0.08);
    }

    .ae-banner__close:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 1px;
    }
</style>
