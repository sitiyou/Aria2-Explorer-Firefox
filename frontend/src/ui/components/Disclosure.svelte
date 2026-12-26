<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';
    import { ChevronRight } from '@lucide/svelte';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        label: string;
        open?: boolean;
        badge?: string | number;
        disabled?: boolean;
        children: Snippet;
    }

    let {
        label,
        open = $bindable(false),
        badge,
        disabled = false,
        children,
        class: className = '',
        ...rest
    }: Props = $props();

    const uid = $props.id();
    const panelId = `ae-disc-${uid}`;
</script>

<div class={['ae-disclosure', { 'ae-disclosure--open': open }, className]} {...rest}>
    <button
        type="button"
        class="ae-disclosure__trigger"
        aria-expanded={open}
        aria-controls={panelId}
        {disabled}
        onclick={() => {
            open = !open;
        }}
    >
        <span class="ae-disclosure__chevron" aria-hidden="true">
            <ChevronRight size={15} aria-hidden="true" />
        </span>
        <span class="ae-disclosure__label">{label}</span>
        {#if badge !== undefined}
            <span class="ae-disclosure__badge ae-num">{badge}</span>
        {/if}
    </button>
    {#if open}
        <div id={panelId} class="ae-disclosure__panel">
            {@render children()}
        </div>
    {/if}
</div>

<style>
    .ae-disclosure {
        display: flex;
        flex-direction: column;
        min-width: 0;
    }

    .ae-disclosure__trigger {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        align-self: flex-start;
        padding: 5px 8px 5px 4px;
        border: 1px solid transparent;
        border-radius: var(--ae-radius-xs);
        background: transparent;
        color: var(--ae-accent-ink);
        font-family: var(--ae-font-sans);
        font-size: 13px;
        font-weight: 620;
        cursor: pointer;
        transition:
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-disclosure__trigger:hover:not(:disabled) {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
    }

    .ae-disclosure__trigger:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 2px;
    }

    .ae-disclosure__trigger:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .ae-disclosure__chevron {
        display: inline-flex;
        color: currentColor;
        transition: transform var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-disclosure--open .ae-disclosure__chevron {
        transform: rotate(90deg);
    }

    .ae-disclosure__badge {
        padding: 1px 6px;
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-well);
        border: 1px solid var(--ae-border);
        color: var(--ae-ink-2);
        font-size: 11px;
        font-weight: 650;
    }

    .ae-disclosure__panel {
        margin-top: 10px;
        padding-top: 12px;
        border-top: 1px dashed var(--ae-stitch);
        display: flex;
        flex-direction: column;
        gap: 14px;
    }
</style>
