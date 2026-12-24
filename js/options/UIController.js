import Utils from '../utils.js';
import { RpcManager } from './RpcManager.js';

const SHORTCUTS_PAGE_URL = "chrome://extensions/shortcuts";

const ColorModeList = [
    { name: 'light', icon: 'fa-sun', title: 'LightMode' },
    { name: 'dark', icon: 'fa-moon', title: 'DarkMode' },
    { name: 'system', icon: 'fa-circle-half-stroke', title: 'FollowSystem' }
];

const OptionDeps = {
    askBeforeExport: 'contextMenus',
    checkClick: 'integration',
    keepAwake: 'monitorAria2',
    keepSilent: 'allowNotification'
}

export class UIController {
    constructor(settings) {
        this.config = settings.values;
        this.rpc = new RpcManager(settings);
        Utils.localizeHtmlPage();
        $('#webStoreUrl').prop('href', Utils.getWebStoreUrl());
        $('#version').text('v' + chrome.runtime.getManifest().version);
        $('#shortcuts-setting').on('click', () => openShortcuts().catch(error => alert(error.message)));
        $('#colorMode').on('click', () => {
            const colorModeId = (this.config.colorModeId + 1) % ColorModeList.length;
            settings.set({ colorModeId }).catch(error => alert(error.message));
        });
        window.matchMedia('(prefers-color-scheme: dark)').onchange = () => this.setColorMode();
        for (const dependency of Object.values(OptionDeps)) {
            $('#' + dependency).on('change', () => this.updateDependencies());
        }
        if (!chrome.power?.requestKeepAwake) {
            $('label[for=keepAwake]').append($('<small>').addClass('unsupported-capability d-block text-muted')
                .text(chrome.i18n.getMessage('unsupportedKeepAwake')));
        }
    }

    updateDependencies() {
        for (const [dependent, dependency] of Object.entries(OptionDeps)) {
            $('#' + dependent).prop('disabled', !$('#' + dependency).prop('checked'));
        }
        if (!chrome.power?.requestKeepAwake) $('#keepAwake').prop('disabled', true).prop('checked', false);
    }

    render(changes) {
        this.setColorMode();
        if (changes && Object.keys(changes).every(key => key === 'colorModeId')) return;
        for (const checkbox of $('input[type=checkbox]')) checkbox.checked = this.config[checkbox.id];
        for (const textarea of $('textarea')) textarea.value = this.config[textarea.id].join('\n');
        $('#fileSize').val(this.config.fileSize);
        $('#' + this.config.webUIOpenStyle).prop('checked', true);
        $('#' + this.config.iconOffStyle).prop('checked', true);
        this.updateDependencies();
        this.rpc.render();
    }

    collect() {
        const data = {
            fileSize: $('#fileSize').val(),
            webUIOpenStyle: $('[name=webUIOpenStyle]:checked').val(),
            iconOffStyle: $('[name=iconOffStyle]:checked').val(),
            rpcList: this.rpc.collect()
        };
        for (const checkbox of $('input[type=checkbox]')) data[checkbox.id] = checkbox.checked;
        for (const textarea of $('textarea')) {
            data[textarea.id] = [...new Set(textarea.value.trim().split('\n').filter(Boolean))];
        }
        return data;
    }

    setColorMode() {
        const mode = ColorModeList[this.config.colorModeId];
        const dark = mode.name === 'dark' ||
            (mode.name === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
        $('html').toggleClass('dark-mode', dark);
        $('#colorMode .fa').removeClass('fa-moon fa-sun fa-circle-half-stroke')
            .addClass(mode.icon).attr('title', chrome.i18n.getMessage(mode.title));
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
