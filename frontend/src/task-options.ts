import type { Options } from './rpc';
import { displayOption, optionError, rpcOptions, taskField, type Translate } from './server-options';
import type { OptionField, OptionFieldGroup } from './OptionFields.svelte';

type Scope = { status: string; bt: boolean; http: boolean; credentials: boolean };
type Values = Record<string, string>;

export function taskGroups({ status, bt, http, credentials }: Scope, initial: Values, edits: Values, t: Translate) {
    const creating = status === 'new';
    const queued = creating || status === 'waiting' || status === 'paused';
    const groups: OptionFieldGroup[] = [];
    const changes: Values = {};
    let invalid = false;
    const extra: Record<string, string> = {
        'http-passwd': t('HTTP password', 'HTTP 密码'),
        'all-proxy': t('Proxy URL', '代理地址'),
        'all-proxy-user': t('Proxy username', '代理用户名'),
        'all-proxy-passwd': t('Proxy password', '代理密码'),
        checksum: t('Checksum', '校验值')
    };
    function add(id: string, label: string, keys: string[]) {
        if (!keys.length) return;
        const fields = keys.map((key): OptionField => {
            const meta = taskField(key, t);
            const password = key.endsWith('passwd') || key === 'all-proxy';
            const original = password ? '' : displayOption(key, initial[key] ?? '');
            const value = edits[key] ?? original;
            const bool = ['continue', 'check-integrity', 'conditional-get', 'allow-overwrite', 'bt-remove-unselected-file',
                'force-save', 'pause-metadata', 'parameterized-uri'].includes(key);
            const options = bool ? [{ value: 'true', label: t('On', '开') }, { value: 'false', label: t('Off', '关') }]
                : meta.choices?.map(value => ({ value, label: value }));
            if (options && !original) options.unshift({ value: '', label: t('Default', '默认') });
            const changed = value !== original;
            if (changed) changes[key] = value;
            const error = changed ? optionError(key, value, t) : undefined;
            if (error) invalid = true;
            const hint = key.endsWith('-limit')
                ? t('Bytes/s · 0 for unlimited, e.g. 2M', '字节/秒，0 不限速，可填 2M') : undefined;
            return { key, label: meta.label ?? extra[key], hint, value, error, options,
                kind: options ? 'select' : password ? 'password' : key === 'bt-tracker' ? 'multiline' : 'text' };
        });
        groups.push({ id, label, fields });
    }
    add('general', t('General', '常规'), [
        ...(!creating ? ['max-download-limit'] : []), ...(bt ? ['max-upload-limit'] : []),
        ...(http && !creating ? ['checksum'] : []), 'check-integrity', 'force-save',
        ...(creating ? ['allow-overwrite', 'file-allocation'] : [])
    ]);
    if (http && queued) {
        add('connection', t('Connections', '连接'), [
            ...(!creating ? ['split'] : []), 'max-connection-per-server', 'min-split-size', 'lowest-speed-limit',
            'stream-piece-selector', 'continue', ...(creating ? ['conditional-get', 'parameterized-uri'] : [])
        ]);
        if (credentials) add('authentication', t('Authentication & proxy', '身份验证与代理'),
            ['http-user', 'http-passwd', 'all-proxy', 'all-proxy-user', 'all-proxy-passwd']);
    }
    if (bt) add('bt', 'BitTorrent', [
        'bt-max-peers', 'bt-request-peer-speed-limit', 'bt-remove-unselected-file',
        ...(queued ? ['bt-stop-timeout', 'bt-tracker', 'seed-ratio', 'seed-time'] : []), ...(creating ? ['pause-metadata'] : [])
    ]);
    return { groups, invalid, changes: rpcOptions(changes) };
}

export function submissionOptions(options: Options, changes: Values, mixed: boolean) {
    const direct = { ...options, ...changes };
    if (!mixed) return { direct, magnet: direct };
    const magnet = { ...direct };
    for (const key of Object.keys(direct)) {
        if (key.startsWith('bt-') || key.startsWith('seed-') || key === 'pause-metadata' || key === 'max-upload-limit') {
            delete direct[key];
        } else if (!['dir', 'pause', 'max-download-limit', 'check-integrity', 'force-save', 'allow-overwrite', 'file-allocation'].includes(key)) {
            delete magnet[key];
        }
    }
    return { direct, magnet };
}
