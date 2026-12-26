import type { Call, Reply, Rpc, Stat, Task } from './rpc';

export type List = 'all' | 'downloading' | 'waiting' | 'stopped';
type Group = Exclude<List, 'all'>;
type Client = ReturnType<Rpc['reader']>;
type Part = { group: Group; offset: number; length: number; from: number; to: number };
type Block = { rows: Task[]; time: number };
export type ListCache = Map<string, Block>;

export const blockSize = 100;
const metadataAge = 30_000;
const liveKeys = ['gid', 'status', 'totalLength', 'completedLength', 'downloadSpeed', 'uploadSpeed', 'uploadLength'];
const keys = [...liveKeys, 'dir', 'files', 'bittorrent', 'infoHash'];

export function counts(stat?: Stat) {
    const downloading = Number(stat?.numActive ?? 0);
    const waiting = Number(stat?.numWaiting ?? 0);
    const stopped = Number(stat?.numStopped ?? 0);
    return { downloading, waiting, stopped, all: downloading + waiting + stopped };
}

export interface ListRequest {
    page: List;
    start: number;
    end: number;
    preview: boolean;
    complete: boolean;
    first?: number;
    last?: number;
}

function blocks(stat: Stat, request: ListRequest) {
    const sizes = counts(stat);
    const { page, preview, complete } = request;
    const total = sizes[page];
    const start = preview || complete ? 0 : Math.min(request.start, Math.max(0, total - blockSize));
    const end = preview || complete ? total : Math.min(total, Math.max(start + blockSize, request.end));
    const parts: Part[] = [];
    let base = 0;
    for (const group of ['downloading', 'waiting', 'stopped'] as const) {
        if (page !== 'all' && page !== group) continue;
        const count = sizes[group];
        const from = Math.max(0, start - base);
        const to = Math.min(count, end - base, preview && group !== 'downloading' ? 12 : Infinity);
        base += count;
        if (from >= to) continue;
        if (group === 'downloading') {
            parts.push({ group, offset: 0, length: count, from, to });
        } else {
            for (let offset = Math.floor(from / blockSize) * blockSize; offset < to; offset += blockSize) {
                const length = Math.min(preview ? 12 : blockSize, count - offset);
                parts.push({ group, offset, length, from: Math.max(0, from - offset), to: Math.min(length, to - offset) });
            }
        }
    }
    return { start, end, total, parts };
}

function query({ group, offset, length }: Part, fields: string[]): Call {
    if (group === 'downloading') return ['tellActive', fields];
    return group === 'waiting' ? ['tellWaiting', offset, length, fields] :
        ['tellStopped', -1 - offset, length, fields];
}

function blockKey(part: Part) {
    return part.group + ':' + part.offset;
}

function combine(parts: Part[], limit: number) {
    const ranges: { span: Part; parts: Part[] }[] = [];
    for (const part of parts) {
        const last = ranges.at(-1);
        if (last && last.span.group === part.group && last.span.offset + last.span.length === part.offset &&
            last.span.length + part.length <= limit) {
            last.span.length += part.length;
            last.parts.push(part);
        } else {
            ranges.push({ span: { ...part }, parts: [part] });
        }
    }
    return ranges;
}

function value<T>(reply: Reply): T {
    if (reply.error) throw reply.error;
    return reply.result as T;
}

export function liveWindow(request: ListRequest, active: number) {
    if (request.complete || active < 256 || !['all', 'downloading'].includes(request.page)) return;
    const first = request.first ?? request.start;
    const last = request.last || first + 8;
    if (first >= active || last - first > 32) return;
    return { start: Math.max(0, first - 6), end: Math.min(active, last + 6) };
}

async function activeRows(rpc: Client, previous: Block, updates: Task[], live: Task[], replies: Reply[],
    window: ReturnType<typeof liveWindow>): Promise<Block | undefined> {
    const cached = new Map(previous.rows.map(row => [row.gid, row]));
    const counters = new Map(live.map((row, i) => [row.gid, replies[i]]));
    const rows: Task[] = [];
    const missing: number[] = [];
    for (const [index, item] of updates.entries()) {
        const reply = counters.get(item.gid);
        const update = reply ? value<Task>(reply) : item;
        if (update.gid !== item.gid) throw new Error('Invalid task ID');
        if (update.status && update.status !== 'active') return;
        const row = cached.get(item.gid);
        const visible = window && index >= window.start && index < window.end;
        if (!row || (visible && !update.status) || (row.totalLength === '0' && Number(update.totalLength) > 0)) {
            missing.push(index);
            if (missing.length > 24) return;
        } else {
            rows[index] = update.status ? { ...row, ...update } : row;
        }
    }
    if (missing.length) {
        const extra = await rpc.batch(missing.map(i => ['tellStatus', updates[i].gid, keys]));
        for (const [j, index] of missing.entries()) {
            const task = value<Task>(extra[j]);
            if (task.gid !== updates[index].gid) throw new Error('Invalid task ID');
            if (task.status !== 'active') return;
            rows[index] = task;
        }
    }
    return { rows, time: previous.time };
}

