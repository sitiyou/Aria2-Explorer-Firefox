import { DefaultConfigs } from '../config.js';
import Utils from '../utils.js';
import { reportError } from '../logger.js';

const listPage = value => ['all', 'downloading', 'waiting', 'stopped'].includes(value);
const destination = value => ['default', 'all', 'downloading', 'waiting', 'detail'].includes(value);
const validators = {
    managerStartPage: listPage,
    managerAfterNew: destination,
    managerAfterRetry: destination,
    managerTitle: value => typeof value === 'string' && value.length <= 160 && !/[\r\n]/.test(value),
    managerSort: value => value && typeof value === 'object' && !Array.isArray(value) &&
        Object.entries(value).every(([page, order]) => listPage(page) &&
            typeof order === 'string' && /^(default|name|size|progress|remaining|download|upload):(asc|desc)$/.test(order)),
    fileSize: value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') &&
        Number.isFinite(Number(value)) && Number(value) >= 0,
    managerLanguage: value => ['auto', 'en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'fr', 'es', 'it', 'ru', 'uk', 'cs'].includes(value),
    managerRefreshInterval: value => ['1000', '1500', '3000', '5000', '10000'].includes(value),
    colorModeId: value => [0, 1, 2].includes(value),
    iconOffStyle: value => ['Grey', 'Dark', 'Dusk'].includes(value),
    webUIOpenStyle: value => ['tab', 'window', 'popup', 'sidePanel'].includes(value),
    rpcList: value => Array.isArray(value) && value.length > 0 && value.every(server =>
        typeof server?.name === 'string' && server.name.trim() &&
        Utils.validateRpcUrl(server.url) !== 'INVALID' && typeof server.pattern === 'string'),
    ariaNgOptions: value => value && typeof value === 'object' && !Array.isArray(value)
};

function validateRules(data) {
    for (const key of ['allowedSites', 'blockedSites']) {
        data[key]?.forEach(rule => Utils.compileRule(rule));
    }
    data.rpcList?.forEach(server => server.pattern.split(',').forEach(rule => Utils.compileRule(rule)));
}

export function validateSettings(data) {
    const result = {};
    for (const [key, initial] of Object.entries(DefaultConfigs)) {
        if (!Object.hasOwn(data, key)) continue;
        const value = data[key];
        const valid = validators[key] ? validators[key](value) : Array.isArray(initial)
            ? Array.isArray(value) && value.every(item => typeof item === 'string')
            : typeof value === typeof initial;
        if (!valid) throw new TypeError(`Invalid setting: ${key}`);
        result[key] = value;
    }
    return structuredClone(result);
}

export class ConfigService {
    values = structuredClone(DefaultConfigs);
    #listeners = new Set();
    #pending = {};

    constructor() {
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area !== 'local') return;
            const updates = {};
            for (const [key, change] of Object.entries(changes)) {
                if (!Object.hasOwn(DefaultConfigs, key)) continue;
                updates[key] = change.newValue === undefined ? DefaultConfigs[key] : change.newValue;
            }
            if (this.#pending) Object.assign(this.#pending, updates);
            else this.#apply(validateSettings(updates));
        });
        this.ready = chrome.storage.local.get(Object.keys(DefaultConfigs)).then(stored => {
            Object.assign(this.values, validateSettings({ ...stored, ...this.#pending }));
            this.#pending = null;
        });
    }

    subscribe(listener) {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    }

    #apply(updates) {
        const changes = {};
        for (const [key, value] of Object.entries(updates)) {
            const oldValue = this.values[key];
            if (JSON.stringify(oldValue) === JSON.stringify(value)) continue;
            changes[key] = { oldValue, newValue: value };
            this.values[key] = value;
        }
        if (!Object.keys(changes).length) return;
        for (const listener of this.#listeners) {
            try {
                listener(changes);
            } catch (error) {
                reportError('Settings change handler failed', error);
            }
        }
    }

    async set(data) {
        const updates = validateSettings(data);
        validateRules(updates);
        await this.ready;
        await chrome.storage.local.set(updates);
        this.#apply(updates);
    }

    async reset() {
        await chrome.storage.local.clear();
        await chrome.storage.local.set(DefaultConfigs);
    }
}
