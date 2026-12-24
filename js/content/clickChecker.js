// Track configurations
const configs = {
    integration: false,
    captureMagnet: false,
    checkClick: false
};

// Initialize settings from storage
chrome.storage.local.get(['integration', 'captureMagnet', 'checkClick']).then((res) => {
    Object.assign(configs, res);
});

// Keep settings in sync
chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
        for (const [key, { newValue }] of Object.entries(changes)) {
            if (key in configs) {
                configs[key] = newValue;
            }
        }
    }
});

/**
 * Extract magnet URL from click event target or its ancestors
 *
 * @param {MouseEvent} event
 * @returns {string|null}
 */
function getMagnetUrl(event) {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    for (const el of path) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE) continue;
        const href = el.getAttribute?.('href') || (typeof el.href === 'string' ? el.href : el.href?.baseVal);
        if (href && /^magnet:/i.test(href.trim())) {
            return href.trim();
        }
    }
    const anchor = event.target?.closest ? event.target.closest('a[href], area[href]') : null;
    if (anchor) {
        const href = anchor.getAttribute('href') || (typeof anchor.href === 'string' ? anchor.href : anchor.href?.baseVal);
        if (href && /^magnet:/i.test(href.trim())) {
            return href.trim();
        }
    }
    return null;
}

let previousAlt = false;
let released = false;

function syncAlt(pressed) {
    if (!pressed && !previousAlt) return;
    previousAlt = pressed;
    released = false;
    chrome.runtime.sendMessage({
        type: 'CLICK_EVENT', data: { altKeyPressed: pressed }
    }).catch(() => console.error('Could not update Alt click state'));
}

window.addEventListener('keyup', event => {
    if (previousAlt && event.key === 'Alt') released = true;
}, true);

window.addEventListener('blur', () => {
    if (released) syncAlt(false);
});

document.addEventListener('click', event => {
    if (!configs.integration) return;
    const magnetUrl = configs.captureMagnet && getMagnetUrl(event);
    if (!magnetUrl) {
        if (configs.checkClick) syncAlt(event.altKey);
        return;
    }
    syncAlt(false);
    if (configs.checkClick && event.altKey) return;
    event.preventDefault();
    event.stopPropagation();

    chrome.runtime.sendMessage({
        type: 'DOWNLOAD',
        data: { url: magnetUrl, filename: '', referrer: window.location.href }
    }).then(response => {
        if (!response?.success) console.error('Magnet download failed');
    }, () => console.error('Could not send magnet download'));
}, true);
