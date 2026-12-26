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
    await poll(page, `manager to list ${fileName}`,
        name => [...document.querySelectorAll('.ae-task__name')]
            .some(element => element.textContent.includes(name)), fileName);
}

async function verifySettingsContrast(manager) {
    for (const [colorModeId, theme] of ['light', 'dark'].entries()) {
        await manager.evaluate(colorModeId => chrome.storage.local.set({ colorModeId }), colorModeId);
        await poll(manager, `${theme} manager theme`, expected => document.documentElement.dataset.theme === expected, theme);
        await manager.evaluate(async () => {
            await Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished));
            const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
            function luminance() {
                const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
                const linear = c => c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4;
                return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
            }
            for (const [selector, pseudo] of [['.ae-ss__key'], ['.ae-ss input[type=search]', '::placeholder']]) {
                const element = document.querySelector(selector);
                const style = getComputedStyle(element, pseudo);
                ctx.clearRect(0, 0, 1, 1);
                ctx.globalAlpha = 1;
                ctx.globalCompositeOperation = 'destination-over';
                for (let node = element; node; node = node.parentElement) {
                    ctx.fillStyle = getComputedStyle(node).backgroundColor;
                    ctx.fillRect(0, 0, 1, 1);
                }
                const bg = luminance();
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = Number(style.opacity);
                ctx.fillStyle = style.color;
                ctx.fillRect(0, 0, 1, 1);
                const fg = luminance();
                const contrast = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
                if (contrast < 4.5) {
                    throw new Error(`${document.documentElement.dataset.theme} ${selector}${pseudo ?? ''} contrast ${contrast.toFixed(2)} below 4.5`);
                }
            }
        });
    }
    await manager.evaluate(() => chrome.storage.local.set({ colorModeId: 2 }));
    console.log('ok   server option keys and search hints meet 4.5:1 contrast in both themes');
}

