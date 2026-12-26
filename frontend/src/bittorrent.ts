import type { FileInfo, Peer } from './rpc';

type Format = (size: number | string) => string;
type Node = {
    id: string;
    name: string;
    bytes: number;
    done: number;
    files: string[];
    children: Map<string, Node>;
};

function node(id: string, name: string): Node {
    return { id, name, bytes: 0, done: 0, files: [], children: new Map() };
}

export function fileTree(files: FileInfo[], dir: string, sort: string, selected: Set<string>, collapsed: string[], format: Format) {
    const prefix = dir.replaceAll('\\', '/').replace(/\/?$/, '/');
    const root = node('', '');
    const groups = new Map<string, string[]>();
    for (const file of files) {
        let parent = root;
        const path = file.path.replaceAll('\\', '/');
        const parts = (path.startsWith(prefix) ? path.slice(prefix.length) : path).split('/').filter(Boolean);
        const name = parts.pop() || file.uris[0]?.uri || file.index;
        const folders = files.length > 1 ? parts : [];
        for (const [position, part] of [...folders, name].entries()) {
            const leaf = position === folders.length;
            const id = leaf ? file.index : parent.id + '/' + part;
            const child = parent.children.get(id) ?? node(id, part);
            parent.children.set(id, child);
            child.files.push(file.index);
            child.bytes += +file.length;
            child.done += +file.completedLength;
            groups.set(id, child.files);
            parent = child;
        }
    }
    const hidden = new Set(collapsed);
    const collator = new Intl.Collator(undefined, { numeric: true });
    const progress = (item: Node) => item.bytes ? Math.min(100, item.done * 100 / item.bytes) : null;
    function rows(parent: Node, depth: number) {
        const items = [...parent.children.values()];
        items.sort((a, b) => {
            if (sort === 'size') return b.bytes - a.bytes;
            if (sort === 'progress') return (progress(b) ?? -1) - (progress(a) ?? -1);
            if (sort === 'name') return collator.compare(a.name, b.name);
            return Number(!!b.children.size) - Number(!!a.children.size);
        });
        for (const item of items) {
            const { id, name } = item;
            const folder = !!item.children.size;
            const expanded = !hidden.has(id);
            const count = item.files.filter(index => selected.has(index)).length;
            const checked = count === item.files.length;
            const size = format(item.done) + (item.bytes ? ' / ' + format(item.bytes) : '');
            result.push({ id, name, depth, folder, expanded, checked, partial: !!count && !checked, size, progress: progress(item) });
            if (folder && expanded) rows(item, depth + 1);
        }
    }
    const result: {id: string; name: string; depth: number; folder: boolean; expanded: boolean; checked: boolean;
        partial: boolean; size: string; progress: number | null}[] = [];
    rows(root, 0);
    return { rows: result, groups };
}

export function pieces(hex = '', count = '0', max = 1024) {
    const total = Number(count);
    if (!Number.isSafeInteger(total) || total <= 0 || !/^[a-f0-9]+$/i.test(hex) || hex.length * 4 < total) {
        return { pieces: [], completed: 0, total: total > 0 ? total : 0 };
    }
    let completed = 0;
    const length = Math.min(max, total);
    const pieces = Array.from({ length }, (_, i) => {
        const start = Math.floor(i * total / length);
        const end = Math.floor((i + 1) * total / length);
        let done = 0;
        for (let j = start; j < end; j++) {
            if (parseInt(hex[j >> 2], 16) & (8 >> (j % 4))) done++;
        }
        completed += done;
        return done / (end - start);
    });
    return { pieces, completed, total };
}

const clients: Record<string, string> = {
    qB: 'qBittorrent', TR: 'Transmission', UT: 'µTorrent', DE: 'Deluge', AZ: 'Azureus',
    LT: 'libtorrent', lt: 'libTorrent', AR: 'aria2', A2: 'aria2', BC: 'BitComet', XL: 'Xunlei'
};

export function peerRows(peers: Peer[], numPieces: string | undefined, sort: string, format: Format) {
    const rows = peers.map(peer => {
        const address = (peer.ip.includes(':') ? '[' + peer.ip + ']' : peer.ip) + ':' + peer.port;
        const prefix = peer.peerId?.slice(0, 24).replace(/%([0-9a-f]{2})/ig, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        const code = prefix?.match(/^-([a-z0-9]{2})/i)?.[1];
        const client = code ? clients[code] ?? code : '—';
        const seeder = peer.seeder === 'true';
        const ratio = pieces(peer.bitfield, numPieces, 1).pieces[0];
        const progress = seeder ? 100 : ratio == null ? null : ratio * 100;
        return { id: address + '/' + peer.peerId, address, client, progress, seeder,
            download: +peer.downloadSpeed, upload: +peer.uploadSpeed };
    });
    if (sort === 'address' || sort === 'client') rows.sort((a, b) => a[sort].localeCompare(b[sort]));
    if (sort === 'download' || sort === 'upload' || sort === 'progress') rows.sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
    return rows.map(row => ({ ...row, download: format(row.download) + '/s', upload: format(row.upload) + '/s' }));
}

export function swarmHealth(peers: Peer[], count?: string) {
    const total = Number(count);
    if (!Number.isSafeInteger(total) || total < 1) return null;
    const seeds = peers.filter(peer => peer.seeder === 'true').length;
    const maps = peers.filter(peer => peer.seeder !== 'true').map(peer => peer.bitfield)
        .filter((bits): bits is string => !!bits && bits.length * 4 >= total && /^[a-f0-9]+$/i.test(bits));
    if (!maps.length) return seeds ? seeds * 100 : null;
    const copies = new Uint32Array(total);
    for (const bits of maps) {
        for (let i = 0; i < total; i += 4) {
            const nibble = parseInt(bits[i >> 2], 16);
            for (let j = 0; j < 4 && i + j < total; j++) {
                if (nibble & (8 >> j)) copies[i + j]++;
            }
        }
    }
    const minimum = copies.reduce((a, b) => Math.min(a, b));
    const extra = copies.reduce((n, c) => n + Number(c > minimum), 0);
    return 100 * (seeds + minimum + extra / total);
}
