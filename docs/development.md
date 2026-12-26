# Browser packages

Requirements: Python 3 and Node.js 22.12 or later. Building the download manager uses npm 8.19.4 via npx and downloads the lockfile-pinned dependencies.

```sh
python3 tools/build_frontend.py
node --test tests/*.test.mjs
python3 tools/build.py
python3 tools/source_package.py
```

`tools/build.py` defaults to both browsers and the fork identity (`Aria2 Explorer
(sitiyou's fork)` and Gecko ID `aria2-explorer@sitiyou`). Pass `firefox` or
`chromium` to build a single target; `--name` and `--gecko-id` remain available
as overrides.

The Firefox end-to-end check needs Node.js 22.12 or later, `aria2c` on
`PATH`, a desktop Firefox binary, and a completed `python3 tools/build_frontend.py`
run (which builds `ui/manager/` and installs Vite under `frontend/node_modules/`
for the component gallery check). Set `FIREFOX_BIN` to the Firefox binary's
absolute path. The default path points to Firefox Developer Edition on macOS.

```sh
npm ci --ignore-scripts
FIREFOX_BIN="$(command -v firefox)" npm run e2e:firefox
```

It starts two aria2 servers and exercises options-page localization, theme
switching, filter edits, and invalid RPC rule validation while the manager stays
open and follows RPC changes. It verifies list shortcuts, task detail status and
option edits, grouped server settings (contrast in both themes, sticky controls,
narrow sidebar tabs, cross-category search, and per-server remembered settings),
quick global speed limits, new-task validation, and draft preservation across RPC
changes. It also tests secondary-server notifications and server removal, the
native toolbar popup preview size and window expansion on the selected server and
queue, the component gallery dev server, a local HTTP download confirmation
(matched second server, Unicode secret, custom directory, request headers,
Firefox history cleanup, and edited-link header/history isolation), and a 240+
task queue with virtual scrolling, full-category search, row jump, visible
selection, and reordering. Set `HEADFUL=1` to show the browser. Screenshots are
written to `tests/e2e/artifacts/`.

The build produces unpacked extensions in `build/chromium/` and `build/firefox/`,
unsigned ZIP packages (`build/aria2e-chromium-<version>.zip`,
`build/aria2e-firefox-<version>.zip`), and the readable source archive
`build/aria2e-source.zip`. Only extension runtime files and license
notices are included in browser packages. Repeated builds with the same inputs
produce identical ZIPs. The root manifest (`minimum_chrome_version` 116.0.0)
remains the Chromium manifest and can be loaded unpacked once `ui/manager/` is
built (or load `build/chromium/`).

For Firefox, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary
Add-on**, and select `build/firefox/manifest.json`. Temporary installations are
removed when Firefox exits. Normal installation on release Firefox requires
Mozilla signing; renaming an unsigned ZIP to XPI does not sign it.

To validate the Firefox package:

```sh
npx --yes web-ext@10.8.0 lint --source-dir build/firefox
```

The linter reports guarded Chromium-only APIs and warnings in bundled libraries.
Review the warnings; a lint pass is not an AMO approval or a replacement for
browser testing.

## Runtime architecture

`background.js` wires the shared services and managers. It registers listeners
synchronously while `ConfigService` reads local settings and `TabContext` queries
the active tab. Storage changes during the read take precedence over the
snapshot. Events that depend on either value wait for both. Once ready, UI
actions call the sidebar API in the original user gesture.

- `js/background/EventHandler.js` routes browser events and extension messages.
  The entry point applies settings changes to the affected managers. Menu and
  content script operations run in order, independently of download capture.
- `js/browser/downloads.js` and `downloadRequest.js` track browser events and
  request metadata. `CaptureManager` checks the filters and selects the RPC
  server through `DownloadManager` before awaiting browser cancellation.
  It dispatches the task only after cancellation succeeds.
- `UIManager`, `MenuManager`, `NotificationManager` and `MonitorManager` own their
  respective state. Browser-specific cookie, sidebar, menu and notification
  operations live in `js/browser/`.
- `frontend/src/Options.svelte` renders the extension options page using the
  manager's component library. `js/options.js` loads the view before localizing
  and binding it. `js/options/` handles the form, RPC editor and configuration
  transfers. The page shares `ConfigService`
  with the background through `storage.local`. Each context has its own instance.
  `RpcSyncService` updates the stored RPC profiles on RPC changes and successful saves.

