<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';
    import type { TaskStatus } from '../theme';

    export interface Props extends HTMLAttributes<HTMLSpanElement> {
        status: TaskStatus;
        label: string;
        compact?: boolean;
    }

    let {
        status,
        label,
        compact = false,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

<span
    class={['ae-status', `ae-status--${status}`, { 'ae-status--compact': compact }, className]}
    {...rest}
>
    <span class="ae-status__glyph" aria-hidden="true">
        {#if status === 'paused'}
            <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor">
                <rect x="1.2" y="1" width="1.9" height="6" rx="0.6" />
                <rect x="4.9" y="1" width="1.9" height="6" rx="0.6" />
            </svg>
        {:else if status === 'complete'}
            <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
                <path d="M1.8 5.3L4.1 7.6L8.4 2.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
        {:else if status === 'error'}
            <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                <path d="M1.6 1.6L6.4 6.4M6.4 1.6L1.6 6.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            </svg>
        {:else if status === 'seeding'}
            <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor">
                <path d="M4 1.2L7 6.4H1Z" />
            </svg>
        {:else if status === 'waiting'}
            <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                <circle cx="4" cy="4" r="2.6" stroke="currentColor" stroke-width="1.5" />
            </svg>
        {:else if status === 'active'}
            <span class="ae-status__live-dot"></span>
        {:else}
            <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                <circle cx="4" cy="4" r="2.4" stroke="currentColor" stroke-width="1.4" />
            </svg>
        {/if}
    </span>
    <span class="ae-status__label">{label}</span>
</span>

<style>
    .ae-status {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 22px;
        max-width: 100%;
        padding-inline: 7px;
        border: 1px solid var(--status-line, var(--ae-border));
        border-radius: var(--ae-radius-xs);
        font-size: 12px;
        font-weight: 640;
        line-height: 1;
        white-space: nowrap;
        flex: none;
    }

    .ae-status--compact {
        height: 18px;
        padding-inline: 5px;
        font-size: 11px;
        gap: 4px;
    }

    .ae-status__glyph {
        display: inline-grid;
        place-items: center;
        flex: none;
    }

    .ae-status__live-dot {
        width: 6px;
        height: 6px;
        border-radius: 1.5px;
        background-color: currentColor;
        animation: ae-pulse-dot 1.4s ease-in-out infinite;
    }

    .ae-status--active {
        background-color: var(--ae-dl-wash);
        color: var(--ae-dl-ink);
        --status-line: var(--ae-dl-line);
    }

    .ae-status--seeding,
    .ae-status--complete {
        background-color: var(--ae-ok-wash);
        color: var(--ae-ok-ink);
        --status-line: var(--ae-ok-line);
    }

    .ae-status--paused {
        background-color: var(--ae-warn-wash);
        color: var(--ae-warn-ink);
        --status-line: var(--ae-warn-line);
    }

    .ae-status--error {
        background-color: var(--ae-danger-wash);
        color: var(--ae-danger-ink);
        --status-line: var(--ae-danger-line);
    }

    .ae-status--waiting,
    .ae-status--removed {
        background-color: var(--ae-well);
        color: var(--ae-ink-muted);
        --status-line: var(--ae-edge);
    }

    @media (forced-colors: active) {
        .ae-status {
            border: 1px solid CanvasText;
        }
    }
</style>
