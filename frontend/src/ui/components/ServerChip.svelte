<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';
    import { ChevronDown } from '@lucide/svelte';
    import Dropdown from './Dropdown.svelte';

    export type ServerState = 'connected' | 'offline' | 'loading';

    export interface ServerOption {
        name: string;
        value?: string | number;
    }

    export interface Props extends Omit<HTMLAttributes<HTMLElement>, 'onselect'> {
        name: string;
        status?: ServerState;
        statusLabel?: string;
        servers?: readonly ServerOption[];
        selectedIndex?: number;
        disabled?: boolean;
        compact?: boolean;
        selectAriaLabel?: string;
        onselect?: (index: number) => void;
    }

    let {
        name,
        status = 'connected',
        statusLabel,
        servers = [],
        selectedIndex = 0,
        disabled = false,
        compact = false,
        selectAriaLabel = 'RPC server',
        onselect,
        class: className = '',
        ...rest
    }: Props = $props();

    const uid = $props.id();
    const listboxId = `ae-srv-list-${uid}`;
    const optPrefix = `ae-srv-opt-${uid}-`;

    const canSwitch = $derived(servers.length > 1 && !!onselect);
    const items = $derived(servers.map((item) => ({ label: item.name })));

    let open = $state(false);
    let activeIndex = $state(-1);
    let triggerEl = $state<HTMLButtonElement>();

    $effect(() => {
        if (disabled || !canSwitch) open = false;
    });

    function openMenu(initial?: number) {
        if (disabled || !canSwitch) return;
        const fallback = selectedIndex >= 0 && selectedIndex < items.length ? selectedIndex : 0;
        activeIndex = initial !== undefined ? initial : fallback;
        open = true;
    }

    function closeMenu(refocus = false) {
        open = false;
        activeIndex = -1;
        if (refocus) triggerEl?.focus();
    }

    function choose(index: number) {
        if (index < 0 || index >= items.length) return;
        closeMenu(true);
        if (index !== selectedIndex) onselect?.(index);
    }

    function handleKeydown(event: KeyboardEvent) {
        if (disabled || !canSwitch) return;
        if (event.key === 'Tab') {
            if (open) closeMenu(false);
            return;
        }
        if (event.key === 'Escape') {
            if (open) {
                event.preventDefault();
                event.stopPropagation();
                closeMenu(true);
            }
            return;
        }
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) openMenu();
            else activeIndex = (activeIndex + 1 + items.length) % items.length;
            return;
        }
        if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) openMenu();
            else activeIndex = (activeIndex - 1 + items.length) % items.length;
            return;
        }
        if (event.key === 'Home') {
            if (open) {
                event.preventDefault();
                activeIndex = 0;
            }
            return;
        }
        if (event.key === 'End') {
            if (open) {
                event.preventDefault();
                activeIndex = items.length - 1;
            }
            return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!open) openMenu();
            else if (activeIndex >= 0) choose(activeIndex);
            return;
        }
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const needle = event.key.toLowerCase();
            const start = open ? activeIndex + 1 : 0;
            for (let offset = 0; offset < items.length; offset++) {
                const idx = (start + offset) % items.length;
                if (items[idx].label.toLowerCase().startsWith(needle)) {
                    if (!open) openMenu(idx);
                    else activeIndex = idx;
                    break;
                }
            }
        }
    }
</script>

{#if canSwitch}
    <button
        bind:this={triggerEl}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${optPrefix}${activeIndex}` : undefined}
        aria-label={selectAriaLabel}
        {disabled}
        class={[
            'ae-server ae-server--switchable',
            `ae-server--${status}`,
            { 'ae-server--compact': compact, 'ae-server--open': open },
            className
        ]}
        onclick={() => (open ? closeMenu(false) : openMenu())}
        onkeydown={handleKeydown}
        {...rest}
    >
        <span class="ae-server__pip" title={statusLabel ?? status} aria-hidden="true"></span>
        <span class="ae-sr-only">{statusLabel ?? status}</span>
        <span class="ae-server__name ae-ellipsis">{name}</span>
        <span class="ae-server__caret" aria-hidden="true">
            <ChevronDown size={14} aria-hidden="true" />
        </span>
    </button>
    <Dropdown
        {open}
        anchor={triggerEl}
        options={items}
        {selectedIndex}
        {activeIndex}
        {listboxId}
        optionIdPrefix={optPrefix}
        ariaLabel={selectAriaLabel}
        onchoose={choose}
        onhighlight={(idx) => (activeIndex = idx)}
        onclose={() => closeMenu(false)}
    />
{:else}
    <div
        class={[
            'ae-server',
            `ae-server--${status}`,
            { 'ae-server--compact': compact },
            className
        ]}
        {...rest}
    >
        <span class="ae-server__pip" title={statusLabel ?? status} aria-hidden="true"></span>
        <span class="ae-sr-only">{statusLabel ?? status}</span>
        <span class="ae-server__name ae-ellipsis">{name}</span>
    </div>
{/if}

<style>
    .ae-server {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        max-width: 100%;
        height: 36px;
        padding: 0 10px;
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        border: 1.5px solid var(--ae-edge);
        box-shadow: var(--ae-shadow-key);
        font-family: var(--ae-font-sans);
        font-size: 13px;
        font-weight: 620;
        text-align: left;
        transition:
            transform var(--ae-dur-fast) var(--ae-ease),
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-server--compact {
        height: 30px;
        padding: 0 9px;
        font-size: 12.5px;
        background-color: var(--ae-paper);
        border-color: var(--ae-edge);
        box-shadow: var(--ae-shadow-key);
    }

    .ae-server--switchable {
        cursor: pointer;
    }

    .ae-server--switchable:hover:not(:disabled) {
        background-color: var(--ae-paper-hover);
        border-color: var(--ae-accent);
        transform: translateY(-1px);
        box-shadow: var(--ae-shadow-key-hover);
    }

    .ae-server--switchable:active:not(:disabled) {
        transform: translateY(1px);
        box-shadow: 0 0.5px 0 var(--ae-edge);
    }

    .ae-server--open,
    .ae-server--switchable:focus-visible {
        outline: none;
        border-color: var(--ae-ring);
        box-shadow: 0 0 0 3px var(--ae-ring-halo);
    }

    .ae-server:disabled {
        opacity: 0.55;
        cursor: not-allowed;
        box-shadow: none;
        transform: none;
    }

    .ae-server__pip {
        width: 8px;
        height: 8px;
        flex: none;
        border-radius: 2px;
        background-color: var(--ae-ok-fill);
        border: 1px solid var(--ae-ok);
    }

    .ae-server--offline .ae-server__pip {
        background-color: var(--ae-danger);
        border-color: var(--ae-danger-ledge);
    }

    .ae-server--loading .ae-server__pip {
        background-color: var(--ae-warn-fill);
        border-color: var(--ae-warn);
        animation: ae-pulse-dot 1.2s ease-in-out infinite;
    }

    .ae-server__name {
        flex: 1;
    }

    .ae-server__caret {
        display: inline-flex;
        flex: none;
        color: var(--ae-ink-muted);
        transition: transform var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-server--open .ae-server__caret {
        transform: rotate(180deg);
        color: var(--ae-accent);
    }

    @media (forced-colors: active) {
        .ae-server__pip {
            background-color: CanvasText;
        }
        .ae-server--offline .ae-server__pip {
            background-color: Canvas;
            border: 1.5px solid CanvasText;
        }
    }
</style>
