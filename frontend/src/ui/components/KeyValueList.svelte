<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';

    export interface KeyValueItem {
        label: string;
        value: string | number;
        mono?: boolean;
    }

    export interface Props extends HTMLAttributes<HTMLDListElement> {
        items: readonly KeyValueItem[];
        layout?: 'list' | 'grid';
        dense?: boolean;
    }

    let {
        items,
        layout = 'list',
        dense = false,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

<dl
    class={['ae-kv', `ae-kv--${layout}`, { 'ae-kv--dense': dense }, className]}
    {...rest}
>
    {#each items as item (item.label)}
        <div class="ae-kv__row">
            <dt class="ae-kv__key">{item.label}</dt>
            <dd class={['ae-kv__val', { 'ae-mono': item.mono }]}>{item.value}</dd>
        </div>
    {/each}
</dl>

<style>
    .ae-kv {
        margin: 0;
        display: grid;
        gap: 0;
        min-width: 0;
    }

    .ae-kv--grid {
        grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
        gap: 10px 16px;
    }

    .ae-kv__row {
        display: grid;
        grid-template-columns: minmax(76px, 112px) minmax(0, 1fr);
        align-items: baseline;
        gap: 10px;
        padding-block: 7px;
        border-bottom: 1px dashed var(--ae-stitch);
    }

    .ae-kv--list .ae-kv__row:last-child {
        border-bottom: 0;
    }

    .ae-kv--grid .ae-kv__row {
        grid-template-columns: minmax(0, 1fr);
        gap: 2px;
        padding: 9px 11px;
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-ground);
        border: 1.5px solid var(--ae-border);
    }

    .ae-kv--dense .ae-kv__row {
        padding-block: 5px;
    }

    .ae-kv__key {
        font-size: 12px;
        font-weight: 550;
        color: var(--ae-ink-muted);
    }

    .ae-kv__val {
        margin: 0;
        min-width: 0;
        font-size: 13px;
        color: var(--ae-ink);
        overflow-wrap: anywhere;
    }

    .ae-kv__val.ae-mono {
        font-size: 12px;
    }
</style>
