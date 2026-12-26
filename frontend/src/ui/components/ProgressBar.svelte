<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';

    export type ProgressTone = 'active' | 'complete' | 'paused' | 'waiting' | 'error' | 'accent';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        value?: number | null;
        max?: number;
        tone?: ProgressTone;
        size?: 'sm' | 'md' | 'lg';
        ticks?: boolean;
        label?: string;
        readout?: string;
        ariaLabel?: string;
    }

    let {
        value = null,
        max = 100,
        tone = 'active',
        size = 'md',
        ticks = false,
        label,
        readout,
        ariaLabel,
        class: className = '',
        ...rest
    }: Props = $props();

    const indeterminate = $derived(value === null || value === undefined || Number.isNaN(value));
    const safeMax = $derived(max > 0 ? max : 100);
    const pct = $derived(
        indeterminate ? 0 : Math.min(100, Math.max(0, ((value as number) / safeMax) * 100))
    );
</script>

<div class={['ae-progress-group', className]} {...rest}>
    {#if label || readout}
        <div class="ae-progress-head">
            {#if label}
                <span class="ae-progress-label ae-ellipsis">{label}</span>
            {/if}
            {#if readout}
                <span class={['ae-progress-readout ae-num', `ae-progress-readout--${tone}`]}>{readout}</span>
            {/if}
        </div>
    {/if}
    <div
        role="progressbar"
        aria-label={ariaLabel ?? label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={indeterminate ? undefined : Math.min(safeMax, Math.max(0, value as number))}
        class={[
            'ae-progress',
            `ae-progress--${size}`,
            `ae-progress--${tone}`,
            { 'ae-progress--ticks': ticks, 'ae-progress--indeterminate': indeterminate }
        ]}
    >
        <div
            class="ae-progress__fill"
            style={indeterminate ? undefined : `width: ${pct}%`}
        ></div>
    </div>
</div>

<style>
    .ae-progress-group {
        display: flex;
        flex-direction: column;
        gap: 5px;
        width: 100%;
        min-width: 0;
    }

    .ae-progress-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        min-width: 0;
    }

    .ae-progress-label {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--ae-ink-2);
    }

    .ae-progress-readout {
        font-size: 12px;
        font-weight: 650;
        flex: none;
        color: var(--ae-ink-muted);
    }

    .ae-progress-readout--active {
        color: var(--ae-dl-ink);
    }

    .ae-progress-readout--complete {
        color: var(--ae-ok-ink);
    }

    .ae-progress-readout--paused {
        color: var(--ae-warn-ink);
    }

    .ae-progress-readout--error {
        color: var(--ae-danger-ink);
    }

    .ae-progress-readout--accent {
        color: var(--ae-accent-ink);
    }

    .ae-progress {
        position: relative;
        width: 100%;
        border-radius: var(--ae-radius-xs);
        background-color: var(--ae-well);
        border: 1px solid var(--ae-border);
        box-shadow: inset 0 1px 0 rgba(18, 28, 45, 0.06);
        overflow: hidden;
    }

    .ae-progress--ticks::after {
        content: "";
        position: absolute;
        inset: 0;
        pointer-events: none;
        background-image: repeating-linear-gradient(
            90deg,
            transparent 0 calc(20% - 1px),
            var(--ae-edge) calc(20% - 1px) 20%
        );
        opacity: 0.45;
    }

    .ae-progress--sm {
        height: 6px;
    }

    .ae-progress--md {
        height: 8px;
    }

    .ae-progress--lg {
        height: 10px;
    }

    .ae-progress__fill {
        height: 100%;
        min-width: 0;
        border-radius: 1px;
        background-color: var(--ae-dl-fill);
        transition: width 200ms var(--ae-ease);
    }

    .ae-progress--active .ae-progress__fill {
        background-color: var(--ae-dl-fill);
    }

    .ae-progress--complete .ae-progress__fill {
        background-color: var(--ae-ok-fill);
    }

    .ae-progress--accent .ae-progress__fill {
        background-color: var(--ae-accent);
    }

    .ae-progress--paused .ae-progress__fill {
        background-color: var(--ae-warn-fill);
        background-image: repeating-linear-gradient(
            -45deg,
            rgba(255, 255, 255, 0.28) 0 4px,
            transparent 4px 8px
        );
    }

    .ae-progress--waiting .ae-progress__fill {
        background-color: var(--ae-edge-strong);
    }

    .ae-progress--error .ae-progress__fill {
        background-color: var(--ae-danger);
    }

    .ae-progress--indeterminate .ae-progress__fill {
        width: 36%;
        background-image: repeating-linear-gradient(
            -45deg,
            rgba(255, 255, 255, 0.28) 0 5px,
            transparent 5px 10px
        );
        animation: ae-indeterminate 1.4s var(--ae-ease) infinite;
    }

    @media (forced-colors: active) {
        .ae-progress {
            border: 1px solid CanvasText;
        }
        .ae-progress__fill {
            background-color: Highlight;
        }
    }
</style>
