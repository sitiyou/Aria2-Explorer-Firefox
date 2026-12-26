<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';
    import { CircleAlert, CircleCheck, Info, TriangleAlert } from '@lucide/svelte';

    export type ToastTone = 'ok' | 'info' | 'warn' | 'error';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        message: string;
        tone?: ToastTone;
        visible?: boolean;
        inline?: boolean;
    }

    let {
        message,
        tone = 'ok',
        visible = true,
        inline = false,
        class: className = '',
        ...rest
    }: Props = $props();

    const icons = {
        ok: CircleCheck,
        info: Info,
        warn: TriangleAlert,
        error: CircleAlert
    } as const;

    const Icon = $derived(icons[tone]);
</script>

{#if visible && message}
    <div
        role={tone === 'error' ? 'alert' : 'status'}
        aria-live="polite"
        class={['ae-toast', `ae-toast--${tone}`, { 'ae-toast--inline': inline }, className]}
        {...rest}
    >
        <span class="ae-toast__icon" aria-hidden="true">
            <Icon size={15} aria-hidden="true" />
        </span>
        <span class="ae-toast__text">{message}</span>
    </div>
{/if}

<style>
    .ae-toast {
        position: fixed;
        top: 14px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 60;
        pointer-events: none;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        max-width: min(calc(100vw - 24px), 420px);
        padding: 9px 14px;
        border: 1.5px solid var(--ae-edge-strong);
        border-left: 3.5px solid var(--toast-bar, var(--ae-ok-fill));
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-toast-bg);
        color: var(--ae-toast-fg);
        box-shadow: var(--ae-shadow-pop);
        font-size: 13px;
        font-weight: 580;
        line-height: 1.35;
    }

    .ae-toast--inline {
        position: static;
        transform: none;
        z-index: auto;
    }

    .ae-toast__icon {
        display: inline-flex;
        flex: none;
    }

    .ae-toast--ok {
        --toast-bar: var(--ae-ok-fill);
    }

    .ae-toast--info {
        --toast-bar: var(--ae-dl-fill);
    }

    .ae-toast--warn {
        --toast-bar: var(--ae-warn-fill);
    }

    .ae-toast--error {
        --toast-bar: var(--ae-danger);
    }

    .ae-toast--ok .ae-toast__icon {
        color: var(--ae-ok-fill);
    }

    .ae-toast--info .ae-toast__icon {
        color: var(--ae-dl-fill);
    }

    .ae-toast--warn .ae-toast__icon {
        color: var(--ae-warn-fill);
    }

    .ae-toast--error .ae-toast__icon {
        color: var(--ae-danger);
    }

    .ae-toast__text {
        min-width: 0;
        overflow-wrap: anywhere;
    }
</style>
