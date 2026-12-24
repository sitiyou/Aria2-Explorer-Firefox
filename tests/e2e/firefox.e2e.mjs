import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const EXTENSION_DIR = path.join(ROOT, 'build/firefox');
const ARTIFACTS_DIR = path.join(ROOT, 'tests/e2e/artifacts');
const FIREFOX = process.env.FIREFOX_BIN
    ?? '/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox';
const EXTENSION_UUID = '0d7b0a6e-6f1c-4a55-9d9e-2a7e0e2e2e01';
const BASE_URL = `moz-extension://${EXTENSION_UUID}`;
const STEP_TIMEOUT_MS = 15_000;

const geckoId = JSON.parse(readFileSync(path.join(EXTENSION_DIR, 'manifest.json'), 'utf8'))
    .browser_specific_settings.gecko.id;

function freePort() {
    return new Promise((resolve, reject) => {
        const server = createServer();
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
        server.on('error', reject);
    });
}

async function startAria2(secret) {
    const port = await freePort();
    const dir = mkdtempSync(path.join(tmpdir(), 'a2e-e2e-'));
    const child = spawn('aria2c', [
        '--enable-rpc', `--rpc-listen-port=${port}`, `--rpc-secret=${secret}`,
        `--dir=${dir}`, '--no-conf', '--quiet',
    ], { stdio: 'ignore' });
    const call = async (method, params = []) => {
        const response = await fetch(`http://127.0.0.1:${port}/jsonrpc`, {
            method: 'POST',
            body: JSON.stringify({ jsonrpc: '2.0', id: method, method, params: [`token:${secret}`, ...params] }),
        });
        const body = await response.json();
        if (body.error) throw new Error(`${method}: ${body.error.message}`);
        return body.result;
    };
    for (let attempt = 0; ; attempt++) {
        try {
            await call('aria2.getVersion');
            break;
        } catch (error) {
            if (attempt > 50) throw error;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
    }
    const stop = () => {
        child.kill();
        rmSync(dir, { recursive: true, force: true });
    };
    return { port, secret, dir, call, stop };
}

async function addPausedTask(aria2, fileName) {
    return aria2.call('aria2.addUri', [[`http://127.0.0.1:9/${fileName}`], { out: fileName, pause: 'true' }]);
}

async function poll(page, description, predicate, arg) {
    const deadline = Date.now() + STEP_TIMEOUT_MS;
    let lastError;
    while (Date.now() < deadline) {
        try {
            const value = await page.evaluate(predicate, arg);
            if (value) return value;
        } catch (error) {
            // The extension page swaps realms while loading; evaluating then fails transiently.
            lastError = error;
        }
        await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error(`timed out waiting for ${description}${lastError ? ` (last error: ${lastError.message})` : ''}`);
}

async function openExtensionPage(page, pagePath) {
    const url = `${BASE_URL}/${pagePath}`;
    // Entering the extension process detaches the frame Puppeteer tracks, so goto never settles.
    page.goto(url).catch(() => {});
    await poll(page, `${pagePath} to load`,
        expected => location.href === expected && document.readyState === 'complete', url);
}

async function saveRpcInOptions(page, aria2, name) {
    await poll(page, 'the RPC form', () => !!document.querySelector('#rpcUrl-0'));
    await page.evaluate(({ name, url, secret }) => {
        document.querySelector('#name-0').value = name;
        document.querySelector('#rpcUrl-0').value = url;
        document.querySelector('#secretKey-0').value = secret;
    }, { name, url: `http://localhost:${aria2.port}/jsonrpc`, secret: aria2.secret });
    await page.click('#save');
    await poll(page, `options to export RPC port ${aria2.port} to AriaNg`,
        port => JSON.parse(localStorage.getItem('AriaNg.Options') || '{}').rpcPort === String(port), aria2.port);
}

async function waitForTask(page, fileName) {
    await poll(page, `AriaNg to list ${fileName}`,
        name => [...document.querySelectorAll('.task-table .task-name, .task-table a')]
            .some(element => element.textContent.includes(name)), fileName);
}

const ARIANG_PAGES = [
    { hash: '#!/new', ready: () => location.hash === '#!/new' && !!document.querySelector('#optionFilterGlobal') },
    { hash: '#!/settings/ariang', ready: () => location.hash === '#!/settings/ariang'
        && document.querySelectorAll('.settings-table .row').length > 10 },
    { hash: '#!/settings/aria2/basic', ready: () => location.hash === '#!/settings/aria2/basic'
        && document.querySelectorAll('.settings-table .row').length > 3 },
    { hash: '#!/status', ready: version => location.hash === '#!/status' && document.body.innerText.includes(version) },
];

// Puppeteer's console and pageerror events do not fire for moz-extension pages, and AngularJS
// captured console.error at startup, so both are wrapped in the page.
async function recordPageErrors(page) {
    await page.evaluate(() => {
        window.e2ePageErrors = [];
        const consoleError = console.error.bind(console);
        console.error = (...args) => {
            window.e2ePageErrors.push(args.map(String).join(' '));
            consoleError(...args);
        };
        window.addEventListener('error', event => window.e2ePageErrors.push(event.message));
        const log = angular.element(document.body).injector().get('$log');
        const logError = log.error;
        log.error = (...args) => {
            window.e2ePageErrors.push(args.map(String).join(' '));
            logError.apply(log, args);
        };
    });
}

async function visitAriaNgPages(page, aria2Version) {
    for (const { hash, ready } of ARIANG_PAGES) {
        await page.evaluate(target => { location.hash = target; }, hash);
        await poll(page, `AriaNg page ${hash} to render`, ready, aria2Version);
        await page.screenshot({ path: path.join(ARTIFACTS_DIR, `ariang${hash.slice(2).replaceAll('/', '-')}.png`) });
    }
}

async function verifyConfirmation(browser, options, alpha) {
    const source = createHttpServer((request, response) => {
        if (request.url === '/') {
            response.setHeader('Content-Type', 'text/html');
            response.end('<a href="/confirm.iso" download>Download</a>');
            return;
        }
        response.writeHead(200, { 'Content-Disposition': 'attachment; filename="confirm.iso"',
            'Content-Type': 'application/octet-stream', 'Content-Length': 1048576 });
        response.write('partial');
    });
    await new Promise(resolve => source.listen(0, '127.0.0.1', resolve));
    const url = 'http://127.0.0.1:' + source.address().port + '/confirm.iso';
    const dir = path.join(alpha.dir, 'matched');
    const page = await browser.newPage();
    try {
        await options.evaluate(async dir => {
            const { rpcList } = await chrome.storage.local.get('rpcList');
            rpcList[1].pattern = '*.iso';
            rpcList[1].location = dir;
            await chrome.storage.local.set({ rpcList, webUIOpenStyle: 'tab', askBeforeDownload: true, fileSize: '0' });
        }, dir);
        await page.goto(new URL(url).origin);
        await page.click('a');
        await poll(options, 'the matched RPC and original URL', target => {
            const view = chrome.extension.getViews().find(view => view.location.search.startsWith('?confirm='));
            const input = view?.document.querySelector('textarea[name=urls]');
            return input?.value === target &&
                view.angular.element(view.document.body).injector().get('ariaNgSettingService').getCurrentRpcDisplayName() === 'Alpha';
        }, url);
        const id = await poll(options, 'retained browser history before submission', async url =>
            (await chrome.downloads.search({ url }))[0]?.id, url);
        await options.evaluate(() => {
            const view = chrome.extension.getViews().find(view => view.location.search.startsWith('?confirm='));
            view.document.querySelector('a[ng-click="startDownload(true)"]').click();
        });
        await poll(options, 'history removal after successful handoff', async id =>
            !(await chrome.downloads.search({ id })).length, id);
        const tasks = await alpha.call('aria2.tellWaiting', [0, 100]);
        const task = tasks.find(task => task.files[0].uris.some(uri => uri.uri === url));
        if (!task || task.dir !== dir || !task.files[0].path.endsWith('/confirm.iso')) {
            throw new Error('Confirmed task did not retain the matched RPC and file options');
        }

        const submitted = await alpha.call('aria2.getOption', [task.gid]);
        if (!submitted.header?.includes('User-Agent:') || submitted.referer !== new URL(url).origin + '/') {
            throw new Error('Confirmed task did not retain the browser headers and referrer');
        }
        console.log('ok   confirmation submits to the matching RPC before erasing Firefox history');
    } finally {
        await page.close();
        source.closeAllConnections();
        source.close();
    }
}

async function main() {
    mkdirSync(ARTIFACTS_DIR, { recursive: true });
    const alpha = await startAria2('alpha-密钥-🚀');
    const bravo = await startAria2('bravo-secret');
    const browser = await puppeteer.launch({
        browser: 'firefox',
        executablePath: FIREFOX,
        headless: process.env.HEADFUL ? false : true,
        // WebDriver BiDi refuses navigation to moz-extension:// pages without it.
        env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
        extraPrefsFirefox: {
            'extensions.webextensions.uuids': JSON.stringify({ [geckoId]: EXTENSION_UUID }),
            'browser.download.folderList': 2,
            'browser.download.dir': alpha.dir,
            'browser.download.alwaysOpenPanel': false,
        },
    });
    let ariaNg;
    try {
        const alphaGid = await addPausedTask(alpha, 'alpha-only.bin');
        const bravoGid = await addPausedTask(bravo, 'bravo-only.bin');

        await browser.installExtension(EXTENSION_DIR);
        const options = await browser.newPage();
        await openExtensionPage(options, 'options.html');
        await saveRpcInOptions(options, alpha, 'Alpha');

        ariaNg = await browser.newPage();
        await openExtensionPage(ariaNg, 'ui/ariang/index.html#!/waiting');
        await waitForTask(ariaNg, 'alpha-only.bin');
        console.log('ok   AriaNg shows the task of the RPC server saved in options (alpha)');

        await saveRpcInOptions(options, bravo, 'Bravo');
        await waitForTask(ariaNg, 'bravo-only.bin');
        console.log('ok   an already open AriaNg follows the RPC server re-saved in options (bravo)');

        const linkSelector = 'a[data-e2e-detail-link]';
        const href = await poll(ariaNg, 'a clickable task detail link', gid => {
            const link = [...document.querySelectorAll(`a[href*="task/detail/${gid}"]`)].find(anchor => {
                const rect = anchor.getBoundingClientRect();
                return anchor.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
            });
            link?.setAttribute('data-e2e-detail-link', '');
            return link?.getAttribute('href');
        }, bravoGid);
        if (!href.startsWith('#!/task/detail/')) throw new Error(`detail link was rewritten to ${href}`);
        await ariaNg.click(linkSelector);
        await poll(ariaNg, 'the task detail page',
            gid => location.hash === `#!/task/detail/${gid}`
                && document.body.innerText.includes('http://127.0.0.1:9/bravo-only.bin'), bravoGid);
        await ariaNg.screenshot({ path: path.join(ARTIFACTS_DIR, 'task-detail.png') });
        console.log(`ok   task detail opens at ${await ariaNg.evaluate(() => location.href)}`);

        const { version: aria2Version } = await bravo.call('aria2.getVersion');
        await recordPageErrors(ariaNg);
        await visitAriaNgPages(ariaNg, aria2Version);
        await ariaNg.evaluate(() => { location.hash = '#!/new'; });
        const urls = 'textarea[name="urls"]';
        const draft = 'https://example.org/draft.zip';
        await poll(ariaNg, 'the new task form', selector => !!document.querySelector(selector), urls);
        await ariaNg.type(urls, draft);
        await saveRpcInOptions(options, alpha, 'Alpha');
        await poll(ariaNg, 'a manual reload action', () => !!document.querySelector('.ui-notification .close-notification'));
        if (await ariaNg.$eval(urls, input => input.value) !== draft) throw new Error('RPC change lost the draft');
        await saveRpcInOptions(options, bravo, 'Bravo');
        console.log('ok   RPC changes preserve new task input and offer a manual reload');

        await options.evaluate(({ port, secret }) => {
            document.querySelector('#add-rpc').click();
            document.querySelector('#name-1').value = 'Alpha';
            document.querySelector('#rpcUrl-1').value = 'http://localhost:' + port + '/jsonrpc';
            document.querySelector('#secretKey-1').value = secret;
            document.querySelector('#pattern-1').value = '[';
            document.querySelector('a[href="#backup"]').click();
        }, { port: alpha.port, secret: alpha.secret });
        await poll(options, 'the backup section', () => !document.querySelector('#backup').hidden);
        await options.evaluate(() => {
            const pattern = document.querySelector('#pattern-1');
            document.querySelector('#save').click();
            if (!pattern.validity.customError || document.querySelector('#general').hidden) {
                throw new Error('Save did not reveal the invalid RPC rule');
            }
            pattern.value = '';
            pattern.dispatchEvent(new Event('input', { bubbles: true }));
            document.querySelector('#save').click();
        });
        await poll(options, 'both servers to be saved', () =>
            document.querySelector('#status.success') && JSON.parse(localStorage.getItem('AriaNg.Options')).extendRpcServers.length === 1);
        const pages = await browser.pages();
        await options.evaluate(async ({ port, gid }) => {
            const { NotificationManager, taskNotificationId } = await import(chrome.runtime.getURL('js/background/NotificationManager.js'));
            const { UIManager } = await import(chrome.runtime.getURL('js/background/UIManager.js'));
            const id = await taskNotificationId('http://localhost:' + port + '/jsonrpc', gid);
            await new NotificationManager().onClick(id, new UIManager({ webUIOpenStyle: 'window' }, {}));
        }, { port: alpha.port, gid: alphaGid });
        await poll(options, 'a separate notification tab', async () =>
            (await chrome.tabs.query({})).some(tab => tab.url.includes('?rpc=')));
        const detail = (await browser.pages()).find(page => !pages.includes(page));
        await poll(detail, 'a notification to show the secondary server task', gid =>
            location.hash === '#!/task/detail/' + gid && document.body.innerText.includes('http://127.0.0.1:9/alpha-only.bin'), alphaGid);
        if (await ariaNg.$eval(urls, input => input.value) !== draft) throw new Error('Notification lost the draft');
        if (await options.evaluate(() => JSON.parse(localStorage.getItem('AriaNg.Options')).rpcAlias) !== 'Bravo') {
            throw new Error('Notification changed the default server');
        }
        console.log('ok   notification opens a secondary server task without changing the default or the draft');

        await verifyConfirmation(browser, options, alpha);
        await options.evaluate(() => {
            document.getElementById('removeRpc-1').click();
            document.getElementById('save').click();
        });
        await poll(options, 'secondary server removal', () =>
            document.querySelector('#status.success') && !JSON.parse(localStorage.getItem('AriaNg.Options')).extendRpcServers.length);
        await detail.evaluate(() => location.reload());
        await poll(detail, 'an explicit error for the removed server', () =>
            document.body.innerText.includes(chrome.i18n.getMessage('taskRpcError')));
        await detail.close();
        console.log('ok   an obsolete notification reports a missing server');

        const pageErrors = await ariaNg.evaluate(() => window.e2ePageErrors);
        if (pageErrors.length) throw new Error(`AriaNg reported errors:\n${pageErrors.join('\n')}`);
        console.log('ok   AriaNg pages render without script errors');

        await options.evaluate(() => chrome.storage.local.set({ webUIOpenStyle: 'popup' }));
        const popupUrl = await poll(options, 'the toolbar popup to point at the popup page',
            expected => chrome.action.getPopup({}).then(url => url === expected && url), `${BASE_URL}/ui/popup.html`);
        await openExtensionPage(ariaNg, `${popupUrl.slice(BASE_URL.length + 1)}#!/task/detail/${bravoGid}`);
        const frameSize = await poll(ariaNg, 'the popup to show the task detail', gid => {
            const frame = document.getElementById('ariang');
            const view = frame?.contentWindow;
            return view?.location.hash === `#!/task/detail/${gid}`
                && view.document.body.innerText.includes('http://127.0.0.1:9/bravo-only.bin')
                && `${frame.offsetWidth}x${frame.offsetHeight}`;
        }, bravoGid);
        if (frameSize !== '790x580') throw new Error(`popup frame is ${frameSize}`);
        await ariaNg.screenshot({ path: path.join(ARTIFACTS_DIR, 'popup-task-detail.png') });
        console.log('ok   the toolbar popup opens AriaNg at the requested task');
    } catch (error) {
        if (ariaNg) await ariaNg.screenshot({ path: path.join(ARTIFACTS_DIR, 'failure.png') }).catch(() => {});
        throw error;
    } finally {
        await browser.close();
        alpha.stop();
        bravo.stop();
    }
}

await main();
