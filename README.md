# Aria2 Explorer <span style="float:right">[[中文]](README.cn.md)</span>

**Aria2 Explorer** sends browser downloads to aria2 and includes a locally bundled download manager. This independently maintained fork of Alex Hua's [Aria2 Explorer](https://github.com/alexhua/Aria2-Explorer) supports desktop Firefox (140+, including ESR) and Chromium-based browsers (116+).

[Installation & local testing](#-installation) · [Changelog](CHANGELOG.md) · [Development](docs/development.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/en-manager-dark.webp">
  <img src="docs/gallery/en-manager-light.webp" alt="Download manager showing transfer speeds, active downloads, the queue and completed files">
</picture>

<details>
<summary><strong>Gallery · Toolbar preview, new downloads, torrent files and server settings</strong></summary>

**From the toolbar**

Choose **New** to add a link in the popup. **Open manager** carries your draft into the full window.

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/en-popup-dark.webp">
  <img src="docs/gallery/en-popup-light.webp" width="396" alt="Toolbar popup with live speeds, task filters and pause controls">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/en-new-dark.webp">
  <img src="docs/gallery/en-new-light.webp" width="396" alt="New download form in the popup with a link, destination folder and file name">
</picture>
</p>

**Select files in a torrent**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/en-files-dark.webp">
  <img src="docs/gallery/en-files-light.webp" alt="BitTorrent file tree with four audio files selected and a PDF excluded">
</picture>

**Adjust settings for each server**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/en-settings-dark.webp">
  <img src="docs/gallery/en-settings-light.webp" alt="Server settings with category navigation, search, global speed limits and Remember settings enabled">
</picture>

_Captured in Firefox with sample tasks and simulated transfer rates._

</details>

## 📑 How to use

1. Install [aria2](https://github.com/aria2/aria2/releases). On Windows you can also use [Aria2 Manager](https://github.com/alexhua/aria2-manager/).
2. Start the RPC service with `aria2c --enable-rpc` in a terminal. If you use Aria2 Manager, run **Aria2Manager.exe**.
3. Install the extension (see [Installation](#-installation)).
4. Open the extension options page (it opens automatically after installation) to configure your aria2 RPC server and secret, review auto-capture settings (enabled by default for files ≥ 100 MiB), and adjust filters as needed.

Once configured, matching downloads are handed off to aria2.

## ⭐ Features

1. Auto-capture browser downloads
    - Capture and task status notifications
    - Support magnet links
    - Toggle auto-capture by shortcut (default: <kbd>Alt</kbd>+<kbd>A</kbd>) or hold <kbd>Alt</kbd> while clicking to bypass capture once (opt-in)
    - Optional pre-download confirmation to adjust aria2 options manually
    - Filter intercepted tasks by extension ID, domain (wildcards and regular expressions), file extension, or minimum file size
    > The extension checks the extension ID, domain and file extension in that order. The first matching category decides, with allow rules taking priority within that category. The size threshold applies if no rule matches.

2. Auto-select an aria2 RPC server and download directory by matching the download URL against preset URL patterns, or switch the default server from the toolbar icon menu.

3. Click the toolbar icon to preview transfer speeds and tasks. Choose **New** to start a download directly in the preview, or **Open manager** to open a separate window (carrying any active draft into the new window). Extension settings also support direct window, new tab, or native sidebar / side panel modes, plus light, dark, and system themes.

4. Store extension settings and RPC server profiles locally in your browser, with optional JSON file import/export and manual browser cloud sync.

5. Built-in download manager (local Svelte UI; follows browser language by default, or select English, Simplified/Traditional Chinese, Japanese, Korean, French, Spanish, Italian, Russian, Ukrainian, or Czech in extension settings and reopen the manager):

    - In **Server settings**, click **Save** to apply changes. With **Remember settings** enabled, the extension stores accepted non-sensitive edits per server and restores them on reconnection. The extension leaves `aria2.conf` unchanged. Turn it off to apply temporary changes (**Apply changes**) to the running aria2 process only.
    - Click the gauge icon above the task list to adjust the current server's global speed limits (`0` for unlimited; shares the server's remember setting). The version menu in **Server settings** shows endpoint info and enabled features, and lets you **Reconnect**, **Save session**, or **Forget server settings** (clears saved options and directory history without changing the running aria2 process).
    - Add HTTP, HTTPS, FTP, SFTP, or magnet links (one per line) or local `.torrent`, `.metalink`, and `.meta4` files. Choose from up to 12 recently used directories per server (private windows skip recording). Under download options, **Copy task link** copies an AriaNg-compatible link containing the full URL; opening it prepares a draft for review, so avoid sharing links with embedded tokens.
    - In the full manager or sidebar, press **N** to create a download, **/** or **Ctrl+F** to search, **Ctrl+A** to select visible tasks, **Delete** to open removal confirmation, **Esc** to exit selection mode, and **Ctrl+Enter** to submit the primary action on the new-download page (use Command instead of Ctrl on macOS).
    - In the full manager or sidebar, lists with more than 80 tasks support jumping: click the task count or the position indicator shown while scrolling, or press **G**, then enter a 1-based row number and press **Enter**.
    - Search covers the current category by partial filename or exact GID. Sorting, inverting selection, and selecting failed or completed tasks apply to all matching results. Drag tasks (or use row move buttons) in the unfiltered queue in its default order.
    - Each task list remembers its sort order. Extension settings let you choose the initial task list, destination after adding or retrying a task, custom window title, refresh interval, and keyboard shortcuts.
    - Retries start immediately and keep the old record by default; **Pause retried tasks** and **Remove old task after retry** can be toggled independently in extension settings.
    - Select files by folder, file type, or extension before submitting a local multi-file `.torrent` (magnet links need metadata first) or in task details (**Apply selection**). Task details also show sources, editable task options, piece map and trackers, and connected peers with swarm health (100% represents one complete copy across connected peers).

6. Monitor one or all configured aria2 servers via the toolbar badge icon and task notifications (clicking a task notification opens its details on the matching server).

7. Export links or selected text to aria2, batch export webpage resources (images, audio, video, magnet links) from the page context menu, and manage capture, monitoring, site filters, and default RPC server from the toolbar icon menu.

8. Optionally accept aria2 download requests from other extensions.

9. Options page shortcuts: Save (<kbd>Alt</kbd>+<kbd>S</kbd>), Reset (<kbd>Alt</kbd>+<kbd>R</kbd>), Import (<kbd>Alt</kbd>+<kbd>I</kbd>), Export (<kbd>Alt</kbd>+<kbd>E</kbd>), Upload sync (<kbd>Alt</kbd>+<kbd>U</kbd>), Download sync (<kbd>Alt</kbd>+<kbd>J</kbd>).

10. While aria2 is offline, choose **Download in browser** on the new download or confirmation page for HTTP and HTTPS links. The browser uses its own download location and request settings.

## 🧩 Integration

Allow other extensions to use this extension as middleware to download files with aria2 (enable **Accept download requests from other extensions** in settings).

The example uses the default Firefox extension ID. In Chromium, substitute the ID of the installed extension.

```js
const downloadItem = {
    url: "https://sample.com/image.jpg",
    filename: "image_from_sample.jpg",
    referrer: "https://sample.com",
    options: {
        split: "10",
    }
}

chrome.runtime.sendMessage("aria2-explorer@sitiyou", downloadItem)
```

## 🔀 Flow Chart

![Flow Chart](FlowChart-EN.SVG)

## 📥 Installation

### Firefox

Published, Mozilla-signed releases for desktop Firefox 140 or later (including ESR; Android is unsupported) are distributed on [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/aria2-explorer-sitiyou-s-fork/). Unreleased changes in this repository are not available there until a new signed release is published.

Local builds require Python 3, Node.js 22.12 or later and npx. Start in the repository root.

1. Run `python3 tools/build_frontend.py` and `python3 tools/build.py firefox`.
2. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `build/firefox/manifest.json`.

Temporary add-ons are removed when Firefox exits. Permanent installation on standard release Firefox requires Mozilla signing (renaming an unsigned ZIP to XPI does not sign it). See the [development guide](docs/development.md) for full build and test instructions.

Firefox uses its native sidebar and cannot keep the system awake. With a nonzero size threshold, downloads stay in Firefox if their size remains unknown until completion.

### Chromium (Chrome / Edge 116+)

1. Run `python3 tools/build_frontend.py` followed by `python3 tools/build.py chromium`.
2. Open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, click **Load unpacked**, and select `build/chromium/`.

## 💡 Tips & FAQs

General aria2 setup questions are discussed in the upstream [Aria2 Explorer FAQ issues](https://github.com/alexhua/aria2-explorer/issues?q=label%3AFAQ). Note that upstream FAQs do not cover Firefox-specific behavior or this fork's built-in Svelte download manager.

## 🔒 Privacy policy

This extension sends download URLs, referrers, filenames, User-Agent information,
and relevant website cookies to the aria2 server you configure. RPC requests may
also include your configured aria2 authentication secret and custom RPC headers.
Only use servers you trust. Settings are stored locally; optional JSON export and
optional browser cloud sync include configured RPC connection information and secrets.

For automatic downloads on Firefox, the extension uses `webRequest` to track
redirects and forward the final GET request's headers to aria2. These can
include the referrer, language, site-specific headers, cookies, and authorization
credentials (credentials remain gated by server trust settings). The extension
omits the referrer when Firefox withheld it or when the request cannot be uniquely
matched. Downloads that still require POST after redirects stay in the browser.

The built-in download manager runs from local bundled scripts only and connects
only to the aria2 servers you configure. The Firefox installation prompt declares
the data types transmitted for download integration.

## 📜 License & Credits

![BSD](https://i0.wp.com/opensource.org/wp-content/uploads/2006/07/OSI_Approved_License.png?w=90&ssl=1)

Aria2-Explorer is licensed under the [BSD 3-Clause License](https://opensource.org/license/bsd-3-clause/).
This independently maintained fork is based on Alex Hua's [Aria2 Explorer](https://github.com/alexhua/Aria2-Explorer) and is not
endorsed by upstream; the original copyright, license conditions, and disclaimer are
retained in [LICENSE](LICENSE). Third-party attributions (including Svelte, Lucide/Feather
icons, and Mayswind's AriaNg 1.3.15 for the RPC profile format and parts of the
translations) are listed in [acknowledgment.txt](acknowledgment.txt).
