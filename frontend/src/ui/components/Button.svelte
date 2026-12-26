<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLButtonAttributes } from 'svelte/elements';
    import { LoaderCircle } from '@lucide/svelte';
    import type { ControlSize } from '../theme';

    export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';

    export interface Props extends HTMLButtonAttributes {
        variant?: ButtonVariant;
        size?: ControlSize;
        loading?: boolean;
        pressed?: boolean;
        block?: boolean;
        leading?: Snippet;
        trailing?: Snippet;
        children?: Snippet;
    }

    let {
        variant = 'secondary',
        size = 'md',
        loading = false,
        pressed,
        block = false,
        type = 'button',
        disabled = false,
        leading,
        trailing,
        children,
        class: className = '',
        ...rest
    }: Props = $props();

    const isDisabled = $derived(disabled || loading);
</script>

<button
    {type}
    disabled={isDisabled}
    aria-busy={loading || undefined}
    aria-pressed={pressed}
    class={[
        'ae-btn',
        `ae-btn--${variant}`,
        `ae-btn--${size}`,
        { 'ae-btn--block': block, 'ae-btn--pressed': pressed === true },
        className
    ]}
    {...rest}
>
    {#if loading}
        <LoaderCircle class="ae-btn__spin" size={size === 'sm' ? 14 : 16} aria-hidden="true" />
    {:else if leading}
        <span class="ae-btn__slot">{@render leading()}</span>
    {/if}
    {#if children}
        <span class="ae-btn__label">{@render children()}</span>
    {/if}
    {#if trailing}
        <span class="ae-btn__slot">{@render trailing()}</span>
    {/if}
</button>

<style>
    .ae-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        border: 1.5px solid transparent;
        border-radius: var(--ae-radius-sm);
        font-family: var(--ae-font-sans);
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        user-select: none;
        text-decoration: none;
        transition:
            transform var(--ae-dur-fast) var(--ae-ease),
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-btn--sm {
        height: 28px;
        padding-inline: 10px;
        font-size: 12px;
        gap: 5px;
    }

    .ae-btn--md {
        height: 32px;
        padding-inline: 13px;
        font-size: 13px;
    }

    .ae-btn--lg {
        height: 38px;
        padding-inline: 16px;
        font-size: 14px;
    }

    .ae-btn--block {
        width: 100%;
    }

    .ae-btn:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 2px;
    }

    .ae-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
        box-shadow: none;
        transform: none;
    }

    .ae-btn--primary {
        background-color: var(--ae-accent);
        color: var(--ae-accent-fg);
        border-color: var(--ae-accent-ledge);
        border-radius: var(--ae-radius-cut);
        box-shadow:
            var(--ae-shadow-key-accent),
            inset 0 1px 0 rgba(255, 255, 255, 0.22);
    }

    .ae-btn--primary:hover:not(:disabled) {
        background-color: var(--ae-accent-hover);
        transform: translateY(-1px);
        box-shadow:
            0 3px 0 var(--ae-accent-ledge),
            inset 0 1px 0 rgba(255, 255, 255, 0.26);
    }

    .ae-btn--primary:active:not(:disabled) {
        background-color: var(--ae-accent-pressed);
        transform: translateY(1.5px);
        box-shadow: 0 0.5px 0 var(--ae-accent-ledge);
    }

    .ae-btn--secondary {
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        border-color: var(--ae-edge);
        box-shadow: var(--ae-shadow-key);
    }

    .ae-btn--secondary:hover:not(:disabled) {
        background-color: var(--ae-paper-hover);
        border-color: var(--ae-accent);
        color: var(--ae-accent-ink);
        transform: translateY(-1px);
        box-shadow: var(--ae-shadow-key-hover);
    }

    .ae-btn--secondary:active:not(:disabled),
    .ae-btn--secondary.ae-btn--pressed {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
        transform: translateY(1px);
        box-shadow: 0 0.5px 0 var(--ae-accent-line);
    }

    .ae-btn--ghost {
        background-color: transparent;
        color: var(--ae-ink-2);
    }

    .ae-btn--ghost:hover:not(:disabled) {
        background-color: var(--ae-well);
        color: var(--ae-ink);
    }

    .ae-btn--ghost:active:not(:disabled),
    .ae-btn--ghost.ae-btn--pressed {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
    }

    .ae-btn--danger {
        background-color: var(--ae-danger-wash);
        color: var(--ae-danger-ink);
        border-color: var(--ae-danger-line);
        box-shadow: 0 2px 0 var(--ae-danger-line);
    }

    .ae-btn--danger:hover:not(:disabled) {
        background-color: var(--ae-danger);
        color: var(--ae-danger-fg);
        border-color: var(--ae-danger-ledge);
        transform: translateY(-1px);
        box-shadow: 0 3px 0 var(--ae-danger-ledge);
    }

    .ae-btn--danger:active:not(:disabled) {
        background-color: var(--ae-danger-hover);
        border-color: var(--ae-danger-ledge);
        transform: translateY(1.5px);
        box-shadow: 0 0.5px 0 var(--ae-danger-ledge);
    }

    .ae-btn--link {
        height: auto;
        padding: 4px 6px;
        border: 1px solid transparent;
        border-radius: var(--ae-radius-xs);
        background-color: transparent;
        color: var(--ae-accent-ink);
    }

    .ae-btn--link:hover:not(:disabled) {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
    }

    .ae-btn__slot {
        display: inline-flex;
        align-items: center;
        flex: none;
    }

    .ae-btn__label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
    }

    .ae-btn :global(.ae-btn__spin) {
        animation: ae-spin 1s linear infinite;
    }

    @media (forced-colors: active) {
        .ae-btn--primary,
        .ae-btn--secondary,
        .ae-btn--danger {
            border: 1px solid ButtonText;
        }
    }
</style>
