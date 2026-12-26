<script lang="ts">
    import type { HTMLButtonAttributes } from 'svelte/elements';
    import { ChevronDown } from '@lucide/svelte';
    import Dropdown from './Dropdown.svelte';

    export interface SelectOption {
        value: string;
        label: string;
        disabled?: boolean;
    }

    export interface Props extends Omit<HTMLButtonAttributes, 'value' | 'onchange'> {
        value?: string;
        options?: readonly SelectOption[];
        size?: 'sm' | 'md';
        invalid?: boolean;
        name?: string;
        placeholder?: string;
        ariaLabel?: string;
        onchange?: (value: string) => void;
    }

    let {
        value = $bindable(''),
        options = [],
        size = 'md',
        invalid = false,
        disabled = false,
        id,
        name,
        placeholder = '',
        ariaLabel,
        'aria-label': ariaLabelAttr,
        onchange,
        class: className = '',
        ...rest
    }: Props = $props();

    const uid = $props.id();
    const listboxId = `ae-sel-list-${uid}`;
    const optPrefix = `ae-sel-opt-${uid}-`;

    const selectedIndex = $derived(options.findIndex((opt) => opt.value === value));
    const selectedOption = $derived(selectedIndex >= 0 ? options[selectedIndex] : undefined);
    const items = $derived(options.map((opt) => ({ label: opt.label, disabled: opt.disabled })));
    const resolvedAriaLabel = $derived(ariaLabel ?? ariaLabelAttr ?? undefined);

    let open = $state(false);
    let activeIndex = $state(-1);
    let triggerEl = $state<HTMLButtonElement>();

    $effect(() => {
        if (disabled) open = false;
    });

    function nextEnabled(from: number, step: 1 | -1) {
        if (!options.length) return -1;
        for (let i = 0; i < options.length; i++) {
            const idx = (from + step * (i + 1) + options.length) % options.length;
            if (!options[idx].disabled) return idx;
        }
        return -1;
    }

    function firstEnabled() {
        return options.findIndex((opt) => !opt.disabled);
    }

    function lastEnabled() {
        for (let i = options.length - 1; i >= 0; i--) {
            if (!options[i].disabled) return i;
        }
        return -1;
    }

    function openMenu(initial?: number) {
        if (disabled || !options.length) return;
        const fallback =
            selectedIndex >= 0 && !options[selectedIndex]?.disabled ? selectedIndex : firstEnabled();
        activeIndex = initial !== undefined ? initial : fallback;
        open = true;
    }

    function closeMenu(refocus = false) {
        open = false;
        activeIndex = -1;
        if (refocus) triggerEl?.focus();
    }

    function choose(index: number) {
        const opt = options[index];
        if (!opt || opt.disabled) return;
        const changed = opt.value !== value;
        value = opt.value;
        closeMenu(true);
        if (changed) onchange?.(opt.value);
    }

    function handleKeydown(event: KeyboardEvent) {
        if (disabled || !options.length) return;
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
            else activeIndex = nextEnabled(activeIndex, 1);
            return;
        }
        if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) openMenu();
            else activeIndex = nextEnabled(activeIndex < 0 ? 0 : activeIndex, -1);
            return;
        }
        if (event.key === 'Home') {
            if (open) {
                event.preventDefault();
                activeIndex = firstEnabled();
            }
            return;
        }
        if (event.key === 'End') {
            if (open) {
                event.preventDefault();
                activeIndex = lastEnabled();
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
            for (let offset = 0; offset < options.length; offset++) {
                const idx = (start + offset) % options.length;
                const opt = options[idx];
                if (!opt.disabled && opt.label.toLowerCase().startsWith(needle)) {
                    if (!open) openMenu(idx);
                    else activeIndex = idx;
                    break;
                }
            }
        }
    }
</script>

{#if name}
    <input type="hidden" {name} {value} {disabled} />
{/if}

<button
    bind:this={triggerEl}
    {id}
    type="button"
    role="combobox"
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-controls={open ? listboxId : undefined}
    aria-activedescendant={open && activeIndex >= 0 ? `${optPrefix}${activeIndex}` : undefined}
    aria-label={resolvedAriaLabel}
    aria-invalid={invalid || undefined}
    {disabled}
    class={[
        'ae-select-wrap',
        `ae-select-wrap--${size}`,
        {
            'ae-select-wrap--invalid': invalid,
            'ae-select-wrap--disabled': disabled,
            'ae-select-wrap--open': open
        },
        className
    ]}
    onclick={() => (open ? closeMenu(false) : openMenu())}
    onkeydown={handleKeydown}
    {...rest}
>
    <span class={['ae-select__value ae-ellipsis', { 'ae-select__value--placeholder': !selectedOption }]}>
        {selectedOption ? selectedOption.label : placeholder}
    </span>
    <span class="ae-select-wrap__chevron" aria-hidden="true">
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
    ariaLabel={resolvedAriaLabel}
    onchoose={choose}
    onhighlight={(idx) => (activeIndex = idx)}
    onclose={() => closeMenu(false)}
/>

<style>
    .ae-select-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        min-width: 0;
        padding: 0 10px;
        border: 1.5px solid var(--ae-edge);
        border-radius: var(--ae-radius-sm);
        background-color: var(--ae-paper);
        color: var(--ae-ink);
        box-shadow: var(--ae-shadow-key);
        font-family: var(--ae-font-sans);
        font-weight: 540;
        text-align: left;
        cursor: pointer;
        transition:
            border-color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease),
            background-color var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-select-wrap--sm {
        height: 28px;
        padding: 0 8px;
        font-size: 12.5px;
    }

    .ae-select-wrap--md {
        height: 34px;
        font-size: 13.5px;
    }

    .ae-select-wrap:hover:not(:disabled) {
        border-color: var(--ae-accent);
        background-color: var(--ae-paper-hover);
        box-shadow: var(--ae-shadow-key-hover);
    }

    .ae-select-wrap--open,
    .ae-select-wrap:focus-visible {
        outline: none;
        border-color: var(--ae-ring);
        box-shadow: 0 0 0 3px var(--ae-ring-halo);
    }

    .ae-select-wrap--invalid,
    .ae-select-wrap--invalid:focus-visible {
        border-color: var(--ae-danger);
        box-shadow: 0 0 0 3px var(--ae-danger-wash);
    }

    .ae-select-wrap--disabled {
        background-color: var(--ae-well);
        color: var(--ae-ink-muted);
        border-color: var(--ae-border);
        box-shadow: none;
        cursor: not-allowed;
    }

    .ae-select__value {
        flex: 1;
    }

    .ae-select__value--placeholder {
        color: var(--ae-ink-subtle);
    }

    .ae-select-wrap__chevron {
        display: inline-flex;
        flex: none;
        color: var(--ae-ink-muted);
        transition: transform var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-select-wrap--open .ae-select-wrap__chevron {
        transform: rotate(180deg);
        color: var(--ae-accent);
    }
</style>
