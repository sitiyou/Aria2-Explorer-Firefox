<script lang="ts">
    import { onDestroy, tick } from 'svelte';
    import { ArrowDownToLine, ArrowUpToLine, CornerDownLeft } from '@lucide/svelte';
    import { Button } from './ui';
    import { t } from './text';

    export interface Props {
        total: number;
        current: number;
        active: boolean;
        scrollPulse: number;
        scrolled: boolean;
        resetKey?: string;
        onjump: (index: number) => void;
    }

    let {
        total,
        current,
        active,
        scrollPulse,
        scrolled,
        resetKey = '',
        onjump
    }: Props = $props();

    const uid = $props.id();
    const errorId = `ae-jump-err-${uid}`;
    const clampedCurrent = $derived(Math.min(total, Math.max(1, current)));

    let open = $state(false);
    let pillVisible = $state(false);
    let hovered = $state(false);
    let focused = $state(false);
    let draft = $state('');
    let error = $state('');

    let popEl = $state<HTMLDivElement>();
    let pillEl = $state<HTMLButtonElement>();
    let inputEl = $state<HTMLInputElement>();
    let hideTimer: number | undefined;
    let lastPulse = 0;
    let lastReset: string | undefined;
    let opener: HTMLElement | null = null;
    let toggleEl: HTMLElement | null = null;
    let openedFromPill = false;

    function clearHideTimer() {
        if (hideTimer !== undefined) {
            window.clearTimeout(hideTimer);
            hideTimer = undefined;
        }
    }

    function scheduleHide() {
        clearHideTimer();
        if (open || hovered || focused) return;
        hideTimer = window.setTimeout(() => {
            hideTimer = undefined;
            if (!open && !hovered && !focused) pillVisible = false;
        }, 1800);
    }

    function resetAll() {
        open = false;
        pillVisible = false;
        hovered = false;
        focused = false;
        error = '';
        opener = null;
        toggleEl = null;
        openedFromPill = false;
        clearHideTimer();
    }

    export function openPopover(from?: HTMLElement | null) {
        if (!active || total <= 0) return;
        if (open) {
            closePopover(false);
            return;
        }
        openedFromPill = !!from && from === pillEl;
        toggleEl = from && !openedFromPill ? from : null;
        opener = openedFromPill ? null : (from ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null));
        hovered = false;
        focused = false;
        draft = String(clampedCurrent);
        error = '';
        open = true;
        clearHideTimer();
        void tick().then(() => {
            inputEl?.focus();
            inputEl?.select();
        });
    }

    function closePopover(restoreFocus = false) {
        if (!open) return;
        const fromPill = openedFromPill;
        const target = opener;
        open = false;
        error = '';
        opener = null;
        toggleEl = null;
        openedFromPill = false;
        if (restoreFocus) {
            if (fromPill) {
                pillVisible = true;
                void tick().then(() => {
                    pillEl?.focus({ preventScroll: true });
                });
                return;
            }
            if (target?.isConnected && target !== document.body) {
                target.focus({ preventScroll: true });
            }
        }
        if (pillVisible) scheduleHide();
    }

    function submitIndex(targetOneBased: number) {
        open = false;
        error = '';
        opener = null;
        toggleEl = null;
        openedFromPill = false;
        hovered = false;
        focused = false;
        onjump(targetOneBased - 1);
        if (pillVisible) scheduleHide();
    }

    function handleSubmit(event: SubmitEvent) {
        event.preventDefault();
        const raw = draft.trim();
        const num = /^\d+$/.test(raw) ? Number(raw) : NaN;
        if (!Number.isSafeInteger(num) || num < 1 || num > total) {
            error = `${t('Out of range', '行号超出范围')} (1–${total})`;
            inputEl?.focus();
            return;
        }
        submitIndex(num);
    }

    function handleFocusOut(event: FocusEvent) {
        const next = event.relatedTarget as Node | null;
        if (next && popEl?.contains(next)) return;
        closePopover(false);
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closePopover(true);
        }
    }

    $effect(() => {
        if (!active) resetAll();
    });

    $effect(() => {
        const key = resetKey;
        if (lastReset === undefined) {
            lastReset = key;
            return;
        }
        if (key === lastReset) return;
        lastReset = key;
        resetAll();
    });

    $effect(() => {
        const pulse = scrollPulse;
        if (!active || pulse === lastPulse) return;
        lastPulse = pulse;
        if (scrolled) {
            pillVisible = true;
            scheduleHide();
        } else if (!open && !hovered && !focused) {
            pillVisible = false;
            clearHideTimer();
        }
    });

    $effect(() => {
        if (!open) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (target && (popEl?.contains(target) || toggleEl?.contains(target))) return;
            closePopover(false);
        };
        window.addEventListener('pointerdown', onPointerDown, true);
        return () => window.removeEventListener('pointerdown', onPointerDown, true);
    });

    onDestroy(() => {
        clearHideTimer();
    });
</script>

