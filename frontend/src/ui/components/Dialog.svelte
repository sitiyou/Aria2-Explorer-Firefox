<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLDialogAttributes } from 'svelte/elements';
    import { X } from '@lucide/svelte';

    export interface Props extends HTMLDialogAttributes {
        open?: boolean;
        title: string;
        description?: string;
        tone?: 'default' | 'danger';
        closeLabel?: string;
        closeOnBackdrop?: boolean;
        onclose?: () => void;
        children?: Snippet;
        actions?: Snippet;
    }

    let {
        open = $bindable(false),
        title,
        description,
        tone = 'default',
        closeLabel = 'Close',
        closeOnBackdrop = true,
        onclose,
        children,
        actions,
        class: className = '',
        ...rest
    }: Props = $props();

    let dialogEl: HTMLDialogElement | undefined;
    const uid = $props.id();
    const titleId = `ae-dlg-title-${uid}`;
    const descId = `ae-dlg-desc-${uid}`;

    $effect(() => {
        const el = dialogEl;
        if (!el) return;
        if (open && !el.open) {
            el.showModal();
        } else if (!open && el.open) {
            el.close();
        }
    });

    function handleNativeClose() {
        if (open) open = false;
        onclose?.();
    }

    function handleBackdropClick(event: MouseEvent) {
        if (closeOnBackdrop && event.target === dialogEl) {
            open = false;
        }
    }
</script>

<dialog
    bind:this={dialogEl}
    aria-labelledby={titleId}
    aria-describedby={description ? descId : undefined}
    class={['ae-dialog', `ae-dialog--${tone}`, className]}
    onclose={handleNativeClose}
    onclick={handleBackdropClick}
    {...rest}
>
    <div class="ae-dialog__shell">
        <div class="ae-dialog__head">
            <h3 id={titleId} class="ae-dialog__title">{title}</h3>
            <button
                type="button"
                class="ae-dialog__close"
                aria-label={closeLabel}
                onclick={() => {
                    open = false;
                }}
            >
                <X size={16} aria-hidden="true" />
            </button>
        </div>

        <div class="ae-dialog__body">
            {#if description}
                <p id={descId} class="ae-dialog__desc">{description}</p>
            {/if}
            {#if children}
                {@render children()}
            {/if}
        </div>

        {#if actions}
            <div class="ae-dialog__actions">
                {@render actions()}
            </div>
        {/if}
    </div>
</dialog>

<style>
    .ae-dialog {
        width: min(92vw, 404px);
        max-width: 100%;
        padding: 0;
        border: 1.5px solid var(--ae-edge-strong);
        border-top: 4px solid var(--ae-accent);
        border-radius: var(--ae-radius-lg);
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        box-shadow: var(--ae-shadow-pop);
        overflow: hidden;
    }

    .ae-dialog--danger {
        border-top-color: var(--ae-danger);
    }

    .ae-dialog::backdrop {
        background-color: var(--ae-scrim);
    }

    .ae-dialog__shell {
        display: flex;
        flex-direction: column;
    }

    .ae-dialog__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 14px 18px 12px;
        border-bottom: 1px dashed var(--ae-stitch);
    }

    .ae-dialog__title {
        margin: 0;
        font-size: 15px;
        font-weight: 680;
        line-height: 1.3;
        color: var(--ae-ink);
    }

    .ae-dialog--danger .ae-dialog__title {
        color: var(--ae-danger-ink);
    }

    .ae-dialog__close {
        display: inline-grid;
        place-items: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: var(--ae-radius-xs);
        background: transparent;
        color: var(--ae-ink-muted);
        cursor: pointer;
        flex: none;
    }

    .ae-dialog__close:hover {
        background-color: var(--ae-well);
        border-color: var(--ae-border);
        color: var(--ae-ink);
    }

    .ae-dialog__close:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 1px;
    }

    .ae-dialog__body {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 16px 18px;
        font-size: 13px;
        line-height: 1.5;
        color: var(--ae-ink-2);
    }

    .ae-dialog__desc {
        margin: 0;
        color: var(--ae-ink-muted);
    }

    .ae-dialog__actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 8px;
        padding: 12px 18px;
        background-color: var(--ae-ground);
        border-top: 1px dashed var(--ae-stitch);
    }
</style>
