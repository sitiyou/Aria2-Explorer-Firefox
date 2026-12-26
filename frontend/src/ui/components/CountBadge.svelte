<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';

    export interface Props extends HTMLAttributes<HTMLSpanElement> {
        count: number | string;
        variant?: 'default' | 'accent' | 'quiet';
        size?: 'xs' | 'sm';
    }

    let {
        count,
        variant = 'default',
        size = 'sm',
        class: className = '',
        ...rest
    }: Props = $props();
</script>

<span
    class={['ae-count ae-num', `ae-count--${variant}`, `ae-count--${size}`, className]}
    {...rest}
>
    {count}
</span>

<style>
    .ae-count {
        display: inline-grid;
        place-items: center;
        flex: none;
        border: 1px solid transparent;
        border-radius: var(--ae-radius-xs);
        font-family: var(--ae-font-mono);
        font-weight: 680;
        line-height: 1;
        white-space: nowrap;
    }

    .ae-count--sm {
        min-width: 21px;
        height: 19px;
        padding-inline: 5px;
        font-size: 11px;
    }

    .ae-count--xs {
        min-width: 17px;
        height: 16px;
        padding-inline: 4px;
        font-size: 10.5px;
    }

    .ae-count--default {
        background-color: var(--ae-paper);
        color: var(--ae-ink-2);
        border-color: var(--ae-edge);
    }

    .ae-count--accent {
        background-color: var(--ae-accent);
        border-color: var(--ae-accent-ledge);
        color: var(--ae-accent-fg);
    }

    .ae-count--quiet {
        background-color: var(--ae-well);
        border-color: var(--ae-border);
        color: var(--ae-ink-muted);
    }
</style>
