import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('vendored AriaNg release is pinned and uses the extension storage format', async () => {
    const packageJson = JSON.parse(await read('vendor/ariang/package.json'));
    const sourceHtml = await read('vendor/ariang/src/index.html');
    const sourceConstants = await read('vendor/ariang/src/scripts/config/constants.js');
    const rpcService = await read('vendor/ariang/src/scripts/services/ariaNgSettingService.js');

    assert.equal(packageJson.version, '1.3.15');
    assert.match(sourceHtml, /<html ng-csp>/);
    assert.match(sourceHtml, /type="module" src="..\/..\/js\/ariang.js"/);
    assert.doesNotMatch(sourceHtml, /ng-app=/);
    assert.match(sourceConstants, /optionStorageKey: 'Options'/);
    assert.match(sourceConstants, /appPrefix: 'AriaNg'/);
    assert.match(rpcService, /extendRpcServers/);
});

test('bundled AriaNg contains no remote announcement or recommendation content', async () => {
    const manifest = JSON.parse(await read('manifest.json'));
    const index = await read('ui/ariang/index.html');
    const scripts = await readdir(new URL('ui/ariang/', root), { recursive: true });
    const javascript = (await Promise.all(scripts.filter(file => file.endsWith('.js'))
        .map(file => read(`ui/ariang/${file}`)))).join('\n');

    assert.doesNotMatch(manifest.content_security_policy.extension_pages, /aria2e\.com/);
    assert.doesNotMatch(index, /rec\.aria2e\.com|recommend\.html|<iframe/i);
    assert.doesNotMatch(javascript, /rec\.aria2e\.com|aria2eRecService|recommend\.html/);
});


test('AriaNg trusts extension task links without trusting executable URLs', async () => {
    let whitelist;
    const module = { config(providers) {
        if (providers[0] === '$compileProvider') {
            providers.at(-1)({ aHrefSanitizationTrustedUrlList(value) { whitelist = value; } });
        }
        return module;
    } };
    vm.runInNewContext(await read('vendor/ariang/src/scripts/config/configuration.js'), {
        angular: { module: () => module }
    });
    for (const url of ['moz-extension://test/index.html#!/task/detail/123',
        'chrome-extension://test/index.html#!/task/detail/123', 'https://example.org',
        'mailto:test@example.org']) {
        assert.equal(whitelist.test(url), true, url);
    }
    for (const url of ['javascript:alert(1)', 'data:text/html,test', 'vbscript:test']) {
        assert.equal(whitelist.test(url), false, url);
    }
});

test('popup keeps the task route and adjusts the frame for default zoom when supported', async () => {
    const script = await read('ui/popup.js');
    const hash = '#!/new';
    const search = '?confirm=test';
    for (const zoom of [undefined, 1, 1.25, 0.8]) {
        const frame = { offsetWidth: 790, offsetHeight: 580, style: {} };
        const tabs = zoom ? { getZoomSettings: callback => callback({ defaultZoomFactor: zoom }) } : {};
        vm.runInNewContext(script, {
            chrome: { tabs, runtime: {} }, location: { hash, search },
            document: { getElementById: id => id === 'ariang' && frame }
        });
        assert.equal(frame.src, 'ariang/index.html' + search + hash);
        if (zoom && zoom !== 1) {
            assert.equal(frame.style.width, Math.floor(790 / zoom) + 'px');
            assert.equal(frame.style.height, Math.floor(580 / zoom) + 'px');
        } else {
            assert.deepEqual(frame.style, {});
        }
    }
});