async function verifyPreview(options) {
    const previewPath = 'ui/manager/index.html?preview=1';
    await poll(options, 'the default toolbar preview', async expected =>
        await chrome.action.getPopup({}) === expected, BASE_URL + '/' + previewPath);
    await options.evaluate(async () => chrome.tabs.update((await chrome.tabs.getCurrent()).id, { active: true }));
    await options.evaluate(() => {
        const button = document.createElement('button');
        button.id = 'open-preview';
        button.textContent = 'Open preview';
        button.style = 'position:fixed;top:10px;left:10px;z-index:9999';
        button.onclick = () => chrome.action.openPopup();
        document.body.append(button);
    });
    await options.click('#open-preview');
    await poll(options, 'the native toolbar popup at its intended size', () => {
        const view = chrome.extension.getViews({ type: 'popup' })[0];
        return view?.innerWidth === 416 && view.innerHeight === 488 &&
            view.document.body.scrollWidth === 416 && view.document.body.scrollHeight === 488 &&
            view.document.querySelectorAll('.ae-task').length >= 4 &&
            view.document.querySelector('.ae-task__name')?.textContent === 'bravo-only.bin';
    });
    const popupCheck = await options.evaluate(() => {
        const view = chrome.extension.getViews({ type: 'popup' })[0];
        const doc = view.document;
        const filters = doc.querySelector('.compact .filters');
        const tabs = doc.querySelector('.compact .filters .ae-tabs');
        const tasks = doc.querySelector('.compact .tasks');
        const rows = [...doc.querySelectorAll('.compact .ae-task')];
        const mainStyle = view.getComputedStyle(rows[0].querySelector('.ae-task__main'));
        const listRect = tasks.getBoundingClientRect();
        const thirdRect = rows[2].getBoundingClientRect();
        const fourthTitleRect = rows[3].querySelector('.ae-task__name').getBoundingClientRect();
        return {
            filtersBorderBottom: view.getComputedStyle(filters).borderBottomWidth,
            tabsBorderBottomStyle: view.getComputedStyle(tabs).borderBottomStyle,
            tabsBorderBottomWidth: parseFloat(view.getComputedStyle(tabs).borderBottomWidth),
            padTop: mainStyle.paddingTop,
            padBottom: mainStyle.paddingBottom,
            thirdBottom: thirdRect.bottom,
            listBottom: listRect.bottom,
            fourthTitleTop: fourthTitleRect.top
        };
    });
    if (popupCheck.filtersBorderBottom !== '0px' || popupCheck.tabsBorderBottomStyle !== 'solid' || popupCheck.tabsBorderBottomWidth <= 0) {
        throw new Error(`Popup filter tabs did not render a single solid border: ${JSON.stringify(popupCheck)}`);
    }
    if (popupCheck.padTop !== '13px' || popupCheck.padBottom !== '13px') {
        throw new Error(`Popup compact rows expected 13px vertical padding: ${JSON.stringify(popupCheck)}`);
    }
    if (popupCheck.thirdBottom > popupCheck.listBottom + 2 || popupCheck.fourthTitleTop < popupCheck.listBottom - 1) {
        throw new Error(`Popup did not cleanly fit three rows without slicing the fourth: ${JSON.stringify(popupCheck)}`);
    }
    await options.evaluate(() =>
        chrome.extension.getViews({ type: 'popup' })[0].document.querySelector('footer [role=combobox]').click());
    await poll(options, 'a server picker above the popup footer', () => {
        const doc = chrome.extension.getViews({ type: 'popup' })[0].document;
        const menu = doc.querySelector('[role=listbox]')?.getBoundingClientRect();
        return menu?.height > 0 && menu.top >= 0 && menu.bottom <= doc.querySelector('footer [role=combobox]').getBoundingClientRect().top
            && doc.querySelector('[role=option][aria-selected=true]')?.textContent.trim() === 'Bravo';
    });
    await options.evaluate(() => {
        const view = chrome.extension.getViews({ type: 'popup' })[0];
        view.document.querySelectorAll('[role=option]')[1].click();
        view.document.querySelector('[data-tab-id=waiting]').click();
    });
    await poll(options, 'the other server in the preview', () =>
        chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('.ae-task__name')?.textContent === 'alpha-only.bin');
    await options.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].document.querySelector('.add').click());
    await poll(options, 'inline preview editor on the selected server', () => {
        const view = chrome.extension.getViews({ type: 'popup' })[0];
        const doc = view?.document;
        return view?.location.hash === '#!/new' && doc.querySelector('textarea[name=urls]') === doc.activeElement &&
            doc.querySelector('.ae-server__name')?.textContent === 'Alpha' &&
            doc.body.scrollWidth === 416 && doc.body.scrollHeight === 488 &&
            doc.querySelector('#start').getBoundingClientRect().bottom <= view.innerHeight;
    });
    await options.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].document.querySelector('.form-actions button').click());
    await poll(options, 'cancel returns to the original queue inside the popup', () => {
        const view = chrome.extension.getViews({ type: 'popup' })[0];
        return view?.location.hash === '#!/waiting' && view.document.querySelector('.ae-task__name')?.textContent === 'alpha-only.bin';
    });
    console.log('ok   preview creates tasks inline and returns to the same server and queue');
    await options.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].document.querySelector('#expand').click());
    await poll(options, 'a manager window showing the same queue and server', () =>
        chrome.extension.getViews().some(view => view.location.hash === '#!/waiting' &&
            view.document.querySelector('aside .ae-server__name')?.textContent === 'Alpha' &&
            view.document.querySelector('.ae-task__name')?.textContent === 'alpha-only.bin'));
    console.log('ok   preview expands to the selected server and queue');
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
            const view = chrome.extension.getViews().find(view => view.document.querySelector('textarea[name=urls]')?.value === target);
            const input = view?.document.querySelector('textarea[name=urls]');
            return input?.value === target &&
                view.document.querySelector('.ae-server__name').textContent === 'Alpha';
        }, url);
        const id = await poll(options, 'retained browser history before submission', async url =>
            (await chrome.downloads.search({ url }))[0]?.id, url);
        await options.evaluate(target => {
            const view = chrome.extension.getViews().find(view => view.document.querySelector('textarea[name=urls]')?.value === target);
            view.document.querySelector('#later').click();
        }, url);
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

        const changed = new URL('/changed.iso', url).href;
        await options.evaluate(async origin => {
            const tab = (await chrome.tabs.query({})).find(t => t.url.startsWith(origin));
            await chrome.tabs.update(tab.id, { active: true });
        }, new URL(url).origin);
        await page.click('a');
        await poll(options, 'a second confirmation', target => chrome.extension.getViews().some(view =>
            view.document.querySelector('textarea[name=urls]')?.value === target), url);
        await options.evaluate(({ url, changed }) => {
            const view = chrome.extension.getViews().find(view => view.document.querySelector('textarea[name=urls]')?.value === url);
            const input = view.document.querySelector('textarea[name=urls]');
            input.value = changed;
            input.dispatchEvent(new view.Event('input', { bubbles: true }));
            view.document.querySelector('#later').click();
        }, { url, changed });
        await poll(options, 'the edited link in the queue', () =>
            chrome.extension.getViews().some(view => view.location.hash === '#!/waiting' &&
                view.document.querySelectorAll('.ae-task__name').length >= 3));
        const queue = await alpha.call('aria2.tellWaiting', [0, 100]);
        const edited = queue.find(task => task.files[0].uris.some(uri => uri.uri === changed));
        if (!edited) throw new Error('Edited URL did not reach aria2');
        const editedOptions = await alpha.call('aria2.getOption', [edited.gid]);
        if (editedOptions.header || editedOptions.referer) throw new Error('Edited URL retained HTTP metadata');
        if (!await options.evaluate(async url => (await chrome.downloads.search({ url })).length, url)) {
            throw new Error('Edited URL erased the original history entry');
        }
        console.log('ok   edited links omit captured headers and retain the original download history');
    } finally {
        await page.close();
        source.closeAllConnections();
        source.close();
    }
}

