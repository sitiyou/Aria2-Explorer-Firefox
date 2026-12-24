import Utils from "./utils.js";
import { reportError } from './logger.js';

const SOCKET_TIMEOUT = 8 * 1000;
const DEFAULT_ARIA2 = { name: "Aria2", rpcUrl: "http://localhost:6800/jsonrpc", secretKey: '' };

class Aria2 {
    static RequestId = 0;

    #isLocalhost;
    #messageHandlers;
    #pendingRequests;
    #socket;
    #retrySocketAt = 0;

    /**
     * @param {object} Aria2 
     * @param {string} Aria2.name
     * @param {string} Aria2.rpcUrl 
     * @param {string} Aria2.secretKey
     */
    constructor(aria2 = DEFAULT_ARIA2) {
        Object.assign(this, aria2);
        this.#isLocalhost = Utils.isLocalhost(this.rpcUrl);
        this.#messageHandlers = new Set();
        this.#pendingRequests = new Map(); // Used to manage pending RPC requests
        this.#socket = null;
    }

    get sid() {
        return Aria2.RequestId++;
    }

    get isLocalhost() {
        return this.#isLocalhost;
    }

    /**
     * Change the remote RPC URL and secretKey, closing any existing WebSocket connection.
     * @param {string} rpcUrl Aria2 RPC URL
     * @param {string} secretKey Aria2 RPC secretKey
     * @returns {Aria2} Returns this for chaining
     * @throws {Error} If rpcUrl is invalid
     */
    setRemote(name = "Aria2", rpcUrl, secretKey = '') {
        if (rpcUrl === this.rpcUrl && secretKey === this.secretKey) {
            this.name = name;
            return this;
        }
        if (Utils.validateRpcUrl(rpcUrl) === 'INVALID') {
            throw new TypeError('Invalid RPC URL');
        }
        this.closeSocket();
        this.#isLocalhost = Utils.isLocalhost(rpcUrl);
        Object.assign(this, { name, rpcUrl, secretKey });
        return this;
    }

