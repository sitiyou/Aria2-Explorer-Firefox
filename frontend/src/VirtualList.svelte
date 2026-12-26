<script lang="ts" generics="T">
    import { flushSync, onDestroy, type Snippet } from 'svelte';
    import { VirtualLayout, type HeightDefaults } from './virtual-list';

    export interface Props<Item> {
        total: number;
        offset: number;
        items: readonly Item[];
        finishedFrom: number;
        keyOf: (item: Item) => string;
        kindOf: (item: Item) => number;
        defaults: HeightDefaults;
        scrollContainer?: HTMLElement | null;
        threshold?: number;
        overscan?: number;
        resetKey?: string;
        onrange?: (first: number, end: number) => void;
        onscrollstate?: (visibleFirst: number, visibleEnd: number, scrolled: boolean) => void;
        onland?: (gid: string) => void;
        row: Snippet<[item: Item, index: number]>;
        placeholder?: Snippet<[index: number, kind: number, height: number]>;
    }

    let {
        total,
        offset,
        items,
        finishedFrom,
        keyOf,
        kindOf,
        defaults,
        scrollContainer = null,
        threshold = 40,
        overscan = 8,
        resetKey = '',
        onrange,
        onscrollstate,
        onland,
        row,
        placeholder
    }: Props<T> = $props();

    const layout = new VirtualLayout({ active: 90, done: 76 });
    let listEl = $state<HTMLDivElement>();
    let rangeStart = $state(0);
    let rangeEnd = $state(28);
    let layoutVersion = $state(0);
    let pendingJump = $state<number | null>(null);

    let rafId = 0;
    let jumpClearRaf1 = 0;
    let jumpClearRaf2 = 0;
    let programmaticScroll = false;
    let jumpedIndex: number | null = null;
    let lastResetKey: string | undefined;
    let lastDefaultsKey = '';
    let lastRangeFirst = -1;
    let lastRangeEnd = -1;
    let refreshAnchor: { key: string; top: number } | null = null;

    const virtual = $derived(total > threshold || offset > 0 || items.length < total);
    const start = $derived(virtual ? Math.min(rangeStart, Math.max(0, total - 1)) : 0);
    const end = $derived(virtual ? Math.min(total, Math.max(start, rangeEnd)) : total);

    const visible = $derived.by(() => {
        layoutVersion;
        if (!virtual || total <= 0) return [];
        const len = Math.max(0, end - start);
        const entries = new Array<{
            key: string;
            index: number;
            kind: number;
            item?: T;
            height: number;
        }>(len);
        for (let idx = start; idx < end; idx++) {
            const local = idx - offset;
            const item = local >= 0 && local < items.length ? items[local] : undefined;
            if (item !== undefined) {
                const kind = kindOf(item);
                entries[idx - start] = {
                    key: keyOf(item),
                    index: idx,
                    kind,
                    item,
                    height: kind === 1 ? layout.activeHeight : layout.doneHeight
                };
            } else {
                const kind = idx < finishedFrom ? 1 : 0;
                entries[idx - start] = {
                    key: `p:${idx}`,
                    index: idx,
                    kind,
                    height: layout.rowHeight(idx, total, finishedFrom)
                };
            }
        }
        return entries;
    });

    const topPad = $derived.by(() => {
        layoutVersion;
        return virtual ? Math.round(layout.offsetOf(start, total, finishedFrom)) : 0;
    });

    const bottomPad = $derived.by(() => {
        layoutVersion;
        return virtual
            ? Math.max(0, Math.round(layout.totalHeight(total, finishedFrom) - layout.offsetOf(end, total, finishedFrom)))
            : 0;
    });

    function viewportBounds() {
        if (!listEl) return null;
        const listTop = listEl.getBoundingClientRect().top;
        if (scrollContainer) {
            const scTop = scrollContainer.getBoundingClientRect().top;
            const relTop = listTop - scTop;
            const viewHeight = scrollContainer.clientHeight;
            return {
                viewportTop: scTop,
                viewportBottom: scTop + viewHeight,
                viewHeight,
                viewTop: Math.max(0, -relTop),
                viewBottom: Math.max(0, viewHeight - relTop),
                scrolled: scrollContainer.scrollTop > 0
            };
        }
        const viewHeight = window.innerHeight;
        return {
            viewportTop: 0,
            viewportBottom: viewHeight,
            viewHeight,
            viewTop: Math.max(0, -listTop),
            viewBottom: Math.max(0, viewHeight - listTop),
            scrolled: window.scrollY > 0
        };
    }

    function captureAnchor(): { key: string; top: number } | null {
        if (!listEl) return null;
        const bounds = viewportBounds();
        if (!bounds || bounds.viewTop <= 0) return null;
        for (const child of listEl.children) {
            const el = child as HTMLElement;
            const key = el.dataset.vkey;
            if (!key || key.startsWith('p:')) continue;
            const rect = el.getBoundingClientRect();
            if (rect.bottom > bounds.viewportTop + 1) {
                return { key, top: rect.top };
            }
        }
        return null;
    }

    function applyScrollDelta(delta: number) {
        if (Math.abs(delta) < 0.5) return;
        if (scrollContainer) {
            scrollContainer.scrollTop = Math.max(0, scrollContainer.scrollTop + delta);
        } else {
            window.scrollBy(0, delta);
        }
    }

    function restoreAnchor(anchor: { key: string; top: number }, maxDelta: number): boolean {
        if (!listEl) return false;
        const node = listEl.querySelector<HTMLElement>(`[data-vkey="${CSS.escape(anchor.key)}"]`);
        if (!node) return false;
        const diff = node.getBoundingClientRect().top - anchor.top;
        if (Math.abs(diff) >= 1 && Math.abs(diff) < maxDelta) {
            applyScrollDelta(diff);
        }
        return true;
    }

    function reportRange(first: number, last: number) {
        const clampedFirst = Math.max(0, Math.min(total, first));
        const clampedEnd = Math.max(clampedFirst, Math.min(total, last));
        if (clampedFirst === lastRangeFirst && clampedEnd === lastRangeEnd) return;
        lastRangeFirst = clampedFirst;
        lastRangeEnd = clampedEnd;
        onrange?.(clampedFirst, clampedEnd);
    }

    function updateRange(notifyActivity = false) {
        if (!virtual || !listEl || total <= 0) return;
        const bounds = viewportBounds();
        if (!bounds) return;

        const visFirst = layout.findIndex(bounds.viewTop, total, finishedFrom);
        const visLast = bounds.viewBottom > 0 ? layout.findIndex(bounds.viewBottom, total, finishedFrom) + 1 : Math.min(total, visFirst + 1);
        const nextStart = Math.max(0, visFirst - overscan);
        const nextEnd = Math.min(total, visLast + overscan);

        if (nextStart !== rangeStart || nextEnd !== rangeEnd) {
            const anchor = !programmaticScroll && pendingJump === null ? captureAnchor() : null;
            if (anchor) {
                flushSync(() => {
                    rangeStart = nextStart;
                    rangeEnd = nextEnd;
                });
                restoreAnchor(anchor, bounds.viewHeight);
            } else {
                rangeStart = nextStart;
                rangeEnd = nextEnd;
            }
        }

        reportRange(visFirst, visLast);
        if (notifyActivity) {
            const displayFirst = jumpedIndex !== null && jumpedIndex < total ? jumpedIndex : visFirst;
            onscrollstate?.(displayFirst, visLast, bounds.scrolled && bounds.viewTop > 40);
        }
    }

    function scheduleUpdate(fromScroll = false) {
        if (fromScroll && !programmaticScroll) {
            if (pendingJump !== null) pendingJump = null;
            if (jumpedIndex !== null) jumpedIndex = null;
        }
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
            rafId = 0;
            updateRange(fromScroll);
        });
    }

    function markProgrammaticScroll() {
        programmaticScroll = true;
        if (jumpClearRaf1) cancelAnimationFrame(jumpClearRaf1);
        if (jumpClearRaf2) cancelAnimationFrame(jumpClearRaf2);
        jumpClearRaf1 = requestAnimationFrame(() => {
            jumpClearRaf1 = 0;
            jumpClearRaf2 = requestAnimationFrame(() => {
                jumpClearRaf2 = 0;
                programmaticScroll = false;
            });
        });
    }

    function scrollToOffset(targetIndex: number) {
        if (!listEl || total <= 0) return;
        const bounds = viewportBounds();
        if (!bounds) return;
        markProgrammaticScroll();

        if (targetIndex <= 0) {
            if (scrollContainer) {
                scrollContainer.scrollTop = 0;
            } else {
                window.scrollTo({ top: 0, behavior: 'instant' });
            }
            return;
        }

        const listPageTop = scrollContainer
            ? listEl.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top + scrollContainer.scrollTop
            : listEl.getBoundingClientRect().top + window.scrollY;

        let targetScroll: number;
        if (targetIndex >= total - 1) {
            targetScroll = Math.max(0, listPageTop + layout.totalHeight(total, finishedFrom) - bounds.viewHeight);
        } else {
            const lead = Math.min(72, bounds.viewHeight * 0.12);
            targetScroll = Math.max(0, listPageTop + layout.offsetOf(targetIndex, total, finishedFrom) - lead);
        }

        if (scrollContainer) {
            scrollContainer.scrollTop = Math.round(targetScroll);
        } else {
            window.scrollTo({ top: Math.round(targetScroll), behavior: 'instant' });
        }
    }

    export function jumpTo(index: number) {
        if (total <= 0) return;
        const clamped = Math.max(0, Math.min(total - 1, Math.floor(index)));
        pendingJump = clamped;
        jumpedIndex = clamped;
        if (virtual && listEl) {
            scrollToOffset(clamped);
            updateRange(true);
        }
    }

    export function cancelJump() {
        pendingJump = null;
        jumpedIndex = null;
    }

    function handleItemResize(entries: ResizeObserverEntry[]) {
        if (!virtual || !listEl) return;
        const bounds = viewportBounds();
        const anchor = bounds && bounds.viewTop > 0 && pendingJump === null ? captureAnchor() : null;
        const anchorIndex = bounds ? layout.findIndex(bounds.viewTop, total, finishedFrom) : 0;
        const anchorOffsetBefore = layout.offsetOf(anchorIndex, total, finishedFrom);
        let changed = false;

        for (const entry of entries) {
            const el = entry.target as HTMLElement;
            const key = el.dataset.vkey;
            if (!key || key.startsWith('p:')) continue;
            const kind = Number(el.dataset.vkind ?? 0);
            const box = entry.borderBoxSize?.[0];
            const height = box ? box.blockSize : el.getBoundingClientRect().height;
            if (height > 0 && layout.measure(key, kind, height)) {
                changed = true;
            }
        }

        if (!changed) return;
        if (bounds && bounds.viewTop > 0 && pendingJump === null) {
            flushSync(() => {
                layoutVersion += 1;
            });
            if (!anchor || !restoreAnchor(anchor, bounds.viewHeight)) {
                const delta = layout.offsetOf(anchorIndex, total, finishedFrom) - anchorOffsetBefore;
                applyScrollDelta(delta);
            }
        } else {
            layoutVersion += 1;
        }
        scheduleUpdate(false);
    }

    const itemObserver = typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(handleItemResize)
        : undefined;

    function attachItem(node: HTMLElement) {
        itemObserver?.observe(node);
        return () => {
            itemObserver?.unobserve(node);
        };
    }

    function remeasureVisible(el: HTMLElement) {
        layout.reset(defaults);
        for (const child of el.children) {
            const node = child as HTMLElement;
            const key = node.dataset.vkey;
            if (!key || key.startsWith('p:')) continue;
            const kind = Number(node.dataset.vkind ?? 0);
            const height = node.getBoundingClientRect().height;
            if (height > 0) layout.measure(key, kind, height);
        }
        layoutVersion += 1;
        scheduleUpdate(false);
    }

    $effect.pre(() => {
        const key = resetKey;
        if (lastResetKey === undefined) {
            lastResetKey = key;
            return;
        }
        if (key === lastResetKey) return;
        lastResetKey = key;
        pendingJump = null;
        jumpedIndex = null;
        refreshAnchor = null;
        lastRangeFirst = -1;
        lastRangeEnd = -1;
        if (scrollContainer) {
            if (scrollContainer.scrollTop > 0) scrollContainer.scrollTop = 0;
        } else if (window.scrollY > 0) {
            window.scrollTo({ top: 0, behavior: 'instant' });
        }
        rangeStart = 0;
        rangeEnd = overscan * 2 + 12;
        onscrollstate?.(0, 0, false);
    });

    $effect.pre(() => {
        items;
        offset;
        total;
        finishedFrom;
        if (virtual && listEl && pendingJump === null && !programmaticScroll) {
            refreshAnchor = captureAnchor();
        } else {
            refreshAnchor = null;
        }
    });

    $effect(() => {
        items;
        offset;
        total;
        finishedFrom;
        if (!virtual || !listEl || !refreshAnchor) return;
        const anchor = refreshAnchor;
        refreshAnchor = null;
        const bounds = viewportBounds();
        if (!bounds || bounds.viewTop <= 0) return;
        restoreAnchor(anchor, bounds.viewHeight * 2);
    });

    $effect(() => {
        const key = `${defaults.active}:${defaults.done}`;
        if (!lastDefaultsKey) {
            lastDefaultsKey = key;
            layout.reset(defaults);
            return;
        }
        if (key === lastDefaultsKey) return;
        lastDefaultsKey = key;
        if (virtual && listEl) remeasureVisible(listEl);
        else layout.reset(defaults);
    });

    $effect(() => {
        total;
        resetKey;
        if (jumpedIndex !== null && (total <= 0 || jumpedIndex >= total)) {
            jumpedIndex = null;
        }
        if (!virtual) {
            reportRange(0, total);
        } else if (listEl) {
            updateRange(false);
        }
    });

    $effect(() => {
        const targetIndex = pendingJump;
        items;
        offset;
        rangeStart;
        rangeEnd;
        if (targetIndex === null) return;
        if (total <= 0 || targetIndex >= total) {
            pendingJump = null;
            jumpedIndex = null;
            return;
        }

        const local = targetIndex - offset;
        const loaded = local >= 0 && local < items.length ? items[local] : undefined;
        if (!loaded) {
            if (virtual && listEl && (targetIndex < start || targetIndex >= end)) {
                scrollToOffset(targetIndex);
                updateRange(false);
            }
            return;
        }

        const root = listEl ?? scrollContainer ?? document;
        const rowEl = root.querySelector<HTMLElement>(`[data-index="${targetIndex}"][data-gid]`);
        if (!rowEl) {
            if (virtual && listEl) {
                scrollToOffset(targetIndex);
                updateRange(false);
            }
            return;
        }

        const bounds = viewportBounds();
        const rect = rowEl.getBoundingClientRect();
        if (bounds) {
            if (rect.top < bounds.viewportTop) {
                markProgrammaticScroll();
                applyScrollDelta(rect.top - bounds.viewportTop - 12);
            } else if (rect.bottom > bounds.viewportBottom) {
                markProgrammaticScroll();
                applyScrollDelta(rect.bottom - bounds.viewportBottom + 12);
            }
        }

        const focusable = rowEl.querySelector<HTMLElement>('.ae-task__main') ?? rowEl;
        focusable.focus({ preventScroll: true });
        onland?.(keyOf(loaded));
        pendingJump = null;
    });

    $effect(() => {
        if (!virtual || !listEl) return;
        const el = listEl;
        const target = scrollContainer ?? window;
        let lastWidth = el.clientWidth;

        const widthObserver = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver((entries) => {
                  const width = entries[0]?.contentRect.width ?? el.clientWidth;
                  if (width > 0 && Math.abs(width - lastWidth) > 2) {
                      lastWidth = width;
                      remeasureVisible(el);
                  }
              })
            : undefined;
        widthObserver?.observe(el);

        const onScroll = () => scheduleUpdate(true);
        const onResize = () => scheduleUpdate(false);
        const onUserCancel = () => {
            if (pendingJump !== null) pendingJump = null;
            if (jumpedIndex !== null) jumpedIndex = null;
        };

        target.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onResize, { passive: true });
        target.addEventListener('wheel', onUserCancel, { passive: true });
        target.addEventListener('touchstart', onUserCancel, { passive: true });
        updateRange(false);

        return () => {
            widthObserver?.disconnect();
            target.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onResize);
            target.removeEventListener('wheel', onUserCancel);
            target.removeEventListener('touchstart', onUserCancel);
        };
    });

    onDestroy(() => {
        itemObserver?.disconnect();
        if (rafId) cancelAnimationFrame(rafId);
        if (jumpClearRaf1) cancelAnimationFrame(jumpClearRaf1);
        if (jumpClearRaf2) cancelAnimationFrame(jumpClearRaf2);
    });
</script>

{#if !virtual}
    {#each items as item, idx (keyOf(item))}
        {@render row(item, offset + idx)}
    {/each}
{:else}
    <div
        bind:this={listEl}
        class="ae-vlist"
        style:padding-top={`${topPad}px`}
        style:padding-bottom={`${bottomPad}px`}
    >
        {#each visible as entry (entry.key)}
            <div
                class="ae-vlist__item"
                data-vkey={entry.key}
                data-vkind={entry.kind}
                {@attach attachItem}
            >
                {#if entry.item !== undefined}
                    {@render row(entry.item, entry.index)}
                {:else if placeholder}
                    {@render placeholder(entry.index, entry.kind, entry.height)}
                {:else}
                    <div class="ae-vlist__blank" style:height={`${Math.round(entry.height)}px`} aria-hidden="true"></div>
                {/if}
            </div>
        {/each}
    </div>
{/if}

<style>
    .ae-vlist {
        min-width: 0;
    }

    .ae-vlist__item {
        min-width: 0;
    }

    .ae-vlist__item + .ae-vlist__item {
        border-top: 1px dashed var(--ae-stitch);
    }

    .ae-vlist__blank {
        width: 100%;
    }
</style>