The design draws on the module boundaries and startup sequence in
[upstream v3.0.1](https://github.com/alexhua/Aria2-Explorer/tree/e6e1ba741c065b16511370c18f5a9b142aef1c90).
The fork keeps its existing browser adapters, settings format and RPC profiles.

### Selected changes from upstream 3.x

- Monitoring and notifications draw on `71bf49f`. Each server polls independently.
  Failures double the delay from three seconds up to 15 seconds for local
  servers and 30 seconds for remote servers. A successful poll clears the delay.
  The primary server controls automatic download capture.
- Capture rules follow `39f336c` and `0b18c16`. Extension IDs take priority over
  the source, referring and final hosts. External requests use the browser's
  sender ID. The Alt bypass expires after eight seconds and applies once.
  When a browser supplies no download tab ID, the active tab is used only
  within a matching browsing context.
- The options page draws on `d3f83c0` and `ee03172`. It reads browser
  shortcuts on focus. Saving validates site and RPC rules before writing.
- Window and menu changes draw on `636f1f3` and `10195ea`. Startup discovers
  single-tab manager windows. Closing on focus loss is opt-in and restricted
  to task lists. Missing menu items trigger one rebuild.

## Download manager

Edit the Svelte components and TypeScript in `frontend/src/` and regenerate
`ui/manager/` with `python3 tools/build_frontend.py`. The toolbar preview
uses the same local page with `?preview=1`. Window mode defaults to preview
first. Users can disable the preview, or select a direct tab or native sidebar.
The preview hosts the new download form directly. Manual expansion carries the
draft to the selected endpoint via a single-use session entry valid for one minute.
The window URL contains a random token, a digest of the endpoint and a validated
route. It never contains the form fields. Clicking a task opens its details.

`Manager` owns each view's selected server, polling, filters and routing.
`Rpc` uses the same HTTP POST or WebSocket client as the background.
The browser's local extension settings supply RPC servers. The profile store
keeps the existing `AriaNg.Options` and `extendRpcServers` format. HTTP
headers and default directories are matched by endpoint. Switching the
server inside the manager leaves the capture default unchanged. Idle lists
follow changes to the extension configuration. Editors show a reload prompt
to avoid losing unsaved input.

`VirtualList.svelte` reports the visible range in zero-based list coordinates.
`task-list.ts` maps it to active, waiting and newest-first stopped tasks.
Waiting and stopped tasks are cached in blocks of 100. Adjacent missing blocks
share a request for up to 500 tasks, with a maximum of four concurrent reads per
scan. Search, sorting and multi-selection use the full category. The initial
`tellActive` returns every active task. At 256 active tasks or more, ordinary
list refreshes request their IDs and update counters near the viewport. Full
category operations refresh all counters. Cached metadata follows the GID
across moves and expires after 30 seconds. Changing servers clears the cache.

Refreshes batch global statistics with cached range checks. HTTP requests can
be aborted. Cancelling a WebSocket read removes the pending response handlers,
but the server can still finish the work. A generation check rejects stale
results. WebSocket task notifications schedule a refresh after 100 ms and
coalesce during a read. With no active downloads the WebSocket polling interval
is at least five seconds. HTTP servers retain the configured interval.

Server settings use the original per-endpoint `saveRpcOptions` preference.
After a successful RPC update, the editor reads back the values and remembers
accepted edits in `ariaNgOptions.rpcOptions` or the matching `extendRpcServers`
entry. Credentials, headers, tracker URLs and hooks remain excluded.
Disabling the preference suspends saving and restoring for that endpoint.

On connection, recovery, return to the manager or direct download, the
extension checks the aria2 session ID when saved options exist. A Web Lock
serializes restores per endpoint. Only differing options are applied.
The extension reads back changed keys before caching the successful session
ID and settings revision in `storage.session`. The quick limits editor uses the
same save and verification path. Clearing an endpoint removes its remembered
keys and directory suggestions. Successful submissions outside private windows
record up to 12 unique paths in `settingHistory.dir` for the selected endpoint.
These writes share the settings lock with profile edits.

The manager accepts AriaNg-style `#!/new/task?url=…&pause=true` links with a
Base64url-encoded download URL and a limited set of task options. It also
accepts `#!/settings/rpc/set` with protocol, host, port, interface and a
Base64-encoded secret. Both commands require explicit submission. The RPC
draft passes through tab-scoped session storage and is consumed by the
extension options page. A link is reversible and may contain private data.

For batch confirmations the background retains the original cookie store and
top-level site. The editor looks up cookies independently for each unchanged
HTTP(S) destination at submission. Editing the batch drops captured headers
and the original referrer. Configured RPC headers are shared by the manager,
direct downloads and monitoring. HTTP polling with custom headers cannot
receive WebSocket push notifications. WebSocket URLs reject custom headers.

The server settings view groups the selected server's `getGlobalOption`
response by category. `server-options.ts` holds the field descriptions,
units, available choices and read-only flags. Search covers all categories.
The editor keeps its draft across category changes and sends only modified,
editable keys to `changeGlobalOption`. Known optional fields such as `bt-tracker`
are offered even on first use when the server advertises the related options.
`task-options.ts` uses the same labels and validation and filters overrides by
protocol and task state. The detail editor never populates password fields from RPC.

`transfers.ts` groups pause, resume and remove calls into JSON-RPC batches of up
to 32. Responses are matched by ID. A transport failure stops the operation
without replaying writes whose outcome is unknown. Retry uses `getOption` before
`addUri`, rejects reuse of request headers across origins and only cleans up
the old result after receiving a distinct GID. `bittorrent.ts` maps file paths to
selection groups and aggregates bitfields into at most 1,024 cells. The manager
requests peers only while the active task's peers tab is visible. Swarm health
combines full seeds with the minimum piece replication count and the fraction
of pieces above that minimum. Local v1 and hybrid torrents reuse the file
selection view before `addTorrent`. Unsupported metadata displays a warning
and allows explicit submission of the entire file.

`messages.json` stores manager translations in the language order from `text.ts`
after English and Simplified Chinese, which are supplied inline. `errors.json`
includes those first two languages as well. Both are packaged locally. Some
technical names use aria2 option keys and some error messages use English.

Task notifications open a separate detail tab. The notification ID contains
the GID and a SHA-256 digest of the RPC endpoint without credentials. A missing
or ambiguous server match displays an error.

Download confirmations use a random, single-use key in the page URL. The page
has one minute to read the task from `storage.session`. Reading consumes the key,
so there is no time limit on editing the form. Reloading the page cannot replay
the request. The selected endpoint, directory, filename and HTTP metadata travel
together. Firefox keeps the canceled browser entry until aria2 accepts the
original URL. Closing the page or submitting a different URL retains the entry.

### Component gallery

After installing the locked frontend dependencies with `python3 tools/build_frontend.py`,
run `npm --prefix frontend run gallery` to open `/components.html` on the local
Vite server. The gallery uses sample data and works without a browser extension
or aria2. It exercises light and dark themes, compact rows, keyboard navigation,
forms, confirmation dialogs and feedback. The production build uses `frontend/index.html` and `frontend/src/options.ts` as
entry points and outputs `index.html`, `manager.js`, `manager.css`, `options.js`,
`options.css`, `shared.js`, `shared.css`, `text.js`, and `THIRD-PARTY.txt` under
`ui/manager/`. Both pages load `shared.js` and `shared.css`. The gallery and its
fixtures are excluded from the extension.

Import shared controls from `frontend/src/ui/index.ts`. This entry also loads
the styles in `frontend/src/ui/styles/`. Apply `ae-root` to the application container and
set `data-theme` on the document element. Keep component props and callbacks
independent of extension APIs. The manager supplies localized labels and
formatted transfer values. See `frontend/src/Gallery.svelte` for usage.

## Firefox behavior

- Desktop Firefox 140 or later is required, including current desktop ESR.
  Firefox 140 provides the built-in data-transmission consent used by this fork.
  Android is not a supported target.
- Firefox uses a module background event page, while Chromium keeps its module
  service worker. Both packages share the same application code.
- Firefox download capture uses download creation events. Deferred downloads are
  checked every 100 ms while filename or size metadata is unavailable, and are
  also updated from download change events. Only downloads seen after capture
  was enabled are considered.
- Firefox uses read-only `webRequest` events to track HTTP redirects by
  request ID. The in-memory map holds up to 128 active requests. Requests
  expire after 30 seconds per hop. Pending downloads keep their candidates
  while waiting for metadata. Disabling capture clears both collections.
- Match the initial or final URL, initiating page, cookie store, private mode
  and tab ID when available. Use size, filename and MIME type to distinguish
  concurrent requests. Recently created downloads can pick up late network
  events during the first 250 ms. An ambiguous match omits observed headers.
- Only the final GET request's headers are used for direct RPC and the manager
  confirmation page. Keep the original page for filters and cookie partitioning.
  The Firefox download API can expose that page even when Firefox sent no
  Referer. A matched request supplies its own cookies. Direct RPC keeps the
  existing server trust check for Cookie and Authorization. Allow aria2 to set
  connection, encoding, range and framing headers. Explicit custom headers
  override matching captured headers.
- Use the browser filename first, then a basename from Content-Disposition.
  Use Content-Length for full responses and the total from Content-Range for
  partial responses when browser metadata is missing. Final POST requests and
  responses other than HTTP 200 or 206 stay in the browser. A POST that
  redirects to a successful GET can be captured without resubmitting the form.
- With a nonzero size threshold, unknown-size downloads remain in the browser
  until their size becomes available. Downloads that finish before a decision
  can be made stay in the browser. With a zero threshold, unknown size alone
  does not prevent capture. Other filters still apply.
- Only the basename of Firefox's absolute download path is sent to aria2.
  Browser cancellation is awaited before handoff. Successfully handed-off
  downloads are removed from Firefox's canceled download history.
- Cookie retrieval uses the originating Firefox cookie store. Partitioned
  cookies are scoped to the referring site rather than merged across all sites.
  Downloads, context-menu actions, and content-script requests preserve their
  container/private context where supplied by Firefox.
- Sidebars use Firefox's native `sidebarAction`. Task-specific panels are scoped
  to a tab or window, not globally. Requests lacking the user activation required
  to open a sidebar or popup fall back to a tab. Private UI requests do not reuse
  normal browsing tabs.
- Firefox does not provide the `power` API. The keep-awake option is disabled
  with an explanation. Firefox notifications have no action buttons; clicking
  the capture reminder opens settings, where the reminder can be disabled.
- The shortcuts button explains how to reach Firefox's shortcut manager.
- Firefox does not expose Chromium's window-bounds change event, so this version
  does not persist resized popup-window bounds on Firefox.

## Fork versions and upstream changes

The current baseline is [Alex Hua's v2.8.3](https://github.com/alexhua/Aria2-Explorer/tree/b45f6aac4e3f170262935b375b8289d07103ca4f)
at `b45f6aac4e3f170262935b375b8289d07103ca4f`. The first three fields of
`manifest.json` identify that baseline. Increment the fourth field for each
fork release, starting at 1 (for example, `2.8.3.1`, then `2.8.3.2`).

Review changes with `git fetch upstream --tags` and
`git log v2.8.3..upstream/master --oneline`. Record the upstream commit when
porting an individual fix. Keep the baseline unchanged for these ports.
After a full migration, update the baseline link and hash here, set the first
three fields to the new upstream version, and restart the fork revision at 1.
The resulting version must exceed the last published release.

## Release identity and AMO submission

The [existing AMO listing](https://addons.mozilla.org/en-US/firefox/addon/aria2-explorer-sitiyou-s-fork/)
uses the name `Aria2 Explorer (sitiyou's fork)` and Gecko ID
`aria2-explorer@sitiyou`. Keep that ID stable. Store the issuer and secret
from the [AMO credentials page](https://addons.mozilla.org/developers/addon/api/key/)
as GitHub Actions repository secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET`.
Only the AMO submission step receives these values. The optional
`CHROME_CRX_PRIVATE_KEY` enables Chromium CRX signing in the GitHub job.

1. Update `version` in `manifest.json` and rename `## Unreleased` in
   `CHANGELOG.md` to `## <version>` (for example, `## 2.8.3.2`). Keep
   `### English` and `### 简体中文` in that order, with no section above the new
   version, as required by `tools/release.py`.
2. Run the builds and tests above, then check the release locally. Substitute
   the intended tag in both commands. The second command reads the public
   listing. Neither command publishes anything.

   ```sh
   python3 tools/source_package.py
   python3 tools/release.py firefox-v<version>
   python3 tools/release.py firefox-v<version> --check-amo
   ```

3. Review `build/release-notes.md`, `build/amo-metadata.json` and the ZIPs.
   Publish the matching `firefox-v<version>` tag on the reviewed commit when ready.
   The tag triggers both public release jobs. Upstream `v*` tags do not.
4. Check the GitHub Actions run and the AMO Developer Hub. Mozilla approval
   and signing happen after submission.

Branch pushes and pull requests run `ci.yml` without publishing. For fork
tags, `release.yml` reuses CI and passes the same verified artifacts to the
GitHub Release job and `publish-amo.yml`. GitHub distributes unsigned browser
ZIPs, the readable source ZIP, and a CRX if configured. The AMO job checks
the public version and submits the Firefox build, translated release notes,
reviewer instructions and source ZIP through `web-ext sign --channel listed`.

If only one job fails, rerun the failed job. Before retrying an AMO submission,
check the Developer Hub for pending versions. The public version check cannot
see them. If AMO accepted the version but the source upload failed, attach the
matching source ZIP to that version in the Developer Hub.

The Firefox manifest declares transmission of authentication information,
browsing activity, website content, and website activity because the configured
RPC secret, download URLs, referrers, cookies, and related request information
are sent to the user's aria2 server. Do not declare `none`.
Retain the upstream BSD copyright, conditions, disclaimer, and all applicable
third-party license notices. List the fork maintainer separately from the
original author.

The original AriaNg sources remain archived under `vendor/ariang/` in Git.
They are excluded from the browser packages and the source ZIP. See
[amo-source-submission.md](amo-source-submission.md) for build instructions and license notices.

Official references:

- https://extensionworkshop.com/documentation/publish/add-on-policies/
- https://extensionworkshop.com/documentation/publish/source-code-submission/
- https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/downloads/DownloadItem
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/sidebarAction/setPanel
