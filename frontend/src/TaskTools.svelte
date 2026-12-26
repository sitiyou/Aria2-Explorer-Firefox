<script lang="ts">
    import {
        ArrowDownWideNarrow,
        ArrowUpNarrowWide,
        Copy,
        ListChecks,
        Pause,
        Play,
        RotateCcw,
        Trash2,
        X
    } from '@lucide/svelte';
    import { Button, IconButton, Select } from './ui';
    import { t } from './text';

    export interface Props {
        count: number;
        selecting: boolean;
        selectedCount: number;
        sort: string;
        descending: boolean;
        disabled: boolean;
        canPause: boolean;
        canResume: boolean;
        canRetry: boolean;
        canClear: boolean;
        canJump?: boolean;
        onaction: (action: string) => void;
        onsort: (sort: string) => void;
        onjump?: (anchor?: HTMLElement) => void;
    }

    let {
        count,
        selecting,
        selectedCount,
        sort,
        descending,
        disabled,
        canPause,
        canResume,
        canRetry,
        canClear,
        canJump = false,
        onaction,
        onsort,
        onjump
    }: Props = $props();

    let scope = $state('');

    const sortOptions = [
        { value: 'default', label: t('Default', '默认排序') },
        { value: 'name', label: t('Name', '名称') },
        { value: 'size', label: t('Size', '大小') },
        { value: 'progress', label: t('Progress', '进度') },
        { value: 'remaining', label: t('Remaining', '剩余时间') },
        { value: 'download', label: t('Download', '下载速度') },
        { value: 'upload', label: t('Upload', '上传速度') }
    ];

    const scopeOptions = [
        { value: 'all', label: t('Select visible', '全选可见') },
        { value: 'failed', label: t('Select failed', '选失败') },
        { value: 'completed', label: t('Select completed', '选已完成') },
        { value: 'invert', label: t('Invert', '反选') }
    ];

    function handleScope(next: string) {
        if (!next) return;
        scope = '';
        onaction(next);
    }
</script>

