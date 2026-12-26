type Row = [key: string, en: string, zh: string, unit?: 'speed' | 'size' | 'seconds' | 'minutes' | 'ratio'];
type Section = [en: string, zh: string, rows: Row[]];
type Category = [id: string, en: string, zh: string, sections: Section[]];

const proxyFields = (protocol: string): Row[] => [
    [protocol + '-proxy', protocol === 'all' ? 'Proxy URL' : protocol.toUpperCase() + ' proxy', protocol === 'all' ? '代理地址' : protocol.toUpperCase() + ' 代理'],
    [protocol + '-proxy-user', 'Proxy username', '代理用户名'],
    [protocol + '-proxy-passwd', 'Proxy password', '代理密码']
];

export function writeOnly(key: string) {
    return key === 'header' || key.endsWith('-passwd') || /^(all|https?|ftp)-proxy$/.test(key);
}

const catalog: Category[] = [
    ['basic', 'General', '常规', [
        ['Downloads', '下载任务', [
            ['dir', 'Download directory', '下载目录'],
            ['max-concurrent-downloads', 'Simultaneous downloads', '同时下载数'],
            ['continue', 'Resume interrupted downloads', '断点续传'],
            ['check-integrity', 'Verify file integrity', '校验文件完整性']
        ]],
        ['Global speed limits', '全局限速', [
            ['max-overall-download-limit', 'Download limit', '总下载限速', 'speed'],
            ['max-overall-upload-limit', 'Upload limit', '总上传限速', 'speed']
        ]]
    ]],
    ['connection', 'Connections', '连接', [
        ['HTTP, FTP & SFTP', 'HTTP、FTP 与 SFTP', [
            ['max-connection-per-server', 'Connections per server', '单服务器连接数'],
            ['split', 'Splits per file', '文件分段数'],
            ['min-split-size', 'Minimum split size', '最小分段大小', 'size'],
            ['max-download-limit', 'Download limit per task', '单任务下载限速', 'speed'],
            ['lowest-speed-limit', 'Minimum download speed', '最低下载速度', 'speed'],
            ['stream-piece-selector', 'Piece selection', '分段选择策略'],
            ['uri-selector', 'Mirror selection', '镜像选择策略'],
            ['reuse-uri', 'Reuse source URLs', '复用下载地址'],
            ['remote-time', 'Preserve remote modification time', '保留远程修改时间'],
            ['dry-run', 'Check availability only', '仅检查资源可用性']
        ]],
        ['Timeouts & retries', '超时与重试', [
            ['connect-timeout', 'Connection timeout', '连接超时', 'seconds'],
            ['timeout', 'Transfer timeout', '传输超时', 'seconds'],
            ['max-tries', 'Maximum attempts', '最大尝试次数'],
            ['retry-wait', 'Delay between retries', '重试间隔', 'seconds'],
            ['max-file-not-found', 'File not found limit', '文件未找到次数上限'],
            ['retry-on-400', 'Retry HTTP 400', '重试 HTTP 400'],
            ['retry-on-403', 'Retry HTTP 403', '重试 HTTP 403'],
            ['retry-on-406', 'Retry HTTP 406', '重试 HTTP 406'],
            ['retry-on-unknown', 'Retry unknown errors', '未知错误时重试']
        ]],
        ['Proxy & server records', '代理与服务器记录', [
            ...proxyFields('all'),
            ['no-proxy', 'Proxy exclusions', '不使用代理的主机'],
            ['proxy-method', 'Proxy method', '代理方式'],
            ['no-netrc', 'Ignore .netrc', '忽略 .netrc'],
            ['netrc-path', 'Path to .netrc', '.netrc 路径'],
            ['server-stat-of', 'Server statistics file', '服务器统计文件'],
            ['server-stat-timeout', 'Statistics retention', '统计保留时间', 'seconds']
        ]]
    ]],
    ['http', 'HTTP', 'HTTP', [
        ['HTTP requests', 'HTTP 请求', [
            ['user-agent', 'User agent', '用户代理'],
            ['referer', 'Referring URL', '来源网址'],
            ['http-user', 'HTTP username', 'HTTP 用户名'],
            ['http-passwd', 'HTTP password', 'HTTP 密码'],
            ['header', 'Request headers', '请求头'],
            ['save-cookies', 'Save cookies to', 'Cookie 保存路径'],
            ['http-auth-challenge', 'Wait for authentication challenge', '等待身份验证质询'],
            ['http-accept-gzip', 'Accept gzip compression', '接受 gzip 压缩'],
            ['no-want-digest-header', 'Omit Want-Digest', '不发送 Want-Digest'],
            ['http-no-cache', 'Bypass caches', '禁用缓存'],
            ['conditional-get', 'Use conditional requests', '使用条件请求'],
            ['use-head', 'Use HEAD requests', '使用 HEAD 请求'],
            ['enable-http-keep-alive', 'Keep connections alive', '保持连接'],
            ['enable-http-pipelining', 'Enable HTTP pipelining', '启用 HTTP 管线化'],
            ['content-disposition-default-utf8', 'Use UTF-8 for filenames', '文件名默认使用 UTF-8']
        ]],
        ['HTTP proxy', 'HTTP 代理', proxyFields('http')],
        ['HTTPS proxy', 'HTTPS 代理', proxyFields('https')],
        ['HTTPS', 'HTTPS', [
            ['check-certificate', 'Verify certificates', '校验证书'],
            ['ca-certificate', 'CA certificate file', 'CA 证书文件'],
            ['min-tls-version', 'Minimum TLS version', '最低 TLS 版本']
        ]]
    ]],
    ['ftp', 'FTP / SFTP', 'FTP / SFTP', [
        ['FTP & SFTP', 'FTP 与 SFTP', [
            ['ftp-user', 'FTP username', 'FTP 用户名'],
            ['ftp-passwd', 'FTP password', 'FTP 密码'],
            ...proxyFields('ftp'),
            ['ftp-pasv', 'Passive mode', '被动模式'],
            ['ftp-type', 'Transfer mode', '传输模式'],
            ['ftp-reuse-connection', 'Reuse control connections', '复用控制连接'],
            ['ssh-host-key-md', 'SSH host key fingerprint', 'SSH 主机密钥指纹']
        ]]
    ]],
    ['bt', 'BitTorrent', 'BitTorrent', [
        ['Seeding', '做种', [
            ['seed-ratio', 'Seed ratio', '分享率', 'ratio'],
            ['seed-time', 'Seeding time', '做种时间', 'minutes'],
            ['max-upload-limit', 'Upload limit per task', '单任务上传限速', 'speed'],
            ['bt-detach-seed-only', 'Exclude seeding from active count', '做种不占下载名额'],
            ['bt-hash-check-seed', 'Verify before seeding', '做种前校验'],
            ['bt-seed-unverified', 'Seed without verification', '不经校验直接做种']
        ]],
        ['Torrents & metadata', '种子与元数据', [
            ['follow-torrent', 'Open downloaded torrents', '跟随下载的种子'],
            ['bt-save-metadata', 'Save metadata', '保存元数据'],
            ['bt-load-saved-metadata', 'Load saved metadata', '加载已保存的元数据'],
            ['bt-metadata-only', 'Download metadata only', '仅下载元数据'],
            ['bt-max-open-files', 'Open file limit', '最大打开文件数'],
            ['bt-prioritize-piece', 'Piece priorities', '优先下载的分段'],
            ['bt-remove-unselected-file', 'Remove unselected files', '移除未选择的文件'],
            ['bt-enable-hook-after-hash-check', 'Run hook after verification', '校验后执行钩子'],
            ['bt-stop-timeout', 'Stop stalled tasks after', '任务停滞超时', 'seconds']
        ]],
        ['Peers & encryption', '节点与加密', [
            ['bt-max-peers', 'Maximum peers', '最大节点数'],
            ['bt-request-peer-speed-limit', 'Peer request speed threshold', '请求更多节点的速度阈值', 'speed'],
            ['bt-enable-lpd', 'Local peer discovery', '本地节点发现'],
            ['enable-peer-exchange', 'Peer exchange', '节点交换'],
            ['bt-require-crypto', 'Require encrypted connections', '要求加密连接'],
            ['bt-force-encryption', 'Force protocol encryption', '强制协议加密'],
            ['bt-min-crypto-level', 'Minimum encryption level', '最低加密等级'],
            ['bt-external-ip', 'External IP address', '外部 IP 地址'],
            ['listen-port', 'Listening ports', '监听端口'],
            ['peer-id-prefix', 'Peer ID prefix', '节点 ID 前缀'],
            ['peer-agent', 'Peer agent', '节点客户端标识']
        ]],
        ['Trackers', 'Tracker 服务器', [
            ['bt-tracker', 'Additional trackers', '附加 Tracker'],
            ['bt-exclude-tracker', 'Excluded trackers', '排除的 Tracker'],
            ['bt-tracker-connect-timeout', 'Connection timeout', '连接超时', 'seconds'],
            ['bt-tracker-interval', 'Request interval', '请求间隔', 'seconds'],
            ['bt-tracker-timeout', 'Request timeout', '请求超时', 'seconds']
        ]],
        ['DHT', 'DHT', [
            ['enable-dht', 'Use DHT over IPv4', '启用 IPv4 DHT'],
            ['enable-dht6', 'Use DHT over IPv6', '启用 IPv6 DHT'],
            ['dht-listen-port', 'DHT listening ports', 'DHT 监听端口'],
            ['dht-message-timeout', 'Message timeout', '消息超时', 'seconds'],
            ['dht-file-path', 'IPv4 routing table', 'IPv4 路由表路径'],
            ['dht-file-path6', 'IPv6 routing table', 'IPv6 路由表路径']
        ]]
    ]],
    ['metalink', 'Metalink', 'Metalink', [
        ['Metalink', 'Metalink', [
            ['follow-metalink', 'Open downloaded Metalink files', '跟随下载的 Metalink 文件'],
            ['metalink-preferred-protocol', 'Preferred protocol', '首选协议'],
            ['metalink-enable-unique-protocol', 'Use one protocol per mirror', '每个镜像只使用一种协议'],
            ['metalink-base-uri', 'Base URI', '基础地址'],
            ['metalink-language', 'Language', '语言'],
            ['metalink-location', 'Preferred locations', '首选地区'],
            ['metalink-os', 'Operating system', '操作系统'],
            ['metalink-version', 'Version', '版本']
        ]]
    ]],
    ['rpc', 'RPC', 'RPC', [
        ['RPC requests', 'RPC 请求', [
            ['pause-metadata', 'Pause downloads added by metadata', '暂停由元数据添加的任务'],
            ['rpc-save-upload-metadata', 'Save uploaded metadata', '保存上传的元数据']
        ]],
        ['RPC service', 'RPC 服务', [
            ['enable-rpc', 'Enable RPC', '启用 RPC'],
            ['rpc-listen-port', 'Listening port', '监听端口'],
            ['rpc-listen-all', 'Listen on all interfaces', '监听所有网络接口'],
            ['rpc-secure', 'Use TLS', '启用 TLS'],
            ['rpc-allow-origin-all', 'Allow all origins', '允许所有来源'],
            ['rpc-max-request-size', 'Maximum request size', '最大请求大小', 'size']
        ]]
    ]],
    ['advanced', 'Advanced', '高级', [
        ['Files & storage', '文件与存储', [
            ['allow-overwrite', 'Allow overwriting files', '允许覆盖文件'],
            ['auto-file-renaming', 'Rename conflicting files', '自动重命名冲突文件'],
            ['always-resume', 'Always resume downloads', '始终断点续传'],
            ['max-resume-failure-tries', 'Resume attempt limit', '断点续传尝试次数'],
            ['file-allocation', 'File allocation', '文件分配方式'],
            ['no-file-allocation-limit', 'Skip allocation below', '跳过预分配的大小阈值', 'size'],
            ['piece-length', 'Piece size', '分段大小', 'size'],
            ['allow-piece-length-change', 'Allow piece size changes', '允许改变分段大小'],
            ['disk-cache', 'Disk cache', '磁盘缓存', 'size'],
            ['enable-mmap', 'Use memory mapping', '启用内存映射'],
            ['max-mmap-limit', 'Memory mapping limit', '内存映射上限', 'size'],
            ['remove-control-file', 'Remove control files', '移除控制文件'],
            ['realtime-chunk-checksum', 'Verify pieces during transfer', '传输时校验分段'],
            ['hash-check-only', 'Only verify hashes', '仅校验哈希']
        ]],
        ['Results & session', '下载结果与会话', [
            ['download-result', 'Result display', '下载结果显示方式'],
            ['max-download-result', 'Result history limit', '最大历史记录数'],
            ['keep-unfinished-download-result', 'Keep unfinished results', '保留未完成记录'],
            ['save-session', 'Session file', '会话文件'],
            ['save-session-interval', 'Session save interval', '会话保存间隔', 'seconds'],
            ['auto-save-interval', 'Control file save interval', '控制文件保存间隔', 'seconds'],
            ['force-save', 'Always save sessions', '始终保存会话'],
            ['save-not-found', 'Save missing files to session', '保存未找到的任务']
        ]],
        ['Network & resources', '网络与资源', [
            ['optimize-concurrent-downloads', 'Adjust concurrency automatically', '自动调整并发数'],
            ['async-dns', 'Asynchronous DNS', '异步 DNS'],
            ['disable-ipv6', 'Disable IPv6', '禁用 IPv6'],
            ['socket-recv-buffer-size', 'Receive buffer size', '接收缓冲区大小', 'size'],
            ['dscp', 'DSCP value', 'DSCP 值'],
            ['event-poll', 'Event polling', '事件轮询方式'],
            ['rlimit-nofile', 'File descriptor limit', '文件描述符上限']
        ]],
        ['Logging & console', '日志与控制台', [
            ['log', 'Log file', '日志文件'],
            ['log-level', 'Log level', '日志级别'],
            ['console-log-level', 'Console log level', '控制台日志级别'],
            ['show-console-readout', 'Show progress in console', '显示控制台进度'],
            ['truncate-console-readout', 'Shorten console output', '截断控制台输出'],
            ['summary-interval', 'Summary interval', '摘要显示间隔', 'seconds'],
            ['human-readable', 'Human-readable sizes', '使用易读的大小单位'],
            ['enable-color', 'Colored output', '彩色输出'],
            ['quiet', 'Quiet mode', '静默模式'],
            ['stderr', 'Print to standard error', '输出到标准错误']
        ]],
        ['Startup', '启动选项', [
            ['conf-path', 'Configuration file', '配置文件'],
            ['no-conf', 'Ignore configuration file', '忽略配置文件'],
            ['daemon', 'Run as daemon', '后台运行'],
            ['deferred-input', 'Read input file on demand', '按需读取输入文件'],
            ['parameterized-uri', 'Expand parameterized URLs', '展开参数化网址'],
            ['show-files', 'List files only', '仅列出文件'],
            ['stop', 'Stop after', '自动停止时间', 'seconds'],
            ['help', 'Help topic', '帮助主题']
        ]]
    ]]
];

