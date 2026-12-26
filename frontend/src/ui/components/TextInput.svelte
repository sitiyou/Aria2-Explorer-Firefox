<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLInputAttributes } from 'svelte/elements';
    import { X } from '@lucide/svelte';

    export interface Props extends Omit<HTMLInputAttributes, 'size'> {
        value?: string | number;
        uncontrolled?: boolean;
        size?: 'sm' | 'md';
        mono?: boolean;
        invalid?: boolean;
        clearable?: boolean;
        clearLabel?: string;
        leading?: Snippet;
        trailing?: Snippet;
        onclear?: () => void;
    }

    let {
        value = $bindable(),
        uncontrolled = false,
        size = 'md',
        mono = false,
        invalid = false,
        clearable = false,
        clearLabel = 'Clear',
        leading,
        trailing,
        onclear,
        disabled = false,
        readonly = false,
        class: className = '',
        ...rest
    }: Props = $props();

    const showClear = $derived(!uncontrolled && clearable && !disabled && !readonly && value !== undefined && String(value).length > 0);

    function handleClear() {
        value = '';
        onclear?.();
    }
</script>

<div
    class={[
        'ae-input-wrap',
        `ae-input-wrap--${size}`,
        {
            'ae-input-wrap--invalid': invalid,
            'ae-input-wrap--disabled': disabled,
            'ae-input-wrap--readonly': readonly
        },
        className
    ]}
>
    {#if leading}
        <span class="ae-input-wrap__slot ae-input-wrap__slot--lead" aria-hidden="true">
            {@render leading()}
        </span>
    {/if}
    {#if uncontrolled}
        <input
            {disabled}
            {readonly}
            aria-invalid={invalid || undefined}
            class={['ae-input', { 'ae-mono': mono }]}
            {...rest}
        />
    {:else}
        <input
            bind:value
            {disabled}
            {readonly}
            aria-invalid={invalid || undefined}
            class={['ae-input', { 'ae-mono': mono }]}
            {...rest}
        />
    {/if}
    {#if showClear}
        <button
            type="button"
            class="ae-input-wrap__clear"
            aria-label={clearLabel}
            onclick={handleClear}
        >
            <X size={13} aria-hidden="true" />
        </button>
    {/if}
    {#if trailing}
        <span class="ae-input-wrap__slot ae-input-wrap__slot--trail">
            {@render trailing()}
        </span>
    {/if}
</div>

<style>
    .ae-input-wrap {
        display: flex;
        align-items: center;
        gap: 7px;
        width: 100%;
        min-width: 0;
        padding-inline: 10px;
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        border: 1.5px solid var(--ae-edge);
        box-shadow: inset 0 2px 0 rgba(18, 28, 45, 0.04);
        transition:
            border-color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease),
            background-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-input-wrap--sm {
        height: 28px;
        padding-inline: 8px;
        font-size: 12.5px;
    }

    .ae-input-wrap--md {
        height: 34px;
        font-size: 13.5px;
    }

    .ae-input-wrap:hover:not(.ae-input-wrap--disabled):not(.ae-input-wrap--readonly) {
        border-color: var(--ae-edge-strong);
    }

    .ae-input-wrap:focus-within {
        border-color: var(--ae-ring);
        box-shadow: 0 0 0 3px var(--ae-ring-halo);
    }

    .ae-input-wrap--invalid,
    .ae-input-wrap--invalid:hover,
    .ae-input-wrap--invalid:focus-within {
        border-color: var(--ae-danger);
        box-shadow: 0 0 0 3px var(--ae-danger-wash);
    }

    .ae-input-wrap--disabled,
    .ae-input-wrap--readonly {
        background-color: var(--ae-well);
        color: var(--ae-ink-muted);
        border-color: var(--ae-border);
        box-shadow: none;
    }

    .ae-input {
        flex: 1;
        min-width: 0;
        width: 100%;
        height: 100%;
        padding: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: inherit;
        font-family: var(--ae-font-sans);
        font-size: inherit;
        line-height: 1.3;
    }

    .ae-input::placeholder {
        color: var(--ae-ink-subtle);
    }

    .ae-input:disabled {
        cursor: not-allowed;
    }

    .ae-input::-webkit-search-cancel-button {
        appearance: none;
    }

    .ae-input-wrap__slot {
        display: inline-flex;
        align-items: center;
        flex: none;
        color: var(--ae-ink-muted);
    }

    .ae-input-wrap__clear {
        display: inline-grid;
        place-items: center;
        width: 20px;
        height: 20px;
        padding: 0;
        border: 0;
        border-radius: var(--ae-radius-xs);
        background: transparent;
        color: var(--ae-ink-muted);
        cursor: pointer;
        flex: none;
    }

    .ae-input-wrap__clear:hover {
        background-color: var(--ae-well);
        color: var(--ae-ink);
    }

    .ae-input-wrap__clear:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 1px;
    }
</style>
