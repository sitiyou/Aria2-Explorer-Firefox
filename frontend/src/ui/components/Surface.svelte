<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';

    export interface Props extends HTMLAttributes<HTMLElement> {
        as?: 'div' | 'section' | 'article' | 'aside' | 'form';
        variant?: 'sheet' | 'card' | 'well' | 'plain';
        padding?: 'none' | 'sm' | 'md' | 'lg';
        header?: Snippet;
        footer?: Snippet;
        children?: Snippet;
    }

    let {
        as = 'div',
        variant = 'sheet',
        padding = 'md',
        header,
        footer,
        children,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

<svelte:element
    this={as}
    class={['ae-surface', `ae-surface--${variant}`, `ae-surface--pad-${padding}`, className]}
    {...rest}
>
    {#if header}
        <div class="ae-surface__head">{@render header()}</div>
    {/if}
    {#if children}
        <div class="ae-surface__body">{@render children()}</div>
    {/if}
    {#if footer}
        <div class="ae-surface__foot">{@render footer()}</div>
    {/if}
</svelte:element>

<style>
    .ae-surface {
        min-width: 0;
        color: var(--ae-ink);
        border-radius: var(--ae-radius-lg);
    }

    .ae-surface--sheet {
        background-color: var(--ae-paper);
        border: 1.5px solid var(--ae-edge);
        box-shadow: var(--ae-shadow-sheet);
    }

    .ae-surface--card {
        background-color: var(--ae-paper);
        border: 1.5px solid var(--ae-border);
    }

    .ae-surface--well {
        background-color: var(--ae-well);
        border: 1.5px solid var(--ae-border);
        border-radius: var(--ae-radius-md);
    }

    .ae-surface--plain {
        background-color: transparent;
        border: 0;
        border-radius: 0;
    }

    .ae-surface__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        border-bottom: 1px dashed var(--ae-stitch);
    }

    .ae-surface__foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        border-top: 1px dashed var(--ae-stitch);
    }

    .ae-surface--pad-none > .ae-surface__head,
    .ae-surface--pad-none > .ae-surface__body,
    .ae-surface--pad-none > .ae-surface__foot {
        padding: 0;
    }

    .ae-surface--pad-sm > .ae-surface__head,
    .ae-surface--pad-sm > .ae-surface__body,
    .ae-surface--pad-sm > .ae-surface__foot {
        padding: 10px 14px;
    }

    .ae-surface--pad-md > .ae-surface__head,
    .ae-surface--pad-md > .ae-surface__body,
    .ae-surface--pad-md > .ae-surface__foot {
        padding: 14px 18px;
    }

    .ae-surface--pad-lg > .ae-surface__head,
    .ae-surface--pad-lg > .ae-surface__body,
    .ae-surface--pad-lg > .ae-surface__foot {
        padding: 20px 24px;
    }
</style>