async function verifyLargeQueue(browser, server) {
    const page = await browser.newPage();
    try {
        for (let batch = 0; batch < 12; batch++) {
            await Promise.all(Array.from({ length: 20 }, (_, i) => addPausedTask(server, `stress-${batch * 20 + i}.bin`)));
        }
        const queue = await server.call('aria2.tellWaiting', [0, 500, ['gid', 'files']]);
        const name = task => path.basename(task.files[0].path || task.files[0].uris[0].uri);
        const last = name(queue.at(-1));
        await openExtensionPage(page, 'ui/manager/index.html#!/waiting');
        await waitForTask(page, name(queue[0]));
        const rows = await page.$$eval('.ae-task', tasks => tasks.length);
        if (rows >= 80) throw new Error(`Too many task rows rendered at once: ${rows}`);
        await page.type('header input[type=search]', last);
        await waitForTask(page, last);
        await page.click('header .search .ae-input-wrap__clear');
        await waitForTask(page, name(queue[0]));
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await waitForTask(page, last);
        await page.keyboard.press('g');
        await poll(page, 'jump field', () =>
            document.activeElement instanceof HTMLInputElement && document.activeElement.type !== 'search');
        await page.keyboard.down('Control');
        await page.keyboard.press('a');
        await page.keyboard.up('Control');
        await page.keyboard.type('135');
        await page.keyboard.press('Enter');
        await poll(page, 'task at position 135 visible after jump', expected =>
            [...document.querySelectorAll('.ae-task__name')].some(node => {
                const rect = node.getBoundingClientRect();
                return node.textContent === expected && rect.top >= 0 && rect.bottom <= innerHeight;
            }), name(queue[134]));
        await page.keyboard.down('Control');
        await page.keyboard.press('a');
        await page.keyboard.up('Control');
        await poll(page, 'only on-screen rows selected after jumping', () => {
            const checked = document.querySelectorAll('.ae-task input:checked:enabled');
            return checked.length > 0 && checked.length < document.querySelectorAll('.ae-task').length &&
                !!document.querySelector('[data-index="134"] input:checked');
        });
        await page.keyboard.press('Escape');
        await poll(page, 'queue position preserved after leaving selection', () =>
            !!document.querySelector('[data-index="134"] .ae-task__actions button:nth-child(2):enabled'));
        await page.evaluate(() => {
            const row = document.querySelector('[data-index="134"]');
            row.querySelector('.ae-task__actions button:nth-child(2)').click();
        });
        await poll(page, 'move-up to use the absolute queue position', expected =>
            document.querySelector('[data-index="133"] .ae-task__name')?.textContent === expected, name(queue[134]));
        const [moved] = await server.call('aria2.tellWaiting', [133, 1, ['gid']]);
        if (moved.gid !== queue[134].gid) throw new Error('Moved the wrong queue entry');
        console.log('ok   large queues support full search, virtual scrolling, indexed navigation and reordering');
    } finally {
        await page.close();
    }
}

