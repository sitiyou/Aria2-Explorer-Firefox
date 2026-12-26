<script lang="ts">
    import type { HTMLButtonAttributes } from 'svelte/elements';

    export interface Props extends Omit<HTMLButtonAttributes, 'onchange'> {
        checked?: boolean;
        label?: string;
        onchange?: (checked: boolean) => void;
    }

    let {
        checked = $bindable(false),
        label,
        disabled = false,
        onchange,
        class: className = '',
        ...rest
    }: Props = $props();

    function toggle() {
        if (disabled) return;
        checked = !checked;
        onchange?.(checked);
    }
</script>

<button
    type="button"
    role="switch"
    aria-checked={checked}
    {disabled}
    class={['ae-switch-field', { 'ae-switch-field--disabled': disabled }, className]}
    onclick={toggle}
    {...rest}
>
    <span class={['ae-switch', { 'ae-switch--on': checked }]} aria-hidden="true">
        <span class="ae-switch__thumb"></span>
    </span>
    {#if label}
        <span class="ae-switch-field__label">{label}</span>
    {/if}
</button>

<style>
    .ae-switch-field {
        display: inline-flex;
        align-items: center;
        gap: 9px;
        padding: 2px 0;
        border: 0;
        background: transparent;
        color: var(--ae-ink);
        font-family: var(--ae-font-sans);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        user-select: none;
    }

    .ae-switch-field--disabled {
        opacity: 0.52;
        cursor: not-allowed;
    }

    .ae-switch-field:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 3px;
        border-radius: var(--ae-radius-xs);
    }

    .ae-switch {
        position: relative;
        display: inline-flex;
        align-items: center;
        width: 36px;
        height: 20px;
        padding: 2px;
        flex: none;
        border: 1.5px solid var(--ae-edge-strong);
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-well);
        box-shadow: inset 0 1px 0 rgba(18, 28, 45, 0.08);
        transition:
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-switch-field:hover:not(:disabled) .ae-switch {
        border-color: var(--ae-accent);
    }

    .ae-switch--on {
        background-color: var(--ae-accent);
        border-color: var(--ae-accent-ledge);
        box-shadow: inset 0 1px 0 rgba(0, 0, 0, 0.14);
    }

    .ae-switch__thumb {
        width: 13px;
        height: 13px;
        border-radius: 2.5px;
        background-color: var(--ae-paper);
        border: 1px solid var(--ae-edge-strong);
        box-shadow: 0 1px 0 var(--ae-edge);
        transform: translateX(0);
        transition:
            transform var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-switch--on .ae-switch__thumb {
        background-color: #ffffff;
        border-color: rgba(15, 35, 72, 0.25);
        box-shadow: 0 1px 0 rgba(10, 26, 58, 0.35);
        transform: translateX(16px);
    }

    @media (forced-colors: active) {
        .ae-switch {
            border: 1px solid ButtonText;
        }
        .ae-switch__thumb {
            background-color: ButtonText;
        }
    }
</style>
