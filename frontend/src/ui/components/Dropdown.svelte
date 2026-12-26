<script lang="ts">
    import { tick } from 'svelte';
    import { Check } from '@lucide/svelte';
    import { portal } from '../portal';

    export interface DropdownOption {
        label: string;
        disabled?: boolean;
    }

    export interface Props {
        open: boolean;
        anchor: HTMLElement | undefined;
        options: readonly DropdownOption[];
        selectedIndex: number;
        activeIndex: number;
        listboxId: string;
        optionIdPrefix: string;
        ariaLabel?: string;
        onchoose: (index: number) => void;
        onhighlight: (index: number) => void;
        onclose: () => void;
    }

    let {
        open,
        anchor,
        options,
        selectedIndex,
        activeIndex,
        listboxId,
        optionIdPrefix,
        ariaLabel,
        onchoose,
        onhighlight,
        onclose
    }: Props = $props();

    let menuEl = $state<HTMLDivElement>();
    let menuStyle = $state('');

    function updatePosition() {
        if (!open || !anchor) return;
        const rect = anchor.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
            onclose();
            return;
        }
        const pad = 8;
        const gap = 4;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const spaceBelow = Math.max(0, vh - rect.bottom - pad - gap);
        const spaceAbove = Math.max(0, rect.top - pad - gap);
        const estimated = Math.min(260, options.length * 34 + 10);
        const upward = spaceBelow < estimated && spaceAbove > spaceBelow;
        const maxHeight = Math.max(88, Math.min(260, upward ? spaceAbove : spaceBelow));
        const minWidth = Math.min(rect.width, vw - pad * 2);
        const maxWidth = Math.min(Math.max(rect.width, 280), vw - pad * 2);
        const measuredWidth = menuEl ? Math.min(maxWidth, Math.max(minWidth, menuEl.offsetWidth)) : minWidth;
        const left = Math.max(pad, Math.min(rect.left, vw - measuredWidth - pad));
        const vertical = upward
            ? `bottom: ${Math.round(vh - rect.top + gap)}px;`
            : `top: ${Math.round(rect.bottom + gap)}px;`;
        menuStyle = `${vertical} left: ${Math.round(left)}px; min-width: ${Math.round(minWidth)}px; max-width: ${Math.round(maxWidth)}px; max-height: ${Math.round(maxHeight)}px;`;
    }

    $effect(() => {
        if (!open) return;
        updatePosition();
        void tick().then(() => {
            updatePosition();
            const activeEl = menuEl?.querySelector<HTMLElement>('[data-highlighted="true"]');
            activeEl?.scrollIntoView({ block: 'nearest' });
        });

        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (!target) return;
            if (anchor?.contains(target) || menuEl?.contains(target)) return;
            onclose();
        };

        const handleScroll = (event: Event) => {
            const target = event.target as Node | null;
            if (target && menuEl?.contains(target)) return;
            updatePosition();
        };

        const handleResize = () => updatePosition();
        const handleBlur = () => onclose();

        window.addEventListener('pointerdown', handlePointerDown, true);
        window.addEventListener('scroll', handleScroll, true);
        window.addEventListener('resize', handleResize);
        window.addEventListener('blur', handleBlur);
        return () => {
            window.removeEventListener('pointerdown', handlePointerDown, true);
            window.removeEventListener('scroll', handleScroll, true);
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('blur', handleBlur);
        };
    });

    $effect(() => {
        if (!open || activeIndex < 0 || !menuEl) return;
        const item = menuEl.querySelector<HTMLElement>(`#${CSS.escape(optionIdPrefix + activeIndex)}`);
        item?.scrollIntoView({ block: 'nearest' });
    });
</script>

{#if open}
    <div
        {@attach portal}
        bind:this={menuEl}
        id={listboxId}
        role="listbox"
        tabindex="-1"
        aria-label={ariaLabel}
        class="ae-dropdown"
        style={menuStyle}
    >
        {#each options as option, idx (idx)}
            {const selected = $derived(idx === selectedIndex)}
            {const highlighted = $derived(idx === activeIndex)}
            <button
                type="button"
                id={`${optionIdPrefix}${idx}`}
                role="option"
                tabindex={-1}
                aria-selected={selected}
                aria-disabled={option.disabled || undefined}
                disabled={option.disabled}
                data-highlighted={highlighted ? 'true' : undefined}
                class="ae-dropdown__item"
                onpointerenter={() => {
                    if (!option.disabled) onhighlight(idx);
                }}
                onpointerdown={(event) => {
                    event.preventDefault();
                }}
                onclick={() => {
                    if (!option.disabled) onchoose(idx);
                }}
            >
                <span class="ae-dropdown__label">{option.label}</span>
                {#if selected}
                    <span class="ae-dropdown__check" aria-hidden="true">
                        <Check size={14} aria-hidden="true" />
                    </span>
                {/if}
            </button>
        {/each}
    </div>
{/if}
