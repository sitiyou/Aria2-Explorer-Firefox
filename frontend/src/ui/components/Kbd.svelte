<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';

    export interface Props extends HTMLAttributes<HTMLElement> {
        children: Snippet;
    }

    let { children, class: className = '', ...rest }: Props = $props();
</script>

<kbd class={['ae-kbd ae-mono', className]} {...rest}>
    {@render children()}
</kbd>

<style>
    .ae-kbd {
        display: inline-grid;
        place-items: center;
        min-width: 22px;
        height: 22px;
        padding-inline: 6px;
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        border: 1.5px solid var(--ae-edge);
        box-shadow: var(--ae-shadow-key);
        font-size: 11.5px;
        font-weight: 650;
        line-height: 1;
        white-space: nowrap;
        flex: none;
    }
</style>
