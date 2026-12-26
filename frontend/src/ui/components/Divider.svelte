<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        dashed?: boolean;
        vertical?: boolean;
        label?: string;
    }

    let {
        dashed = false,
        vertical = false,
        label,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

{#if vertical}
    <div
        role="separator"
        aria-orientation="vertical"
        class={['ae-divider ae-divider--v', { 'ae-divider--dashed': dashed }, className]}
        {...rest}
    ></div>
{:else if label}
    <div
        role="separator"
        aria-orientation="horizontal"
        class={['ae-divider ae-divider--labeled', { 'ae-divider--dashed': dashed }, className]}
        {...rest}
    >
        <span class="ae-divider__line" aria-hidden="true"></span>
        <span class="ae-divider__label">{label}</span>
        <span class="ae-divider__line" aria-hidden="true"></span>
    </div>
{:else}
    <div
        role="separator"
        aria-orientation="horizontal"
        class={['ae-divider ae-divider--h', { 'ae-divider--dashed': dashed }, className]}
        {...rest}
    ></div>
{/if}

<style>
    .ae-divider--h {
        width: 100%;
        height: 1px;
        background-color: var(--ae-border);
    }

    .ae-divider--h.ae-divider--dashed {
        background-color: transparent;
        border-top: 1px dashed var(--ae-stitch);
    }

    .ae-divider--v {
        width: 1px;
        align-self: stretch;
        min-height: 16px;
        background-color: var(--ae-border);
    }

    .ae-divider--v.ae-divider--dashed {
        background-color: transparent;
        border-left: 1px dashed var(--ae-stitch);
    }

    .ae-divider--labeled {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
    }

    .ae-divider__line {
        flex: 1;
        height: 1px;
        background-color: var(--ae-border);
    }

    .ae-divider--dashed .ae-divider__line {
        background-color: transparent;
        border-top: 1px dashed var(--ae-stitch);
    }

    .ae-divider__label {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--ae-ink-muted);
        white-space: nowrap;
    }
</style>
