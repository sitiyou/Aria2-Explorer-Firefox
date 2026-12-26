<script lang="ts">
    import { fileTree } from './bittorrent';
    import { classifyFile } from './ui';
    import { bytes } from './text';
    import type { FileInfo } from './rpc';
    import FileList from './FileList.svelte';

    let { files, dir = '', disabled, selectable, selection = $bindable(), onapply }: {
        files: FileInfo[]; dir?: string; disabled: boolean; selectable: boolean;
        selection?: string[]; onapply?: (selected: string[]) => void;
    } = $props();
    let sort = $state('tree');
    let collapsed = $state.raw<string[]>([]);
    const saved = $derived(files.filter(file => file.selected === 'true').map(file => file.index));
    const checked = $derived(new Set(selection ?? saved));
    const selected = $derived(files.filter(file => checked.has(file.index)).map(file => file.index));
    const tree = $derived(fileTree(files, dir, sort, checked, collapsed, bytes));

    function choose(type: string) {
        selection = files.filter(file => {
            if (type === 'all' || type === 'none') return type === 'all';
            if (type === 'invert') return !checked.has(file.index);
            if (type.startsWith('ext:')) return file.path.toLowerCase().endsWith('.' + type.slice(4).toLowerCase());
            return classifyFile(file.path).kind === type;
        }).map(file => file.index);
    }
    function check(id: string, next: boolean) {
        const indices = new Set(checked);
        for (const index of tree.groups.get(id) ?? []) {
            if (next) indices.add(index);
            else indices.delete(index);
        }
        selection = [...indices];
    }
</script>

<FileList rows={tree.rows} count={files.length} selectedCount={selected.length} {sort} {disabled} {selectable}
    dirty={!!onapply && !!selection && saved.join(',') !== selected.join(',')}
    onfolder={id => collapsed = collapsed.includes(id) ? collapsed.filter(item => item !== id) : [...collapsed, id]}
    onchoose={choose} oncheck={check} onsort={value => sort = value} onreset={() => selection = undefined}
    onapply={() => onapply?.(selected)}/>