    /**
     * Open the WebSocket connection and register global event listeners.
     */
    openSocket() {
        if (Date.now() < this.#retrySocketAt) return;
        const url = this.rpcUrl.replace(/^http/, "ws");
        if (this.#socket?.url === url && this.#socket.readyState <= WebSocket.OPEN) return this.#socket;
        if (this.#socket) this.closeSocket();

        const socket = new WebSocket(url);
        this.#socket = socket;
        socket.addEventListener('message', event => {
            if (this.#socket === socket) this.#onMessage(event);
        });
        socket.addEventListener('error', () => {
            if (this.#socket !== socket) return;
            const error = new Error('WebSocket connection failed');
            this.#socket = null;
            this.#rejectPending(error);
            socket.close();
            this.#retrySocketAt = Date.now() + (this.isLocalhost ? 15000 : 30000);
            reportError('WebSocket unavailable for task notifications', error);
        });
        socket.addEventListener('close', () => {
            if (this.#socket !== socket) return;
            this.#socket = null;
            this.#rejectPending(new Error('WebSocket closed'));
        });
        return socket;
    }

    #rejectPending(error) {
        for (const { reject } of this.#pendingRequests.values()) reject(error);
        this.#pendingRequests.clear();
    }

    closeSocket() {
        const socket = this.#socket;
        this.#socket = null;
        this.#retrySocketAt = 0;
        this.#rejectPending(new Error('WebSocket closed'));
        socket?.close();
    }

    /**
     * Global message handler that dispatches messages to the corresponding pending requests
     * and to all registered external message handlers.
     * @param {MessageEvent} event 
     */
    #onMessage(event) {
        let message = null;
        try {
            message = JSON.parse(event.data);
            message.source = this;
        } catch (error) {
            reportError('Invalid WebSocket message', error);
            return;
        }

        // If the message includes an id, check if it corresponds to a pending request.
        if (message.id !== undefined && this.#pendingRequests.has(message.id)) {
            const { resolve } = this.#pendingRequests.get(message.id);
            resolve(message);
            this.#pendingRequests.delete(message.id);
        }

        // Dispatch the message to all registered message handlers.
        for (const handler of this.#messageHandlers) {
            try {
                handler(message);
            } catch (error) {
                reportError('RPC message handler failed', error);
                // Continue processing other handlers despite the error
            }
        }
    }

    /**
     * Register a message handler.
     * @param {function} messageHandler 
     */
    regMessageHandler(messageHandler) {
        if (typeof messageHandler !== 'function') {
            throw new Error("Invalid aria2 message handler");
        }
        this.#messageHandlers.add(messageHandler);
    }

    /**
     * Unregister a message handler.
     * @param {function} messageHandler 
     */
    unRegMessageHandler(messageHandler) {
        if (typeof messageHandler !== 'function') {
            throw new Error("Invalid aria2 message handler");
        }
        this.#messageHandlers.delete(messageHandler);
    }

    /**
     * Internal method to send an RPC request (supports both WebSocket and HTTP fetch).
     * @param {object} request Request object containing id, url, and payload.
     * @returns {Promise}
     */
    async #doRPC(request) {
        // Prefer using WebSocket if it is open.
        if (this.#socket && this.#socket.readyState === WebSocket.OPEN) {
            let timer;
            try {
                return await new Promise((resolve, reject) => {
                    this.#pendingRequests.set(request.id, { resolve, reject });
                    timer = setTimeout(() => reject(new Error("RPC request timeout")), SOCKET_TIMEOUT);
                    this.#socket.send(request.payload);
                });
            } finally {
                clearTimeout(timer);
                this.#pendingRequests.delete(request.id);
            }
        } else { // Use HTTP fetch as a fallback.
            let url = request.url;
            url = url.replace(/^ws/, "http");

            const controller = new AbortController();
            const { signal } = controller;
            const timeoutId = setTimeout(() => controller.abort(), SOCKET_TIMEOUT);

            try {
                const response = await fetch(url, {
                    method: "POST",
                    body: request.payload,
                    headers: {
                        "Accept": "application/json",
                        "Content-Type": "application/json"
                    },
                    signal
                });
                return await response.json();
            } finally {
                clearTimeout(timeoutId);
            }
        }
    }

    /**
     * Build the RPC request payload.
     * @param {string} method Aria2 RPC method.
     * @param  {...any} params Parameter list.
     * @returns {object} Request object containing id, url, and payload.
     * @throws {Error} If method is invalid
     */
    #buildRequest(method, ...params) {
        if (!method || typeof method !== 'string') {
            throw new Error("Invalid RPC method: method must be a non-empty string");
        }

        // Validate method format - should start with "aria2."
        if (!method.startsWith("aria2.")) {
            throw new Error(`Invalid RPC method: ${method}. Method should start with "aria2."`);
        }

        const id = this.sid;
        const request = { id, url: this.rpcUrl, payload: '' };

        if (this.secretKey) {
            params.unshift("token:" + this.secretKey);
        }

        request.payload = JSON.stringify({
            jsonrpc: "2.0",
            method: method,
            id: id,
            params: params
        });

        return request;
    }

    /**
     * Add a download task.
     * @param {string|string[]} uris Download URL or an array of URLs.
     * @param {object} options Options for the download task.
     */
    addUri(uris, options) {
        if (!Array.isArray(uris)) uris = [uris];
        const request = this.#buildRequest("aria2.addUri", uris, options);
        return this.#doRPC(request);
    }

    /**
     * Get the global status.
     */
    getGlobalStat() {
        const request = this.#buildRequest("aria2.getGlobalStat");
        return this.#doRPC(request);
    }

    /**
     * Get the file list for a task.
     * @param {string} gid Task gid.
     */
    getFiles(gid) {
        const request = this.#buildRequest("aria2.getFiles", gid);
        return this.#doRPC(request);
    }

    /**
     * Get the status of a task.
     * @param {string} gid Task gid.
     * @param {string[]} keys Status keys (optional).
     */
    tellStatus(gid, keys) {
        const request = (Array.isArray(keys) && keys.length > 0)
            ? this.#buildRequest("aria2.tellStatus", gid, keys)
            : this.#buildRequest("aria2.tellStatus", gid);
        return this.#doRPC(request);
    }

    /**
     * Change the global options.
     * @param {object} options Global options.
     */
    setGlobalOptions(options) {
        const request = this.#buildRequest("aria2.changeGlobalOption", options);
        return this.#doRPC(request);
    }
}

export default Aria2;
