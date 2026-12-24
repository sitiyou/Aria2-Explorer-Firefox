import Utils from '../utils.js';
import Aria2 from '../aria2.js';
import { reportError } from '../logger.js';

export class MonitorManager {
    #servers = [];
    #timer;

    constructor(config, capture, notifications, animation) {
        this.config = config;
        this.capture = capture;
        this.notifications = notifications;
        this.animation = animation;
    }

    sync() {
        clearTimeout(this.#timer);
        for (const server of this.#servers) {
            server.unRegMessageHandler(this.notifications.notifyTaskStatus);
            server.closeSocket();
        }
        this.#servers = [];
        this.capture.setAvailable(true);
        chrome.power?.releaseKeepAwake();
        if (!this.config.monitorAria2) {
            return Promise.all([chrome.action.setBadgeText({ text: '' }), chrome.action.setTitle({ title: '' })]);
        }

        const servers = Utils.compactRpcList(this.config.rpcList);
        for (const { url, name } of this.config.monitorAll ? servers : servers.slice(0, 1)) {
            const server = new Aria2({ ...Utils.parseUrl(url), name });
            server.regMessageHandler(this.notifications.notifyTaskStatus);
            this.#servers.push(server);
        }
        this.#poll(this.#servers);
    }

    async #poll(servers) {
        let delay = 3000;
        try {
            const stats = await Promise.allSettled(servers.map(async server => {
                server.openSocket();
                const response = await server.getGlobalStat();
                if (response.error) throw response.error;
                return response.result;
            }));
            if (servers !== this.#servers) return;
            this.capture.setAvailable(stats[0].status === 'fulfilled');
            if (await this.#display(stats)) delay = 1000;
        } catch (error) {
            reportError('Monitor update failed', error);
        } finally {
            if (servers === this.#servers) this.#timer = setTimeout(() => this.#poll(servers), delay);
        }
    }

    async #display(stats) {
        let connected = 0, localConnected = 0;
        let active = 0, stopped = 0, waiting = 0, uploadSpeed = 0, downloadSpeed = 0;
        for (const [i, stat] of stats.entries()) {
            if (stat.status !== 'fulfilled') continue;
            connected++;
            if (this.#servers[i].isLocalhost) localConnected++;
            const result = stat.value;
            active += Number(result.numActive);
            stopped += Number(result.numStopped);
            waiting += Number(result.numWaiting);
            uploadSpeed += Number(result.uploadSpeed);
            downloadSpeed += Number(result.downloadSpeed);
            const percent = Number(result.percentActive);
            if (i === 0 && percent) this.animation.start('Progress', percent / 100);
        }
        if (active && this.config.keepAwake && localConnected) chrome.power?.requestKeepAwake('system');
        else chrome.power?.releaseKeepAwake();
        if (!active && waiting) this.animation.start('Pause');

        const disconnected = stats.length - connected;
        const errorMessage = /unauthorized/i.test(stats[0].reason?.message)
            ? 'Secret key is incorrect' : 'Aria2 server is unreachable';
        let bgColor = 'green', textColor = 'white', text = '', title = '';
        let connectedStr = chrome.i18n.getMessage("connected");
        let disconnectedStr = chrome.i18n.getMessage("disconnected");
        if (this.config.monitorAll) title = `${connectedStr}: ${connected} ${disconnectedStr}: ${disconnected}\n`
        if (connected > 0) {
            if (!this.config.badgeText) {
                text = '';
            } else if (active > 0) {
                bgColor = (this.config.monitorAll && connected < this.#servers.length) ? '#0077cc' : 'green';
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
                title += `Failed to connect with ${this.#servers[0].name}. ${errorMessage}.`;
        }

        await Promise.all([
            chrome.action.setBadgeTextColor?.({ color: textColor }),
            chrome.action.setBadgeBackgroundColor({ color: bgColor }),
            chrome.action.setBadgeText({ text }),
            chrome.action.setTitle({ title })
        ]);
        return active > 0;
    }
}
