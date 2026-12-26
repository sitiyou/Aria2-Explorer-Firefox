<script lang="ts">
    import { Check, ChevronRight, Folder, FolderOpen, RotateCcw } from '@lucide/svelte';
    import { Button, Checkbox, ProgressBar, Select, TextInput } from './ui';
    import { t } from './text';

    export interface FileRow {
        id: string;
        name: string;
        depth: number;
        folder: boolean;
        expanded: boolean;
        checked: boolean;
        partial: boolean;
        size: string;
        progress: number | null;
    }

    export interface Props {
        rows: FileRow[];
        selectable: boolean;
        count: number;
        selectedCount: number;
        dirty: boolean;
        disabled: boolean;
        sort: string;
        onfolder: (id: string) => void;
        oncheck: (id: string, next: boolean) => void;
        onchoose: (type: string) => void;
        onsort: (value: string) => void;
        onreset: () => void;
        onapply: () => void;
    }

    let {
        rows,
        selectable,
        count,
        selectedCount,
        dirty,
        disabled,
        sort,
        onfolder,
        oncheck,
        onchoose,
        onsort,
        onreset,
        onapply
    }: Props = $props();

    let pick = $state('');
    let ext = $state('');

    const simpleSingle = $derived(rows.length === 1 && !rows[0].folder && !selectable);
    const hasFolders = $derived(rows.some((row) => row.folder));

    const sortOptions = [
        { value: 'tree', label: t('Tree', '目录树') },
        { value: 'name', label: t('Name', '名称') },
        { value: 'size', label: t('Size', '大小') },
        { value: 'progress', label: t('Progress', '进度') }
    ];

    const chooseOptions = [
        { value: 'all', label: t('Select all', '全选') },
        { value: 'none', label: t('Clear', '清空') },
        { value: 'invert', label: t('Invert', '反选') },
        { value: 'video', label: t('Video', '视频') },
        { value: 'audio', label: t('Audio', '音频') },
        { value: 'image', label: t('Images', '图片') },
        { value: 'document', label: t('Documents', '文档') },
        { value: 'archive', label: t('Archives', '压缩包') }
    ];

    function handleChoose(next: string) {
        if (!next) return;
        pick = '';
        onchoose(next);
    }

    function applyExt() {
        const clean = ext.trim().replace(/^\.+/, '');
        if (!clean) return;
        onchoose('ext:' + clean);
    }

    function handleExtKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            event.preventDefault();
            applyExt();
        }
    }
</script>

