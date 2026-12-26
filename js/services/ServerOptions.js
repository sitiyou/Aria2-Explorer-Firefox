import Utils from '../utils.js';

const keys = new Set(`
    dir max-concurrent-downloads continue check-integrity max-overall-download-limit max-overall-upload-limit
    max-connection-per-server split min-split-size max-download-limit lowest-speed-limit stream-piece-selector
    uri-selector reuse-uri remote-time dry-run connect-timeout timeout max-tries retry-wait max-file-not-found
    retry-on-400 retry-on-403 retry-on-406 retry-on-unknown no-proxy proxy-method no-netrc user-agent
    http-auth-challenge http-accept-gzip no-want-digest-header http-no-cache conditional-get use-head
    enable-http-keep-alive enable-http-pipelining content-disposition-default-utf8 ftp-pasv ftp-type
    ftp-reuse-connection seed-ratio seed-time max-upload-limit bt-hash-check-seed bt-seed-unverified
    follow-torrent bt-save-metadata bt-load-saved-metadata bt-metadata-only bt-max-open-files bt-prioritize-piece
    bt-remove-unselected-file bt-stop-timeout bt-max-peers bt-request-peer-speed-limit bt-enable-lpd
    enable-peer-exchange bt-require-crypto bt-force-encryption bt-min-crypto-level bt-tracker-connect-timeout
    bt-tracker-interval bt-tracker-timeout follow-metalink metalink-preferred-protocol metalink-enable-unique-protocol
    metalink-language metalink-location metalink-os metalink-version pause-metadata rpc-save-upload-metadata
    allow-overwrite auto-file-renaming always-resume max-resume-failure-tries file-allocation no-file-allocation-limit
    piece-length allow-piece-length-change enable-mmap max-mmap-limit realtime-chunk-checksum hash-check-only
    download-result max-download-result keep-unfinished-download-result force-save save-not-found
    optimize-concurrent-downloads async-dns log-level parameterized-uri
`.trim().split(/\s+/));

export function rememberedOptions(options = {}) {
    return Object.fromEntries(Object.entries(options).filter(([key, value]) =>
        keys.has(key) && typeof value === 'string' && !/[\r\n\0]/.test(value)));
}

export function profileFor(options, endpoint) {
    if (!options) return;
    const matches = [options, ...(options.extendRpcServers ?? [])].filter(item => Utils.ariaNgEndpoint(item) === endpoint);
    if (matches.length > 1) throw new Error('Ambiguous RPC server');
    return matches[0];
}

export function updateServerOptions(profile, values, remember) {
    if (remember) profile.rpcOptions = { ...profile.rpcOptions, ...rememberedOptions(values) };
    profile.rpcOptionsRevision = crypto.randomUUID();
    profile.saveRpcOptions = remember;
}

export async function restoreServerOptions(profile, endpoint, call) {
    if (profile?.saveRpcOptions !== true) return;
    const options = rememberedOptions(profile.rpcOptions);
    if (!Object.keys(options).length) return;
    const key = 'aria2Options:' + await Utils.rpcKey(endpoint);
    await navigator.locks.request(key, async () => {
        const { sessionId } = await call('getSessionInfo');
        if (!sessionId) throw new Error('Missing aria2 session ID');
        const marker = sessionId + '/' + (profile.rpcOptionsRevision ?? await Utils.rpcKey(JSON.stringify(options)));
        if ((await chrome.storage.session.get(key))[key] === marker) return;
        if (profile.rpcOptionsRevision) {
            const { ariaNgOptions } = await chrome.storage.local.get('ariaNgOptions');
            const current = profileFor(ariaNgOptions, endpoint);
            if (current?.rpcOptionsRevision !== profile.rpcOptionsRevision || !current.saveRpcOptions) {
                throw new Error('Server settings changed');
            }
        }
        const live = await call('getGlobalOption');
        const changes = Object.fromEntries(Object.entries(options).filter(([key, value]) => live[key] !== value));
        if (Object.keys(changes).length) {
            if (await call('changeGlobalOption', changes) !== 'OK') throw new Error('Server settings rejected');
            const applied = await call('getGlobalOption');
            if (Object.keys(changes).some(key => applied[key] !== changes[key])) throw new Error('Server settings not applied');
        }
        await chrome.storage.session.set({ [key]: marker });
    });
}
