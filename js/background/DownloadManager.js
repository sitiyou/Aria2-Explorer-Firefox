import Utils from '../utils.js';
import { reportError } from '../logger.js';
import Aria2 from '../aria2.js';
import Aria2Options, { rpcHeaders, taskDefaults } from '../aria2Options.js';
import { restoreServerOptions } from '../services/ServerOptions.js';
import { downloadInBrowser } from '../browser/downloads.js';
import { getDownloadHeaders } from '../browser/cookies.js';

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
        item.multiTask ||= item.url.includes('\n');
        if (item.type === 'DOWNLOAD_VIA_BROWSER') return downloadInBrowser(item);
        item.filename ||= '';
        rpcItem ??= this.getRpcServer(item.url + item.filename);
        item.dir = rpcItem.location;
        if (this.config.askBeforeDownload || item.askBeforeDownload || item.multiTask) {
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
        const profile = await Aria2Options.profile(rpcItem.url);
        const options = await buildOptions(downloadItem, rpcItem, profile);
        const aria2 = new Aria2({ ...Utils.parseUrl(rpcItem.url), name: rpcItem.name, headers: rpcHeaders(profile) });
        let response;
        try {
            await restoreServerOptions(profile, aria2.rpcUrl, (method, ...args) => aria2.request('aria2.' + method, ...args));
            response = await aria2.addUri(downloadItem.url, options);
            if (response.error) throw response.error;
            if (!response.result) throw new Error('Missing task ID');
        } catch (error) {
            const message = error.message || '';
            const contextMessage = /unauthorized/i.test(message) ? 'Secret key is incorrect.'
                : /failed to fetch/i.test(message) ? 'Aria2 server is unreachable.' : 'Error: ' + message;
            this.notifications.notifyTaskStatus({ method: 'aria2.onExportError', source: aria2, contextMessage });
            return false;
        } finally {
            aria2.closeSocket();
        }

        const filename = downloadItem.filename || Utils.getFileNameFromUrl(downloadItem.url);
        this.notifications.notifyTaskStatus({
            method: 'aria2.onExportSuccess', source: aria2, gid: response.result,
            contextMessage: Utils.formatFilepath(options.dir) + filename
        });
        return true;
    }
}

async function buildOptions(downloadItem, rpcItem, profile) {
    const options = taskDefaults(profile, /^magnet:/i.test(downloadItem.url) ? 'torrent' : 'capture');
    if (!/^magnet:/i.test(downloadItem.url)) {
        options.header = await getDownloadHeaders(downloadItem, rpcItem, options.header);
        const referer = downloadItem.requestReferrer ?? downloadItem.referrer;
        if (referer) options.referer = referer;
    }
    if (downloadItem.filename) options.out = downloadItem.filename;
    if (downloadItem.dir) options.dir = downloadItem.dir;
    return Object.assign(options, downloadItem.options);
}
