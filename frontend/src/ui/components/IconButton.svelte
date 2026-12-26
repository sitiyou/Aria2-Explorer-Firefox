<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLButtonAttributes } from 'svelte/elements';
    import type { ControlSize } from '../theme';

    export type IconButtonVariant = 'secondary' | 'ghost' | 'primary' | 'danger';
    export type IconButtonShape = 'square' | 'stamp' | 'round';

    export interface Props extends Omit<HTMLButtonAttributes, 'aria-label'> {
        label: string;
        variant?: IconButtonVariant;
        size?: ControlSize;
        shape?: IconButtonShape;
        pressed?: boolean;
        children: Snippet;
    }

    let {
        label,
        variant = 'ghost',
        size = 'md',
        shape = 'square',
        pressed,
        type = 'button',
        title,
        children,
        class: className = '',
        ...rest
    }: Props = $props();
</script>

<button
    {type}
    aria-label={label}
    title={title ?? label}
    aria-pressed={pressed}
    class={[
        'ae-icobtn',
        `ae-icobtn--${variant}`,
        `ae-icobtn--${size}`,
        `ae-icobtn--${shape}`,
        { 'ae-icobtn--pressed': pressed === true },
        className
    ]}
    {...rest}
>
    {@render children()}
</button>

<style>
    .ae-icobtn {
        display: inline-grid;
        place-items: center;
        flex: none;
        padding: 0;
        border: 1.5px solid transparent;
        font-family: var(--ae-font-sans);
        cursor: pointer;
        user-select: none;
        transition:
            transform var(--ae-dur-fast) var(--ae-ease),
            background-color var(--ae-dur-fast) var(--ae-ease),
            border-color var(--ae-dur-fast) var(--ae-ease),
            color var(--ae-dur-fast) var(--ae-ease),
            box-shadow var(--ae-dur-fast) var(--ae-ease);
    }

    .ae-icobtn--sm {
        width: 28px;
        height: 28px;
    }

    .ae-icobtn--md {
        width: 32px;
        height: 32px;
    }

    .ae-icobtn--lg {
        width: 36px;
        height: 36px;
    }

    .ae-icobtn--square {
        border-radius: var(--ae-radius-sm);
    }

    .ae-icobtn--stamp {
        border-radius: var(--ae-radius-cut);
    }

    .ae-icobtn--round {
        border-radius: var(--ae-radius-pill);
    }

    .ae-icobtn:focus-visible {
        outline: 2px solid var(--ae-ring);
        outline-offset: 2px;
    }

    .ae-icobtn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
        box-shadow: none;
        transform: none;
    }

    .ae-icobtn--ghost {
        background-color: transparent;
        color: var(--ae-ink-muted);
    }

    .ae-icobtn--ghost:hover:not(:disabled) {
        background-color: var(--ae-well);
        color: var(--ae-ink);
    }

    .ae-icobtn--ghost:active:not(:disabled),
    .ae-icobtn--ghost.ae-icobtn--pressed {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
    }

    .ae-icobtn--secondary {
        background-color: var(--ae-paper);
        color: var(--ae-ink-2);
        border-color: var(--ae-edge);
        box-shadow: var(--ae-shadow-key);
    }

    .ae-icobtn--secondary:hover:not(:disabled) {
        background-color: var(--ae-paper-hover);
        border-color: var(--ae-accent);
        color: var(--ae-accent-ink);
        transform: translateY(-1px);
        box-shadow: var(--ae-shadow-key-hover);
    }

    .ae-icobtn--secondary:active:not(:disabled),
    .ae-icobtn--secondary.ae-icobtn--pressed {
        background-color: var(--ae-accent-wash);
        border-color: var(--ae-accent-line);
        color: var(--ae-accent-ink);
        transform: translateY(1px);
        box-shadow: 0 0.5px 0 var(--ae-accent-line);
    }

    .ae-icobtn--primary {
        background-color: var(--ae-accent);
        color: var(--ae-accent-fg);
        border-color: var(--ae-accent-ledge);
        box-shadow: var(--ae-shadow-key-accent);
    }

    .ae-icobtn--primary:hover:not(:disabled) {
        background-color: var(--ae-accent-hover);
        transform: translateY(-1px);
        box-shadow: 0 3px 0 var(--ae-accent-ledge);
    }

    .ae-icobtn--primary:active:not(:disabled) {
        background-color: var(--ae-accent-pressed);
        transform: translateY(1.5px);
        box-shadow: 0 0.5px 0 var(--ae-accent-ledge);
    }

    .ae-icobtn--danger {
        background-color: transparent;
        color: var(--ae-ink-muted);
    }

    .ae-icobtn--danger:hover:not(:disabled) {
        background-color: var(--ae-danger-wash);
        color: var(--ae-danger-ink);
        border-color: var(--ae-danger-line);
    }

    .ae-icobtn--danger:active:not(:disabled) {
        background-color: var(--ae-danger);
        color: var(--ae-danger-fg);
        border-color: var(--ae-danger-ledge);
    }
</style>
