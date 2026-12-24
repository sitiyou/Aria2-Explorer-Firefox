import Utils from '../utils.js';

const Mark = chrome.i18n.getMessage("Mark");
const NameStr = chrome.i18n.getMessage("Name");
const SecretKeyStr = chrome.i18n.getMessage("SecretKey");
const DownloadLocationStr = chrome.i18n.getMessage("DownloadLocation");
const MarkAsSecureTip = chrome.i18n.getMessage("MarkAsSecureTip");
const MarkAsInsecureTip = chrome.i18n.getMessage("MarkAsInsecureTip");

const addBtnOrPattern = (i) => {
    return i == 0 ? `<button class="btn btn-primary" id="add-rpc" type="button"><i class="fa-solid fa-circle-plus"></i> RPC Server</button>` :
        `<input id="pattern-${i}" type="text" class="form-control col-sm-3 pattern" placeholder="URL Pattern(s) splitted by ,">`;
};
const rpcInputGroup = (i) => {
    return `<div class="form-group row rpcGroup">` +
        `<label class="col-form-label col-sm-2 text-info">` + (i == 0 ? `<i class="fa-solid fa-server"></i> Aria2-RPC-Server` : '') + `</label>` +
        `<div id="rpcItem-${i}" class="input-group col-sm-10">` +
        `<input id="name-${i}" type="text" class="form-control col-sm-1 name" placeholder="${NameStr} ∗" required>` +
        `<input id="secretKey-${i}" type="password" class="form-control col-sm-2 secretKey" placeholder="${SecretKeyStr}">` +
        `<input id="rpcUrl-${i}" type="url" class="form-control col-sm-4 rpcUrl" placeholder="RPC URL ∗" required>` +
        `<div id="markRpc-${i}" class="input-group-append tool-tip" tooltip-content="">
            <button id="markButton-${i}" class="btn btn-success" type="button">
                <i class="fa-solid fa-pencil"></i> ${Mark}
            </button>
         </div>` +
        `<input id="location-${i}" type="text" class="form-control col-sm-2 location" placeholder="${DownloadLocationStr}">` + addBtnOrPattern(i) +
        `</div>` +
        `</div>`;
};
const validate = (event) => {
    const validator = { "url": Utils.validateRpcUrl, "text": Utils.validateFilePath };
    const input = event.target;
    input.classList.remove("is-invalid", "is-valid", "is-warning");
    input.parentElement.classList.remove('tool-tip');
    input.parentElement.removeAttribute("tooltip-content");
    let result = validator[input.type](input.value);
    if (result == "VALID" || result === true) {
        input.classList.add("is-valid");
    } else if (input.value && (result == "INVALID" || result === false)) {
        input.classList.add("is-invalid");
    } else if (result == "WARNING") {
        input.classList.add("is-valid", "is-warning");
        input.parentElement.classList.add("tool-tip");
        let tooltip = chrome.i18n.getMessage("RpcUrlTooltipWarnDes");
        input.parentElement.setAttribute("tooltip-content", tooltip);
    }
};

export class RpcManager {
    constructor(settings) {
        this.settings = settings;
        $('#rpcList').on('click', '#add-rpc', () => {
            const index = $('.rpcGroup').length;
            $('#rpcList').append(rpcInputGroup(index));
        });
        $('#rpcList').on('input', '.rpcUrl, .location', validate);
        $('#rpcList').on('click', '[id^=markRpc-]', event => {
            const index = event.currentTarget.id.split('-')[1];
            const rpcList = structuredClone(settings.values.rpcList);
            if (!rpcList[index]) return;
            rpcList[index].ignoreInsecure = !rpcList[index].ignoreInsecure;
            settings.set({ rpcList }).catch(error => alert(error.message));
        });
    }

    render() {
        const { rpcList, askBeforeDownload, askBeforeExport } = this.settings.values;
        $('#rpcList').empty();
        $('#monitor-all').toggle(rpcList.length > 1);
        for (const i in rpcList) {
            $('#rpcList').append(i == 0 ? rpcInputGroup(i) : rpcInputGroup(i).replaceAll('required', ''));
            $("#name-" + i).val(rpcList[i].name);
            let rpc = Utils.parseUrl(rpcList[i].url);
            $("#secretKey-" + i).val(rpc.secretKey);
            $("#rpcUrl-" + i).val(rpc.rpcUrl);
            $("#location-" + i).val(rpcList[i].location || '');
            if (i > 0)
                $("#pattern-" + i).val(rpcList[i].pattern || '');
            if (Utils.validateRpcUrl(rpcList[i].url) == "WARNING") {
                $(`#markRpc-${i}`).css('display', 'inline-block');
                if (rpcList[i].ignoreInsecure) {
                    $(`#markRpc-${i}`).attr('tooltip-content', MarkAsInsecureTip);
                    $(`#markButton-${i}`).removeClass('btn-warning').addClass('btn-success');
                } else {
                    let tooltipRes = '';
                    if (askBeforeDownload || askBeforeExport) {
                        tooltipRes = "ManualDownloadCookiesTooltipDes";
                    } else {
                        tooltipRes = "AutoDownloadCookiesTooltipDes";
                    }
                    let tooltip = chrome.i18n.getMessage(tooltipRes);
                    $("#rpcItem-" + i).addClass('tool-tip');
                    $("#rpcItem-" + i).attr("tooltip-content", tooltip);
                    $("#rpcUrl-" + i).addClass('is-warning');
                    $(`#markRpc-${i}`).attr('tooltip-content', MarkAsSecureTip);
                    $(`#markButton-${i}`).removeClass('btn-success').addClass('btn-warning');
                }
            }
        }
    }

    collect() {
        const servers = [];
        for (let i = 0; i < $('.rpcGroup').length; i++) {
            const name = $('#name-' + i).val().trim();
            const address = $('#rpcUrl-' + i).val().trim();
            if (i && !name && !address) continue;
            const url = Utils.combineUrl($('#secretKey-' + i).val(), address);
            const server = {
                name, url,
                location: Utils.formatFilepath($('#location-' + i).val().trim()),
                pattern: $('#pattern-' + i).val()?.trim() || ''
            };
            const saved = this.settings.values.rpcList[i];
            if (saved?.url === url && saved.ignoreInsecure) server.ignoreInsecure = true;
            servers.push(server);
        }
        return servers;
    }
}