{#if simpleSingle}
    <div class="file">
        <span>{rows[0].name}</span>
        <small class="ae-num">{rows[0].size}</small>
    </div>
{:else}
    <div class="ae-fl">
        <div class="ae-fl__bar">
            <span class="ae-fl__summary ae-num">
                {#if selectable}
                    {selectedCount} / {count} {t('selected', '已选')}
                {:else}
                    {count} {t(count === 1 ? 'file' : 'files', '个文件')}
                {/if}
            </span>
            <div class="ae-fl__controls">
                {#if selectable}
                    <div class="ae-fl__pick">
                        <Select
                            size="sm"
                            bind:value={pick}
                            options={chooseOptions}
                            {disabled}
                            placeholder={t('Select…', '筛选选择')}
                            ariaLabel={t('Quick file selection', '快速选择文件')}
                            onchange={handleChoose}
                        />
                    </div>
                    <div class="ae-fl__ext">
                        <TextInput
                            size="sm"
                            bind:value={ext}
                            {disabled}
                            clearable
                            clearLabel={t('Clear', '清除')}
                            placeholder={t('Ext (mkv)', '扩展名')}
                            aria-label={t('Select by extension', '按扩展名选择')}
                            onkeydown={handleExtKeydown}
                        />
                        <Button
                            size="sm"
                            variant="secondary"
                            disabled={disabled || !ext.trim().replace(/^\.+/, '')}
                            onclick={applyExt}
                        >
                            {t('Pick', '选中')}
                        </Button>
                    </div>
                {/if}
                <div class="ae-fl__sort">
                    <Select
                        size="sm"
                        value={sort}
                        options={sortOptions}
                        {disabled}
                        ariaLabel={t('Sort files', '文件排序')}
                        onchange={onsort}
                    />
                </div>
            </div>
        </div>

        {#if rows.length}
            <div class="ae-fl__list" role="list">
                {#each rows as row (row.id)}
                    {const depth = $derived(Math.min(Math.max(0, row.depth), 5))}
                    <div
                        role="listitem"
                        class={['file ae-fl__row', { 'ae-fl__row--folder': row.folder }]}
                        style={`--ae-depth: ${depth}`}
                    >
                        <div class="ae-fl__lead">
                            {#if row.folder}
                                <button
                                    type="button"
                                    class={['ae-fl__toggle', { 'ae-fl__toggle--open': row.expanded }]}
                                    aria-expanded={row.expanded}
                                    aria-label={row.name}
                                    onclick={() => onfolder(row.id)}
                                >
                                    <ChevronRight size={14} aria-hidden="true" />
                                </button>
                            {:else if hasFolders}
                                <span class="ae-fl__spacer" aria-hidden="true"></span>
                            {/if}

                            {#if selectable}
                                <Checkbox
                                    aria-label={row.name}
                                    {disabled}
                                    indeterminate={row.partial}
                                    bind:checked={
                                        () => row.checked,
                                        (next) => oncheck(row.id, next)
                                    }
                                />
                            {/if}

                            {#if row.folder}
                                <span class="ae-fl__folder-icon" aria-hidden="true">
                                    {#if row.expanded}
                                        <FolderOpen size={15} aria-hidden="true" />
                                    {:else}
                                        <Folder size={15} aria-hidden="true" />
                                    {/if}
                                </span>
                                <button
                                    type="button"
                                    class="ae-fl__folder-name ae-ellipsis"
                                    title={row.name}
                                    onclick={() => onfolder(row.id)}
                                >
                                    {row.name}
                                </button>
                            {:else}
                                <span class="ae-fl__name ae-ellipsis" title={row.name}>{row.name}</span>
                            {/if}
                        </div>

                        <div class="ae-fl__meta">
                            {#if row.progress !== null}
                                <div class="ae-fl__prog">
                                    <ProgressBar
                                        value={row.progress}
                                        tone={row.progress >= 100 ? 'complete' : 'active'}
                                        size="sm"
                                        ariaLabel={row.name}
                                    />
                                    <span class="ae-fl__pct ae-num">{Math.floor(row.progress)}%</span>
                                </div>
                            {/if}
                            <small class="ae-fl__size ae-num">{row.size}</small>
                        </div>
                    </div>
                {/each}
            </div>
        {:else}
            <p class="ae-fl__empty">{t('No files', '暂无文件')}</p>
        {/if}

        {#if selectable && dirty}
            <div class="ae-fl__actions">
                <Button size="sm" variant="secondary" {disabled} onclick={onreset}>
                    <RotateCcw size={14} aria-hidden="true" />
                    {t('Reset', '撤销')}
                </Button>
                <Button
                    size="sm"
                    variant="primary"
                    disabled={disabled || selectedCount === 0}
                    onclick={onapply}
                >
                    <Check size={14} aria-hidden="true" />
                    {t('Apply selection', '应用选择')}
                </Button>
            </div>
        {/if}
    </div>
{/if}

<style>
    .ae-fl {
        container-type: inline-size;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
    }

    .ae-fl__bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
    }

    .ae-fl__summary {
        font-size: 12.5px;
        font-weight: 550;
        color: var(--ae-ink-muted);
        white-space: nowrap;
    }

    .ae-fl__controls {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        min-width: 0;
    }

    .ae-fl__pick {
        flex: 0 1 auto;
        min-width: 118px;
        max-width: 100%;
    }

    .ae-fl__sort {
        flex: 0 1 auto;
        min-width: 100px;
        max-width: 100%;
    }

    .ae-fl__ext {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        width: 164px;
        max-width: 100%;
        min-width: 0;
    }

    .ae-fl__ext > :global(.ae-input-wrap) {
        flex: 1 1 0;
        min-width: 0;
    }

    .ae-fl__ext > :global(.ae-btn) {
        flex: none;
    }

    .ae-fl__list {
        display: flex;
        flex-direction: column;
        border: 1.5px solid var(--ae-edge);
        border-radius: var(--ae-radius-md);
        background-color: var(--ae-paper);
        box-shadow: var(--ae-shadow-stamp);
        overflow: hidden;
    }

    .ae-fl__row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 8px 12px;
        padding: 8px 12px;
        padding-left: calc(10px + var(--ae-depth, 0) * 16px);
        border-bottom: 1px dashed var(--ae-stitch);
        font-size: 13px;
        min-width: 0;
        transition: background-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-fl__row:last-child {
        border-bottom: 0;
    }

    .ae-fl__row:hover {
        background-color: var(--ae-paper-hover);
    }

    .ae-fl__row--folder {
        background-color: var(--ae-ground);
    }

    .ae-fl__lead {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
        max-width: 100%;
    }

    .ae-fl__lead > :global(.ae-checkbox) {
        flex: none;
        width: auto;
    }

    .ae-fl__toggle {
        display: inline-grid;
        place-items: center;
        width: 20px;
        height: 20px;
        padding: 0;
        border: 0;
        border-radius: var(--ae-radius-xs);
        background: transparent;
        color: var(--ae-ink-muted);
        cursor: pointer;
        flex: none;
        transition: transform var(--ae-dur-fast) var(--ae-ease), background-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-fl__toggle:hover {
        background-color: var(--ae-well);
        color: var(--ae-ink);
    }

    .ae-fl__toggle:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 1px;
    }

    .ae-fl__toggle--open {
        transform: rotate(90deg);
    }

    .ae-fl__spacer {
        width: 20px;
        flex: none;
    }

    .ae-fl__folder-icon {
        display: inline-flex;
        color: var(--ae-accent-ink);
        flex: none;
    }

    .ae-fl__folder-name {
        flex: 1 1 0;
        min-width: 0;
        display: block;
        padding: 0;
        border: 0;
        background: transparent;
        color: var(--ae-ink);
        font: inherit;
        font-weight: 600;
        text-align: left;
        cursor: pointer;
    }

    .ae-fl__folder-name:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 2px;
        border-radius: var(--ae-radius-xs);
    }

    .ae-fl__name {
        flex: 1 1 0;
        min-width: 0;
        display: block;
        color: var(--ae-ink);
    }

    .ae-fl__meta {
        display: flex;
        align-items: center;
        gap: 10px;
        flex: none;
    }

    .ae-fl__prog {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 104px;
        min-width: 0;
    }

    .ae-fl__prog > :global(.ae-progress-group) {
        flex: 1 1 0;
        min-width: 0;
    }

    .ae-fl__pct {
        font-size: 11.5px;
        font-weight: 600;
        color: var(--ae-ink-muted);
        min-width: 34px;
        text-align: right;
        white-space: nowrap;
        flex: none;
    }

    .ae-fl__size {
        font-size: 12px;
        color: var(--ae-ink-muted);
        white-space: nowrap;
    }

    .ae-fl__empty {
        margin: 0;
        font-size: 13px;
        color: var(--ae-ink-muted);
    }

    .ae-fl__actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 8px;
    }

    @container (max-width: 460px) {
        .ae-fl__controls {
            flex: 1 1 100%;
        }

        .ae-fl__pick,
        .ae-fl__sort {
            flex: 1 1 112px;
        }

        .ae-fl__row {
            grid-template-columns: minmax(0, 1fr);
            gap: 5px;
            padding: 8px 10px;
            padding-left: calc(8px + min(var(--ae-depth, 0), 4) * 12px);
        }

        .ae-fl__meta {
            justify-content: space-between;
            padding-left: 24px;
            min-width: 0;
        }

        .ae-fl__prog {
            flex: 1;
            max-width: 130px;
        }

        .ae-fl__ext {
            width: 100%;
            flex: 1 0 100%;
        }
    }
</style>
