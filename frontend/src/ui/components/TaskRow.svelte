<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLAttributes } from 'svelte/elements';
    import type { FileKind } from '../file-kind';
    import type { TaskStatus } from '../theme';
    import FileStamp from './FileStamp.svelte';
    import ProgressBar, { type ProgressTone } from './ProgressBar.svelte';
    import StatusBadge from './StatusBadge.svelte';

    export interface Props extends HTMLAttributes<HTMLElement> {
        name: string;
        status: TaskStatus;
        statusLabel: string;
        progress?: number | null;
        showProgress?: boolean;
        percentText?: string;
        sizeText?: string;
        speedText?: string;
        etaText?: string;
        fileKind?: FileKind;
        fileExt?: string;
        compact?: boolean;
        selected?: boolean;
        dragging?: boolean;
        dropTarget?: boolean;
        onclick?: () => void;
        leading?: Snippet;
        actions?: Snippet;
    }

    let {
        name,
        status,
        statusLabel,
        progress = null,
        showProgress = true,
        percentText,
        sizeText,
        speedText,
        etaText,
        fileKind,
        fileExt,
        compact = false,
        selected = false,
        dragging = false,
        dropTarget = false,
        onclick,
        leading,
        actions,
        class: className = '',
        ...rest
    }: Props = $props();

    const progressTone = $derived.by<ProgressTone>(() => {
        if (status === 'complete' || status === 'seeding') return 'complete';
        if (status === 'paused') return 'paused';
        if (status === 'waiting' || status === 'removed') return 'waiting';
        if (status === 'error') return 'error';
        return 'active';
    });
</script>

{#snippet rowContent()}
    <span class="ae-task__stamp">
        <FileStamp
            {name}
            kind={fileKind}
            ext={fileExt}
            {status}
            size={compact ? 'sm' : 'md'}
            showExt={!compact}
        />
    </span>
    <span class="ae-task__info">
        <span class="ae-task__top">
            <strong class="ae-task__name ae-ellipsis">{name}</strong>
            {#if percentText}
                <span class={['ae-task__pct ae-num', `ae-task__pct--${progressTone}`]}>{percentText}</span>
            {/if}
        </span>
        {#if showProgress}
            <ProgressBar
                value={progress}
                tone={progressTone}
                size="sm"
                ariaLabel={name}
            />
        {/if}
        <span class="ae-task__meta">
            <StatusBadge {status} label={statusLabel} {compact} />
            {#if sizeText}
                <span class="ae-task__size ae-num">{sizeText}</span>
            {/if}
            {#if speedText || etaText}
                <span class="ae-task__telemetry ae-num">
                    {#if speedText}
                        <span class="ae-task__speed">{speedText}</span>
                    {/if}
                    {#if etaText}
                        <span class="ae-task__eta">{etaText}</span>
                    {/if}
                </span>
            {/if}
        </span>
    </span>
{/snippet}

<article
    class={[
        'ae-task',
        `ae-task--${status}`,
        {
            'ae-task--compact': compact,
            'ae-task--selected': selected,
            'ae-task--dragging': dragging,
            'ae-task--drop-target': dropTarget
        },
        className
    ]}
    {...rest}
>
    {#if leading}
        <div class="ae-task__leading">
            {@render leading()}
        </div>
    {/if}

    {#if onclick}
        <button type="button" class="ae-task__main" title={name} {onclick}>
            {@render rowContent()}
        </button>
    {:else}
        <div class="ae-task__main" title={name}>
            {@render rowContent()}
        </div>
    {/if}

    {#if actions}
        <div class="ae-task__actions">
            {@render actions()}
        </div>
    {/if}
</article>

<style>
    .ae-task {
        container-type: inline-size;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0 16px;
        background-color: var(--ae-paper);
        transition:
            background-color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-task:hover {
        background-color: var(--ae-paper-hover);
        box-shadow: inset 3px 0 0 var(--ae-accent-line);
    }

    .ae-task--selected,
    .ae-task--selected:hover {
        background-color: var(--ae-accent-wash);
        box-shadow: inset 3px 0 0 var(--ae-accent);
    }

    .ae-task--dragging {
        opacity: 0.55;
        background-color: var(--ae-well);
    }

    .ae-task--drop-target {
        background-color: var(--ae-accent-wash);
        box-shadow: inset 0 2.5px 0 var(--ae-accent);
    }

    .ae-task__leading {
        display: inline-flex;
        align-items: center;
        flex: none;
    }

    :global(.ae-task + .ae-task) {
        border-top: 1px dashed var(--ae-stitch);
    }

    .ae-task--compact {
        padding: 0 12px;
        gap: 8px;
    }

    .ae-task__main {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 13px;
        padding: 14px 0;
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: left;
    }

    button.ae-task__main {
        cursor: pointer;
    }

    button.ae-task__main:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: -2px;
        border-radius: var(--ae-radius-xs);
    }

    .ae-task--compact .ae-task__main {
        padding: var(--ae-task-pad-y, 10px) 0;
        gap: 9px;
    }

    .ae-task__stamp {
        display: inline-flex;
        flex: none;
    }

    .ae-task__info {
        flex: 1;
        min-width: 0;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 7px;
    }

    .ae-task--compact .ae-task__info {
        gap: 5px;
    }

    .ae-task__top {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        min-width: 0;
    }

    .ae-task__name {
        font-size: 14.5px;
        font-weight: 620;
        line-height: 1.32;
        color: var(--ae-ink);
        transition: color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-task--compact .ae-task__name {
        font-size: 13px;
        font-weight: 600;
        line-height: 1.35;
    }

    button.ae-task__main:hover .ae-task__name {
        color: var(--ae-accent-ink);
    }

    .ae-task__pct {
        font-size: 13px;
        font-weight: 680;
        flex: none;
        color: var(--ae-ink-muted);
    }

    .ae-task--compact .ae-task__pct {
        font-size: 12px;
        font-weight: 650;
    }

    .ae-task__pct--active {
        color: var(--ae-dl-ink);
    }

    .ae-task__pct--complete {
        color: var(--ae-ok-ink);
    }

    .ae-task__pct--paused {
        color: var(--ae-warn-ink);
    }

    .ae-task__pct--error {
        color: var(--ae-danger-ink);
    }

    .ae-task__meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px 12px;
        font-size: 13px;
        line-height: 1.35;
        color: var(--ae-ink-muted);
    }

    .ae-task--compact .ae-task__meta {
        font-size: 11.5px;
        gap: 4px 7px;
    }

    .ae-task__size {
        white-space: nowrap;
        font-weight: 520;
    }

    .ae-task--compact .ae-task__size {
        font-weight: 450;
    }

    .ae-task__telemetry {
        margin-left: auto;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        white-space: nowrap;
    }

    .ae-task--compact .ae-task__telemetry {
        gap: 7px;
    }

    .ae-task__speed {
        font-weight: 640;
        color: var(--ae-dl-ink);
    }

    .ae-task--compact .ae-task__speed {
        font-weight: 600;
    }

    .ae-task--seeding .ae-task__speed {
        color: var(--ae-ok-ink);
    }

    .ae-task__eta {
        color: var(--ae-ink-muted);
        font-weight: 500;
    }

    .ae-task--compact .ae-task__eta {
        font-weight: 450;
    }

    .ae-task__actions {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex: none;
    }

    @container (max-width: 360px) {
        .ae-task__eta {
            display: none;
        }
    }

    @container (max-width: 310px) {
        .ae-task__stamp {
            display: none;
        }
    }
</style>
