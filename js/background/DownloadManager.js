import Utils from '../utils.js';
import Aria2 from '../aria2.js';
import Aria2Options from '../aria2Options.js';
import { downloadInBrowser } from '../browser/downloads.js';
import { getDownloadHeaders } from '../browser/cookies.js';
import { reportError } from '../logger.js';

export const pendingConfirmation = Symbol('pendingConfirmation');

export class DownloadManager {
    constructor(config, ui, notifications) {
        this.config = config;
        this.ui = ui;
        this.notifications = notifications;
    }

    getRpcServer(url) {
        const { rpcList } = this.config;
        for (const server of rpcList.slice(1)) {
            if (server.pattern !== '*' && server.pattern.split(',').some(pattern => Utils.matchRule(url, pattern))) {
                return server;
            }
        }
        return Utils.defaultRpc(rpcList);
    }

    async download(item, rpcItem, captureId) {
        if (!item?.url) throw new TypeError('Missing download URL');
        item.multiTask ??= item.url.includes('\n');
        if (item.type === 'DOWNLOAD_VIA_BROWSER') return downloadInBrowser(item);
        item.filename ||= '';
        rpcItem ??= this.getRpcServer(item.url + item.filename);
        item.dir = rpcItem.location;
        if (this.config.askBeforeDownload || item.multiTask) {
            try {
                await this.ui.launchUI(item, rpcItem, captureId);
                return pendingConfirmation;
            } catch (error) {
                reportError('Opening the download confirmation failed', error);
                return false;
            }
        }
        return this.send2Aria(item, rpcItem);
    }

    async send2Aria(downloadItem, rpcItem) {
        const options = await buildOptions(downloadItem, rpcItem);
        const aria2 = new Aria2({ ...Utils.parseUrl(rpcItem.url), name: rpcItem.name });
        let response;
        try {
            response = await aria2.addUri(downloadItem.url, options);
            if (response.error) throw response.error;
        } catch (error) {
            const message = error.message || '';
            const contextMessage = /unauthorized/i.test(message) ? 'Secret key is incorrect.'
                : /failed to fetch/i.test(message) ? 'Aria2 server is unreachable.' : 'Error: ' + message;
            this.notifications.notifyTaskStatus({ method: 'aria2.onExportError', source: aria2, contextMessage });
            return false;
        }

        applyGlobalOptions(aria2, rpcItem.url).catch(error => reportError('Updating global options failed', error));
        const filename = downloadItem.filename || Utils.getFileNameFromUrl(downloadItem.url);
        this.notifications.notifyTaskStatus({
            method: 'aria2.onExportSuccess', source: aria2, gid: response.result,
            contextMessage: Utils.formatFilepath(options.dir) + filename
        });
        return true;
    }
}

async function applyGlobalOptions(aria2, url) {
    const options = await Aria2Options.getGlobalOnlyOptions(url);
    if (Object.keys(options).length) {
        const response = await aria2.setGlobalOptions(options);
        if (response.error) throw response.error;
    }
}

async function buildOptions(downloadItem, rpcItem) {
    const headers = await getDownloadHeaders(downloadItem, rpcItem);
    const options = await Aria2Options.getUriTaskOptions(rpcItem.url);
    if (options.header) {
        const configured = options.header.split(/\r?\n/).filter(h => !/^(cookie|user-agent|connection):/i.test(h));
        const names = new Set(configured.map(h => h.split(':', 1)[0].toLowerCase()));
        options.header = headers.filter(h => !names.has(h.split(':', 1)[0].toLowerCase())).concat(configured);
    } else {
        options.header = headers;
    }
    const referer = downloadItem.requestReferrer ?? downloadItem.referrer;
    if (referer) options.referer = referer;
    if (downloadItem.filename) options.out = downloadItem.filename;
    if (downloadItem.dir) options.dir = downloadItem.dir;
    return Object.assign(options, downloadItem.options);
}
