import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { takeDraft, takeConfirmation } from '../js/services/ConfirmationService.js';
import { validateSettings } from '../js/services/ConfigService.js';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import Aria2 from '../js/aria2.js';
import { UIManager, popupPage } from '../js/background/UIManager.js';
import { indexPage } from '../js/browser/sidebar.js';
import { DefaultConfigs } from '../js/config.js';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const require = createRequire(import.meta.url);
const { build } = require('../frontend/node_modules/esbuild');

async function importTs(path) {
    const { outputFiles } = await build({
        entryPoints: [fileURLToPath(new URL(path, root))], bundle: true, format: 'esm', write: false
    });
    return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
}

test('preview and manager share one local entry point without AngularJS or an iframe', async () => {
    const manifest = JSON.parse(await read('manifest.json'));
    const html = await read(indexPage);
    assert.equal(manifest.action.default_popup, popupPage);
    assert.equal(manifest.side_panel.default_path, indexPage);
    assert.equal(popupPage, indexPage + '?preview=1');
    assert.match(html, /type="module".*src="\.\/manager.js"/);
    assert.doesNotMatch(html, /<iframe|https?:|ng-app/i);
    assert.doesNotMatch(manifest.content_security_policy.extension_pages, /unsafe-eval|aria2e\.com/);
    assert.deepEqual(await readdir(new URL('ui/', root)), ['manager']);
    assert.doesNotMatch(await read('ui/manager/manager.js'), /angular\.bootstrap|angular\.module|rec\.aria2e\.com/);
    const license = await read('ui/manager/THIRD-PARTY.txt');
    assert.match(license, /@lucide\/svelte/);
    assert.match(license, /## svelte/);
});

test('a default window opens with a preview and direct tab, window or sidebar choices stay available', async () => {
    const actions = [];
    globalThis.chrome = {
        runtime: { getURL: path => 'chrome-extension://test/' + path },
        action: { setPopup: ({ popup }) => actions.push(popup) },
        sidePanel: { setPanelBehavior: ({ openPanelOnActionClick }) => actions.push(openPanelOnActionClick) }
    };
    const config = structuredClone(DefaultConfigs);
    const ui = new UIManager(config, {});
    const preview = chrome.runtime.getURL(popupPage);
    await ui.syncAction();
    config.previewOnClick = false;
    await ui.syncAction();
    for (const style of ['tab', 'sidePanel', 'popup']) {
        config.webUIOpenStyle = style;
        await ui.syncAction();
    }
    assert.deepEqual(actions, [preview, false, '', false, '', false, '', true, preview, false]);
});

test('expansion limits navigation to internal manager routes with a server digest', async () => {
    const ui = new UIManager({}, {});
    const rpc = 'e'.repeat(64);
    globalThis.chrome = { runtime: { getURL: path => 'moz-extension://test/' + path } };
    ui.openInWindow = (url, incognito) => ({ url, incognito });
    const result = await ui.expand({ rpc, route: 'waiting' }, true);
    assert.deepEqual(result, { url: chrome.runtime.getURL(indexPage) + '?rpc=' + rpc + '#!/waiting', incognito: true });
    for (const route of ['https://a.test', 'javascript:alert(1)', 'data:,x', 'task/detail/invalid', 'new?confirm=other']) {
        await assert.rejects(ui.expand({ rpc, route }), /Invalid manager/);
    }
    await assert.rejects(ui.expand({ rpc: 'http://example.org', route: 'new' }), /Invalid manager/);
});

test('manual expansion transfers a draft once to the selected endpoint without exposing form fields', async () => {
    const ui = new UIManager({}, {});
    const rpc = 'c'.repeat(64);
    const entries = {};
    globalThis.chrome = {
        runtime: { getURL: path => 'moz-extension://test/' + path },
        storage: { session: {
            async get(key) { return key === null ? entries : { [key]: entries[key] }; },
            async set(values) { Object.assign(entries, values); },
            async remove(keys) { for (const key of [keys].flat()) delete entries[key]; }
        } }
    };
    ui.openInWindow = url => new URL(url);
    const draft = { links: 'https://example.org/a', headers: 'X-Test: private', advanced: true };
    const expand = () => ui.expand({ route: 'new', rpc, draft }, false);
    const url = await expand();
    assert.equal(url.hash, '#!/new');
    assert.equal(url.searchParams.get('rpc'), rpc);
    assert.doesNotMatch(url.href, /example|private/);
    const key = url.searchParams.get('draft');
    await assert.rejects(takeConfirmation(key), /Missing/);
    assert.deepEqual(await takeDraft(key, rpc), draft);
    await assert.rejects(takeDraft(key, rpc), /Missing/);
    await assert.rejects(takeDraft((await expand()).searchParams.get('draft'), 'b'.repeat(64)), /mismatch/);
    const expired = (await expand()).searchParams.get('draft');
    Object.values(entries)[0].expires = 0;
    await assert.rejects(takeDraft(expired, rpc), /Expired/);
    await assert.rejects(ui.expand({ route: 'all', rpc, draft }, false), /Invalid draft/);
    ui.openInWindow = async () => { throw new Error('Could not create window'); };
    await assert.rejects(expand(), /Could not create/);
    assert.deepEqual(entries, {});
});

test('manager methods use the shared transport and reject invalid and failed responses', async t => {
    const client = new Aria2({ rpcUrl: 'http://localhost:6800/jsonrpc', secretKey: 'test', headers: { 'X-Client': 'manager' } });
    let result = { result: 'OK' };
    t.mock.method(globalThis, 'fetch', async (url, { body, headers }) => {
        assert.equal(url, 'http://localhost:6800/jsonrpc');
        assert.equal(headers['X-Client'], 'manager');
        assert.equal(JSON.parse(body).method, 'aria2.pause');
        assert.deepEqual(JSON.parse(body).params, ['token:test', '12']);
        return { json: () => result };
    });
    assert.equal(await client.request('aria2.pause', '12'), 'OK');
    result = { error: { message: 'Rejected' } };
    await assert.rejects(client.request('aria2.pause', '12'), /Rejected/);
    result = {};
    await assert.rejects(client.request('aria2.pause', '12'), /Invalid RPC response/);
    await assert.rejects(client.request('system.listMethods'), /Invalid RPC method/);
});

test('the standalone component gallery stays out of the extension bundle', async () => {
    const entry = await read('frontend/components.html');
    const gallery = await read('frontend/src/Gallery.svelte');
    assert.match(entry, /src="\.\/src\/gallery\.ts"/);
    assert.match(gallery, /Night train — field recording/);
    assert.doesNotMatch(await read('ui/manager/manager.js'), /Night train — field recording|组件预览/);
    assert.doesNotMatch(await read(indexPage), /components\.html|gallery\.ts/);
});

test('classifyFile retains up to five-character extensions and classifies file kinds', async () => {
    const { classifyFile } = await importTs('frontend/src/ui/file-kind.ts');
    assert.deepEqual(classifyFile('release.torrent'), { kind: 'torrent', ext: 'TORRE' });
    assert.deepEqual(classifyFile('pack.metalink'), { kind: 'torrent', ext: 'METAL' });
    assert.deepEqual(classifyFile('data.jsonl'), { kind: 'generic', ext: 'JSONL' });
    assert.deepEqual(classifyFile('Firefox.tar.xz'), { kind: 'archive', ext: 'XZ' });
    assert.deepEqual(classifyFile('archive.tar.zst'), { kind: 'archive', ext: 'ZST' });
    assert.deepEqual(classifyFile('magnet:?xt=urn:btih:0123456789'), { kind: 'torrent', ext: 'BT' });
    assert.deepEqual(classifyFile('recording.flac'), { kind: 'audio', ext: 'FLAC' });
    assert.deepEqual(classifyFile('clip.webm'), { kind: 'video', ext: 'WEBM' });
    assert.deepEqual(classifyFile('shot.avif'), { kind: 'image', ext: 'AVIF' });
    assert.deepEqual(classifyFile('guide.pdf'), { kind: 'document', ext: 'PDF' });
    assert.deepEqual(classifyFile('config.json'), { kind: 'code', ext: 'JSON' });
    assert.deepEqual(classifyFile('Makefile'), { kind: 'generic', ext: 'FILE' });
    assert.deepEqual(classifyFile('.bashrc'), { kind: 'generic', ext: 'FILE' });
    assert.deepEqual(classifyFile('trailing.'), { kind: 'generic', ext: 'FILE' });
});

test('taskState maps all seven display states and treats unknown totals as indeterminate', async () => {
    const { taskState } = await importTs('frontend/src/task-state.ts');
    const base = { totalLength: '1000', completedLength: '250' };
    assert.deepEqual(taskState({ ...base, status: 'active' }), { status: 'active', progress: 25, progressTone: 'active' });
    assert.deepEqual(taskState({ status: 'active', totalLength: '0', completedLength: '0' }), { status: 'active', progress: null, progressTone: 'active' });
    assert.deepEqual(taskState({ status: 'active', totalLength: '1000', completedLength: '1000', bittorrent: { info: { name: 'a' } } }),
        { status: 'seeding', progress: 100, progressTone: 'complete' });
    assert.deepEqual(taskState({ status: 'active', totalLength: '0', completedLength: '0', bittorrent: {} }),
        { status: 'active', progress: null, progressTone: 'active' });
    assert.deepEqual(taskState({ status: 'complete', totalLength: '0', completedLength: '0' }), { status: 'complete', progress: 100, progressTone: 'complete' });
    assert.deepEqual(taskState({ ...base, status: 'paused' }), { status: 'paused', progress: 25, progressTone: 'paused' });
    assert.deepEqual(taskState({ status: 'paused', totalLength: '0', completedLength: '0' }), { status: 'paused', progress: null, progressTone: 'paused' });
    assert.deepEqual(taskState({ ...base, status: 'waiting' }), { status: 'waiting', progress: 25, progressTone: 'waiting' });
    assert.deepEqual(taskState({ status: 'waiting', totalLength: '0', completedLength: '0' }), { status: 'waiting', progress: null, progressTone: 'waiting' });
    assert.deepEqual(taskState({ ...base, status: 'removed' }), { status: 'removed', progress: 25, progressTone: 'waiting' });
    assert.deepEqual(taskState({ ...base, status: 'error' }), { status: 'error', progress: 25, progressTone: 'error' });
    assert.deepEqual(taskState({ status: 'error', totalLength: '0', completedLength: '0' }), { status: 'error', progress: null, progressTone: 'error' });
    assert.deepEqual(taskState({ status: 'active', totalLength: '100', completedLength: '150' }), { status: 'active', progress: 100, progressTone: 'active' });
});

test('server settings group available keys once, exclude credentials and search across categories', async () => {
    const { availableOptions, settingsCatalog, settingsView } = await importTs('frontend/src/server-options.ts');
    const initial = availableOptions({
        dir: '/tmp', 'min-split-size': '4096', split: '5', 'http-accept-gzip': 'true',
        'ftp-type': 'binary', 'follow-torrent': 'true', 'seed-ratio': '1', 'follow-metalink': 'mem',
        'rpc-listen-port': '6800', 'auto-file-renaming': 'true', 'custom-feature': 'new',
        'rpc-secret': 'secret', 'http-passwd': 'private', header: 'private', 'all-proxy': 'private',
        'rpc-user': 'private', 'load-cookies': 'private', 'private-key': 'private', invalid: []
    });
    assert.equal(Object.keys(initial).length, 11);
    const catalog = settingsCatalog(initial, true);
    assert.deepEqual(catalog.map(c => c.id), ['basic', 'connection', 'http', 'ftp', 'bt', 'metalink', 'rpc', 'advanced']);
    const fields = (id, term = '') => settingsView(catalog, id, term, initial, initial).flatMap(group => group.fields);
    assert.deepEqual(catalog.flatMap(({ id }) => fields(id).map(f => f.key)).sort(), Object.keys(initial).sort());
    assert.deepEqual(fields('basic').map(f => f.key), ['dir']);
    assert.equal(fields('basic', ' 分享率 ')[0].key, 'seed-ratio');
    assert.equal(fields('basic', 'Seed Ratio')[0].key, 'seed-ratio');
    assert.equal(fields('basic', 'FOLLOW-TORRENT')[0].options.at(-1).value, 'mem');
    assert.equal(fields('basic', 'custom-feature')[0].kind, 'text');
    assert.equal(fields('basic', 'auto-file-renaming')[0].kind, 'switch');
    assert.equal(fields('basic', 'rpc-listen-port')[0].readonly, true);
    assert.deepEqual(fields('basic', 'NO-MATCH'), []);
});

test('changing categories or filtering does not lose edits or submit read-only fields', async () => {
    const { settingsCatalog, settingsView, changedOptions } = await importTs('frontend/src/server-options.ts');
    const initial = { dir: '/tmp', split: '4', 'rpc-listen-port': '6800', 'seed-ratio': '1' };
    const values = { ...initial, split: '8', dir: '/media', 'rpc-listen-port': '1', extra: 'unexpected' };
    const catalog = settingsCatalog(initial, false);
    const search = settingsView(catalog, 'basic', 'split', initial, values);
    assert.equal(search[0].fields[0].changed, true);
    assert.equal(search[0].fields[0].value, '8');
    assert.deepEqual(changedOptions(initial, values), { dir: '/media', split: '8' });
    values.dir = '/tmp';
    assert.deepEqual(changedOptions(initial, values), { split: '8' });
});

const failedTask = {
    gid: '1122334455667788', status: 'error', dir: '/tmp',
    files: [{ path: '/tmp/example.zip', uris: [{ uri: 'https://example.org/a.zip' }] }]
};

test('retry retains transfer options and limits headers to the original origin', async () => {
    const { retryOptions, eligible } = await importTs('frontend/src/transfers.ts');
    const saved = {
        split: '3', 'max-download-limit': '12K', header: 'X-Feature: abc\nX-Test: def\n',
        referer: 'https://example.org/', 'allow-overwrite': 'true', 'http-passwd': 'private', gid: failedTask.gid
    };
    assert.deepEqual(retryOptions(failedTask, saved), {
        urls: ['https://example.org/a.zip'],
        options: { dir: '/tmp', out: 'example.zip', split: '3', 'max-download-limit': '12K',
            header: ['X-Feature: abc', 'X-Test: def'], referer: 'https://example.org/' }
    });
    const other = structuredClone(failedTask);
    other.files[0].uris.push({ uri: 'https://mirror.example.org/file' });
    assert.throws(() => retryOptions(other, saved), /origins/);
    assert.equal(eligible({ ...failedTask, bittorrent: {} }, 'retry'), false);
    assert.equal(eligible({ ...failedTask, files: [] }, 'retry'), false);
});

test('cleanup only follows successful retry and cleanup failures do not repeat the download', async () => {
    const { perform } = await importTs('frontend/src/transfers.ts');
    const calls = [];
    let gid;
    const rpc = { async call(name) {
        calls.push(name);
        if (name === 'getOption') return {};
        if (name === 'removeDownloadResult') throw new Error('unavailable');
        return gid;
    } };
    await assert.rejects(perform(rpc, failedTask, 'retry', true), /GID/);
    gid = failedTask.gid;
    await assert.rejects(perform(rpc, failedTask, 'retry', true), /GID/);
    gid = '0011223344556677';
    assert.deepEqual(await perform(rpc, failedTask, 'retry', false), { gid, cleanupFailed: false });
    assert.equal(calls.includes('removeDownloadResult'), false);
    assert.deepEqual(await perform(rpc, failedTask, 'retry', true), { gid, cleanupFailed: true });
    assert.deepEqual(calls.slice(-3), ['getOption', 'addUri', 'removeDownloadResult']);
});

test('paused retry sends the flag with addUri for both single and batch operations', async () => {
    const { runBatch } = await importTs('frontend/src/transfers.ts');
    const calls = [];
    const rpc = { async call(method, ...args) {
        if (method === 'getOption') return {};
        assert.equal(method, 'addUri');
        calls.push(args[1].pause);
        return '0011223344556677';
    } };
    await runBatch(rpc, [failedTask], 'retry', false);
    await runBatch(rpc, [failedTask, { ...failedTask, gid: '0000000000000003' }], 'retry', false, true);
    assert.deepEqual(calls, [undefined, 'true', 'true']);
});

test('WebSocket RPC refuses to omit required HTTP headers', async () => {
    const rpc = new Aria2({ rpcUrl: 'ws://localhost:6800/jsonrpc', headers: { 'X-Test': 'example' } });
    await assert.rejects(rpc.request('aria2.getVersion'), /custom headers/);
});

test('batch removal continues after failures and distinguishes tasks from download results', async () => {
    const { runBatch } = await importTs('frontend/src/transfers.ts');
    const calls = [];
    const rpc = { batch, async call(name, gid) {
        calls.push(name);
        if (gid === '2') throw new Error('unavailable');
    } };
    const tasks = ['active', 'paused', 'removed', 'error', 'complete'].map((status, i) => ({ status, gid: String(i + 1) }));
    const result = await runBatch(rpc, tasks, 'remove', false);
    assert.deepEqual(result.failed, ['2']);
    assert.deepEqual(calls, ['remove', 'remove', 'removeDownloadResult', 'removeDownloadResult', 'removeDownloadResult']);
});

async function batch(commands) {
    return Promise.all(commands.map(async ([method, ...args]) => {
        try {
            return { result: await this.call(method, ...args) };
        } catch (error) {
            return { error };
        }
    }));
}

function taskSource(active, waiting, stopped) {
    const list = (n, status) => Array.from({ length: n }, (_, i) => ({
        gid: status + i, status, files: [{ path: status + i }], downloadSpeed: '2'
    }));
    const data = {
        tellActive: list(active, 'active'), tellWaiting: list(waiting, 'waiting'), tellStopped: list(stopped, 'complete')
    };
    const calls = [];
    return {
        data, calls, batch, stat: { numActive: String(active), numWaiting: String(waiting), numStopped: String(stopped) },
        async call(method, ...args) {
            if (method === 'getGlobalStat') return this.stat;
            const fields = args.pop();
            if (method === 'tellStatus') {
                const row = data.tellActive.find(item => item.gid === args[0]);
                if (!row) throw new Error('Task unavailable');
                calls.push({ method, gid: args[0], fields });
                return Object.fromEntries(Object.entries(row).filter(([key]) => fields.includes(key)));
            }
            const [offset = 0, count = data[method].length] = args;
            calls.push({ method, offset, count, fields });
            if (method === 'tellStopped') assert.ok(offset < 0);
            const start = offset < 0 ? -offset - 1 : offset;
            return data[method].slice(start, start + count)
                .map(row => Object.fromEntries(Object.entries(row).filter(([key]) => fields.includes(key))));
        }
    };
}

test('virtual offsets round-trip across the history boundary and after a density change', async () => {
    const { VirtualLayout } = await importTs('frontend/src/virtual-list.ts');
    const layout = new VirtualLayout({ active: 90, done: 76 });
    const check = (active, done) => {
        assert.equal(layout.totalHeight(6000, 4500), 4500 * active + 1500 * done);
        for (const index of [0, 4499, 4500, 5999]) {
            const top = layout.offsetOf(index, 6000, 4500);
            const height = index < 4500 ? active : done;
            assert.equal(layout.findIndex(top, 6000, 4500), index);
            assert.equal(layout.findIndex(top + height - 1, 6000, 4500), index);
        }
        assert.equal(layout.findIndex(1e6, 5, 0), 4);
        assert.equal(layout.offsetOf(1000, 0, 0), 0);
    };
    check(90, 76);
    layout.measure('a', 1, 91.5);
    layout.measure('b', 0, 72.25);
    check(91.5, 72.25);
    layout.reset({ active: 76, done: 64 });
    check(76, 64);
});

test('active tasks acquire file metadata when their size becomes known', async () => {
    const { readTasks } = await importTs('frontend/src/task-list.ts');
    const source = taskSource(1, 0, 0);
    const row = source.data.tellActive[0];
    const request = { page: 'downloading', start: 0, end: 100 };
    row.totalLength = '0';
    const initial = await readTasks(source, source.stat, request, new Map(), () => true);
    row.totalLength = '1024';
    row.files = [{ path: 'resolved.iso' }];
    const updated = await readTasks(source, source.stat, request, initial.cache, () => true);
    assert.equal(updated.tasks[0].files[0].path, 'resolved.iso');
});

test('task windows address deep offsets directly and span active, queue and newest-first history', async () => {
    const { readTasks } = await importTs('frontend/src/task-list.ts');
    const source = taskSource(3, 5000, 1000);
    const read = (page, start, end, preview = false) => readTasks(source, source.stat,
        { page, start, end, preview, complete: false }, new Map(), () => true);
    const result = await read('waiting', 4500, 4600);
    assert.equal(result.tasks[0].gid, 'waiting4500');
    assert.equal(result.total, 5000);
    assert.deepEqual(source.calls.map(c => [c.method, c.offset, c.count]), [['tellWaiting', 4500, 100]]);
    const boundary = await read('all', 5000, 5100);
    assert.equal(boundary.start, 5000);
    assert.deepEqual(boundary.tasks.slice(2, 4).map(t => t.gid), ['waiting4999', 'complete0']);
    const last = await read('stopped', 900, 1000);
    assert.equal(source.calls.at(-1).offset, -901);
    assert.equal(last.tasks.at(-1).gid, 'complete999');
    const preview = await read('all', 0, 100, true);
    assert.equal(preview.tasks.length, 27);
    const small = taskSource(3, 2, 1);
    const shrunk = await readTasks(small, small.stat, { page: 'all', start: 4500, end: 4600 }, new Map(), () => true);
    assert.equal(shrunk.start, 0);
    assert.deepEqual(shrunk.tasks.map(t => t.gid), ['active0', 'active1', 'active2', 'waiting0', 'waiting1', 'complete0']);
});

test('full list queries reach the tail, coalesce refresh checks and replace changed blocks even with unchanged counts', async () => {
    const { readTasks } = await importTs('frontend/src/task-list.ts');
    const source = taskSource(1, 5000, 103);
    const request = { page: 'all', start: 0, end: 100, complete: true };
    const read = (cache, reuse = false) => readTasks(source, source.stat, request, cache, () => true, reuse);
    const result = await read(new Map());
    assert.equal(result.consistent, true);
    assert.equal(result.tasks.length, 5104);
    assert.equal(result.tasks[5000].files[0].path, 'waiting4999');
    assert.equal(result.tasks.at(-1).files[0].path, 'complete102');
    source.calls.length = 0;
    await read(result.cache, true);
    assert.equal(source.calls.length, 0);
    source.data.tellActive[0].downloadSpeed = '73';
    source.data.tellWaiting[4999].status = 'paused';
    source.data.tellStopped[0] = { gid: 'fresh', status: 'complete', files: [{ path: 'fresh' }] };
    const refreshed = await read(result.cache);
    assert.equal(refreshed.tasks[0].downloadSpeed, '73');
    assert.equal(refreshed.tasks[0].files[0].path, 'active0');
    assert.equal(refreshed.tasks[5000].status, 'paused');
    assert.equal(refreshed.tasks[5001].files[0].path, 'fresh');
    assert.equal(refreshed.tasks[1], result.tasks[1]);
    assert.equal(source.calls.length, 5);
    assert.deepEqual(source.calls.filter(c => c.fields.includes('files')).map(c => c.offset), [4900, -1]);
});

test('duplicate IDs, cancelled scans and RPC failures never publish a complete search', async () => {
    const { readTasks } = await importTs('frontend/src/task-list.ts');
    const source = taskSource(0, 2001, 0);
    const request = { page: 'waiting', start: 0, end: 100, complete: true };
    source.data.tellWaiting[100] = source.data.tellWaiting[99];
    const partial = await readTasks(source, source.stat, request, new Map(), () => true);
    assert.equal(partial.consistent, false);
    assert.equal(partial.tasks.length, 2000);
    source.calls.length = 0;
    const cancelled = await readTasks(source, source.stat, request, new Map(), () => source.calls.length < 4);
    assert.equal(cancelled, undefined);
    assert.equal(source.calls.length, 4);
    source.call = async () => { throw new Error('RPC failed'); };
    await assert.rejects(readTasks(source, source.stat, request, new Map(), () => true), /RPC failed/);
});

test('writes are chunked and errors stay in selection order without replaying a lost batch', async () => {
    const { runBatch } = await importTs('frontend/src/transfers.ts');
    const tasks = Array.from({ length: 75 }, (_, i) => ({ gid: String(i), status: 'active' }));
    const sent = [];
    const result = await runBatch({ async batch(calls) {
        sent.push(calls);
        if (sent.length === 2) throw new Error('Disconnected');
        return calls.map(([, gid]) => gid === '3' ? { error: new Error('Failed 3') } : { result: gid });
    } }, tasks, 'pause', false);
    assert.deepEqual(sent.map(calls => calls.length), [32, 32]);
    assert.deepEqual(sent.flat(), tasks.slice(0, 64).map(task => ['pause', task.gid]));
    assert.deepEqual(result.failed, ['3', ...tasks.slice(32).map(task => task.gid)]);
    assert.equal(result.firstError.message, 'Failed 3');
});

test('a full scan combines missing ranges and reuses metadata by GID after a queue shift', async () => {
    const { readTasks } = await importTs('frontend/src/task-list.ts');
    const source = taskSource(0, 5000, 0);
    const request = { page: 'waiting', start: 0, end: 100 };
    const head = await readTasks(source, undefined, request, new Map(), () => true);
    request.complete = true;
    source.calls.length = 0;
    const full = await readTasks(source, head.stat, request, head.cache, () => true, true);
    assert.equal(source.calls.length, 10);
    assert.equal(source.calls[0].offset, 100);
    assert.equal(source.calls.at(-1).count, 400);
    const rows = source.data.tellWaiting;
    rows.shift();
    rows.push({ gid: 'new', status: 'waiting', files: [] });
    source.calls.length = 0;
    const shifted = await readTasks(source, full.stat, request, full.cache, () => true);
    assert.equal(shifted.tasks[0], full.tasks[1]);
    assert.equal(shifted.tasks.at(-1).gid, 'new');
    assert.deepEqual(source.calls.filter(call => call.fields.includes('files')).map(call => call.offset), [4900]);
});

test('large active lists poll only visible counters and preserve global sorting data', async () => {
    const { readTasks } = await importTs('frontend/src/task-list.ts');
    const source = taskSource(1000, 0, 0);
    const req = { page: 'downloading', start: 400, end: 500, first: 420, last: 428 };
    const read = cache => readTasks(source, source.stat, req, cache, () => true);
    const cold = await read(new Map());
    source.calls.length = 0;
    source.data.tellActive[420].downloadSpeed = '55';
    const hot = await read(cold.cache);
    assert.deepEqual(source.calls[0].fields, ['gid']);
    assert.equal(source.calls.filter(c => c.method === 'tellStatus').length, 20);
    assert.equal(hot.tasks[20].downloadSpeed, '55');
    req.complete = true;
    source.calls.length = 0;
    const sorted = await read(hot.cache);
    assert.equal(sorted.tasks.length, 1000);
    assert.equal(source.calls.length, 1);
    assert.ok(source.calls[0].fields.includes('downloadSpeed'));
});

test('active task turnover pairs counters by GID and fetches only new or newly visible tasks', async () => {
    const { readTasks } = await importTs('frontend/src/task-list.ts');
    const source = taskSource(1000, 0, 0);
    const req = { page: 'all', first: 0, last: 5, start: 0, end: 100 };
    const read = cache => readTasks(source, source.stat, req, cache, () => true);
    const cold = await read(new Map());
    source.calls.length = 0;
    source.data.tellActive.shift();
    source.data.tellActive[0].downloadSpeed = '45';
    source.data.tellActive.push({ gid: 'new', status: 'active', files: [{ path: 'new.iso' }] });
    const hot = await read(cold.cache);
    assert.equal(hot.tasks[0].gid, 'active1');
    assert.equal(hot.tasks[0].downloadSpeed, '45');
    assert.equal(hot.cache.get('downloading:0').rows.at(-1).files[0].path, 'new.iso');
    assert.deepEqual(source.calls.filter(c => c.fields.includes('files')).map(c => c.gid), ['active11', 'new']);
});

test('list sorting keeps unknown estimates last and preserves server order', async () => {
    const { sortTasks } = await importTs('frontend/src/transfers.ts');
    const tasks = [
        { gid: 'file10', downloadSpeed: '0', totalLength: '0', completedLength: '0' },
        { gid: 'file2', downloadSpeed: '5', totalLength: '120', completedLength: '70' },
        { gid: 'file3', downloadSpeed: '1', totalLength: '20', completedLength: '4' }
    ];
    const order = (sort, desc) => sortTasks(tasks, sort, desc, t => t.gid).map(t => t.gid);
    assert.deepEqual(order('name', false), ['file2', 'file3', 'file10']);
    assert.deepEqual(order('remaining', true), ['file3', 'file2', 'file10']);
    assert.deepEqual(order('size', false), ['file3', 'file2', 'file10']);
    assert.deepEqual(order('default', false), ['file10', 'file2', 'file3']);
});

const english = en => en;

test('optional settings support first use, byte units, tracker lists and guarded changes', async () => {
    const { globalOptions, displayOption, rpcOptions, optionError, changedOptions } = await importTs('frontend/src/server-options.ts');
    const base = globalOptions({ 'bt-max-peers': '55', 'no-want-digest-header': 'false', header: 'hidden' });
    assert.equal(base['bt-tracker'], '');
    assert.equal(base['seed-time'], '');
    assert.equal(base['no-want-digest-header'], 'false');
    assert.equal(base.header, undefined);
    assert.equal(globalOptions({ dir: '/tmp' })['bt-tracker'], undefined);
    assert.deepEqual(changedOptions(base, { ...base }), {});
    assert.equal(displayOption('min-split-size', '4194304'), '4M');
    assert.equal(displayOption('max-download-limit', '2048'), '2K');
    assert.equal(displayOption('max-overall-download-limit', '1024K'), '1M');
    assert.equal(displayOption('max-overall-upload-limit', '0M'), '0');
    assert.equal(displayOption('max-download-limit', '1248'), '1248');
    assert.equal(rpcOptions({ 'bt-tracker': 'a,\nb\n\nc' })['bt-tracker'], 'a,b,c');
    for (const [key, value] of [['min-split-size', '512K'], ['max-connection-per-server', '17'], ['split', '1.5'],
        ['max-overall-download-limit', '-5'], ['seed-ratio', 'x'], ['connect-timeout', '0']]) {
        assert.ok(optionError(key, value, english));
    }
    assert.equal(optionError('max-download-limit', '0', english), undefined);
    assert.equal(optionError('min-split-size', '8M', english), undefined);
});

test('task overrides only include changed options applicable to protocol and status', async () => {
    const { taskGroups } = await importTs('frontend/src/task-options.ts');
    const initial = { 'http-passwd': 'private', 'max-download-limit': '2048', split: '3' };
    const edits = { 'max-download-limit': '2K', split: '4', 'seed-time': '30', 'http-passwd': 'new', 'bt-max-peers': '80' };
    const view = (status, bt, credentials) => taskGroups({ status, bt, http: !bt, credentials }, initial, edits, english);
    assert.deepEqual(view('active', false, true).changes, {});
    assert.deepEqual(view('paused', false, true).changes, { split: '4', 'http-passwd': 'new' });
    assert.deepEqual(view('waiting', false, false).changes, { split: '4' });
    assert.deepEqual(view('active', true, false).changes, { 'bt-max-peers': '80' });
    assert.deepEqual(view('paused', true, false).changes, { 'bt-max-peers': '80', 'seed-time': '30' });
    assert.ok(!JSON.stringify(view('paused', false, true)).includes('private'));
});

test('folder selection and progress include collapsed files and separate identical basenames', async () => {
    const { fileTree } = await importTs('frontend/src/bittorrent.ts');
    const files = ['A\\song.flac', 'A\\bonus\\a.pdf', 'B\\song.flac'].map((file, i) => ({
        index: String(i + 1), path: 'D:\\media\\' + file, length: '100', completedLength: i ? '0' : '100'
    }));
    const { groups, rows } = fileTree(files, 'D:\\media', 'tree', new Set(['1']), ['/A'], String);
    assert.deepEqual(groups.get('/A'), ['1', '2']);
    assert.deepEqual(rows.map(r => r.name), ['A', 'B', 'song.flac']);
    assert.equal(rows[0].partial, true);
    assert.equal(rows[0].progress, 50);
    assert.equal(rows[2].checked, false);
});

test('piece progress ignores padding, bounds the map and handles encoded peer IDs', async () => {
    const { pieces, peerRows } = await importTs('frontend/src/bittorrent.ts');
    assert.deepEqual(pieces('8f', '5'), { total: 5, completed: 2, pieces: [1, 0, 0, 0, 1] });
    assert.equal(pieces('f'.repeat(4096), '16384').pieces.length, 1024);
    assert.deepEqual(pieces('gg', '8').pieces, []);
    const [peer] = peerRows([{ ip: '::1', port: '6881', peerId: '%2DqB4200-%FF', bitfield: '80',
        seeder: 'false', downloadSpeed: '1', uploadSpeed: '2' }], '4', 'download', String);
    assert.equal(peer.address, '[::1]:6881');
    assert.equal(peer.client, 'qBittorrent');
    assert.equal(peer.progress, 25);
});

test('manager preferences validate language, refresh intervals and toggles', () => {
    const input = { managerLanguage: 'zh-TW', managerRefreshInterval: '3000', managerShortcuts: false, cleanRetry: true };
    assert.deepEqual(validateSettings(input), input);
    for (const invalid of [{ managerLanguage: 'none' }, { managerRefreshInterval: '0' }, { cleanRetry: 'true' }]) {
        assert.throws(() => validateSettings(invalid), /Invalid setting/);
    }
});

test('mixed magnet and HTTP batches keep protocol options separate', async () => {
    const { submissionOptions } = await importTs('frontend/src/task-options.ts');
    const options = { header: ['X-Feature: abc'], referer: 'https://example.org', split: '4', pause: 'true' };
    const common = { 'check-integrity': 'true' };
    const { direct, magnet } = submissionOptions(options, { ...common, 'bt-tracker': 'udp://example.org', 'seed-time': '5' }, true);
    assert.deepEqual(direct, { ...options, ...common });
    assert.deepEqual(magnet, { ...common, pause: 'true', 'bt-tracker': 'udp://example.org', 'seed-time': '5' });
});

test('manager locale tables cover each supported language and task error code', async () => {
    const messages = JSON.parse(await read('frontend/src/messages.json'));
    const errors = JSON.parse(await read('frontend/src/errors.json'));
    for (const row of Object.values(messages)) {
        assert.equal(row.length, 9);
        assert.ok(row.every(value => typeof value === 'string' && value.trim().length));
    }
    for (const code of Array.from({ length: 32 }, (_, i) => String(i + 1))) {
        if (code === '7' || code === '31') continue;
        assert.equal(errors[code].length, 11);
        assert.ok(errors[code].every(value => typeof value === 'string' && value.trim().length));
    }
    for (const path of await readdir(new URL('frontend/src/', root))) {
        if (!/\.(svelte|ts)$/.test(path)) continue;
        const source = await read('frontend/src/' + path);
        for (const [, label] of source.matchAll(/\bt\('([^']+)', '/g)) {
            if (/^(?:\d+(?:\.\d+)?s|s|m|h )$/.test(label)) continue;
            assert.ok(Object.hasOwn(messages, label), path + ' missing translation ' + label);
        }
    }
});

