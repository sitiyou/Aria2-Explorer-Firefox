import { DefaultAriaNgOptions } from "./config.js";

class Utils {
    static isFirefox = typeof browser !== 'undefined' && typeof browser.runtime?.getBrowserInfo === 'function';
    /**
    * export rpc list to ariaNG options
    * 
    * @param {array} rpcList - The RPC URL list.
    * @param {object} ariaNgOptions - The ariaNG options object
    * @return {object} The ariaNG options with new RPC list
    */
    static exportRpcToAriaNg(rpcList, ariaNgOptions) {

        const options = ariaNgOptions && Object.keys(ariaNgOptions).length
            ? structuredClone(ariaNgOptions) : structuredClone(DefaultAriaNgOptions);
        const saved = [options, ...(options.extendRpcServers ?? [])];
        const servers = this.compactRpcList(rpcList).map((server, index) => {
            const { rpcUrl, secretKey } = this.parseUrl(server.url);
            const previous = saved.find(item => this.ariaNgEndpoint(item) === rpcUrl);
            const url = new URL(rpcUrl);
            const result = {
                rpcAlias: server.name, protocol: url.protocol.slice(0, -1), rpcHost: url.hostname,
                rpcPort: url.port, rpcInterface: url.pathname.slice(1),
                secret: this.encodeAriaNgSecret(secretKey),
                httpMethod: previous?.httpMethod ?? 'POST',
                rpcRequestHeaders: previous?.rpcRequestHeaders ?? '',
                rpcOptions: previous?.rpcOptions ?? {},
                saveRpcOptions: previous?.saveRpcOptions ?? DefaultAriaNgOptions.saveRpcOptions,
                settingHistory: previous?.settingHistory ?? {}
            };
            if (previous?.rpcOptionsRevision) {
                result.rpcOptionsRevision = previous.rpcOptionsRevision;
            }
            if (index) result.rpcId = previous?.rpcId || this.generateUid();
            return result;
        });
        delete options.rpcOptionsRevision;
        return Object.assign(options, servers[0], { extendRpcServers: servers.slice(1) });
    }

    // AriaNg's angular-utf8-base64 encodes each UTF-16 code unit separately, including surrogate pairs.
    static encodeAriaNgSecret(value) {
        let bytes = '';
        for (let i = 0; i < value.length; i++) {
            const code = value.charCodeAt(i);
            if (code < 128) bytes += value[i];
            else if (code < 2048) bytes += String.fromCharCode(192 | code >> 6, 128 | code & 63);
            else bytes += String.fromCharCode(224 | code >> 12, 128 | code >> 6 & 63, 128 | code & 63);
        }
        return btoa(bytes);
    }

    static ariaNgEndpoint(server) {
        if (!server.rpcHost) return;
        const port = server.rpcPort ? ':' + server.rpcPort : '';
        return server.protocol + '://' + server.rpcHost + port + '/' + server.rpcInterface;
    }

    static async rpcKey(endpoint) {
        const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
        return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
    }

    static compileRule(rule) {
        return new RegExp('^(?:' + rule.trim().replaceAll('*', '.*') + ')$', 'i');
    }

    static matchRule(value, rule) {
        return Boolean(value && rule.trim() && this.compileRule(rule).test(value));
    }

    static siteDecision({ allowedSites, blockedSites }, extensionId, hosts = []) {
        for (const sources of [[extensionId], hosts]) {
            const matches = rule => sources.some(source => this.matchRule(source, rule));
            if (allowedSites.some(matches)) return 'allow';
            if (blockedSites.some(matches)) return 'block';
        }
        return 'none';
    }

    static defaultRpc(rpcList) {
        return rpcList.find(server => server.pattern === '*') || rpcList[0];
    }

