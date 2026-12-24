const frame = document.getElementById('ariang');
frame.src = 'ariang/index.html' + location.search + location.hash;

if (chrome.tabs.getZoomSettings) {
    chrome.tabs.getZoomSettings(({ defaultZoomFactor } = {}) => {
        if (chrome.runtime.lastError) {
            console.warn(chrome.runtime.lastError.message);
            return;
        }
        if (defaultZoomFactor > 0 && defaultZoomFactor !== 1) {
            frame.style.width = Math.floor(frame.offsetWidth / defaultZoomFactor) + 'px';
            frame.style.height = Math.floor(frame.offsetHeight / defaultZoomFactor) + 'px';
        }
    });
}