test('torrent metadata previews preserve aria2 file indexes, UTF-8 paths and lengths', async () => {
    const { torrentFiles } = await importTs('frontend/src/torrent.ts');
    const read = text => torrentFiles(new TextEncoder().encode(text));
    const files = read('d4:infod5:filesld6:lengthi1e4:pathl5:a.txteed6:lengthi2e4:pathl3:图5:b.jpgeee4:name1:xee');
    assert.deepEqual(files.map(file => [file.index, file.path, file.length]), [['1', 'a.txt', '1'], ['2', '图/b.jpg', '2']]);
    assert.equal(read('d4:infod6:lengthi7e4:name1:xee')[0].path, 'x');
    for (const invalid of ['d4:info', 'd4:infod5:filesleee', 'l'.repeat(1000), '999999:x', 'd4:infod6:lengthi-1e4:name1:xee']) {
        assert.throws(() => read(invalid), /Invalid torrent/);
    }
});

test('swarm availability counts complementary pieces, seeds and ignores padding or missing peer data', async () => {
    const { swarmHealth } = await importTs('frontend/src/bittorrent.ts');
    assert.equal(swarmHealth([{ seeder: 'true' }, { bitfield: 'c' }, { bitfield: '7' }], '4'), 225);
    assert.equal(swarmHealth([{ bitfield: '87' }], '5'), 20);
    assert.equal(swarmHealth([{ bitfield: 'zz' }, {}], '8'), null);
    assert.equal(swarmHealth([], '0'), null);
});

