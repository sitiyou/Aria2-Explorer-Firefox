<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLInputAttributes } from 'svelte/elements';
    import { Check, Minus } from '@lucide/svelte';

    export interface Props extends Omit<HTMLInputAttributes, 'type' | 'checked'> {
        checked?: boolean;
        indeterminate?: boolean;
        label?: string;
        children?: Snippet;
    }

    let {
        checked = $bindable(false),
        indeterminate = false,
        label,
        disabled = false,
        children,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

<label class={['ae-checkbox', { 'ae-checkbox--disabled': disabled }, className]}>
    <input
        type="checkbox"
        bind:checked
        {indeterminate}
        {disabled}
        class="ae-checkbox__native"
        {...rest}
    />
    <span
        class={[
            'ae-checkbox__box',
            { 'ae-checkbox__box--on': checked || indeterminate }
        ]}
        aria-hidden="true"
    >
        {#if indeterminate}
            <Minus size={12} strokeWidth={2.6} aria-hidden="true" />
        {:else if checked}
            <Check size={12} strokeWidth={2.6} aria-hidden="true" />
        {/if}
    </span>
    {#if children}
        <span class="ae-checkbox__text">{@render children()}</span>
    {:else if label}
        <span class="ae-checkbox__text">{label}</span>
    {/if}
</label>

<style>
    .ae-checkbox {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        cursor: pointer;
        user-select: none;
        font-size: 13px;
        color: var(--ae-ink);
    }

    .ae-checkbox--disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }

    .ae-checkbox__native {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
        pointer-events: none;
    }

    .ae-checkbox__box {
        display: inline-grid;
        place-items: center;
        width: 16px;
        height: 16px;
        flex: none;
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-paper);
        color: var(--ae-accent-fg);
        border: 1.5px solid var(--ae-edge-strong);
        box-shadow: inset 0 1px 0 rgba(18, 28, 45, 0.06);
        transition:
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-checkbox:hover:not(.ae-checkbox--disabled) .ae-checkbox__box {
        border-color: var(--ae-accent);
    }

    .ae-checkbox__box--on {
        background-color: var(--ae-accent);
        border-color: var(--ae-accent-ledge);
        box-shadow: 1.5px 1.5px 0 var(--ae-accent-ledge);
    }

    .ae-checkbox__native:focus-visible + .ae-checkbox__box {
        outline: 2px solid var(--ae-ring);
        outline-offset: 2px;
    }

    .ae-checkbox__text {
        min-width: 0;
        overflow-wrap: anywhere;
    }
</style>