const fixed = new Set([
    'gid', 'netrc-path', 'server-stat-timeout', 'check-certificate', 'ca-certificate', 'show-files',
    'bt-detach-seed-only', 'dht-file-path', 'dht-file-path6', 'dht-listen-port', 'dht-message-timeout',
    'enable-dht', 'enable-dht6', 'listen-port', 'peer-id-prefix', 'peer-agent', 'enable-rpc',
    'rpc-allow-origin-all', 'rpc-listen-all', 'rpc-listen-port', 'rpc-max-request-size', 'rpc-secure',
    'auto-save-interval', 'conf-path', 'console-log-level', 'daemon', 'deferred-input', 'disable-ipv6',
    'disk-cache', 'dscp', 'rlimit-nofile', 'enable-color', 'event-poll', 'human-readable', 'min-tls-version',
    'show-console-readout', 'summary-interval', 'no-conf', 'quiet', 'save-session-interval',
    'socket-recv-buffer-size', 'stop', 'truncate-console-readout', 'stderr', 'help'
]);

const choices = new Map<string, string[]>([
    ['proxy-method', ['get', 'tunnel']],
    ['stream-piece-selector', ['default', 'inorder', 'random', 'geom']],
    ['uri-selector', ['inorder', 'feedback', 'adaptive']],
    ['ftp-type', ['binary', 'ascii']],
    ['bt-min-crypto-level', ['plain', 'arc4']],
    ['follow-torrent', ['true', 'false', 'mem']],
    ['follow-metalink', ['true', 'false', 'mem']],
    ['metalink-preferred-protocol', ['http', 'https', 'ftp', 'none']],
    ['download-result', ['default', 'full', 'hide']],
    ['file-allocation', ['none', 'prealloc', 'trunc', 'falloc']],
    ['log-level', ['debug', 'info', 'notice', 'warn', 'error']]
]);