<div class={['tools ae-tt', { 'ae-tt--selecting': selecting }]}>
    {#if !selecting}
        {#if canJump && onjump}
            <button
                type="button"
                class="ae-tt__count ae-tt__jump ae-num"
                title={t('Jump to row', '跳转到行')}
                onclick={(event) => onjump(event.currentTarget)}
            >
                {count} {t(count === 1 ? 'task' : 'tasks', '个任务')}
            </button>
        {:else}
            <span class="ae-tt__count ae-num">
                {count} {t(count === 1 ? 'task' : 'tasks', '个任务')}
            </span>
        {/if}
        <div class="ae-tt__group">
            <div class="ae-tt__sort">
                <Select
                    size="sm"
                    value={sort}
                    options={sortOptions}
                    {disabled}
                    ariaLabel={t('Sort tasks', '排序方式')}
                    onchange={onsort}
                />
            </div>
            <IconButton
                size="sm"
                variant="ghost"
                {disabled}
                pressed={descending}
                label={descending ? t('Descending', '降序') : t('Ascending', '升序')}
                onclick={() => onaction('direction')}
            >
                {#if descending}
                    <ArrowDownWideNarrow size={15} aria-hidden="true" />
                {:else}
                    <ArrowUpNarrowWide size={15} aria-hidden="true" />
                {/if}
            </IconButton>
            <Button
                size="sm"
                variant="ghost"
                disabled={disabled || count === 0}
                onclick={() => onaction('toggle')}
            >
                <ListChecks size={14} aria-hidden="true" />
                <span>{t('Select', '多选')}</span>
            </Button>
            {#if canPause}
                <Button size="sm" variant="ghost" {disabled} onclick={() => onaction('pause')}>
                    <Pause size={14} aria-hidden="true" />
                    <span>{t('Pause all', '全部暂停')}</span>
                </Button>
            {/if}
            {#if canResume}
                <Button size="sm" variant="ghost" {disabled} onclick={() => onaction('resume')}>
                    <Play size={14} aria-hidden="true" />
                    <span>{t('Resume all', '全部继续')}</span>
                </Button>
            {/if}
            {#if canClear}
                <Button size="sm" variant="ghost" {disabled} onclick={() => onaction('clear')}>
                    <Trash2 size={14} aria-hidden="true" />
                    <span>{t('Clear history', '清空记录')}</span>
                </Button>
            {/if}
        </div>
    {:else}
        <strong class="ae-tt__selected ae-num">
            {selectedCount} {t('selected', '项已选')}
        </strong>
        <div class="ae-tt__group">
            <Button size="sm" variant="secondary" {disabled} onclick={() => onaction('toggle')}>
                <X size={14} aria-hidden="true" />
                <span>{t('Done', '退出')}</span>
            </Button>
            <div class="ae-tt__scope">
                <Select
                    size="sm"
                    bind:value={scope}
                    options={scopeOptions}
                    {disabled}
                    placeholder={t('Select…', '选择范围')}
                    ariaLabel={t('Selection scope', '选择范围')}
                    onchange={handleScope}
                />
            </div>
            <Button size="sm" variant="ghost" disabled={disabled || !canPause} onclick={() => onaction('pause')}>
                <Pause size={14} aria-hidden="true" />
                <span>{t('Pause', '暂停')}</span>
            </Button>
            <Button size="sm" variant="ghost" disabled={disabled || !canResume} onclick={() => onaction('resume')}>
                <Play size={14} aria-hidden="true" />
                <span>{t('Resume', '继续')}</span>
            </Button>
            {#if canRetry}
                <Button size="sm" variant="ghost" {disabled} onclick={() => onaction('retry')}>
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>{t('Retry', '重试')}</span>
                </Button>
            {/if}
            <Button
                size="sm"
                variant="ghost"
                disabled={disabled || selectedCount === 0}
                onclick={() => onaction('copy')}
            >
                <Copy size={14} aria-hidden="true" />
                <span>{t('Copy links', '复制链接')}</span>
            </Button>
            <Button
                size="sm"
                variant="danger"
                disabled={disabled || selectedCount === 0}
                onclick={() => onaction('remove')}
            >
                <Trash2 size={14} aria-hidden="true" />
                <span>{t('Remove', '移除')}</span>
            </Button>
        </div>
    {/if}
</div>

<style>
    .ae-tt {
        container-type: inline-size;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px 8px;
        min-width: 0;
    }

    .ae-tt--selecting {
        padding: 8px 10px;
        margin-bottom: 6px;
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-accent-wash);
        border: 1.5px solid var(--ae-accent-line);
        border-left: 3.5px solid var(--ae-accent);
        box-shadow: var(--ae-shadow-stamp);
    }

    .ae-tt__count {
        margin-right: auto;
        font-size: 13px;
        color: var(--ae-ink-muted);
        white-space: nowrap;
    }

    .ae-tt__jump {
        padding: 3px 7px;
        margin-left: -7px;
        border: 1px solid transparent;
        border-radius: var(--ae-radius-xs);
        background: transparent;
        font-family: inherit;
        font-weight: 560;
        cursor: pointer;
        transition:
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-tt__jump:hover {
        background-color: var(--ae-paper);
        border-color: var(--ae-edge);
        color: var(--ae-accent-ink);
        box-shadow: var(--ae-shadow-key);
    }

    .ae-tt__jump:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 2px;
    }

    .ae-tt__selected {
        margin-right: auto;
        font-size: 13px;
        font-weight: 600;
        color: var(--ae-accent-ink);
        white-space: nowrap;
    }

    .ae-tt__group {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px 6px;
        min-width: 0;
        max-width: 100%;
    }

    .ae-tt :global(.ae-select-wrap) {
        padding: 0 8px;
    }

    .ae-tt :global(.ae-icobtn) {
        padding: 0;
    }

    .ae-tt__sort {
        min-width: 118px;
        max-width: 100%;
        flex: 0 1 auto;
    }

    .ae-tt__scope {
        min-width: 118px;
        max-width: 100%;
        flex: 0 1 auto;
    }

    @container (max-width: 420px) {
        .ae-tt__group {
            flex: 1 1 100%;
        }

        .ae-tt__sort,
        .ae-tt__scope {
            flex: 1 1 118px;
        }
    }
</style>
