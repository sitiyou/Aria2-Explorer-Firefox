import Utils from '../../js/utils.js';

function decode(value: string) {
    const bytes = atob(value.replace(/-/g, '+').replace(/_/g, '/').replace(/\./g, '='));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes, ch => ch.charCodeAt(0)));
}

export function validTaskUrl(url: string) {
    return /^(?:(?:https?|s?ftp):\/\/\S+|magnet:\?\S+)$/i.test(url) && URL.canParse(url);
}

export function shareable(url: string) {
    if (!validTaskUrl(url)) return false;
    const target = new URL(url);
    return !target.username && !target.password;
}

export function readCommand(hash: string) {
    const [path, query = ''] = hash.slice(3).split('?', 2);
    const params = new URLSearchParams(query);
    if (path.startsWith('new/') || path === 'new' && params.has('url')) {
        const url = decode(params.get('url') ?? path.slice(4));
        if (!shareable(url)) throw new Error('Invalid URL');
        const allowed = new Set(['dir', 'out', 'pause', 'max-download-limit', 'max-upload-limit', 'split',
            'checksum', 'max-connection-per-server', 'min-split-size', 'seed-ratio', 'seed-time', 'check-integrity']);
        for (const key of params.keys()) {
            if (key !== 'url' && !allowed.has(key)) throw new Error('Unsupported option');
        }
        params.delete('url');
        return { type: 'task' as const, url, options: Object.fromEntries(params) };
    }
    if (/^settings\/rpc\/set(?:\/|$)/.test(path)) {
        const keys = ['protocol', 'host', 'port', 'interface', 'secret'];
        path.split('/').slice(3).forEach((value, index) => params.set(keys[index], decodeURIComponent(value)));
        if ([...params.keys()].some(key => !keys.includes(key))) throw new Error('Unsupported option');
        const protocol = params.get('protocol');
        const host = params.get('host') ?? '';
        const port = params.get('port') || '6800';
        const resource = params.get('interface') || 'jsonrpc';
        if (!protocol || !/^(https?|wss?)$/.test(protocol) || !/^(?:[\w.-]+|\[[a-fA-F0-9:]+\])$/.test(host) ||
            !/^\d+$/.test(port) || Number(port) < 1 || !/^[\w./~-]+$/.test(resource)) throw new Error('Invalid RPC server');
        const url = new URL(protocol + '://' + host + ':' + port + '/' + resource);
        const secret = params.get('secret');
        return { type: 'rpc' as const, url: Utils.combineUrl(secret ? decode(secret) : '', url.href), name: url.host };
    }
}

export function commandLink(base: string, url: string) {
    if (!shareable(url)) throw new Error('Invalid URL');
    const data = btoa(Array.from(new TextEncoder().encode(url), n => String.fromCharCode(n)).join(''));
    return base + '#!/new/task?url=' + data.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') + '&pause=true';
}
