import Utils from '../utils.js';

export function showNotification(content, id = 'NID_DEFAULT') {
    const options = { type: 'basic', iconUrl: 'images/logo64.png', requireInteraction: false, ...content };
    if (Utils.isFirefox) {
        if (options.contextMessage) options.message += '\n' + options.contextMessage;
        delete options.contextMessage;
        delete options.buttons;
        delete options.requireInteraction;
        delete options.silent;
    }
    return chrome.notifications.create(id, options);
}
