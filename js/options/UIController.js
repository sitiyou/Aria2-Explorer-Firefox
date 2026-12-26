import Utils from '../utils.js';
import { RpcManager } from './RpcManager.js';

const SHORTCUTS_PAGE_URL = 'chrome://extensions/shortcuts';
const modes = ['LightMode', 'DarkMode', 'FollowSystem'];
const byId = id => document.getElementById(id);
const message = key => chrome.i18n.getMessage(key);
const dependencies = {
    askBeforeExport: 'contextMenus', checkClick: 'integration',
    keepAwake: 'monitorAria2', keepSilent: 'allowNotification', windowBlurClose: 'window', previewOnClick: 'window'
};

function showSection() {
    const links = Array.from(document.querySelectorAll('nav a'));
    const current = links.find(link => link.hash === location.hash) || links[0];
    for (const link of links) {
        document.querySelector(link.hash).hidden = link !== current;
        if (link === current) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
}

async function showShortcuts() {
    const commands = await chrome.commands.getAll();
    byId('commands').replaceChildren(...commands.filter(command => command.name !== '_execute_action').map(command => {
        const row = document.createElement('div');
        row.className = 'row';
        const key = document.createElement('kbd');
        key.textContent = command.shortcut || message('unassigned');
        row.append(command.description || command.name, key);
        return row;
    }));
}

export class UIController {
    #baseline;
    #original;

    constructor(settings, preferences) {
        this.preferences = preferences;
        this.config = settings.values;
        this.rpc = new RpcManager(settings);
        document.documentElement.lang = chrome.i18n.getUILanguage();
        byId('webStoreUrl').href = Utils.getWebStoreUrl();
        byId('version').textContent = 'v' + chrome.runtime.getManifest().version;
        byId('shortcuts-setting').onclick = () => openShortcuts().catch(error => alert(error.message));
        byId('colorMode').onclick = () => {
            const colorModeId = (this.config.colorModeId + 1) % modes.length;
            settings.set({ colorModeId }).catch(error => alert(error.message));
        };
        window.matchMedia('(prefers-color-scheme: dark)').onchange = () => this.setColorMode();
        if (!chrome.power?.requestKeepAwake) {
            const note = document.createElement('small');
            note.textContent = message('unsupportedKeepAwake');
            document.querySelector('label[for=keepAwake] span').append(note);
        }
        byId('settings').oninput = event => {
            event.target.setCustomValidity?.('');
            this.updateDependencies();
            this.status(this.dirty ? message('unsaved') : '', 'pending');
        };
        const refresh = () => showShortcuts().catch(error => this.status(error.message, 'error'));
        refresh();
        window.addEventListener('focus', refresh);
        showSection();
        window.addEventListener('hashchange', () => {
            showSection();
            window.scrollTo(0, 0);
        });
        byId('settings').addEventListener('invalid', event => {
            const section = event.target.closest('form > *');
            if (section?.hidden) {
                history.replaceState(null, '', '#' + section.id);
                showSection();
            }
        }, true);
    }

    status(text, state) {
        byId('status').textContent = text;
        byId('status').className = state;
    }

    snapshot() {
        return JSON.stringify([this.preferences.collect(), ...Array.from(document.querySelectorAll('form input, textarea, [aria-pressed]'),
            el => [el.id, el.value, el.checked, el.getAttribute('aria-pressed')])]);
    }

    get dirty() {
        return this.#baseline !== this.snapshot();
    }

    updateDependencies() {
        for (const [key, dependency] of Object.entries(dependencies)) {
            byId(key).disabled = !byId(dependency).checked;
        }
        if (!chrome.power?.requestKeepAwake) {
            byId('keepAwake').disabled = true;
            byId('keepAwake').checked = false;
        }
    }

    render(changes) {
        this.setColorMode();
        if (changes && (this.dirty || Object.keys(changes).every(key => key === 'colorModeId'))) return;
        for (const box of document.querySelectorAll('input[type=checkbox]')) box.checked = this.config[box.id];
        for (const area of document.querySelectorAll('textarea')) {
            area.value = this.config[area.id].join('\n');
            area.setCustomValidity('');
        }
        byId('fileSize').value = this.config.fileSize;
        byId(this.config.webUIOpenStyle).checked = true;
        byId(this.config.iconOffStyle).checked = true;
        this.updateDependencies();
        this.preferences.render(this.config);
        this.rpc.render();
        this.#baseline = this.snapshot();
        this.#original = structuredClone(this.config);
        this.#original.rpcList = this.rpc.collect();
        this.status('', '');
    }

    collect() {
        for (const field of document.querySelectorAll('#allowedSites, #blockedSites, .pattern')) {
            try {
                for (const rule of field.value.split(field.matches('.pattern') ? ',' : '\n')) Utils.compileRule(rule);
            } catch (error) {
                field.setCustomValidity(message('invalidRule'));
                field.reportValidity();
                throw error;
            }
        }
        const data = {
            ...this.preferences.collect(),
            fileSize: byId('fileSize').value,
            webUIOpenStyle: document.querySelector('[name=webUIOpenStyle]:checked').value,
            iconOffStyle: document.querySelector('[name=iconOffStyle]:checked').value,
            rpcList: this.rpc.collect()
        };
        for (const box of document.querySelectorAll('input[type=checkbox]')) data[box.id] = box.checked;
        for (const area of document.querySelectorAll('textarea')) {
            data[area.id] = [...new Set(area.value.split('\n').map(line => line.trim()).filter(Boolean))];
        }
        for (const key of Object.keys(data)) {
            const initial = JSON.stringify(this.#original[key]);
            if (initial !== JSON.stringify(this.config[key]) && initial === JSON.stringify(data[key])) delete data[key];
        }
        return data;
    }

    setColorMode() {
        const mode = this.config.colorModeId;
        const dark = mode === 1 || (mode === 2 && window.matchMedia('(prefers-color-scheme: dark)').matches);
        document.documentElement.classList.toggle('dark-mode', dark);
        byId('colorModeLabel').textContent = message(modes[mode]);
    }
}

async function openShortcuts() {
    if (Utils.isFirefox) {
        alert(chrome.i18n.getMessage('firefoxShortcutsHelp'));
        return;
    }
    const [existing] = await chrome.tabs.query({ url: SHORTCUTS_PAGE_URL });
    if (existing) {
        await chrome.windows.update(existing.windowId, { focused: true });
        await chrome.tabs.update(existing.id, { active: true });
    } else {
        const tab = await chrome.tabs.getCurrent();
        await chrome.tabs.create({ url: SHORTCUTS_PAGE_URL, openerTabId: tab.id, index: tab.index + 1 });
    }
}
