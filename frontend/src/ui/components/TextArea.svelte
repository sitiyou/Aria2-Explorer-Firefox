<script lang="ts">
    import type { HTMLTextareaAttributes } from 'svelte/elements';

    export interface Props extends HTMLTextareaAttributes {
        value?: string;
        uncontrolled?: boolean;
        mono?: boolean;
        invalid?: boolean;
    }

    let {
        value = $bindable(),
        uncontrolled = false,
        mono = false,
        invalid = false,
        rows = 4,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

{#if uncontrolled}
    <textarea
        {rows}
        aria-invalid={invalid || undefined}
        class={['ae-textarea', { 'ae-mono': mono, 'ae-textarea--invalid': invalid }, className]}
        {...rest}
    ></textarea>
{:else}
    <textarea
        bind:value
        {rows}
        aria-invalid={invalid || undefined}
        class={['ae-textarea', { 'ae-mono': mono, 'ae-textarea--invalid': invalid }, className]}
        {...rest}
    ></textarea>
{/if}

<style>
    .ae-textarea {
        display: block;
        width: 100%;
        min-width: 0;
        min-height: 82px;
        padding: 8px 11px;
        border: 1.5px solid var(--ae-edge);
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        box-shadow: inset 0 2px 0 rgba(18, 28, 45, 0.04);
        font-family: var(--ae-font-sans);
        font-size: 13px;
        line-height: 1.5;
        resize: vertical;
        outline: 0;
        transition:
            border-color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-textarea.ae-mono {
        font-size: 12.5px;
    }

    .ae-textarea::placeholder {
        color: var(--ae-ink-subtle);
    }

    .ae-textarea:hover:not(:disabled):not(:read-only) {
        border-color: var(--ae-edge-strong);
    }

    .ae-textarea:focus-visible {
        border-color: var(--ae-ring);
        box-shadow: 0 0 0 3px var(--ae-ring-halo);
    }

    .ae-textarea--invalid,
    .ae-textarea--invalid:focus-visible {
        border-color: var(--ae-danger);
        box-shadow: 0 0 0 3px var(--ae-danger-wash);
    }

    .ae-textarea:disabled,
    .ae-textarea:read-only {
        background-color: var(--ae-well);
        color: var(--ae-ink-muted);
        border-color: var(--ae-border);
    }

    .ae-textarea:disabled {
        cursor: not-allowed;
    }
</style>
