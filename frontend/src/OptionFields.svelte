<script lang="ts">
    import { ChevronRight, Eye, EyeOff } from '@lucide/svelte';
    import { CountBadge, Select, TextArea, TextInput } from './ui';
    import { t } from './text';

    export interface OptionFieldOption {
        value: string;
        label: string;
    }

    export interface OptionField {
        key: string;
        label: string;
        hint?: string;
        value: string;
        kind: 'text' | 'select' | 'multiline' | 'password';
        options?: OptionFieldOption[];
        error?: string;
    }

    export interface OptionFieldGroup {
        id: string;
        label: string;
        fields: OptionField[];
    }

    export interface Props {
        groups: OptionFieldGroup[];
        disabled: boolean;
        onedit: (key: string, value: string) => void;
    }

    let { groups, disabled, onedit }: Props = $props();

    const uid = $props.id();
    let toggled = $state<Record<string, boolean>>({});
    let revealed = $state<Record<string, boolean>>({});

    function toggleGroup(id: string, current: boolean) {
        toggled = { ...toggled, [id]: !current };
    }

    function toggleReveal(key: string) {
        revealed = { ...revealed, [key]: !revealed[key] };
    }
</script>

<div class="ae-of">
    {#each groups as group, idx (group.id)}
        {const hasError = $derived(group.fields.some((f) => !!f.error))}
        {const open = $derived(hasError || (toggled[group.id] ?? idx === 0))}
        {const panelId = $derived(`ae-of-p-${uid}-${group.id}`)}
        <section class={['ae-of__group', { 'ae-of__group--error': hasError }]}>
            <button
                type="button"
                class="ae-of__head"
                aria-expanded={open}
                aria-controls={panelId}
                onclick={() => toggleGroup(group.id, open)}
            >
                <span class={['ae-of__chev', { 'ae-of__chev--open': open }]} aria-hidden="true">
                    <ChevronRight size={14} aria-hidden="true" />
                </span>
                <span class="ae-of__title ae-ellipsis">{group.label}</span>
                <CountBadge count={group.fields.length} variant={hasError ? 'accent' : 'quiet'} size="xs" />
            </button>

            {#if open}
                <div id={panelId} class="ae-of__grid">
                    {#each group.fields as field (field.key)}
                        {const fieldId = $derived(`ae-of-f-${uid}-${field.key}`)}
                        {const hintId = $derived(`ae-of-h-${uid}-${field.key}`)}
                        {const errorId = $derived(`ae-of-e-${uid}-${field.key}`)}
                        {const describedBy = $derived(
                            [field.hint ? hintId : '', field.error ? errorId : ''].filter(Boolean).join(' ') || undefined
                        )}
                        <div class={['ae-of__field', { 'ae-of__field--full': field.kind === 'multiline' }]}>
                            <label class="ae-of__label" for={fieldId}>
                                <span>{field.label}</span>
                                {#if field.label !== field.key}
                                    <code class="ae-of__key ae-mono">{field.key}</code>
                                {/if}
                            </label>

                            {#if field.kind === 'select'}
                                <Select
                                    id={fieldId}
                                    name={field.key}
                                    options={field.options ?? []}
                                    value={field.value}
                                    {disabled}
                                    invalid={!!field.error}
                                    ariaLabel={field.label}
                                    aria-describedby={describedBy}
                                    onchange={(next) => onedit(field.key, next)}
                                />
                            {:else if field.kind === 'multiline'}
                                <TextArea
                                    id={fieldId}
                                    name={field.key}
                                    rows={3}
                                    mono
                                    spellcheck={false}
                                    {disabled}
                                    invalid={!!field.error}
                                    aria-describedby={describedBy}
                                    value={field.value}
                                    oninput={(event) => onedit(field.key, event.currentTarget.value)}
                                />
                            {:else if field.kind === 'password'}
                                <TextInput
                                    id={fieldId}
                                    name={field.key}
                                    type={revealed[field.key] ? 'text' : 'password'}
                                    spellcheck={false}
                                    autocomplete="off"
                                    {disabled}
                                    invalid={!!field.error}
                                    aria-describedby={describedBy}
                                    value={field.value}
                                    oninput={(event) => onedit(field.key, event.currentTarget.value)}
                                >
                                    {#snippet trailing()}
                                        <button
                                            type="button"
                                            class="ae-of__eye"
                                            {disabled}
                                            aria-label={revealed[field.key] ? t('Hide value', '隐藏内容') : t('Show value', '显示内容')}
                                            aria-pressed={!!revealed[field.key]}
                                            onclick={() => toggleReveal(field.key)}
                                        >
                                            {#if revealed[field.key]}
                                                <EyeOff size={14} aria-hidden="true" />
                                            {:else}
                                                <Eye size={14} aria-hidden="true" />
                                            {/if}
                                        </button>
                                    {/snippet}
                                </TextInput>
                            {:else}
                                <TextInput
                                    id={fieldId}
                                    name={field.key}
                                    spellcheck={false}
                                    {disabled}
                                    invalid={!!field.error}
                                    aria-describedby={describedBy}
                                    value={field.value}
                                    oninput={(event) => onedit(field.key, event.currentTarget.value)}
                                />
                            {/if}

                            {#if field.error}
                                <p id={errorId} class="ae-of__error" role="alert">{field.error}</p>
                            {/if}
                            {#if field.hint}
                                <p id={hintId} class="ae-of__hint">{field.hint}</p>
                            {/if}
                        </div>
                    {/each}
                </div>
            {/if}
        </section>
    {/each}
</div>

<style>
    .ae-of {
        container-type: inline-size;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
    }

    .ae-of__group {
        border: 1.5px solid var(--ae-edge);
        border-radius: var(--ae-radius-md);
        background-color: var(--ae-paper);
        box-shadow: var(--ae-shadow-stamp);
        overflow: hidden;
    }

    .ae-of__group--error {
        border-color: var(--ae-danger);
    }

    .ae-of__head {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 10px 14px;
        border: 0;
        background-color: var(--ae-ground);
        color: var(--ae-ink);
        font-family: var(--ae-font-sans);
        font-size: 13px;
        font-weight: 650;
        text-align: left;
        cursor: pointer;
        transition: background-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-of__head:hover {
        background-color: var(--ae-well);
    }

    .ae-of__head:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: -2px;
    }

    .ae-of__chev {
        display: inline-flex;
        color: var(--ae-ink-muted);
        flex: none;
        transition: transform var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-of__chev--open {
        transform: rotate(90deg);
        color: var(--ae-accent-ink);
    }

    .ae-of__title {
        flex: 1;
    }

    .ae-of__grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
        gap: 14px 16px;
        padding: 14px;
        border-top: 1px dashed var(--ae-stitch);
    }

    .ae-of__field {
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 0;
    }

    .ae-of__field--full {
        grid-column: 1 / -1;
    }

    .ae-of__label {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 4px 8px;
        font-size: 12.5px;
        font-weight: 580;
        color: var(--ae-ink-2);
        line-height: 1.35;
    }

    .ae-of__key {
        font-size: 11px;
        font-weight: 450;
        color: var(--ae-ink-muted);
        overflow-wrap: anywhere;
    }

    .ae-of__hint {
        margin: 0;
        font-size: 11.5px;
        line-height: 1.45;
        color: var(--ae-ink-muted);
        overflow-wrap: anywhere;
    }

    .ae-of__error {
        margin: 0;
        font-size: 12px;
        font-weight: 560;
        line-height: 1.4;
        color: var(--ae-danger-ink);
        overflow-wrap: anywhere;
    }

    .ae-of__eye {
        display: inline-grid;
        place-items: center;
        width: 22px;
        height: 22px;
        padding: 0;
        border: 0;
        border-radius: var(--ae-radius-xs);
        background: transparent;
        color: var(--ae-ink-muted);
        cursor: pointer;
    }

    .ae-of__eye:hover:not(:disabled) {
        background-color: var(--ae-well);
        color: var(--ae-ink);
    }

    .ae-of__eye:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 1px;
    }

    .ae-of__eye:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }

    @container (max-width: 360px) {
        .ae-of__head {
            padding: 9px 11px;
        }

        .ae-of__grid {
            padding: 11px;
            gap: 12px;
        }
    }
</style>