export function availableOptions(options: Record<string, unknown>): Record<string, string> {
    return Object.fromEntries(Object.entries(options).filter((pair): pair is [string, string] =>
        typeof pair[1] === 'string' && /^[a-z][a-z0-9-]*$/.test(pair[0]) &&
        (pair[0] === 'no-want-digest-header' || pair[0] === 'no-proxy' ||
            !/passw|secret|token|cookie|header|private-key|proxy$|rpc-user/.test(pair[0]))));
}

export type Translate = (en: string, cn: string) => string;
export function settingsCatalog(initial: Record<string, string>, zh: boolean,
    t: Translate = (en, cn) => zh ? cn : en) {
    const remaining = new Set(Object.keys(initial));
    const units = {
        speed: t('Bytes/s · 0 for unlimited, e.g. 2M', '字节/秒，0 不限速，可填 2M'),
        size: t('Bytes', '字节'),
        seconds: t('Seconds', '秒'),
        minutes: t('Minutes', '分钟'),
        ratio: t('Uploaded bytes divided by downloaded bytes', '上传量与下载量的比值')
    };
    return catalog.map(([id, en, cn, sections]) => {
        const groups = sections.map(([title, chinese, rows]) => ({
            id: rows[0][0],
            label: t(title, chinese),
            rows: rows.filter(([key]) => remaining.delete(key))
        })).filter(section => section.rows.length);
        if (id === 'advanced' && remaining.size) {
            const rows: Row[] = [...remaining].sort().map(key => [key, key, key]);
            groups.push({ id: 'other', label: t('Other server options', '其他服务器参数'), rows });
        }
        return {
            id, label: t(en, cn),
            groups: groups.map(({ id, label, rows }) => ({
                id, label,
                fields: rows.map(([key, en, cn, unit]) => {
                    const value = initial[key];
                    const options = choices.get(key)?.map(value => ({ value, label: value }));
                    if (options && !options.some(opt => opt.value === value)) options.unshift({ value, label: value });
                    const kind = options ? 'select' as const
                        : ['bt-tracker', 'bt-exclude-tracker', 'header'].includes(key) ? 'multiline' as const
                        : writeOnly(key) ? 'password' as const
                        : value === 'true' || value === 'false' ? 'switch' as const : 'text' as const;
                    return {
                        key, label: t(en, cn), search: [key, en, cn, t(en, cn)].join(' ').toLowerCase(),
                        hint: writeOnly(key) ? t('Write only · leave blank to keep', '仅写入，留空保留原值') : unit ? units[unit] : undefined,
                        kind, options, readonly: fixed.has(key)
                    };
                })
            }))
        };
    }).filter(category => category.groups.length);
}

