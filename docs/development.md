# Browser packages

Requirements: Python 3 and Node.js 22 or later. Building the AriaNg frontend uses npm 8.19.4 via npx and downloads the lockfile-pinned dependencies.

```sh
python3 tools/build_ariang.py
node --test tests/*.test.mjs
python3 tools/build.py
```

The Firefox end-to-end check needs Node.js 22.12 or later, `aria2c` on
`PATH`, and a desktop Firefox binary. Set `FIREFOX_BIN` to its absolute path.
The default path points to Firefox Developer Edition on macOS.

```sh
npm ci --ignore-scripts
FIREFOX_BIN="$(command -v firefox)" npm run e2e:firefox
```

It starts two aria2 servers, saves one and then the other in the options page while
AriaNg stays open, checks that the open AriaNg follows the change, and opens a task
detail page. It verifies that new task input survives a second RPC change
and checks the new task, settings and status pages for script errors.
It also tests invalid RPC rules, a notification for a second server, removal
of that server, and the toolbar popup at the selected task. A local HTTP download
exercises confirmation with a second server, a Unicode secret, a custom directory,
request headers, and Firefox history cleanup. Set `HEADFUL=1` to show the browser. Screenshots are written to `tests/e2e/artifacts/`.

The build produces unpacked extensions in `build/chromium/` and `build/firefox/`,
and unsigned ZIP packages in `build/`. Only extension runtime files and license
notices are included. Repeated builds with the same inputs produce identical ZIPs.
The root manifest remains the Chromium manifest and can still be loaded directly.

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
- `js/options.js` binds the options page. `js/options/` contains the form,
  RPC editor and configuration transfer code. The page shares `ConfigService`
  with the background through `storage.local`. Each context has its own instance.
  `RpcSyncService` updates AriaNg on RPC changes and successful saves.

The design draws on the module boundaries and startup sequence in
[upstream v3.0.1](https://github.com/alexhua/Aria2-Explorer/tree/e6e1ba741c065b16511370c18f5a9b142aef1c90).
The fork keeps its existing browser adapters, settings format and AriaNg build.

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
- The native options page draws on `d3f83c0` and `ee03172`. It reads browser
  shortcuts on focus. Saving validates site and RPC rules before writing.
- Window and menu changes draw on `636f1f3` and `10195ea`. Startup discovers
  single-tab AriaNg popups. Closing on focus loss is opt-in and restricted
  to task lists and status pages. Missing menu items trigger one rebuild.

## AriaNg integration

Task notifications open a separate detail tab. The notification ID contains
the GID and a SHA-256 digest of the RPC endpoint without credentials.
Before starting AngularJS, AriaNg matches this digest against the RPC servers
in `AriaNg.Options`. A missing or ambiguous match displays an error.
The detail tab uses an in-memory copy of the options. Leaving task details
returns to the saved default server.

Download confirmations use a random, single-use key in the page URL. The page
has one minute to read the task from `storage.session`. Reading consumes the key,
so there is no time limit on editing the form. Reloading the page cannot replay
the request. The selected endpoint, directory, filename and HTTP metadata travel
together. Firefox keeps the canceled browser entry until aria2 accepts the
original URL. Closing the page or submitting a different URL retains the entry.

`js/ariang.js` checks the toolbar's default RPC selection before bootstrapping
AngularJS and listens for changes while the options page is closed. Each server
keeps its own HTTP method, headers, options and directory history. Settings saves
and imports prepare these values before writing the settings used by capture.

When a different page changes the RPC connection, idle task lists and the
status page reload automatically. New tasks, settings, task details and
open dialogs retain their state and offer a reload button. Until reloaded,
these pages continue to use the previous server.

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
- Only the final GET request's headers are used for direct RPC and the AriaNg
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
fork release, starting at 1. The first update to the existing AMO release
`2.8.3` is `2.8.3.1`.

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

1. Update the manifest and prepend a `## 2.8.3.1` section in `CHANGELOG.md`
   using the new version. Include `### English` and `### 简体中文` in that order.
2. Run the builds and tests above, then check the release locally. Substitute
   the intended tag in both commands. The second command reads the public
   listing. Neither command publishes anything.

   ```sh
   python3 tools/source_package.py
   python3 tools/release.py firefox-v2.8.3.1
   python3 tools/release.py firefox-v2.8.3.1 --check-amo
   ```

3. Review `build/release-notes.md`, `build/amo-metadata.json` and the ZIPs.
   Publish the matching `firefox-v2.8.3.1` tag on the reviewed commit when ready.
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

The extension vendors AriaNg 1.3.15 source in `vendor/ariang/`; run
`python3 tools/build_ariang.py` before packaging to reproduce the bundled
frontend. Source submission instructions and third-party library references
are in `docs/amo-source-submission.md`. The vendored frontend does not fetch
remote announcements or embed remote pages. Its help link opens the upstream
repository only after user activation. The build needs network access to npm
and the pinned Git dependency on its first run.

Official references:

- https://extensionworkshop.com/documentation/publish/add-on-policies/
- https://extensionworkshop.com/documentation/publish/source-code-submission/
- https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/downloads/DownloadItem
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/sidebarAction/setPanel