    static compactRpcList(rpcList) {
        if (!rpcList?.length) return [];
        const seen = new Set();
        return [this.defaultRpc(rpcList), ...rpcList].filter(server => {
            const key = new URL(server.url).href;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    static generateUid() {
        let sourceId = "Aria2e" + '_' + Math.round(new Date().getTime() / 1000) + '_' + Math.random();
        let hashedId = btoa(sourceId);
        return hashedId;
    }

    /**
     *  Get a human readable speed string
     * 
     * @param {string} speed A byte/s format speed string
     * @return {string} A readable speed string  
     */
    static getReadableSpeed(speed) {
        let unit = "";
        speed = parseInt(speed);
        if (speed >= 1024 * 1024) {
            speed /= 1024 * 1024;
            unit = " MB/s";
        } else if (speed >= 1024) {
            speed /= 1024;
            unit = " KB/s";
        } else if (speed >= 0) {
            unit = " B/s";
            return speed + unit;
        }
        return speed.toFixed(2) + unit;
    }

    /**
     * extract secret key from rpc url
     * 
     * @param {string} url Full RPC URL with secret key
     * @return {object} An object contains RPC URL and secret key
     */
    static parseUrl(url) {
        let rpcUrl, secretKey;
        try {
            let urlObject = new URL(url);
            rpcUrl = urlObject.origin + urlObject.pathname;
            secretKey = decodeURIComponent(urlObject.password);
        } catch (error) {
            throw new TypeError('Invalid RPC URL');
        }
        return { rpcUrl, secretKey };
    }

    /**
     * Inflate rpc url with secret key
     * 
     * @param {string} secretKey
     * @param {string} rpcUrl
     * @return {string} RPC URL with secret key
     */
    static combineUrl(secretKey, rpcUrl) {
        let url = null;
        try {
            url = new URL(rpcUrl);
            if (secretKey) {
                url.username = "token";
                url.password = encodeURIComponent(secretKey);
            }
        } catch (error) {
            throw new TypeError('Invalid RPC URL');
        }
        return url.toString();
    }

    static localizeHtmlPage() {
        // Localize by replacing __MSG_***__ meta tags
        let objects = document.getElementsByTagName('html');
        for (const obj of objects) {
            let walker = document.createTreeWalker(obj, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null, false);
            let node;

            while (node = walker.nextNode()) {
                if (node.nodeType === Node.TEXT_NODE) {
                    let matches = node.nodeValue.match(/__MSG_(\w+)__/g);
                    if (matches) {
                        let newValue = node.nodeValue;
                        for (let match of matches) {
                            let messageName = match.slice(6, -2); // remove __MSG_ and __
                            let messageValue = chrome.i18n.getMessage(messageName);
                            newValue = newValue.replace(match, messageValue);
                        }
                        node.nodeValue = newValue;
                    }
                } else if (node.nodeType === Node.ELEMENT_NODE) {
                    for (const attr of node.attributes) {
                        let matches = attr.value.match(/__MSG_(\w+)__/g);
                        if (matches) {
                            let newValue = attr.value;
                            for (let match of matches) {
                                let messageName = match.slice(6, -2); // remove __MSG_ and __
                                let messageValue = chrome.i18n.getMessage(messageName);
                                newValue = newValue.replace(match, messageValue);
                            }
                            attr.value = newValue;
                        }
                    }
                }
            }
        }
    }

    /**
     * Format a given filepath 
     * @param {string} location the filepath string
     * @param {bool} isDirectory whether the input is a directory, default is true
     * @return {string}
     */
    static formatFilepath(location, isDirectory = true) {
        if (!location || typeof location !== "string") return '';

        const winDelimiter = '\\', unixDelimiter = '/';
        let eol = '';

        if (location.startsWith(unixDelimiter)) { // unix-liked platform
            eol = unixDelimiter;
            location = location.replaceAll(winDelimiter, unixDelimiter).replaceAll('//', '/');
        } else {                                // windows platform
            eol = winDelimiter;
            location = location.replaceAll(unixDelimiter, winDelimiter).replaceAll('\\\\', '\\');
            location = location[0].toUpperCase() + location.slice(1);
        }
        if (isDirectory && !location.endsWith(eol))
            location = location + eol;

        return location
    }

    static validateFilePath(filePath) {
        let regexp = ''
        if (filePath.startsWith('/')) {
            regexp = /^\/([^\s?*"'\\:;|<>/]+\/?)*$/;
        }
        else {
            regexp = /^([a-zA-Z]:\\?)((?<=\\)[^<>/\\?*":|]+\\?)*$/;
        }
        return regexp.test(filePath);
    }

    static validateRpcUrl(rpcUrl) {
        try {
            var url = new URL(rpcUrl);
            decodeURIComponent(url.password);
        } catch (error) {
            return "INVALID";
        }
        if (url.pathname.length < 2) return "INVALID";
        if (!/^(http|ws)s?:$/.test(url.protocol)) return "INVALID";
        if (!Utils.isLocalhost(rpcUrl) && /^(http|ws):$/.test(url.protocol)) return "WARNING"
        return "VALID";
    }

    static getWebStoreUrl() {
        let id = chrome.runtime.id;
        if (Utils.isFirefox) return 'https://addons.mozilla.org/firefox/';
        if (/Edg/.test(navigator.userAgent))
            return "https://microsoftedge.microsoft.com/addons/detail/" + id;
        else
            return "https://chromewebstore.google.com/detail/" + id;
    }

    /**
     * Get file name from a url
     * @param {string} url 
     * @return {string} filename
     */
    static getFileNameFromUrl(url) {
        try {
            url = new URL(url);
        } catch (error) {
            return '';
        }
        if (url.pathname.length < 2) return '';
        let paths = url.pathname.split('/');
        return paths[paths.length - 1]
    }

    /**
     * Check whether a host of url is localhost
     * @param {string} url 
     * @return {bool} result
     */
    static isLocalhost(url) {
        try {
            var u = new URL(url);
        } catch (error) {
            return false;
        }
        return u.hostname == "[::1]" || u.hostname == "127.0.0.1" || u.hostname.toLowerCase() == "localhost"
    }

    /**
     * Return the OS platform name
     * @return {string} OS platform name
     */
    static getPlatform() {
        if (navigator.userAgentData?.platform) return navigator.userAgentData.platform;
        if (/Win/.test(navigator.userAgent)) return 'Windows';
        if (/Mac/.test(navigator.userAgent)) return 'macOS';
        return 'Linux';
    }
}

export default Utils;
