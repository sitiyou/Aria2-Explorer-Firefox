import { mount, type ComponentProps } from 'svelte';
import Options from './Options.svelte';
import PreferenceFields from './PreferenceFields.svelte';

mount(Options, { target: document.body });

export function createPreferences(initial: ComponentProps<typeof PreferenceFields>['initial']) {
    const target = document.getElementById('manager-preferences')!;
    return mount(PreferenceFields, {
        target,
        props: { initial, changed: () => target.dispatchEvent(new Event('input', { bubbles: true })) }
    });
}
