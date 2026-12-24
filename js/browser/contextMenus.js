import Utils from '../utils.js';

function call(method, ...args) {
    return new Promise((resolve, reject) => {
        chrome.contextMenus[method](...args, () => {
            const error = chrome.runtime.lastError;
            if (error) reject(new Error(error.message));
            else resolve();
        });
    });
}

export function isMissingMenu(error) {
    return /cannot find menu item|could not find any menu item|no menu item with id/i.test(error.message);
}

async function resetChromiumRoots(items) {
    const key = chrome.extension.inIncognitoContext ? 'privateMenuRoots' : 'menuRoots';
    const stored = await chrome.storage.session.get(key);
    for (const id of stored[key] || []) {
        try {
            await call('remove', id);
        } catch (error) {
            if (!isMissingMenu(error)) throw error;
        }
    }
    const roots = items.filter(item => !item.parentId).map(item => item.id);
    await chrome.storage.session.set({ [key]: roots });
}

export async function replaceMenus(items) {
    if (Utils.isFirefox) await call('removeAll');
    else await resetChromiumRoots(items);
    for (const item of items) await call('create', item);
}

export function updateMenu(id, props) {
    return call('update', id, props);
}
