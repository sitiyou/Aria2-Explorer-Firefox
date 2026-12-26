<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements';
    import {
        File,
        FileArchive,
        FileAudio,
        FileCode2,
        FileImage,
        FileText,
        FileVideo,
        Magnet
    } from '@lucide/svelte';
    import { classifyFile, type FileKind } from '../file-kind';
    import type { TaskStatus } from '../theme';

    export interface Props extends HTMLAttributes<HTMLDivElement> {
        name?: string;
        kind?: FileKind;
        ext?: string;
        status?: TaskStatus;
        size?: 'sm' | 'md' | 'lg';
        showExt?: boolean;
    }

    let {
        name = '',
        kind,
        ext,
        status,
        size = 'md',
        showExt = true,
        class: className = '',
        ...rest
    }: Props = $props();

    const detected = $derived(classifyFile(name));
    const resolvedKind = $derived(kind ?? detected.kind);
    const resolvedExt = $derived((ext ?? detected.ext).slice(0, 4).toUpperCase());

    const iconMap = {
        archive: FileArchive,
        video: FileVideo,
        audio: FileAudio,
        image: FileImage,
        document: FileText,
        torrent: Magnet,
        code: FileCode2,
        generic: File
    } as const;

    const Icon = $derived(iconMap[resolvedKind]);
    const glyphSize = $derived(size === 'sm' ? 15 : size === 'lg' ? 20 : 16);

    const tone = $derived.by(() => {
        if (status === 'error') return 'error';
        if (status === 'complete' || status === 'seeding') return 'ok';
        if (status === 'paused' || status === 'waiting' || status === 'removed') return 'muted';
        if (resolvedKind === 'audio' || resolvedKind === 'image') return 'ok';
        if (resolvedKind === 'document') return 'warn';
        return 'download';
    });
</script>

<div
    class={['ae-stamp', `ae-stamp--${size}`, `ae-stamp--${tone}`, className]}
    aria-hidden="true"
    {...rest}
>
    <span class="ae-stamp__icon">
        <Icon size={glyphSize} aria-hidden="true" />
    </span>
    {#if showExt && size !== 'sm'}
        <span class="ae-stamp__ext ae-mono">{resolvedExt}</span>
    {/if}
</div>

<style>
    .ae-stamp {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        flex: none;
        border-radius: 4px 9px 4px 4px;
        border: 1.5px solid var(--stamp-line, var(--ae-edge));
        background-color: var(--stamp-bg, var(--ae-well));
        color: var(--stamp-fg, var(--ae-ink-2));
        box-shadow: var(--ae-shadow-stamp);
        user-select: none;
    }

    .ae-stamp--md::after,
    .ae-stamp--lg::after {
        content: "";
        position: absolute;
        top: 0;
        right: 0;
        width: 8px;
        height: 8px;
        border-left: 1.5px solid var(--stamp-line, var(--ae-edge));
        border-bottom: 1.5px solid var(--stamp-line, var(--ae-edge));
        border-radius: 0 7px 0 3px;
        background-color: var(--ae-paper);
        opacity: 0.72;
        pointer-events: none;
    }

    .ae-stamp--sm {
        width: 32px;
        height: 32px;
        border-radius: 4px 7px 4px 4px;
    }

    .ae-stamp--md {
        width: 38px;
        height: 40px;
    }

    .ae-stamp--lg {
        width: 46px;
        height: 48px;
    }

    .ae-stamp__icon {
        display: inline-flex;
        line-height: 1;
    }

    .ae-stamp__ext {
        font-size: 8.5px;
        font-weight: 700;
        letter-spacing: 0.04em;
        line-height: 1;
    }

    .ae-stamp--lg .ae-stamp__ext {
        font-size: 9.5px;
    }

    .ae-stamp--download {
        --stamp-bg: var(--ae-dl-wash);
        --stamp-fg: var(--ae-dl-ink);
        --stamp-line: var(--ae-dl-line);
    }

    .ae-stamp--ok {
        --stamp-bg: var(--ae-ok-wash);
        --stamp-fg: var(--ae-ok-ink);
        --stamp-line: var(--ae-ok-line);
    }

    .ae-stamp--warn {
        --stamp-bg: var(--ae-warn-wash);
        --stamp-fg: var(--ae-warn-ink);
        --stamp-line: var(--ae-warn-line);
    }

    .ae-stamp--error {
        --stamp-bg: var(--ae-danger-wash);
        --stamp-fg: var(--ae-danger-ink);
        --stamp-line: var(--ae-danger-line);
    }

    .ae-stamp--muted {
        --stamp-bg: var(--ae-well);
        --stamp-fg: var(--ae-ink-muted);
        --stamp-line: var(--ae-edge);
    }
</style>
