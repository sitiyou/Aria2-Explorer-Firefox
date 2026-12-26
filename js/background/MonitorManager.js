import Utils from '../utils.js';
import Aria2 from '../aria2.js';
import { rpcHeaders } from '../aria2Options.js';
import { profileFor } from '../services/ServerOptions.js';
import { reportError } from '../logger.js';

export class MonitorManager {
    #nodes = [];
    #renderTimer;

    constructor(config, capture, notifications, animation) {
        this.config = config;
        this.capture = capture;
        this.notifications = notifications;
        this.animation = animation;
    }

    sync() {
        clearTimeout(this.#renderTimer);
        this.#renderTimer = null;
        for (const { server, timer } of this.#nodes) {
            clearTimeout(timer);
            server.unRegMessageHandler(this.notifications.notifyTaskStatus);
            server.closeSocket();
        }
        this.#nodes = [];
        this.capture.setAvailable(true);
        chrome.power?.releaseKeepAwake();
        if (!this.config.monitorAria2) {
            return Promise.all([chrome.action.setBadgeText({ text: '' }), chrome.action.setTitle({ title: '' })]);
        }

        const servers = Utils.compactRpcList(this.config.rpcList);
        for (const { url, name } of this.config.monitorAll ? servers : servers.slice(0, 1)) {
            const remote = Utils.parseUrl(url);
            const server = new Aria2({ ...remote, name, headers: rpcHeaders(profileFor(this.config.ariaNgOptions, remote.rpcUrl)) });
            server.regMessageHandler(this.notifications.notifyTaskStatus);
            this.#nodes.push({ server, retryDelay: 0 });
        }
        for (const node of this.#nodes) this.#poll(node);
    }

    async #poll(node) {
        const { server } = node;
        try {
            if (!Object.keys(server.headers).length) server.openSocket();
            const response = await server.getGlobalStat();
            if (response.error) throw response.error;
            if (!response.result) throw new Error('Invalid RPC response');
            node.result = response.result;
            node.error = null;
            node.retryDelay = 0;
        } catch (error) {
            if (!this.#nodes.includes(node)) return;
            server.closeSocket();
            node.result = null;
            node.error = error;
            const limit = server.isLocalhost ? 15000 : 30000;
            node.retryDelay = Math.min(node.retryDelay * 2 || 3000, limit);
        }
        if (!this.#nodes.includes(node)) return;
        const delay = node.retryDelay || (Number(node.result.numActive) > 0 ? 1000 : 3000);
        node.timer = setTimeout(() => this.#poll(node), delay);
        if (node === this.#nodes[0]) this.capture.setAvailable(!!node.result);
        if (this.#renderTimer == null) {
            this.#renderTimer = setTimeout(() => {
                this.#renderTimer = null;
                this.#display().catch(error => reportError('Monitor update failed', error));
            }, 30);
        }
    }

    async #display() {
        const stats = this.#nodes;
        if (!stats.some(node => node.result) && stats.some(node => node.result === undefined)) return;
        let connected = 0, localConnected = 0;
        let active = 0, stopped = 0, waiting = 0, uploadSpeed = 0, downloadSpeed = 0;
        for (const [i, stat] of stats.entries()) {
            if (!stat.result) continue;
            connected++;
            if (stat.server.isLocalhost) localConnected++;
            const result = stat.result;
            active += Number(result.numActive) || 0;
            stopped += Number(result.numStopped) || 0;
            waiting += Number(result.numWaiting) || 0;
            uploadSpeed += Number(result.uploadSpeed) || 0;
            downloadSpeed += Number(result.downloadSpeed) || 0;
            const percent = Number(result.percentActive);
            if (i === 0 && active && percent > 0 && percent <= 100) this.animation.start('Progress', percent / 100);
        }
        if (active && this.config.keepAwake && localConnected) chrome.power?.requestKeepAwake('system');
        else chrome.power?.releaseKeepAwake();
        if (!active && waiting) this.animation.start('Pause');

        const disconnected = stats.filter(node => node.result === null).length;
        const errorMessage = /unauthorized/i.test(stats[0].error?.message)
            ? 'Secret key is incorrect' : 'Aria2 server is unreachable';
        let bgColor = 'green', textColor = 'white', text = '', title = '';
        let connectedStr = chrome.i18n.getMessage("connected");
        let disconnectedStr = chrome.i18n.getMessage("disconnected");
        if (this.config.monitorAll) title = `${connectedStr}: ${connected} ${disconnectedStr}: ${disconnected}\n`
        if (connected > 0) {
            if (!this.config.badgeText) {
                text = '';
            } else if (active > 0) {
                bgColor = (this.config.monitorAll && connected < stats.length) ? '#0077cc' : 'green';
                text = active.toString();
            } else if (waiting > 0) {
                bgColor = '#AAA';
                text = waiting.toString();
            } else {
                textColor = '#666';
                bgColor = '#E1EEF5';
                text = '0';
            }
            uploadSpeed = Utils.getReadableSpeed(uploadSpeed);
            downloadSpeed = Utils.getReadableSpeed(downloadSpeed);
            let uploadStr = chrome.i18n.getMessage("upload");
            let downloadStr = chrome.i18n.getMessage("download");
            let waitStr = chrome.i18n.getMessage("wait");
            let finishStr = chrome.i18n.getMessage("finish");
            title += `${downloadStr}: ${active}  ${waitStr}: ${waiting}  ${finishStr}: ${stopped}\n${uploadStr}: ${uploadSpeed}  ${downloadStr}: ${downloadSpeed}`;
        } else {
            bgColor = "#A83030";
            text = 'E';
            if (this.config.monitorAll)
                title += 'No Aria2 server is reachable.';
            else
                title += `Failed to connect with ${stats[0].server.name}. ${errorMessage}.`;
        }

        await Promise.all([
            chrome.action.setBadgeTextColor?.({ color: textColor }),
            chrome.action.setBadgeBackgroundColor({ color: bgColor }),
            chrome.action.setBadgeText({ text }),
            chrome.action.setTitle({ title })
        ]);
    }
}
