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
        if (this.headers && Object.keys(this.headers).length) throw new Error('WebSocket does not support custom headers');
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
            if (Array.isArray(message)) {
                const match = message.find(item => this.#pendingRequests.has(item?.id));
                if (match) this.#pendingRequests.get(match.id).resolve(message);
                return;
            }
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
    async #doRPC(request, signal) {
        signal?.throwIfAborted();
        // Prefer using WebSocket if it is open.
        if (this.#socket && this.#socket.readyState === WebSocket.OPEN) {
            const ids = request.ids ?? [request.id];
            let timer, abort;
            try {
                return await new Promise((resolve, reject) => {
                    const pending = { resolve, reject };
                    for (const id of ids) this.#pendingRequests.set(id, pending);
                    abort = () => reject(signal.reason);
                    signal?.addEventListener('abort', abort, { once: true });
                    timer = setTimeout(() => reject(new Error("RPC request timeout")), SOCKET_TIMEOUT);
                    this.#socket.send(request.payload);
                });
            } finally {
                clearTimeout(timer);
                signal?.removeEventListener('abort', abort);
                for (const id of ids) this.#pendingRequests.delete(id);
            }
        } else {
            const timeout = AbortSignal.timeout(SOCKET_TIMEOUT);
            const response = await fetch(request.url, {
                method: "POST",
                body: request.payload,
                headers: {
                    ...this.headers,
                    "Accept": "application/json",
                    "Content-Type": "application/json"
                },
                signal: signal ? AbortSignal.any([signal, timeout]) : timeout
            });
            return response.json();
        }
    }

    /**
     * Build the RPC request payload.
     * @param {string} method Aria2 RPC method.
     * @param  {...any} params Parameter list.
     * @returns {object} Request object containing id, url, and payload.
     * @throws {Error} If method is invalid
     */
    #envelope(method, ...params) {
        if (!method || typeof method !== 'string') {
            throw new Error("Invalid RPC method: method must be a non-empty string");
        }

        // Validate method format - should start with "aria2."
        if (!method.startsWith("aria2.")) {
            throw new Error(`Invalid RPC method: ${method}. Method should start with "aria2."`);
        }

        if (this.secretKey) params.unshift("token:" + this.secretKey);
        return { jsonrpc: "2.0", method, id: this.sid, params };
    }

    #buildRequest(method, ...params) {
        const message = this.#envelope(method, ...params);
        return { id: message.id, url: this.rpcUrl, payload: JSON.stringify(message) };
    }

    async #send(request, signal) {
        signal?.throwIfAborted();
        if (/^wss?:/.test(this.rpcUrl) && this.#socket?.readyState !== WebSocket.OPEN) {
            const socket = this.openSocket();
            if (!socket) throw new Error('WebSocket unavailable');
            await new Promise((resolve, reject) => {
                const timeout = AbortSignal.timeout(SOCKET_TIMEOUT);
                const ready = () => finish(resolve);
                const failed = () => finish(() => reject(new Error('WebSocket unavailable')));
                const abort = () => finish(() => reject(signal.reason));
                function finish(done) {
                    socket.removeEventListener('open', ready);
                    socket.removeEventListener('close', failed);
                    socket.removeEventListener('error', failed);
                    timeout.removeEventListener('abort', failed);
                    signal?.removeEventListener('abort', abort);
                    done();
                }
                socket.addEventListener('open', ready);
                socket.addEventListener('close', failed);
                socket.addEventListener('error', failed);
                timeout.addEventListener('abort', failed);
                signal?.addEventListener('abort', abort, { once: true });
            });
            if (socket !== this.#socket || socket.readyState !== WebSocket.OPEN) throw new Error('WebSocket closed');
        }
        return this.#doRPC(request, signal);
    }

    request(method, ...params) {
        return this.requestWithSignal(method, params);
    }

    async requestWithSignal(method, params, signal) {
        const response = await this.#send(this.#buildRequest(method, ...params), signal);
        if (response.error) throw new Error(response.error.message);
        if (!Object.hasOwn(response, 'result')) throw new Error('Invalid RPC response');
        return response.result;
    }

    async requestBatch(calls, signal) {
        if (!calls.length) throw new Error('Empty RPC batch');
        const messages = calls.map(([method, ...params]) => this.#envelope(method, ...params));
        const ids = messages.map(message => message.id);
        const replies = await this.#send({ ids, url: this.rpcUrl, payload: JSON.stringify(messages) }, signal);
        if (!Array.isArray(replies) || replies.length !== ids.length) throw new Error('Invalid RPC batch');
        const byId = new Map(replies.map(reply => [reply?.id, reply]));
        return ids.map(id => {
            const reply = byId.get(id);
            if (!reply || Object.hasOwn(reply, 'result') === Object.hasOwn(reply, 'error')) {
                throw new Error('Invalid RPC batch response');
            }
            if (reply.error) return { error: new Error(reply.error.message) };
            if (!Object.hasOwn(reply, 'result')) throw new Error('Invalid RPC batch error');
            return { result: reply.result };
        });
    }

    /**
     * Add a download task.
     * @param {string|string[]} uris Download URL or an array of URLs.
     * @param {object} options Options for the download task.
     */
    addUri(uris, options) {
        if (!Array.isArray(uris)) uris = [uris];
        const request = this.#buildRequest("aria2.addUri", uris, options);
        return this.#send(request);
    }

    /**
     * Get the global status.
     */
    getGlobalStat() {
        const request = this.#buildRequest("aria2.getGlobalStat");
        return this.#send(request);
    }

    /**
     * Get the file list for a task.
     * @param {string} gid Task gid.
     */
    getFiles(gid) {
        const request = this.#buildRequest("aria2.getFiles", gid);
        return this.#send(request);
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
        return this.#send(request);
    }

    /**
     * Change the global options.
     * @param {object} options Global options.
     */
    setGlobalOptions(options) {
        const request = this.#buildRequest("aria2.changeGlobalOption", options);
        return this.#send(request);
    }
}

export default Aria2;
