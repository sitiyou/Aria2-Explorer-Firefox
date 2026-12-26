import { rememberedOptions } from '../../js/services/ServerOptions.js';
import { differentOptions, globalOptions } from './server-options';
import type { Manager } from './manager.svelte';
import type { Rpc } from './rpc';

export async function saveGlobal(app: Manager, rpc: Rpc, changes: Record<string, string>, remember: boolean) {
    const keys = Object.keys(changes);
    const params = changes.header ? { ...changes, header: changes.header.split(/\r?\n/).filter(line => line.trim()) } : changes;
    if (keys.length && await rpc.call('changeGlobalOption', params) !== 'OK') throw new Error('Options rejected');
    const raw = keys.length ? await rpc.call<Record<string, string>>('getGlobalOption') : {};
    const different = differentOptions(changes, raw);
    const accepted = keys.filter(key => !different.includes(key));
    const local = rememberedOptions(Object.fromEntries(accepted.map(key => [key, raw[key] ?? '']))) as Record<string, string>;
    if (remember !== (rpc.profile.saveRpcOptions !== false) || (remember && Object.keys(local).length)) {
        await app.storeOptions(rpc, remember ? local : {}, remember);
    }
    const temporary = accepted.filter(key => !Object.hasOwn(local, key));
    return { live: keys.length ? globalOptions(raw) : undefined, different, temporary };
}