export function settingsView(categories: ReturnType<typeof settingsCatalog>, active: string, query: string,
    initial: Record<string, string>, values: Record<string, string>) {
    const term = query.trim().toLowerCase();
    return categories.filter(category => term || category.id === active).flatMap(category =>
        category.groups.map(group => ({
            id: group.id,
            label: term && category.label !== group.label ? category.label + ' · ' + group.label : group.label,
            fields: group.fields.filter(field => field.search.includes(term))
                .map(field => ({ ...field, value: values[field.key], changed: initial[field.key] !== values[field.key] }))
        })).filter(group => group.fields.length));
}

export function changedOptions(initial: Record<string, string>, values: Record<string, string>) {
    return Object.fromEntries(Object.keys(initial).filter(key => !fixed.has(key) && initial[key] !== values[key])
        .map(key => [key, values[key]]));
}

export function globalOptions(raw: Record<string, unknown>) {
    const values = availableOptions(raw);
    const optional = {
        'bt-max-peers': ['bt-tracker', 'bt-exclude-tracker', 'seed-time', 'bt-prioritize-piece'],
        'user-agent': ['referer', 'http-user', 'http-passwd', 'header', 'save-cookies'],
        'ftp-pasv': ['ftp-user', 'ftp-passwd'],
        'save-session-interval': ['save-session'],
        'server-stat-timeout': ['server-stat-of'],
        'proxy-method': ['no-proxy', ...['all','http','https','ftp'].flatMap(protocol => proxyFields(protocol).map(([key]) => key))],
        'log-level': ['log'],
        'metalink-preferred-protocol': ['metalink-base-uri', 'metalink-language', 'metalink-location', 'metalink-os', 'metalink-version']
    };
    for (const [feature, keys] of Object.entries(optional)) {
        if (feature in values) for (const key of keys) values[key] ??= '';
    }
    return values;
}

