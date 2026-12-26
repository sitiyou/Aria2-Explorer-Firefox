export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type Tone = 'neutral' | 'accent' | 'download' | 'ok' | 'warn' | 'danger';

export type TaskStatus = 'active' | 'waiting' | 'paused' | 'complete' | 'error' | 'removed' | 'seeding';

export type ControlSize = 'sm' | 'md' | 'lg';

export function resolveTheme(mode: ThemeMode, prefersDark?: boolean): ResolvedTheme {
    if (mode === 'light' || mode === 'dark') return mode;
    if (typeof prefersDark === 'boolean') return prefersDark ? 'dark' : 'light';
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
}

export function applyTheme(mode: ThemeMode, target?: HTMLElement): ResolvedTheme {
    const resolved = resolveTheme(mode);
    const el = target ?? (typeof document !== 'undefined' ? document.documentElement : undefined);
    if (el) el.dataset.theme = resolved;
    return resolved;
}