async function verifyGallery(browser, managerRail) {
    const port = await freePort();
    const viteBin = path.join(ROOT, 'frontend/node_modules/vite/bin/vite.js');
    const server = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
        cwd: path.join(ROOT, 'frontend'),
        stdio: 'ignore'
    });
    const url = `http://127.0.0.1:${port}/components.html`;
    const page = await browser.newPage();
    try {
        for (let attempt = 0; ; attempt++) {
            try {
                const res = await fetch(url);
                if (res.ok) break;
            } catch {}
            if (attempt > 60) throw new Error('timed out waiting for gallery dev server');
            await new Promise(resolve => setTimeout(resolve, 150));
        }
        await page.setViewport({ width: 960, height: 800 });
        await page.goto(url, { waitUntil: 'networkidle0' });
        await poll(page, 'the gallery sidebar', () => !!document.querySelector('.sidebar'));
        const styles = await page.evaluate(() => {
            const sidebar = document.querySelector('.sidebar');
            const paper = document.querySelector('.paper');
            const ground = document.querySelector('.ae-ground');
            const icon = document.querySelector('.sidebar .ae-nav svg.lucide');
            const stamps = [...document.querySelectorAll('.ae-stamp__ext')].map(el => el.textContent.trim());
            const s = getComputedStyle(sidebar);
            return {
                bgMatchesPaper: s.backgroundColor === getComputedStyle(paper).backgroundColor,
                bgDiffersFromGround: s.backgroundColor !== getComputedStyle(ground).backgroundColor,
                solidBorders: [s.borderTopStyle, s.borderRightStyle, s.borderBottomStyle, s.borderLeftStyle].every(v => v === 'solid'),
                padLeft: s.paddingLeft,
                padRight: s.paddingRight,
                strokeWidth: getComputedStyle(icon).strokeWidth,
                stamps
            };
        });
        if (!styles.bgMatchesPaper || !styles.bgDiffersFromGround || !styles.solidBorders ||
            styles.padLeft !== styles.padRight || styles.padLeft !== managerRail.padLeft) {
            throw new Error(`Gallery sidebar did not match manager paper rail: ${JSON.stringify(styles)}`);
        }
        if (styles.strokeWidth !== managerRail.strokeWidth) {
            throw new Error(`Gallery Lucide stroke-width (${styles.strokeWidth}) differed from manager (${managerRail.strokeWidth})`);
        }
        if (!styles.stamps.includes('TORR') || styles.stamps.some(tag => tag.length > 4)) {
            throw new Error(`Gallery FileStamp tags exceeded 4 characters: ${JSON.stringify(styles.stamps)}`);
        }
        await page.click('[role="switch"]');
        await poll(page, 'compact task row in gallery', () => !!document.querySelector('.ae-task--compact .ae-task__main'));
        const compactPad = await page.evaluate(() => {
            const s = getComputedStyle(document.querySelector('.ae-task--compact .ae-task__main'));
            return { top: s.paddingTop, bottom: s.paddingBottom };
        });
        if (compactPad.top !== '10px' || compactPad.bottom !== '10px') {
            throw new Error(`Gallery compact row padding expected 10px: ${JSON.stringify(compactPad)}`);
        }
        console.log('ok   gallery sidebar surface, icon stroke width, file stamps and compact row padding match contracts');
    } finally {
        await page.close();
        server.kill();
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
    let manager;
    try {
        const alphaGid = await addPausedTask(alpha, 'alpha-only.bin');
        const bravoGid = await addPausedTask(bravo, 'bravo-only.bin');

        await browser.installExtension(EXTENSION_DIR);
        const options = await browser.newPage();
        await openExtensionPage(options, 'options.html');
        await poll(options, 'localized extension settings', () =>
            !!document.querySelector('#rpcUrl-0') && !!document.querySelector('#colorModeLabel')?.textContent &&
            !document.body.innerText.includes('__MSG_'));
        for (const mode of [0, 1, 2]) {
            await options.click('#colorMode');
            await poll(options, 'theme switch on the options page', async expected =>
                (await chrome.storage.local.get('colorModeId')).colorModeId === expected &&
                document.documentElement.classList.contains('dark-mode') ===
                    (expected === 1 || (expected === 2 && matchMedia('(prefers-color-scheme: dark)').matches)), mode);
        }
        await options.click('a[href="#filters"]');
        await poll(options, 'visible filters', () => !document.querySelector('#filters').hidden);
        await options.type('#allowedSites', 'example.org');
        await options.click('#save');
        await poll(options, 'saved site filter', async () =>
            (await chrome.storage.local.get('allowedSites')).allowedSites?.[0] === 'example.org');
        await options.$eval('#allowedSites', area => {
            area.value = '';
            area.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await options.click('#save');
        await poll(options, 'cleared site filter', async () =>
            (await chrome.storage.local.get('allowedSites')).allowedSites?.length === 0);
        await options.click('a[href="#general"]');
        await poll(options, 'visible general settings', () => !document.querySelector('#general').hidden);
        console.log('ok   extension settings localize, switch themes and persist filter edits');
        await saveRpcInOptions(options, alpha, 'Alpha');

        manager = await browser.newPage();
        await openExtensionPage(manager, 'ui/manager/index.html#!/waiting');
        await waitForTask(manager, 'alpha-only.bin');
        await manager.evaluate(() => {
            window.e2ePageErrors = [];
            window.addEventListener('error', event => window.e2ePageErrors.push(event.message));
            window.addEventListener('unhandledrejection', () => window.e2ePageErrors.push('Unhandled rejection'));
        });
        await saveRpcInOptions(options, bravo, 'Bravo');
        await waitForTask(manager, 'bravo-only.bin');
        const railCheck = await manager.evaluate(() => {
            const aside = document.querySelector('aside');
            const tasks = document.querySelector('.tasks');
            const ground = document.querySelector('.ae-ground');
            const icon = document.querySelector('aside .ae-nav svg.lucide');
            const s = getComputedStyle(aside);
            return {
                bgMatchesPaper: s.backgroundColor === getComputedStyle(tasks).backgroundColor,
                bgDiffersFromGround: s.backgroundColor !== getComputedStyle(ground).backgroundColor,
                borderRightStyle: s.borderRightStyle,
                padLeft: s.paddingLeft,
                padRight: s.paddingRight,
                strokeWidth: getComputedStyle(icon).strokeWidth
            };
        });
        if (!railCheck.bgMatchesPaper || !railCheck.bgDiffersFromGround || railCheck.borderRightStyle !== 'solid' || railCheck.padLeft !== '16px' || railCheck.padRight !== '16px') {
            throw new Error(`Manager sidebar styling drifted: ${JSON.stringify(railCheck)}`);
        }
        if (railCheck.strokeWidth !== '2px' && railCheck.strokeWidth !== '2') {
            throw new Error(`Manager Lucide stroke-width drifted: ${railCheck.strokeWidth}`);
        }
        await manager.type('header .search input', 'no-such-task');
        await poll(manager, 'manager search filter and clear button', () =>
            document.querySelectorAll('.ae-task').length === 0 && !!document.querySelector('header .search .ae-input-wrap__clear'));
        await manager.click('header .search .ae-input-wrap__clear');
        await waitForTask(manager, 'bravo-only.bin');
        console.log('ok   manager follows the RPC server saved in options, preserves sidebar tokens and clears search');

        await manager.focus('.ae-task__main');
        await manager.keyboard.down('Control');
        await manager.keyboard.press('a');
        await manager.keyboard.up('Control');
        await poll(manager, 'selected visible tasks', () =>
            document.querySelectorAll('.ae-task input:checked').length === 1);
        await manager.keyboard.press('Delete');
        await poll(manager, 'removal confirmation', () => !!document.querySelector('dialog[open]'));
        await manager.keyboard.press('Escape');
        await poll(manager, 'cancelled removal', () => !document.querySelector('dialog[open]'));
        await manager.keyboard.press('Escape');
        await poll(manager, 'exit selection mode', () => !document.querySelector('.ae-tt--selecting'));
        await manager.keyboard.press('/');
        await poll(manager, 'search shortcut', () => document.activeElement.matches('header input[type=search]'));
        console.log('ok   list shortcuts select tasks, cancel removal and focus search');

        await manager.click('.ae-task__main');
        await poll(manager, 'the task detail page', gid => location.hash === '#!/task/detail/' + gid &&
            document.querySelector('.detail h2')?.textContent === 'bravo-only.bin', bravoGid);
        const detailCheck = await manager.evaluate(() => {
            const detail = document.querySelector('.detail');
            const bar = detail.querySelector('[role="progressbar"]');
            const badge = detail.querySelector('.ae-status');
            const stats = detail.querySelector('.stats').textContent;
            const seg = detail.querySelector('[role="radiogroup"]');
            const fileSize = detail.querySelector('.file small')?.textContent?.trim();
            return {
                pausedBadge: badge?.classList.contains('ae-status--paused'),
                pausedBar: bar?.classList.contains('ae-progress--paused'),
                indeterminateBar: bar?.classList.contains('ae-progress--indeterminate'),
                ariaValueNow: bar?.getAttribute('aria-valuenow'),
                hasFakeZeroPercent: stats.includes('0.0%'),
                fileSize,
                segFitsContent: seg.getBoundingClientRect().width < bar.getBoundingClientRect().width - 40
            };
        });
        if (!detailCheck.pausedBadge || !detailCheck.pausedBar || !detailCheck.indeterminateBar ||
            detailCheck.ariaValueNow !== null || detailCheck.hasFakeZeroPercent ||
            detailCheck.fileSize !== '0 B' || !detailCheck.segFitsContent) {
            throw new Error(`Task detail status/progress/segments contract failed: ${JSON.stringify(detailCheck)}`);
        }
        await manager.screenshot({ path: path.join(ARTIFACTS_DIR, 'task-detail.png') });
        await manager.click('.detail [role=radio]:last-child');
        const limit = '.detail input[name=max-download-limit]';
        await poll(manager, 'editable task limit', selector => !!document.querySelector(selector + ':enabled'), limit);
        await manager.$eval(limit, field => {
            field.value = '45K';
            field.dispatchEvent(new Event('input', { bubbles: true }));
        });
        const { version } = await bravo.call('aria2.getVersion');
        await manager.evaluate(() => {
            document.querySelector('.detail form button[type=submit]').click();
            location.hash = '#!/settings';
        });
        await poll(manager, 'server options after immediately leaving task settings', version =>
            !!document.querySelector('input[name=dir]') && document.body.innerText.includes(version), version);
        if ((await bravo.call('aria2.getOption', [bravoGid]))['max-download-limit'] !== '46080') {
            throw new Error('Task limit was not applied');
        }
        console.log('ok   task option edits survive immediate navigation to server settings');
        await poll(manager, 'grouped server options', () =>
            document.querySelectorAll('.ae-ss [role=tab]').length === 8 && !document.querySelector('input[name=split]'));
        await verifySettingsContrast(manager);
        await manager.click('.ae-ss__version--btn');
        await poll(manager, 'server information without path or credentials', port =>
            document.querySelector('.ae-ss__info-endpoint')?.textContent === 'http://localhost:' + port &&
            !!document.querySelector('.ae-ss__feature'), bravo.port);
        await manager.click('.ae-ss__version--btn');
        await manager.evaluate(() => document.querySelectorAll('.ae-ss [role=tab]')[4].click());
        await poll(manager, 'BitTorrent settings', () => !!document.querySelector('input[name=seed-ratio]'));
        await manager.evaluate(() => {
            const sidebar = document.createElement('iframe');
            sidebar.id = 'test-sidebar';
            sidebar.src = location.href;
            sidebar.style = 'position:fixed;inset:0;width:960px;height:640px;border:0';
            document.body.append(sidebar);
        });
        await poll(manager, 'sidebar categories', () =>
            document.querySelector('#test-sidebar').contentDocument.querySelectorAll('.ae-ss [role=tab]').length === 8);
        await manager.evaluate(() => {
            const sidebar = document.querySelector('#test-sidebar');
            sidebar.contentDocument.querySelectorAll('.ae-ss [role=tab]')[4].click();
            sidebar.style.width = '340px';
        });
        await poll(manager, 'active category fully visible in a narrow sidebar', () => {
            const doc = document.querySelector('#test-sidebar').contentDocument;
            const nav = doc.querySelector('.ae-ss [role=tablist]');
            const bounds = nav.getBoundingClientRect();
            const tab = nav.querySelector('[aria-selected=true]').getBoundingClientRect();
            const fade = parseFloat(doc.defaultView.getComputedStyle(nav.parentElement, '::after').width);
            return !!doc.querySelector('input[name=seed-ratio]') && bounds.width <= 340 &&
                tab.left >= bounds.left + fade && tab.right <= bounds.right - fade;
        });
        await manager.evaluate(() => document.querySelector('#test-sidebar').remove());
        await manager.evaluate(() => window.scrollTo(0, 700));
        await poll(manager, 'sticky server controls and categories', () =>
            window.scrollY > 300 && ['.ae-ss__version--btn', '.ae-ss input[type=search]', '.ae-ss [role=tab][aria-selected=true]']
                .every(selector => {
                    const control = document.querySelector(selector);
                    const rect = control.getBoundingClientRect();
                    return rect.top >= 0 && rect.bottom <= innerHeight &&
                        control.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
                }));
        await manager.evaluate(() => document.querySelector('.ae-ss [role=tab]').click());
        await poll(manager, 'top of general settings after switching category', () => {
            const first = document.querySelector('input[name=dir]')?.getBoundingClientRect();
            return first && first.top > document.querySelector('.ae-ss input[type=search]').getBoundingClientRect().bottom &&
                first.bottom < innerHeight;
        });
        console.log('ok   settings toolbar and categories remain usable while scrolling');
        await manager.type('.ae-ss input[type=search]', 'split');
        await poll(manager, 'search results from other categories', () =>
            !!document.querySelector('input[name=split]') && !document.querySelector('input[name=dir]'));
        await manager.$eval('input[name=split]', input => {
            input.value = '7';
            input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await manager.click('.ae-ss .ae-input-wrap__clear');
        await poll(manager, 'settings search returns to the current category', () =>
            !!document.querySelector('input[name=dir]') && !document.querySelector('input[name=split]'));
        await manager.focus('.ae-ss [role=tab][aria-selected=true]');
        await manager.keyboard.press('ArrowRight');
        await poll(manager, 'pending connection change', () => document.querySelector('input[name=split]')?.value === '7');
        await manager.focus('input[name=stream-piece-selector] + [role=combobox]');
        await manager.keyboard.press('Enter');
        await poll(manager, 'styled selection menu', () => !!document.querySelector('[role=listbox] [role=option]'));
        await manager.keyboard.press('Escape');
        await poll(manager, 'closed menu with focus restored', () =>
            !document.querySelector('[role=listbox]') && document.activeElement.matches('[role=combobox]'));
        await manager.keyboard.press('Enter');
        await manager.keyboard.press('End');
        await manager.keyboard.press('Enter');
        await poll(manager, 'new piece selector', () => document.querySelector('input[name=stream-piece-selector]').value === 'geom');
        await manager.focus('.ae-ss input[type=search]');
        await manager.keyboard.press('Enter');
        if (!await manager.$('.ae-ss__pending') || (await bravo.call('aria2.getGlobalOption')).split === '7') {
            throw new Error('Search submitted pending settings');
        }
        await manager.click('form button[type=submit]');
        await poll(manager, 'applied changes', () => !document.querySelector('.ae-ss__pending'));
        const applied = await bravo.call('aria2.getGlobalOption');
        if (applied.split !== '7' || applied['stream-piece-selector'] !== 'geom' || (await alpha.call('aria2.getGlobalOption')).split === '7') {
            throw new Error('Settings were not applied to the selected server');
        }
        console.log('ok   settings preserve edits across search and category changes and apply to the selected server');
        await poll(manager, 'one save updates both aria2 and the matching browser settings', async () => {
            const { ariaNgOptions } = await chrome.storage.local.get('ariaNgOptions');
            return ariaNgOptions.rpcOptions.split === '7' && ariaNgOptions.rpcOptions['stream-piece-selector'] === 'geom' &&
                ariaNgOptions.saveRpcOptions && Object.keys(ariaNgOptions.rpcOptions).length === 2 &&
                !!document.querySelector('[data-remember]:enabled') && !document.querySelector('dialog[open]');
        });
        console.log('ok   one click saves accepted edits for the selected server without a dialog');
        await manager.evaluate(() => { location.hash = '#!/all'; });
        await poll(manager, 'global speed limits', () => !!document.querySelector('[data-limits]:enabled'));
        await manager.click('[data-limits]');
        const quickLimit = 'dialog[open] input[name=max-overall-download-limit]:enabled';
        await poll(manager, 'download limit input', selector => !!document.querySelector(selector), quickLimit);
        await manager.$eval(quickLimit, field => {
            field.value = '2M';
            field.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await manager.click('dialog[open] button[type=submit]');
        await poll(manager, 'saved speed limit', async () => {
            const { ariaNgOptions } = await chrome.storage.local.get('ariaNgOptions');
            return !document.querySelector('dialog[open]') &&
                ariaNgOptions.rpcOptions['max-overall-download-limit'] === '2097152' && ariaNgOptions.rpcOptions.split === '7';
        });
        if ((await bravo.call('aria2.getGlobalOption'))['max-overall-download-limit'] !== '2097152') {
            throw new Error('Quick speed limit was not applied');
        }
        console.log('ok   quick limits share per-server settings and preserve previous edits');
        await manager.evaluate(() => { location.hash = '#!/new'; });
        const urls = 'textarea[name="urls"]';
        const draft = 'https://example.org/draft.zip';
        await poll(manager, 'the new task form', selector => !!document.querySelector(selector), urls);
        await manager.type(urls, draft);
        const toggle = 'form button[aria-expanded]';
        await manager.click(toggle);
        for (const [field, invalid] of [['input[type=number]', '65'], ['input[pattern]', '2X']]) {
            await manager.type(field, invalid);
            await manager.click(toggle);
            await manager.click('#later');
            await poll(manager, 'invalid download option after collapse', selector =>
                document.querySelector('form [role=alert]') && document.querySelector(selector)?.validity.valid === false, field);
            await manager.$eval(field, input => {
                input.value = '';
                input.dispatchEvent(new Event('input', { bubbles: true }));
            });
        }
        console.log('ok   collapsed download options still reject invalid connections and speed limits');
        await saveRpcInOptions(options, alpha, 'Alpha');
        await poll(manager, 'a manual reload action', () => !!document.querySelector('.banner button'));
        if (await manager.$eval(urls, input => input.value) !== draft) throw new Error('RPC change lost the draft');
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
            location.hash === '#!/task/detail/' + gid && document.querySelector('.detail h2')?.textContent === 'alpha-only.bin', alphaGid);
        if (await manager.$eval(urls, input => input.value) !== draft) throw new Error('Notification lost the draft');
        if (await options.evaluate(() => JSON.parse(localStorage.getItem('AriaNg.Options')).rpcAlias) !== 'Bravo') {
            throw new Error('Notification changed the default server');
        }
        console.log('ok   notification opens a secondary server task without changing the default or the draft');

        await addPausedTask(bravo, 'bravo-two.bin');
        await addPausedTask(bravo, 'bravo-three.bin');
        await addPausedTask(bravo, 'bravo-four.bin');
        await verifyPreview(options);
        await verifyGallery(browser, railCheck);
        await verifyConfirmation(browser, options, alpha);
        await verifyLargeQueue(browser, bravo);
        await options.evaluate(() => {
            document.getElementById('removeRpc-1').click();
            document.getElementById('save').click();
        });
        await poll(options, 'secondary server removal', () =>
            document.querySelector('#status.success') && !JSON.parse(localStorage.getItem('AriaNg.Options')).extendRpcServers.length);
        await detail.evaluate(() => location.reload());
        await poll(detail, 'an explicit error for the removed server', () =>
            !!document.querySelector('.offline'));
        await detail.close();
        console.log('ok   an obsolete notification reports a missing server');

        const pageErrors = await manager.evaluate(() => window.e2ePageErrors);
        if (pageErrors.length) throw new Error(`Manager reported errors:\n${pageErrors.join('\n')}`);
        console.log('ok   Manager pages render without script errors');

    } catch (error) {
        if (manager) await manager.screenshot({ path: path.join(ARTIFACTS_DIR, 'failure.png') }).catch(() => {});
        throw error;
    } finally {
        await browser.close();
        alpha.stop();
        bravo.stop();
    }
}

await main();