const metadata = new Map(catalog.flatMap(([, , , sections]) => sections.flatMap(([, , rows]) =>
    rows.map(row => [row[0], row] as const))));

export function taskField(key: string, t: Translate) {
    const row = metadata.get(key);
    return { label: row && t(row[1], row[2]), choices: choices.get(key) };
}

export function optionError(key: string, value: string, t: Translate) {
    const unit = metadata.get(key)?.[3];
    const range = (min: number, max: number) => {
        if (!/^\d+$/.test(value) || +value < min || +value > max) return t('Whole number', '整数') + ' · ' + min + ' – ' + max;
    };
    if (key === 'max-connection-per-server') return range(1, 16);
    if (key === 'max-concurrent-downloads' || key === 'split') return range(1, 2147483647);
    if (key === 'seed-time' && !value) return;
    if (['connect-timeout', 'timeout', 'bt-tracker-connect-timeout', 'bt-tracker-timeout'].includes(key)) return range(1, 600);
    if (unit === 'minutes' || unit === 'seconds' ||
        ['bt-max-peers', 'bt-max-open-files', 'max-tries', 'max-file-not-found', 'max-download-result', 'max-resume-failure-tries'].includes(key)) {
        return range(0, 2147483647);
    }
    if (unit === 'ratio' && !/^\d+(\.\d+)?$/.test(value)) return t('Enter a non-negative number.', '请输入非负数。');
    if (unit === 'speed' || unit === 'size') {
        if (!/^\d+[KM]?$/i.test(value)) return t('Use bytes, K or M.', '请输入字节数，或使用 K、M 单位。');
        const size = byteValue(value);
        if (key === 'min-split-size' && (size < 1048576 || size > 1073741824)) return '1M – 1024M';
    }
    if (key === 'checksum' && value && !/^[a-z0-9-]+=[a-f0-9]+$/i.test(value)) return t('Use algorithm=hex.', '请输入算法名=十六进制值。');
    if (key === 'header' && value.split(/\r?\n/).some(line => line.trim() && !/^[a-z0-9!#$%&'*+.^_|~-]+:/i.test(line))) {
        return t('Invalid request header', '请求头格式错误');
    }
    if (key === 'dir' && !value.trim()) return t('Required', '必填');
}

function byteValue(value: string) {
    return parseInt(value, 10) * (/K$/i.test(value) ? 1024 : /M$/i.test(value) ? 1048576 : 1);
}

export function displayOption(key: string, value: string) {
    if (['bt-tracker', 'bt-exclude-tracker'].includes(key)) return value.split(',').join('\n');
    const unit = metadata.get(key)?.[3];
    if ((unit === 'size' || unit === 'speed') && /^\d+[KM]?$/i.test(value)) {
        const bytes = byteValue(value);
        if (bytes === 0) return '0';
        if (bytes % 1024 === 0) return bytes % 1048576 === 0 ? bytes / 1048576 + 'M' : bytes / 1024 + 'K';
    }
    return value;
}

export function rpcOptions(values: Record<string, string>) {
    return Object.fromEntries(Object.entries(values).map(([key, value]) => [key,
        ['bt-tracker', 'bt-exclude-tracker'].includes(key)
            ? value.split(/[\r\n,]+/).map(item => item.trim()).filter(Boolean).join(',') : value]));
}

export function differentOptions(changes: Record<string, string>, live: Record<string, unknown>) {
    return Object.keys(changes).filter(key => {
        const raw = live[key];
        const value = changes[key];
        if (raw == null) return value !== '';
        if (typeof raw !== 'string') return true;
        if (key === 'header') return raw.trim() !== value.trim();
        if (writeOnly(key) && key.endsWith('-proxy')) return raw.replace(/\/$/, '') !== value.replace(/\/$/, '');
        return displayOption(key, raw) !== displayOption(key, value);
    });
}
