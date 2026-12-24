import Utils from '../utils.js';

const message = key => chrome.i18n.getMessage(key);

function field(group, id, label, value, type = 'text') {
    const wrapper = document.createElement('label');
    wrapper.textContent = label;
    const input = document.createElement('input');
    input.id = id;
    input.type = type;
    input.className = id.split('-')[0];
    input.value = value || '';
    input.spellcheck = false;
    wrapper.append(input);
    group.append(wrapper);
    return input;
}

export class RpcManager {
    #index = 0;
    #list = document.getElementById('rpcList');

    constructor(settings) {
        this.config = settings.values;
        document.getElementById('add-rpc').onclick = () => {
            this.add().focus();
            this.changed();
        };
    }

    changed() {
        document.getElementById('monitor-all').hidden = this.#list.childElementCount < 2;
        this.#list.dispatchEvent(new Event('input', { bubbles: true }));
    }

    render() {
        this.#list.replaceChildren();
        this.#index = 0;
        for (const server of this.config.rpcList) this.add(server);
        document.getElementById('monitor-all').hidden = this.#list.childElementCount < 2;
    }

    add(server = {}) {
        const index = this.#index++;
        const group = document.createElement('div');
        group.id = 'rpcItem-' + index;
        group.className = 'card fields rpcGroup';
        const parsed = server.url ? Utils.parseUrl(server.url) : {};
        const name = field(group, 'name-' + index, message('Name'), server.name);
        const address = field(group, 'rpcUrl-' + index, 'RPC URL', parsed.rpcUrl, 'url');
        name.required = address.required = true;
        const secret = field(group, 'secretKey-' + index, message('SecretKey'), parsed.secretKey, 'password');
        secret.autocomplete = 'new-password';
        field(group, 'location-' + index, message('downloadLocation'), server.location);
        const warning = document.createElement('div');
        warning.className = 'wide warning';
        warning.id = 'markRpc-' + index;
        const mark = document.createElement('button');
        mark.id = 'markButton-' + index;
        mark.type = 'button';
        const help = document.createElement('span');
        warning.append(help, mark);
        group.append(warning);
        const update = trusted => {
            warning.hidden = Utils.validateRpcUrl(address.value) !== 'WARNING';
            mark.setAttribute('aria-pressed', String(Boolean(trusted)));
            mark.textContent = message(trusted ? 'MarkAsInsecureTip' : 'MarkAsSecureTip');
            const prompt = this.config.askBeforeDownload || this.config.askBeforeExport;
            help.textContent = message('RpcUrlTooltipWarnDes') + (trusted ? '' : ' ' +
                message(prompt ? 'ManualDownloadCookiesTooltipDes' : 'AutoDownloadCookiesTooltipDes'));
        };
        update(server.ignoreInsecure);
        address.oninput = secret.oninput = () => update(false);
        mark.onclick = () => {
            update(mark.getAttribute('aria-pressed') !== 'true');
            this.changed();
        };
        if (index) {
            const pattern = field(group, 'pattern-' + index, message('urlPatterns'), server.pattern);
            pattern.placeholder = '*.zip, *.iso';
            const remove = document.createElement('button');
            remove.id = 'removeRpc-' + index;
            remove.type = 'button';
            remove.textContent = message('removeServer');
            remove.onclick = () => {
                group.remove();
                this.changed();
            };
            group.append(remove);
        } else {
            group.dataset.pattern = server.pattern || '';
        }
        this.#list.append(group);
        return name;
    }

    collect() {
        return Array.from(this.#list.children, group => {
            const value = key => group.querySelector('.' + key).value;
            const input = group.querySelector('.rpcUrl');
            const address = input.value.trim();
            const validity = Utils.validateRpcUrl(address);
            if (validity === 'INVALID') {
                input.setCustomValidity('Invalid RPC URL');
                input.reportValidity();
                throw new TypeError('Invalid RPC URL');
            }
            const server = {
                name: value('name').trim(),
                url: Utils.combineUrl(value('secretKey'), address),
                location: Utils.formatFilepath(value('location').trim()),
                pattern: group.dataset.pattern ?? value('pattern').trim()
            };
            if (validity === 'WARNING' && group.querySelector('[aria-pressed=true]')) {
                server.ignoreInsecure = true;
            }
            return server;
        });
    }
}
