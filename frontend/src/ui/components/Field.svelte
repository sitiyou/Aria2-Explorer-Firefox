<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        label?: string;
        forId?: string;
        hint?: string;
        error?: string;
        required?: boolean;
        optionalText?: string;
        children: Snippet;
    }

    let {
        label,
        forId,
        hint,
        error,
        required = false,
        optionalText,
        children,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

<div class={['ae-field', { 'ae-field--invalid': !!error }, className]} {...rest}>
    {#if label}
        <div class="ae-field__head">
            {#if forId}
                <label class="ae-field__label" for={forId}>
                    {label}
                    {#if required}<span class="ae-field__req" aria-hidden="true">*</span>{/if}
                </label>
            {:else}
                <span class="ae-field__label">
                    {label}
                    {#if required}<span class="ae-field__req" aria-hidden="true">*</span>{/if}
                </span>
            {/if}
            {#if optionalText}
                <span class="ae-field__opt">{optionalText}</span>
            {/if}
        </div>
    {/if}
    {@render children()}
    {#if error}
        <p class="ae-field__error" role="alert">{error}</p>
    {:else if hint}
        <p class="ae-field__hint">{hint}</p>
    {/if}
</div>

<style>
    .ae-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }

    .ae-field__head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
    }

    .ae-field__label {
        font-size: 12.5px;
        font-weight: 650;
        color: var(--ae-ink-2);
        line-height: 1.3;
        overflow-wrap: anywhere;
    }

    .ae-field__req {
        color: var(--ae-accent);
        margin-left: 2px;
    }

    .ae-field__opt {
        font-size: 11px;
        color: var(--ae-ink-muted);
    }

    .ae-field__hint {
        margin: 0;
        font-size: 12px;
        line-height: 1.45;
        color: var(--ae-ink-muted);
    }

    .ae-field__error {
        margin: 0;
        font-size: 12px;
        font-weight: 550;
        line-height: 1.45;
        color: var(--ae-danger-ink);
    }
</style>
