import Aria2 from '../../js/aria2.js';
import Utils from '../../js/utils.js';
import { rpcHeaders, taskDefaults } from '../../js/aria2Options.js';
import { restoreServerOptions } from '../../js/services/ServerOptions.js';
import { t, status } from './text';

export interface Server { name: string; url: string; pattern: string; location?: string; ignoreInsecure?: boolean }
export interface FileInfo {
    index: string;
    path: string;
    uris: {uri: string; status: string}[];
    length: string;
    completedLength: string;
    selected: string;
}
export interface Task {
    gid: string;
    status: keyof typeof status;
    totalLength: string;
    completedLength: string;
    uploadLength: string;
    downloadSpeed: string;
    uploadSpeed: string;
    dir: string;
    connections: string;
    numSeeders?: string;
    infoHash?: string;
    files: FileInfo[];
    bittorrent?: { info?: { name?: string }; announceList?: string[][]; comment?: string; creationDate?: string };
    numPieces?: string;
    pieceLength?: string;
    bitfield?: string;
    errorCode?: string;
    errorMessage?: string;
}
export interface Peer {
    ip: string;
    port: string;
    peerId?: string;
    bitfield?: string;
    downloadSpeed: string;
    uploadSpeed: string;
    seeder: string;
}
export interface Stat {
    downloadSpeed: string;
    uploadSpeed: string;
    numActive: string;
    numWaiting: string;
    numStopped: string;
}
export interface Confirmation {
    rpc: string;
    url: string;
    options: Record<string, string>;
    captureId?: number;
    multiple?: boolean;
    context?: { incognito?: boolean; cookieStoreId?: string; referrer?: string; topLevelUrl?: string };
}
export type Options = Record<string, string | string[]>;
export interface Profile {
    rpcRequestHeaders?: string;
    rpcOptions?: Options;
    rpcOptionsRevision?: string;
    saveRpcOptions?: boolean;
    settingHistory?: { dir?: string[] };
}
const credentials = (server: Server) => Utils.parseUrl(server.url) as { rpcUrl: string; secretKey: string };
export const endpoint = (server: Server) => credentials(server).rpcUrl;

export function taskName(task: Task) {
    const file = task.files?.[0];
    const path = file?.path || file?.uris?.[0]?.uri?.split(/[?#]/)[0];
    return task.bittorrent?.info?.name || path?.split(/[\\/]/).pop() || task.gid;
}

export const finished = (task: Task) => ['complete', 'removed', 'error'].includes(task.status);
export const taskLabels = { ...status, seeding: t('Seeding', '做种中') };

export type Call = [method: string, ...params: unknown[]];
export type Reply = { result: unknown; error?: never } | { error: Error; result?: never };

export class Rpc {
    private client;
    constructor(readonly server: Server, public profile: Profile = {}) {
        const connection = { ...credentials(server), name: server.name, headers: rpcHeaders(profile) };
        this.client = new Aria2(connection);
    }

    defaults(kind: 'direct' | 'metalink' | 'torrent'): Options {
        return taskDefaults(this.profile, kind) as Options;
    }

    restore() {
        return restoreServerOptions(this.profile, endpoint(this.server),
            (method: string, ...params: unknown[]) => this.call(method, ...params));
    }

    async call<T = string>(method: string, ...params: unknown[]): Promise<T> {
        return this.client.request('aria2.' + method, ...params);
    }

    batch(calls: Call[], signal?: AbortSignal): Promise<Reply[]> {
        return this.client.requestBatch(calls.map(([method, ...args]) => ['aria2.' + method, ...args]), signal);
    }

    reader(signal: AbortSignal) {
        return {
            call: <T>(method: string, ...args: unknown[]): Promise<T> =>
                this.client.requestWithSignal('aria2.' + method, args, signal),
            batch: (calls: Call[]) => this.batch(calls, signal)
        };
    }

    watch(onChange: () => void) {
        if (!/^wss?:/.test(endpoint(this.server))) return false;
        this.client.regMessageHandler(({ method }: { method?: string }) => {
            if (method && /^aria2\.on(?:Download(?:Start|Pause|Stop|Complete|Error)|BtDownloadComplete)$/.test(method)) onChange();
        });
        return true;
    }

    close() { this.client.closeSocket(); }
}
