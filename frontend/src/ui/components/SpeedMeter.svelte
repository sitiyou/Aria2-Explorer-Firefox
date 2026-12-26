<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';
    import { ArrowDown, ArrowUp } from '@lucide/svelte';

    export interface Props extends HTMLAttributes<HTMLElement> {
        downloadValue: string;
        downloadUnit?: string;
        uploadValue: string;
        uploadUnit?: string;
        downloadLabel?: string;
        uploadLabel?: string;
        samples?: readonly (readonly [number, number])[] | readonly number[][];
        compact?: boolean;
        ariaLabel?: string;
    }

    let {
        downloadValue,
        downloadUnit = 'B/s',
        uploadValue,
        uploadUnit = 'B/s',
        downloadLabel = 'Download',
        uploadLabel = 'Upload',
        samples = [],
        compact = false,
        ariaLabel = 'Transfer speeds',
        class: className = '',
        ...rest
    }: Props = $props();

    const uid = $props.id();
    const gradId = `ae-meter-wash-${uid}`;

    const ceiling = $derived(
        Math.max(1, ...samples.flatMap((pair) => [pair[0] ?? 0, pair[1] ?? 0])) * 1.12
    );

    function polyline(channel: 0 | 1) {
        if (!samples.length) return '';
        return samples
            .map((point, index) => {
                const x = samples.length === 1 ? 600 : (600 * index) / (samples.length - 1);
                const val = point[channel] ?? 0;
                const y = 52 - (val / ceiling) * 46;
                return `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join(' ');
    }

    const dlPath = $derived(polyline(0));
    const ulPath = $derived(polyline(1));
</script>

<section
    aria-label={ariaLabel}
    class={['ae-meter', { 'ae-meter--compact': compact }, className]}
    {...rest}
>
    <div class="ae-meter__rates">
        <div class="ae-meter__stat ae-meter__stat--dl">
            <span class="ae-meter__badge" aria-hidden="true">
                <ArrowDown size={compact ? 14 : 16} aria-hidden="true" />
            </span>
            <div class="ae-meter__body">
                <span class="ae-meter__label">{downloadLabel}</span>
                <div class="ae-meter__value ae-num">
                    <strong>{downloadValue}</strong>
                    <small>{downloadUnit}</small>
                </div>
            </div>
        </div>

        <div class="ae-meter__sep" aria-hidden="true"></div>

        <div class="ae-meter__stat ae-meter__stat--ul">
            <span class="ae-meter__badge" aria-hidden="true">
                <ArrowUp size={compact ? 14 : 16} aria-hidden="true" />
            </span>
            <div class="ae-meter__body">
                <span class="ae-meter__label">{uploadLabel}</span>
                <div class="ae-meter__value ae-num">
                    <strong>{uploadValue}</strong>
                    <small>{uploadUnit}</small>
                </div>
            </div>
        </div>
    </div>

    <div class="ae-meter__chart" aria-hidden="true">
        <svg viewBox="0 0 600 56" preserveAspectRatio="none">
            <defs>
                <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stop-color="var(--ae-dl-fill)" stop-opacity="0.18" />
                    <stop offset="100%" stop-color="var(--ae-dl-fill)" stop-opacity="0.01" />
                </linearGradient>
            </defs>
            <path
                d="M0 16H600 M0 36H600"
                stroke="var(--ae-stitch)"
                stroke-width="1"
                stroke-dasharray="4 4"
                vector-effect="non-scaling-stroke"
            />
            {#if samples.length > 1}
                <path d={`${dlPath} V56 H0 Z`} fill={`url(#${gradId})`} />
                <path
                    d={ulPath}
                    fill="none"
                    stroke="var(--ae-ok-fill)"
                    stroke-width="1.6"
                    stroke-linejoin="round"
                    vector-effect="non-scaling-stroke"
                />
                <path
                    d={dlPath}
                    fill="none"
                    stroke="var(--ae-dl-fill)"
                    stroke-width="2"
                    stroke-linejoin="round"
                    vector-effect="non-scaling-stroke"
                />
            {/if}
        </svg>
    </div>
</section>

<style>
    .ae-meter {
        container-type: inline-size;
        display: grid;
        grid-template-columns: auto minmax(90px, 1fr);
        align-items: center;
        gap: 20px;
        padding: 14px 18px;
        border-radius: var(--ae-radius-lg);
        background-color: var(--ae-paper);
        border: 1.5px solid var(--ae-edge);
        box-shadow: var(--ae-shadow-sheet);
        min-width: 0;
    }

    .ae-meter__rates {
        display: flex;
        align-items: center;
        gap: 18px;
        min-width: 0;
    }

    .ae-meter__sep {
        width: 0;
        height: 32px;
        border-left: 1px dashed var(--ae-stitch);
        flex: none;
    }

    .ae-meter__stat {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
    }

    .ae-meter__badge {
        display: inline-grid;
        place-items: center;
        width: 34px;
        height: 34px;
        flex: none;
        border-radius: var(--ae-radius-sm);
        border: 1.5px solid transparent;
        box-shadow: var(--ae-shadow-stamp);
    }

    .ae-meter__stat--dl .ae-meter__badge {
        background-color: var(--ae-dl-wash);
        border-color: var(--ae-dl-line);
        color: var(--ae-dl-ink);
    }

    .ae-meter__stat--ul .ae-meter__badge {
        background-color: var(--ae-ok-wash);
        border-color: var(--ae-ok-line);
        color: var(--ae-ok-ink);
    }

    .ae-meter__body {
        display: flex;
        flex-direction: column;
        min-width: 0;
    }

    .ae-meter__label {
        font-size: 12px;
        font-weight: 600;
        color: var(--ae-ink-muted);
        white-space: nowrap;
    }

    .ae-meter__value {
        display: flex;
        align-items: baseline;
        gap: 3px;
        white-space: nowrap;
        line-height: 1.2;
        margin-top: 1px;
    }

    .ae-meter__value strong {
        font-size: 21px;
        font-weight: 720;
        letter-spacing: -0.025em;
        color: var(--ae-ink);
    }

    .ae-meter__value small {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--ae-ink-muted);
    }

    .ae-meter__chart {
        width: 100%;
        height: 54px;
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-ground);
        background-image: linear-gradient(to right, var(--ae-grid-line) 1px, transparent 1px);
        background-size: 20px 100%;
        border: 1.5px solid var(--ae-border);
        overflow: hidden;
    }

    .ae-meter__chart svg {
        display: block;
        width: 100%;
        height: 100%;
    }

    .ae-meter--compact {
        grid-template-columns: minmax(0, 1fr);
        gap: 10px;
        padding: 11px 13px 10px;
    }

    .ae-meter--compact .ae-meter__rates {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
        gap: 10px;
    }

    .ae-meter--compact .ae-meter__badge {
        width: 28px;
        height: 28px;
    }

    .ae-meter--compact .ae-meter__value strong {
        font-size: 18px;
    }

    .ae-meter--compact .ae-meter__value small {
        font-size: 11px;
    }

    .ae-meter--compact .ae-meter__chart {
        height: 30px;
    }

    @container (max-width: 470px) {
        .ae-meter {
            grid-template-columns: minmax(0, 1fr);
            gap: 10px;
            padding: 11px 13px 10px;
        }

        .ae-meter__rates {
            display: grid;
            grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
            gap: 10px;
        }

        .ae-meter__badge {
            width: 28px;
            height: 28px;
        }

        .ae-meter__value strong {
            font-size: 18px;
        }

        .ae-meter__value small {
            font-size: 11px;
        }

        .ae-meter__chart {
            height: 30px;
        }
    }

    @container (max-width: 310px) {
        .ae-meter__badge {
            width: 24px;
            height: 24px;
        }

        .ae-meter__stat {
            gap: 6px;
        }

        .ae-meter__value strong {
            font-size: 16px;
        }
    }
</style>