async function validate(rpc: Client, stat: Stat, request: ListRequest, previous: ListCache) {
    const parts = blocks(stat, request).parts.filter(part => previous.has(blockKey(part)));
    const ranges = combine(parts, 5000);
    const active = parts[0]?.group === 'downloading' ? previous.get('downloading:0') : undefined;
    const window = active && liveWindow(request, active.rows.length);
    const live = window && active ? active.rows.slice(window.start, window.end) : [];
    const calls: Call[] = [['getGlobalStat']];
    for (const { span } of ranges) {
        calls.push(query(span, span.group === 'downloading' ? window ? ['gid'] : liveKeys : ['gid', 'status']));
    }
    for (const row of live) calls.push(['tellStatus', row.gid, liveKeys]);
    const replies = calls.length > 1 ? await rpc.batch(calls) : [{ result: await rpc.call<Stat>('getGlobalStat') }];
    const next = value<Stat>(replies[0]);
    const byId = new Map<string, { row: Task; time: number }>();
    for (const [key, { rows, time }] of previous) {
        if (key === 'downloading:0') continue;
        for (const row of rows) byId.set(row.gid, { row, time });
    }
    const cache: ListCache = new Map();
    for (const [i, { span, parts }] of ranges.entries()) {
        const updates = value<Task[]>(replies[i + 1]);
        if (span.group === 'downloading' && active) {
            const block = await activeRows(rpc, active, updates, live, replies.slice(1 + ranges.length), window);
            if (block) cache.set(blockKey(span), block);
            continue;
        }
        for (const part of parts) {
            const rows: Task[] = [];
            let time = Infinity;
            const start = part.offset - span.offset;
            for (const update of updates.slice(start, start + part.length)) {
                const saved = byId.get(update.gid);
                if (!saved || update.status !== saved.row.status) break;
                rows.push(saved.row);
                time = Math.min(time, saved.time);
            }
            if (rows.length === part.length) cache.set(blockKey(part), { rows, time });
        }
    }
    return { stat: next, cache };
}

export async function readTasks(rpc: Client, stat: Stat | undefined, request: ListRequest, previous: ListCache,
    current: () => boolean, reuse = false) {
    const now = Date.now();
    let valid = new Map([...previous].filter(([, item]) => now - item.time < metadataAge));
    if (!stat) {
        stat = await rpc.call<Stat>('getGlobalStat');
        valid.clear();
    } else if (!reuse && previous.size) {
        const checked = await validate(rpc, stat, request, valid);
        stat = checked.stat;
        valid = checked.cache;
    }
    if (!current()) return;
    const { start, end, total, parts } = blocks(stat, request);
    const cache: ListCache = new Map();
    const pending = parts.filter(part => {
        const key = blockKey(part);
        const item = valid.get(key);
        if (!item || item.rows.length !== part.length) return true;
        cache.set(key, item);
        return false;
    });
    const ranges = combine(pending, 500);
    let next = 0;
    async function worker() {
        while (current() && next < ranges.length) {
            const { span, parts } = ranges[next++];
            try {
                const rows = await rpc.call<Task[]>(...query(span, keys));
                for (const part of parts) {
                    const offset = part.offset - span.offset;
                    cache.set(blockKey(part), { rows: rows.slice(offset, offset + part.length), time: Date.now() });
                }
            } catch (error) {
                next = ranges.length;
                throw error;
            }
        }
    }
    await Promise.all(Array.from({ length: Math.min(4, ranges.length) }, worker));
    if (!current()) return;
    const seen = new Set<string>();
    const tasks: Task[] = [];
    for (const part of parts) {
        for (const task of cache.get(blockKey(part))!.rows.slice(part.from, part.to)) {
            if (seen.has(task.gid)) continue;
            seen.add(task.gid);
            tasks.push(task);
        }
    }
    return { stat, start, total, tasks, cache, consistent: request.preview || tasks.length === end - start };
}
