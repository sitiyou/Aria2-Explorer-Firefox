<script lang="ts">
    import { ArrowDown, ArrowUp } from '@lucide/svelte';
    import { ProgressBar, Select } from './ui';
    import { t } from './text';

    export interface PeerRow {
        id: string;
        address: string;
        client: string;
        progress: number | null;
        download: string;
        upload: string;
        seeder: boolean;
    }

    export interface Props {
        rows: PeerRow[];
        sort: string;
        onsort: (key: string) => void;
    }

    let { rows, sort, onsort }: Props = $props();

    const fromPeer = t('From peer', '从节点下载');
    const toPeer = t('To peer', '向节点上传');

    const sortOptions = [
        { value: 'address', label: t('Address', '地址') },
        { value: 'client', label: t('Client', '客户端') },
        { value: 'progress', label: t('Progress', '进度') },
        { value: 'download', label: t('Download', '下载'), hint: fromPeer },
        { value: 'upload', label: t('Upload', '上传'), hint: toPeer }
    ];
</script>

<div class="ae-pl">
    {#if rows.length}
        <div class="ae-pl__bar">
            <span class="ae-pl__count ae-num">
                {rows.length} {t(rows.length === 1 ? 'peer' : 'peers', '个节点')}
            </span>
            <div class="ae-pl__sort">
                <Select
                    size="sm"
                    value={sort}
                    options={sortOptions}
                    ariaLabel={t('Sort peers', '节点排序')}
                    onchange={onsort}
                />
            </div>
        </div>

        <div class="ae-pl__table">
            <div class="ae-pl__head" role="row">
                {#each sortOptions as col (col.value)}
                    <button
                        type="button"
                        class={['ae-pl__col', `ae-pl__col--${col.value}`, { 'ae-pl__col--active': sort === col.value }]}
                        title={col.hint}
                        aria-pressed={sort === col.value}
                        onclick={() => onsort(col.value)}
                    >
                        {col.label}
                    </button>
                {/each}
            </div>

            <div class="ae-pl__body">
                {#each rows as row (row.id)}
                    <div class="ae-pl__row">
                        <div class="ae-pl__addr">
                            <span class="ae-mono ae-ellipsis" title={row.address}>{row.address}</span>
                            {#if row.seeder}
                                <span class="ae-pl__seed">{t('Seed', '做种')}</span>
                            {/if}
                        </div>
                        <div class="ae-pl__client ae-ellipsis" title={row.client || undefined}>
                            {row.client || '—'}
                        </div>
                        <div class="ae-pl__prog">
                            {#if row.progress !== null}
                                <ProgressBar
                                    value={row.progress}
                                    tone={row.progress >= 100 ? 'complete' : 'active'}
                                    size="sm"
                                    ariaLabel={row.address}
                                />
                                <span class="ae-pl__pct ae-num">{Math.floor(row.progress)}%</span>
                            {:else}
                                <span class="ae-pl__muted">—</span>
                            {/if}
                        </div>
                        <div class="ae-pl__rate ae-pl__rate--dl ae-num" title={fromPeer} aria-label={`${fromPeer}: ${row.download}`}>
                            <ArrowDown size={12} aria-hidden="true" />
                            <span>{row.download}</span>
                        </div>
                        <div class="ae-pl__rate ae-pl__rate--ul ae-num" title={toPeer} aria-label={`${toPeer}: ${row.upload}`}>
                            <ArrowUp size={12} aria-hidden="true" />
                            <span>{row.upload}</span>
                        </div>
                    </div>
                {/each}
            </div>
        </div>
    {:else}
        <p class="ae-pl__empty">{t('No peers connected', '未连接到节点')}</p>
    {/if}
</div>

<style>
    .ae-pl {
        container-type: inline-size;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
    }

    .ae-pl__bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
    }

    .ae-pl__count {
        font-size: 12.5px;
        font-weight: 550;
        color: var(--ae-ink-muted);
        white-space: nowrap;
    }

    .ae-pl__sort {
        min-width: 116px;
        max-width: 100%;
        flex: 0 1 auto;
    }

    .ae-pl__table {
        border: 1.5px solid var(--ae-edge);
        border-radius: var(--ae-radius-md);
        background-color: var(--ae-paper);
        box-shadow: var(--ae-shadow-stamp);
        overflow: hidden;
    }

    .ae-pl__head,
    .ae-pl__row {
        display: grid;
        grid-template-columns: minmax(130px, 1.4fr) minmax(90px, 1fr) 104px 86px 86px;
        align-items: center;
        gap: 10px;
        padding: 8px 12px;
        min-width: 0;
    }

    .ae-pl__head {
        background-color: var(--ae-ground);
        border-bottom: 1.5px solid var(--ae-border);
        padding-block: 6px;
    }

    .ae-pl__col {
        padding: 2px 4px;
        border: 0;
        border-radius: var(--ae-radius-xs);
        background: transparent;
        color: var(--ae-ink-muted);
        font-family: var(--ae-font-sans);
        font-size: 11.5px;
        font-weight: 600;
        text-align: left;
        cursor: pointer;
        white-space: nowrap;
        justify-self: start;
    }

    .ae-pl__col--download,
    .ae-pl__col--upload {
        justify-self: end;
    }

    .ae-pl__col:hover {
        color: var(--ae-ink);
    }

    .ae-pl__col--active {
        color: var(--ae-accent-ink);
        background-color: var(--ae-accent-wash);
    }

    .ae-pl__col:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 1px;
    }

    .ae-pl__body {
        display: flex;
        flex-direction: column;
    }

    .ae-pl__row {
        border-bottom: 1px dashed var(--ae-stitch);
        font-size: 12.5px;
        color: var(--ae-ink);
    }

    .ae-pl__row:last-child {
        border-bottom: 0;
    }

    .ae-pl__row:hover {
        background-color: var(--ae-paper-hover);
    }

    .ae-pl__addr {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        font-size: 12px;
    }

    .ae-pl__addr > .ae-mono {
        flex: 1 1 0;
        min-width: 0;
    }

    .ae-pl__seed {
        display: inline-flex;
        align-items: center;
        height: 17px;
        padding-inline: 5px;
        border: 1px solid var(--ae-ok-line);
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-ok-wash);
        color: var(--ae-ok-ink);
        font-size: 10.5px;
        font-weight: 680;
        white-space: nowrap;
        flex: none;
    }

    .ae-pl__client {
        color: var(--ae-ink-muted);
    }

    .ae-pl__prog {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
    }

    .ae-pl__prog > :global(.ae-progress-group) {
        flex: 1 1 0;
        min-width: 0;
    }

    .ae-pl__pct {
        font-size: 11.5px;
        font-weight: 600;
        color: var(--ae-ink-muted);
        min-width: 34px;
        text-align: right;
        white-space: nowrap;
        flex: none;
    }

    .ae-pl__muted {
        color: var(--ae-ink-subtle);
    }

    .ae-pl__rate {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        gap: 3px;
        font-size: 12px;
        font-weight: 560;
        white-space: nowrap;
    }

    .ae-pl__rate--dl {
        color: var(--ae-dl-ink);
    }

    .ae-pl__rate--ul {
        color: var(--ae-ok-ink);
    }

    .ae-pl__empty {
        margin: 0;
        font-size: 13px;
        color: var(--ae-ink-muted);
    }

    @container (max-width: 560px) {
        .ae-pl__head {
            display: none;
        }

        .ae-pl__row {
            grid-template-columns: minmax(0, 1fr) auto auto;
            gap: 5px 8px;
            padding: 9px 10px;
        }

        .ae-pl__addr {
            grid-column: 1 / -1;
        }

        .ae-pl__client {
            grid-column: 1 / 2;
            font-size: 12px;
        }

        .ae-pl__prog {
            grid-column: 1 / -1;
        }

        .ae-pl__rate--dl {
            grid-column: 2 / 3;
            grid-row: 2;
        }

        .ae-pl__rate--ul {
            grid-column: 3 / 4;
            grid-row: 2;
        }
    }

    @container (max-width: 340px) {
        .ae-pl__row {
            grid-template-columns: auto minmax(0, 1fr);
        }

        .ae-pl__client {
            grid-column: 1 / -1;
        }

        .ae-pl__rate--dl {
            grid-column: 1 / 2;
            grid-row: auto;
            justify-content: flex-start;
        }

        .ae-pl__rate--ul {
            grid-column: 2 / 3;
            grid-row: auto;
            justify-content: flex-start;
        }
    }
</style>
