import type { Call, Task, Options, Rpc } from './rpc';

export type Operation = 'pause' | 'resume' | 'retry' | 'remove';
type Client = Pick<Rpc, 'call'>;
type Item = Pick<Task, 'gid' | 'status' | 'files' | 'bittorrent' | 'dir' | 'infoHash'>;

export function eligible(task: Item, action: Operation) {
    switch (action) {
        case 'pause': return task.status === 'active' || task.status === 'waiting';
        case 'resume': return task.status === 'paused';
        case 'retry': return ['error', 'removed'].includes(task.status) && !task.bittorrent &&
            task.files?.length === 1 && !!task.files[0].uris?.length;
        case 'remove': return true;
    }
}

const transferKeys = [
    'dir', 'out', 'split', 'max-connection-per-server', 'min-split-size', 'max-download-limit',
    'max-upload-limit', 'lowest-speed-limit', 'checksum', 'check-integrity', 'continue',
    'connect-timeout', 'timeout', 'retry-wait', 'max-tries', 'max-file-not-found',
    'http-accept-gzip', 'http-no-cache', 'http-auth-challenge', 'enable-http-keep-alive',
    'enable-http-pipelining', 'conditional-get', 'auto-file-renaming', 'file-allocation',
    'stream-piece-selector', 'uri-selector', 'remote-time', 'user-agent', 'ftp-type', 'ftp-pasv'
];

export function retryOptions(task: Item, saved: Record<string, string>) {
    if (!eligible(task, 'retry')) throw new Error('Task cannot be retried');
    const urls = task.files[0].uris.map(item => item.uri);
    const sources = urls.map(url => new URL(url));
    if (!sources.every(url => ['http:', 'https:', 'ftp:', 'sftp:'].includes(url.protocol))) {
        throw new Error('Unsupported retry URL');
    }
    const options: Options = {};
    for (const key of transferKeys) {
        if (saved[key]) options[key] = saved[key];
    }
    if (!options.dir && task.dir) options.dir = task.dir;
    if (!options.out && task.files[0].path) {
        const file = task.files[0].path.split(/[\\/]/).pop();
        if (file) options.out = file;
    }
    if (saved.header || saved.referer) {
        if (sources.some(url => url.protocol !== sources[0].protocol || url.host !== sources[0].host)) {
            throw new Error('Cannot reuse headers across origins');
        }
        if (saved.header) options.header = saved.header.split(/\r?\n/).filter(Boolean);
        if (saved.referer) options.referer = saved.referer;
    }
    return { urls, options };
}

function command(task: Item, action: Exclude<Operation, 'retry'>): [string, string] {
    const method = action === 'remove'
        ? (['complete', 'error', 'removed'].includes(task.status) ? 'removeDownloadResult' : 'remove')
        : action === 'resume' ? 'unpause' : 'pause';
    return [method, task.gid];
}

export async function perform(rpc: Client, task: Item, action: Operation, cleanRetry: boolean, pauseRetry = false) {
    if (!eligible(task, action)) throw new Error('Unavailable task operation');
    if (action === 'retry') {
        const saved = await rpc.call<Record<string, string>>('getOption', task.gid);
        const { urls, options } = retryOptions(task, saved);
        if (pauseRetry) options.pause = 'true';
        const gid = await rpc.call('addUri', urls, options);
        if (!/^[0-9a-f]{16}$/i.test(gid) || gid === task.gid) throw new Error('Invalid new GID');
        if (cleanRetry) {
            try {
                await rpc.call('removeDownloadResult', task.gid);
            } catch {
                return { gid, cleanupFailed: true };
            }
        }
        return { gid, cleanupFailed: false };
    }
    await rpc.call(...command(task, action));
    return { gid: task.gid, cleanupFailed: false };
}

export async function runBatch(rpc: Pick<Rpc, 'call' | 'batch'>, tasks: Item[], action: Operation, cleanRetry: boolean, pauseRetry = false) {
    const errors = new Map<number, unknown>();
    let cleanupFailures = 0;
    let gid: string | undefined;
    let next = 0;
    async function worker() {
        while (next < tasks.length) {
            const index = next++;
            try {
                const result = await perform(rpc, tasks[index], action, cleanRetry, pauseRetry);
                if (result.cleanupFailed) cleanupFailures++;
                if (tasks.length === 1) gid = result.gid;
            } catch (error) {
                errors.set(index, error);
            }
        }
    }
    if (action === 'retry' || tasks.length <= 1) {
        await Promise.all(Array.from({ length: Math.min(4, tasks.length) }, worker));
    } else {
        for (let start = 0; start < tasks.length; start += 32) {
            const calls: Call[] = [];
            const indices: number[] = [];
            for (let i = start; i < Math.min(tasks.length, start + 32); i++) {
                if (!eligible(tasks[i], action)) {
                    errors.set(i, new Error('Unavailable task operation'));
                    continue;
                }
                calls.push(command(tasks[i], action));
                indices.push(i);
            }
            if (!calls.length) continue;
            try {
                const replies = await rpc.batch(calls);
                replies.forEach((reply, i) => {
                    if (reply.error) errors.set(indices[i], reply.error);
                });
            } catch (error) {
                for (let i = start; i < tasks.length; i++) errors.set(i, error);
                break;
            }
        }
    }
    const indices = [...errors.keys()].sort((a, b) => a - b);
    return { gid, failed: indices.map(i => tasks[i].gid), cleanupFailures, firstError: errors.get(indices[0]) };
}

export function sourceLinks(task: Item): string[] {
    if (task.infoHash && /^[a-f0-9]{40}$/i.test(task.infoHash)) return ['magnet:?xt=urn:btih:' + task.infoHash];
    return (task.files ?? []).flatMap(file => file.uris.map(item => item.uri));
}

function metric(task: Task, key: string) {
    switch (key) {
        case 'size': return +task.totalLength || null;
        case 'progress': return task.status === 'complete' ? 1 : +task.totalLength ? +task.completedLength / +task.totalLength : null;
        case 'remaining': return +task.downloadSpeed && +task.totalLength ? (+task.totalLength - +task.completedLength) / +task.downloadSpeed : null;
        case 'download': return +task.downloadSpeed;
        case 'upload': return +task.uploadSpeed;
        default: throw new Error('Unknown task sort');
    }
}

export function sortTasks(tasks: Task[], key: string, descending: boolean, name: (task: Task) => string) {
    if (key === 'default') return descending ? tasks.toReversed() : tasks;
    const sign = descending ? -1 : 1;
    if (key === 'name') {
        const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
        return tasks.toSorted((a, b) => sign * collator.compare(name(a), name(b)));
    }
    return tasks.toSorted((a, b) => {
        const x = metric(a, key), y = metric(b, key);
        if (x === null || y === null) return Number(x === null) - Number(y === null);
        return sign * (x - y);
    });
}