{#if active && (open || pillVisible)}
    <div class="ae-jump-dock">
        {#if open}
            <div
                bind:this={popEl}
                class="ae-jump-pop"
                role="dialog"
                tabindex={-1}
                aria-label={t('Jump to row', '跳转到行')}
                onfocusout={handleFocusOut}
                onkeydown={handleKeydown}
                onpointerdown={(event) => {
                    if (event.target !== inputEl) event.preventDefault();
                }}
            >
                <form class="ae-jump-form" onsubmit={handleSubmit} novalidate>
                    <label class="ae-jump-field">
                        <span class="ae-jump-hash ae-mono" aria-hidden="true">#</span>
                        <input
                            bind:this={inputEl}
                            bind:value={draft}
                            type="text"
                            inputmode="numeric"
                            autocomplete="off"
                            spellcheck={false}
                            class="ae-jump-input ae-mono"
                            aria-label={t('Row number', '行号')}
                            aria-invalid={!!error || undefined}
                            aria-describedby={error ? errorId : undefined}
                            oninput={() => {
                                if (error) error = '';
                            }}
                        />
                        <span class="ae-jump-total ae-mono">/ {total}</span>
                    </label>
                    <Button type="submit" variant="primary" size="sm">
                        <CornerDownLeft size={13} aria-hidden="true" />
                        <span>{t('Go', '跳转')}</span>
                    </Button>
                </form>

                {#if error}
                    <p id={errorId} class="ae-jump-err" role="alert">{error}</p>
                {/if}

                <div class="ae-jump-quick">
                    <Button type="button" variant="secondary" size="sm" onclick={() => submitIndex(1)}>
                        <ArrowUpToLine size={13} aria-hidden="true" />
                        <span>{t('Top', '顶部')}</span>
                    </Button>
                    <Button type="button" variant="secondary" size="sm" onclick={() => submitIndex(total)}>
                        <ArrowDownToLine size={13} aria-hidden="true" />
                        <span>{t('Bottom', '末尾')}</span>
                    </Button>
                </div>
            </div>
        {:else}
            <button
                bind:this={pillEl}
                type="button"
                class="ae-jump-pill ae-mono"
                aria-label={t('Jump to row', '跳转到行')}
                title={t('Jump to row', '跳转到行')}
                onpointerenter={() => {
                    hovered = true;
                    clearHideTimer();
                }}
                onpointerleave={() => {
                    hovered = false;
                    scheduleHide();
                }}
                onfocus={() => {
                    focused = true;
                    clearHideTimer();
                }}
                onblur={() => {
                    focused = false;
                    scheduleHide();
                }}
                onclick={(event) => openPopover(event.currentTarget)}
            >
                <span class="ae-jump-pill__cur">#{clampedCurrent}</span>
                <span class="ae-jump-pill__sep">/</span>
                <span class="ae-jump-pill__tot">{total}</span>
            </button>
        {/if}
    </div>
{/if}

<style>
    .ae-jump-dock {
        position: sticky;
        bottom: 14px;
        z-index: 25;
        display: flex;
        justify-content: center;
        align-items: flex-end;
        height: 0;
        overflow: visible;
        pointer-events: none;
    }

    .ae-jump-pill {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 28px;
        padding: 0 11px;
        border: 1.5px solid var(--ae-edge-strong);
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        box-shadow: var(--ae-shadow-pop);
        font-size: 12px;
        font-weight: 650;
        line-height: 1;
        cursor: pointer;
        transition:
            transform var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            background-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-jump-pill:hover {
        border-color: var(--ae-accent);
        background-color: var(--ae-paper-hover);
        transform: translateY(-1px);
    }

    .ae-jump-pill:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 2px;
    }

    .ae-jump-pill__cur {
        color: var(--ae-accent-ink);
    }

    .ae-jump-pill__sep,
    .ae-jump-pill__tot {
        color: var(--ae-ink-muted);
    }

    .ae-jump-pop {
        pointer-events: auto;
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: min(268px, calc(100vw - 24px));
        padding: 10px;
        border: 1.5px solid var(--ae-edge-strong);
        border-top: 3px solid var(--ae-accent);
        border-radius: var(--ae-radius-md);
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        box-shadow: var(--ae-shadow-pop);
    }

    .ae-jump-form {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
    }

    .ae-jump-field {
        flex: 1 1 0;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 4px;
        height: 28px;
        padding: 0 8px;
        border: 1.5px solid var(--ae-edge);
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-paper);
        box-shadow: inset 0 2px 0 rgba(18, 28, 45, 0.04);
    }

    .ae-jump-field:focus-within {
        border-color: var(--ae-ring);
        box-shadow: 0 0 0 3px var(--ae-ring-halo);
    }

    .ae-jump-hash,
    .ae-jump-total {
        font-size: 12px;
        font-weight: 600;
        color: var(--ae-ink-muted);
        white-space: nowrap;
        flex: none;
    }

    .ae-jump-input {
        flex: 1 1 0;
        min-width: 0;
        width: 100%;
        height: 100%;
        padding: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--ae-ink);
        font-size: 12.5px;
        font-weight: 600;
    }

    .ae-jump-err {
        margin: 0;
        font-size: 11.5px;
        font-weight: 600;
        line-height: 1.35;
        color: var(--ae-danger-ink);
    }

    .ae-jump-quick {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        padding-top: 6px;
        border-top: 1px dashed var(--ae-stitch);
    }
</style>
