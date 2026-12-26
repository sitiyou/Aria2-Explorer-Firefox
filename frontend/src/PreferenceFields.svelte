<script lang="ts">
    import { untrack } from 'svelte';
    import Preferences from './Preferences.svelte';
    import { languages } from './text';

    type Values = {
        managerLanguage: string;
        managerRefreshInterval: string;
        managerShortcuts: boolean;
        cleanRetry: boolean;
        managerPauseRetry: boolean;
        managerStartPage: string;
        managerAfterNew: string;
        managerAfterRetry: string;
        managerTitle: string;
    };
    let { initial, changed }: { initial: Values; changed: () => void } = $props();
    function read(config: Values) {
        return {
            language: config.managerLanguage, interval: config.managerRefreshInterval,
            shortcuts: config.managerShortcuts, cleanRetry: config.cleanRetry,
            pauseRetry: config.managerPauseRetry, startPage: config.managerStartPage,
            afterNew: config.managerAfterNew, afterRetry: config.managerAfterRetry, title: config.managerTitle
        };
    }
    let draft = $state(untrack(() => read(initial)));
    export function render(config: Values) {
        draft = read(config);
    }
    export function collect() {
        return {
            managerLanguage: draft.language, managerRefreshInterval: draft.interval,
            managerShortcuts: draft.shortcuts, cleanRetry: draft.cleanRetry,
            managerPauseRetry: draft.pauseRetry, managerStartPage: draft.startPage,
            managerAfterNew: draft.afterNew, managerAfterRetry: draft.afterRetry, managerTitle: draft.title
        };
    }
</script>

<Preferences {...draft} {languages} onedit={(key, value) => {
    draft = { ...draft, [key]: value };
    changed();
}}/>
