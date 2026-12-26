<script lang="ts">
    import {
        Activity,
        Check,
        CloudUpload,
        Contrast,
        Download,
        Filter,
        Keyboard,
        LayoutTemplate,
        List,
        Plus,
        Server,
        SlidersHorizontal
    } from '@lucide/svelte';
    import { BrandMark, Button, TextArea, TextInput } from './ui';
</script>

<div class="ae-root ae-ground options-page">
    <header>
        <div class="toolbar">
            <BrandMark showLabel={false} size="lg" />
            <h1>Aria2 Explorer</h1>
            <small id="version"></small>
            <output id="status" aria-live="polite"></output>
            <Button id="reset" variant="secondary" type="button" title="Alt + R">__MSG_Reset__</Button>
            <Button id="save" variant="primary" type="submit" form="settings" title="Alt + S" disabled>
                <Check size={15} aria-hidden="true" />__MSG_Save__
            </Button>
        </div>
        <div class="navigation">
            <nav>
                <a href="#general"><SlidersHorizontal size={16} aria-hidden="true" />__MSG_settingsTitle__</a>
                <a href="#filters"><Filter size={16} aria-hidden="true" />__MSG_filters__</a>
                <a href="#shortcuts"><Keyboard size={16} aria-hidden="true" />__MSG_shortcuts__</a>
                <a href="#backup"><CloudUpload size={16} aria-hidden="true" />__MSG_backup__</a>
            </nav>
            <Button type="button" variant="ghost" size="sm" id="colorMode" title="__MSG_ColorMode__">
                {#snippet leading()}<Contrast size={16} aria-hidden="true" />{/snippet}
                <span id="colorModeLabel"></span>
            </Button>
        </div>
    </header>
    <main>
        <form id="settings" autocomplete="off">
            <div id="general">
                <section id="servers">
                    <div class="heading">
                        <h2><Server size={18} aria-hidden="true" />__MSG_rpcServers__</h2>
                        <Button type="button" variant="ghost" size="sm" id="add-rpc">
                            <Plus size={15} aria-hidden="true" />__MSG_addServer__
                        </Button>
                    </div>
                    <div id="rpcList"></div>
                </section>
                <div class="columns">
                    <div>
                        <section id="capture">
                            <h2><Download size={18} aria-hidden="true" />__MSG_downloadCaptureStr__</h2>
                            <div class="card">
                                <div class="row threshold">
                                    <input type="checkbox" class="ae-toggle" id="integration" />
                                    <label for="integration">__MSG_downloadCaptureDes__</label>
                                    <label class="threshold-value">
                                        <span>≥</span>
                                        <TextInput id="fileSize" class="threshold-field" uncontrolled type="number" size="sm" min="0" step="any" required />
                                        <span>MiB</span>
                                    </label>
                                </div>
                                <label class="row" title="__MSG_checkAltClickTip__">
                                    <input type="checkbox" class="ae-toggle" id="checkClick" />__MSG_checkAltClickDes__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="askBeforeDownload" />__MSG_askBeforeDownloadDes__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="captureMagnet" />__MSG_captureMagnetDes__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="allowExternalRequest" />__MSG_allowExternalRequestDes__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="remindCaptureTip" />__MSG_remindCaptureTipSetting__
                                </label>
                            </div>
                        </section>
                        <section id="contextmenu">
                            <h2><List size={18} aria-hidden="true" />__MSG_contextmenuStr__</h2>
                            <div class="card">
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="contextMenus" />__MSG_contextmenuDes__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="askBeforeExport" />__MSG_askBeforeExportDes__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="exportAll" />__MSG_exportAllDes__
                                </label>
                            </div>
                        </section>
                    </div>
                    <div>
                        <section id="monitor">
                            <h2><Activity size={18} aria-hidden="true" />__MSG_monitorAria2Str__</h2>
                            <div class="card">
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="monitorAria2" />__MSG_monitorAria2Des__
                                </label>
                                <label class="row" id="monitor-all" title="__MSG_monitorAllTip__">
                                    <input type="checkbox" class="ae-toggle" id="monitorAll" />__MSG_monitorAllDes__
                                </label>
                                <label class="row" for="keepAwake">
                                    <input type="checkbox" class="ae-toggle" id="keepAwake" /><span>__MSG_keepAwakeDes__</span>
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="badgeText" />__MSG_badgeTextDes__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="allowNotification" />__MSG_allowNotificationDes__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="keepSilent" />__MSG_keepSilentDes__
                                </label>
                            </div>
                        </section>
                        <section id="appearance">
                            <h2><LayoutTemplate size={18} aria-hidden="true" />__MSG_appearance__</h2>
                            <div class="card">
                                <div class="row mode">
                                    __MSG_WebUIOpenStyleStr__
                                    <div class="choices">
                                        <label><input type="radio" id="popup" name="webUIOpenStyle" value="popup" />__MSG_WebUIOpenStyle1__</label>
                                        <label><input type="radio" id="tab" name="webUIOpenStyle" value="tab" />__MSG_WebUIOpenStyle2__</label>
                                        <label><input type="radio" id="window" name="webUIOpenStyle" value="window" />__MSG_WebUIOpenStyle3__</label>
                                        <label><input type="radio" id="sidePanel" name="webUIOpenStyle" value="sidePanel" />__MSG_WebUIOpenStyle4__</label>
                                    </div>
                                </div>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="previewOnClick" />__MSG_previewOnClick__
                                </label>
                                <label class="row">
                                    <input type="checkbox" class="ae-toggle" id="windowBlurClose" />__MSG_windowBlurClose__
                                </label>
                                <div class="row">
                                    __MSG_IconOffStyleStr__
                                    <div class="choices">
                                        <label><input type="radio" id="Dark" name="iconOffStyle" value="Dark" /><img src="images/logo32-dark.png" alt="Dark" /></label>
                                        <label><input type="radio" id="Dusk" name="iconOffStyle" value="Dusk" /><img src="images/logo32-dusk.png" alt="Dusk" /></label>
                                        <label><input type="radio" id="Grey" name="iconOffStyle" value="Grey" /><img src="images/logo32-grey.png" alt="Grey" /></label>
                                    </div>
                                </div>
                                <div id="manager-preferences"></div>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
            <section hidden id="filters">
                <h2><Filter size={18} aria-hidden="true" />__MSG_filters__</h2>
                <div class="card fields">
                    <h3>__MSG_websiteStr__</h3>
                    <label>__MSG_whiteListStr__<TextArea rows={5} id="allowedSites" uncontrolled mono spellcheck={false} placeholder="__MSG_allowedSitesPlaceholderDes__" /></label>
                    <label>__MSG_BlackListStr__<TextArea rows={5} id="blockedSites" uncontrolled mono spellcheck={false} placeholder="__MSG_blockedSitesPlaceholderDes__" /></label>
                    <h3>__MSG_fileExtStr__</h3>
                    <label>__MSG_whiteListStr__<TextArea rows={4} id="allowedExts" uncontrolled mono spellcheck={false} placeholder="__MSG_allowedExtsPlaceholderDes__" /></label>
                    <label>__MSG_BlackListStr__<TextArea rows={4} id="blockedExts" uncontrolled mono spellcheck={false} placeholder="__MSG_blockedExtsPlaceholderDes__" /></label>
                </div>
            </section>
            <section hidden id="shortcuts">
                <div class="heading">
                    <h2><Keyboard size={18} aria-hidden="true" />__MSG_shortcuts__</h2>
                    <Button type="button" variant="ghost" size="sm" id="shortcuts-setting">__MSG_manageShortcuts__</Button>
                </div>
                <div id="commands" class="card"></div>
            </section>
            <section hidden id="backup">
                <h2><CloudUpload size={18} aria-hidden="true" />__MSG_backup__</h2>
                <div class="card">
                    <div class="row">
                        <div>
                            __MSG_configImportExportStr__
                            <small>__MSG_configImportExportDes__</small>
                            <output id="import-export-result"></output>
                        </div>
                        <div class="choices">
                            <Button type="button" variant="secondary" id="importConfig" title="Alt + I">__MSG_importConfig__</Button>
                            <Button type="button" variant="secondary" id="exportConfig" title="Alt + E">__MSG_exportConfig__</Button>
                            <input type="file" id="configFileInput" accept=".json" hidden />
                        </div>
                    </div>
                    <div class="row">
                        <div>
                            __MSG_configCloudSync__
                            <small>__MSG_configCloudSyncDes__</small>
                            <output id="sync-result"></output>
                        </div>
                        <div class="choices">
                            <Button type="button" variant="secondary" id="upload" title="Alt + U">__MSG_upload__</Button>
                            <Button type="button" variant="secondary" id="download" title="Alt + J">__MSG_download__</Button>
                        </div>
                    </div>
                </div>
            </section>
        </form>
        <footer>
            <a href="https://www.aria2e.com" target="_blank" rel="noopener">© 2023 Alex Hua</a>
            <a href="acknowledgment.txt">__MSG_Acknowledgment__</a>
            <a id="webStoreUrl" target="_blank" rel="noopener">__MSG_review__</a>
        </footer>
    </main>
</div>
