<script lang="ts">
    import { CountBadge } from './ui';
    import { t } from './text';

    export interface Props {
        pieces: number[];
        completed: number;
        total: number;
        trackers: string[];
        pieceSize: string;
    }

    let { pieces, completed, total, trackers, pieceSize }: Props = $props();

    const percent = $derived(total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0);

    function cellStyle(ratio: number) {
        const clamped = Math.max(0, Math.min(1, ratio));
        if (clamped <= 0) return undefined;
        if (clamped >= 1) return 'background-color: var(--ae-dl-fill)';
        const pct = Math.max(18, Math.round(clamped * 100));
        return `background-color: color-mix(in srgb, var(--ae-dl-fill) ${pct}%, var(--ae-well))`;
    }
</script>

<div class="ae-pm">
    <section class="ae-pm__section">
        <div class="ae-pm__head">
            <div class="ae-pm__stats ae-num">
                <strong>{t('Pieces', '分片')}</strong>
                <span>{completed} / {total}{total > 0 ? ` (${percent}%)` : ''}</span>
                {#if pieceSize}
                    <span class="ae-pm__sep" aria-hidden="true">·</span>
                    <span>{t('Piece size', '单片大小')} {pieceSize}</span>
                {/if}
            </div>
            <div class="ae-pm__legend" aria-hidden="true">
                <span><i class="ae-pm__swatch ae-pm__swatch--done"></i>{t('Done', '已完成')}</span>
                <span><i class="ae-pm__swatch ae-pm__swatch--part"></i>{t('Partial', '部分')}</span>
                <span><i class="ae-pm__swatch ae-pm__swatch--none"></i>{t('Missing', '未下载')}</span>
            </div>
        </div>

        {#if pieces.length}
            <div
                class="ae-pm__grid"
                role="img"
                aria-label={`${t('Pieces', '分片')}: ${completed} / ${total}`}
            >
                {#each pieces as ratio, i (i)}
                    <span class="ae-pm__cell" style={cellStyle(ratio)}></span>
                {/each}
            </div>
        {:else}
            <p class="ae-pm__empty">{t('No piece information available', '暂无分片信息')}</p>
        {/if}
    </section>

    <section class="ae-pm__section">
        <div class="ae-pm__head">
            <div class="ae-pm__stats">
                <strong>{t('Trackers', 'Tracker 列表')}</strong>
                <CountBadge count={trackers.length} variant="quiet" size="xs" />
            </div>
        </div>

        {#if trackers.length}
            <ul class="ae-pm__trackers">
                {#each trackers as tracker, idx (`${idx}:${tracker}`)}
                    <li class="ae-pm__tracker ae-mono">{tracker}</li>
                {/each}
            </ul>
        {:else}
            <p class="ae-pm__empty">{t('No trackers listed', '暂无 Tracker')}</p>
        {/if}
    </section>
</div>

<style>
    .ae-pm {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
    }

    .ae-pm__section {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
    }

    .ae-pm__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px 12px;
        font-size: 12.5px;
    }

    .ae-pm__stats {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        color: var(--ae-ink-muted);
    }

    .ae-pm__stats strong {
        color: var(--ae-ink);
        font-weight: 620;
    }

    .ae-pm__sep {
        color: var(--ae-ink-subtle);
    }

    .ae-pm__legend {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        font-size: 11.5px;
        color: var(--ae-ink-muted);
    }

    .ae-pm__legend span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }

    .ae-pm__swatch {
        display: inline-block;
        width: 9px;
        height: 9px;
        border-radius: 2px;
    }

    .ae-pm__swatch--done {
        background-color: var(--ae-dl-fill);
    }

    .ae-pm__swatch--part {
        background-color: color-mix(in srgb, var(--ae-dl-fill) 48%, var(--ae-well));
    }

    .ae-pm__swatch--none {
        background-color: var(--ae-well);
        box-shadow: inset 0 0 0 1px var(--ae-border);
    }

    .ae-pm__grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(8px, 1fr));
        gap: 2px;
        padding: 10px;
        border-radius: var(--ae-radius-md);
        border: 1.5px solid var(--ae-edge);
        background-color: var(--ae-ground);
    }

    .ae-pm__cell {
        display: block;
        aspect-ratio: 1;
        border-radius: 1.5px;
        background-color: var(--ae-well);
    }

    .ae-pm__trackers {
        margin: 0;
        padding: 0;
        list-style: none;
        border: 1.5px solid var(--ae-edge);
        border-radius: var(--ae-radius-md);
        background-color: var(--ae-paper);
        box-shadow: var(--ae-shadow-stamp);
        overflow: hidden;
    }

    .ae-pm__tracker {
        padding: 7px 12px;
        font-size: 12px;
        line-height: 1.45;
        color: var(--ae-ink-2);
        overflow-wrap: anywhere;
        border-bottom: 1px dashed var(--ae-stitch);
    }

    .ae-pm__tracker:last-child {
        border-bottom: 0;
    }

    .ae-pm__empty {
        margin: 0;
        font-size: 13px;
        color: var(--ae-ink-muted);
    }
</style>