test('global settings keep credential fields blank and compare normalized server values', async () => {
    const { globalOptions, differentOptions, changedOptions } = await importTs('frontend/src/server-options.ts');
    const values = globalOptions({ 'proxy-method': 'get', 'all-proxy': 'private', 'http-passwd': 'private',
        'user-agent': 'test', 'ftp-pasv': 'true', header: 'private', 'rpc-secret': 'private' });
    for (const key of ['all-proxy', 'https-proxy-passwd', 'http-passwd', 'ftp-passwd', 'header']) assert.equal(values[key], '');
    assert.ok(!JSON.stringify(values).includes('private'));
    assert.deepEqual(changedOptions(values, values), {});
    assert.deepEqual(differentOptions({ 'http-proxy': 'http://localhost:1234', header: 'A: b', 'max-overall-download-limit': '2M', split: '5' },
        { 'http-proxy': 'http://localhost:1234/', header: 'A: b\n', 'max-overall-download-limit': '2097152', split: '6' }), ['split']);
});

test('command links prefill supported task parameters or an RPC and reject credentials and unsafe options', async () => {
    const { readCommand, commandLink } = await importTs('frontend/src/commands.ts');
    const url = 'https://example.test/图片.png?abc=1&more=2';
    const hash = commandLink('', url);
    assert.deepEqual(readCommand(hash + '&split=4'), { type: 'task', url, options: { pause: 'true', split: '4' } });
    assert.throws(() => readCommand(hash + '&header=x'));
    assert.throws(() => readCommand('#!/new/task?url=' + btoa('javascript:alert(1)')));
    assert.throws(() => commandLink('', 'https://:pass@example.test/'));
    const rpc = readCommand('#!/settings/rpc/set/https/example.test/6800/jsonrpc/dGVzdA');
    assert.equal(rpc.type, 'rpc');
    assert.equal(rpc.url, 'https://token:test@example.test:6800/jsonrpc');
    assert.throws(() => readCommand('#!/settings/rpc/set?protocol=http&host=host%40bad.test'));
    assert.throws(() => readCommand('#!/settings/rpc/set/http/localhost/0'));
});

test('manager sort order is scoped to task lists and destinations are bounded', () => {
    const input = { managerPauseRetry: true, managerStartPage: 'stopped', managerSort: { all: 'size:desc', waiting: 'default:asc' }, managerAfterRetry: 'detail',
        managerAfterNew: 'downloading', managerTitle: '${title} ${server}' };
    assert.deepEqual(validateSettings(input), input);
    for (const invalid of [{ managerStartPage: 'settings' }, { managerSort: { settings: 'name:asc' } }, { managerSort: { all: 'size' } },
        { managerTitle: '\n' }, { managerAfterRetry: 'settings' }, { managerAfterNew: 'javascript:' }]) {
        assert.throws(() => validateSettings(invalid), /Invalid setting/);
    }
});

test('extension locales cover the same messages as the default locale', async () => {
    const keys = Object.keys(JSON.parse(await read('_locales/en/messages.json'))).sort();
    for (const locale of await readdir(new URL('_locales/', root))) {
        const messages = JSON.parse(await read(`_locales/${locale}/messages.json`));
        assert.deepEqual(Object.keys(messages).sort(), keys, locale);
    }
});
