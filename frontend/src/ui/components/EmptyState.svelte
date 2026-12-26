<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';
    import { LoaderCircle } from '@lucide/svelte';

    export type EmptyIllustration = 'tray' | 'offline' | 'search' | 'loading' | 'none';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        illustration?: EmptyIllustration;
        title?: string;
        description?: string;
        compact?: boolean;
        actions?: Snippet;
        children?: Snippet;
    }

    let {
        illustration = 'tray',
        title,
        description,
        compact = false,
        actions,
        children,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

<div class={['ae-empty', { 'ae-empty--compact': compact }, className]} {...rest}>
    {#if illustration === 'loading'}
        <div class="ae-empty__spinner" aria-hidden="true">
            <LoaderCircle size={compact ? 22 : 26} aria-hidden="true" />
        </div>
    {:else if illustration === 'tray'}
        <svg class="ae-empty__art" viewBox="0 0 128 84" fill="none" aria-hidden="true">
            <rect
                x="26"
                y="37"
                width="80"
                height="40"
                rx="5"
                fill="var(--ae-well)"
            />
            <rect
                x="23"
                y="34"
                width="80"
                height="40"
                rx="5"
                fill="var(--ae-ground)"
                stroke="var(--ae-edge)"
                stroke-width="1.6"
            />
            <path
                d="M23 50H46L50 58H76L80 50H103V69C103 71.8 100.8 74 98 74H28C25.2 74 23 71.8 23 69V50Z"
                fill="var(--ae-paper)"
                stroke="var(--ae-edge-strong)"
                stroke-width="1.6"
                stroke-linejoin="round"
            />
            <path
                d="M52 10H68L75 17V36H52V10Z"
                fill="var(--ae-accent-wash)"
                stroke="var(--ae-accent)"
                stroke-width="1.6"
                stroke-linejoin="round"
            />
            <path
                d="M68 10V17H75"
                stroke="var(--ae-accent)"
                stroke-width="1.4"
                stroke-linejoin="round"
            />
            <path
                d="M63.5 18V29M59.2 25L63.5 29.3L67.8 25"
                stroke="var(--ae-accent)"
                stroke-width="2"
                stroke-linecap="square"
            />
        </svg>
    {:else if illustration === 'offline'}
        <svg class="ae-empty__art ae-empty__art--sm" viewBox="0 0 88 72" fill="none" aria-hidden="true">
            <rect
                x="17"
                y="15"
                width="60"
                height="46"
                rx="5"
                fill="var(--ae-well)"
            />
            <rect
                x="14"
                y="12"
                width="60"
                height="46"
                rx="5"
                fill="var(--ae-paper)"
                stroke="var(--ae-edge-strong)"
                stroke-width="1.6"
            />
            <path d="M14 26H74" stroke="var(--ae-stitch)" stroke-width="1.2" stroke-dasharray="3 3" />
            <path
                d="M29 42H39M49 42H59"
                stroke="var(--ae-ink-2)"
                stroke-width="2"
                stroke-linecap="square"
            />
            <path
                d="M39 37V47M49 37V47"
                stroke="var(--ae-danger)"
                stroke-width="2"
                stroke-linecap="square"
            />
            <rect x="21" y="17" width="4.5" height="4.5" rx="1" fill="var(--ae-danger)" />
            <rect x="29" y="17" width="4.5" height="4.5" rx="1" fill="var(--ae-edge-strong)" />
        </svg>
    {:else if illustration === 'search'}
        <svg class="ae-empty__art ae-empty__art--sm" viewBox="0 0 88 72" fill="none" aria-hidden="true">
            <path
                d="M19 15H51L63 27V63H19V15Z"
                fill="var(--ae-well)"
            />
            <path
                d="M16 12H48L60 24V60H16V12Z"
                fill="var(--ae-paper)"
                stroke="var(--ae-edge-strong)"
                stroke-width="1.6"
                stroke-linejoin="round"
            />
            <path d="M48 12V24H60" stroke="var(--ae-edge-strong)" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M24 26H42M24 34H42M24 42H35" stroke="var(--ae-edge-strong)" stroke-width="1.6" stroke-linecap="square" />
            <circle
                cx="56"
                cy="42"
                r="12.5"
                fill="var(--ae-accent-wash)"
                stroke="var(--ae-accent)"
                stroke-width="2"
            />
            <path d="M65.2 51.2L73 59" stroke="var(--ae-accent)" stroke-width="2.5" stroke-linecap="square" />
        </svg>
    {/if}

    {#if title}
        <h3 class="ae-empty__title">{title}</h3>
    {/if}
    {#if description}
        <p class="ae-empty__desc">{description}</p>
    {/if}
    {#if children}
        {@render children()}
    {/if}
    {#if actions}
        <div class="ae-empty__actions">{@render actions()}</div>
    {/if}
</div>

<style>
    .ae-empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        gap: 7px;
        padding: 36px 20px;
        min-height: 240px;
        color: var(--ae-ink-muted);
    }

    .ae-empty--compact {
        padding: 18px 16px;
        min-height: 170px;
        gap: 5px;
    }

    .ae-empty__art {
        width: 112px;
        height: auto;
        margin-bottom: 4px;
    }

    .ae-empty__art--sm {
        width: 80px;
    }

    .ae-empty--compact .ae-empty__art {
        width: 88px;
    }

    .ae-empty--compact .ae-empty__art--sm {
        width: 68px;
    }

    .ae-empty__spinner {
        display: inline-grid;
        place-items: center;
        width: 44px;
        height: 44px;
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-accent-wash);
        border: 1.5px solid var(--ae-accent-line);
        box-shadow: var(--ae-shadow-stamp);
        color: var(--ae-accent-ink);
        margin-bottom: 4px;
    }

    .ae-empty__spinner :global(svg) {
        animation: ae-spin 1.1s linear infinite;
    }

    .ae-empty__title {
        margin: 0;
        font-size: 15px;
        font-weight: 650;
        color: var(--ae-ink);
        letter-spacing: -0.01em;
    }

    .ae-empty--compact .ae-empty__title {
        font-size: 14px;
    }

    .ae-empty__desc {
        margin: 0;
        max-width: 320px;
        font-size: 12.5px;
        line-height: 1.5;
        color: var(--ae-ink-muted);
    }

    .ae-empty__actions {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 8px;
    }
</style>
