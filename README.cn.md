# Aria2 Explorer <span style="float:right">[[English]](README.md)</span>

**Aria2 Explorer** 可以自动拦截下载或手动添加任务到 aria2，并内置本地打包的下载管理器。此分支基于 Alex Hua 的 [Aria2 Explorer](https://github.com/alexhua/Aria2-Explorer) 独立维护，支持桌面版 Firefox（140+，含 ESR）和 Chromium 内核浏览器（116+）。

[安装与本地测试](#-安装) · [更新日志](CHANGELOG.md) · [开发说明](docs/development.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/zh-manager-dark.webp">
  <img src="docs/gallery/zh-manager-light.webp" alt="下载管理器中的实时传输速度、下载进度、等待队列和已完成任务">
</picture>

<details>
<summary><strong>更多截图 · 工具栏预览、新建任务、种子文件选择和服务器设置</strong></summary>

**工具栏弹窗**

点击「新建」可直接在弹窗中添加链接。点「展开大窗口」后，已填写的内容会一起带过去。

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/zh-popup-dark.webp">
  <img src="docs/gallery/zh-popup-light.webp" width="396" alt="工具栏弹窗中的实时速度、任务筛选和暂停按钮">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/zh-new-dark.webp">
  <img src="docs/gallery/zh-new-light.webp" width="396" alt="在弹窗中新建下载，填写链接、下载目录和文件名">
</picture>
</p>

**选择种子中的文件**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/zh-files-dark.webp">
  <img src="docs/gallery/zh-files-light.webp" alt="BT 任务文件树中已选中四个音频文件，未选中 PDF 手记">
</picture>

**按服务器调整参数**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/zh-settings-dark.webp">
  <img src="docs/gallery/zh-settings-light.webp" alt="按类别浏览和搜索服务器参数，设置全局限速并开启记住设置">
</picture>

_截图来自 Firefox，使用示例任务和模拟传输速度。_

</details>

## 📑 如何使用

1. 下载并安装 [aria2](https://github.com/aria2/aria2/releases)。Windows 用户也可以使用 [Aria2 Manager](https://github.com/alexhua/aria2-manager/)。
2. 在终端运行 `aria2c --enable-rpc` 开启 RPC 服务。使用 Aria2 Manager 时，运行 **Aria2Manager.exe** 即可。
3. 安装浏览器扩展（见[安装](#-安装)）。
4. 打开扩展选项页（首次安装后会自动打开），配置 aria2 RPC 地址和密钥，按需检查自动拦截（默认已开启，文件大小门槛 100 MiB）及其他过滤规则。

配置完成后，符合过滤条件的下载会自动交给 aria2。

## ⭐ 功能特性

1. 自动拦截浏览器下载任务
    - 拦截通知与任务状态通知
    - 支持磁力链接
    - 快捷键开关自动拦截（默认：<kbd>Alt</kbd>+<kbd>A</kbd>），可选开启按住 <kbd>Alt</kbd> 点击链接单次跳过拦截
    - 可选在下载前确认并手动调整 aria2 参数
    - 按扩展 ID、域名（支持通配符与正则表达式）、文件扩展名或最小文件大小过滤任务
    > 依次检查扩展 ID、域名和文件扩展名。最先匹配的类别决定是否拦截，同一类别内允许规则优先。都未命中时才检查文件大小。

2. 根据预设 URL 规则自动选择不同的 aria2 RPC 服务器与下载目录，也可通过工具栏图标右键菜单切换默认服务器。

3. 点击工具栏图标可预览传输速度与下载任务；在预览中点「新建」可直接添加下载，点「展开大窗口」可带着当前草稿进入独立管理窗口。扩展设置中也可选择直接打开窗口、新标签页或原生侧边栏，并支持浅色、深色和跟随系统主题。

4. 扩展设置与 RPC 服务器配置默认保存在浏览器本地，支持 JSON 文件导入导出以及手动触发浏览器云端同步。

5. 内置下载管理器（本地 Svelte 界面，默认跟随浏览器语言；可在扩展设置中选择简繁中文、英文、日文、韩文、法文、西班牙文、意大利文、俄文、乌克兰文或捷克文，重新打开管理器后生效）：

    - 在「服务器设置」中点「保存」即可应用改动。开启「记住设置」后，扩展会按服务器记住已生效的非敏感参数，并在重新连接时自动恢复。扩展不会改写 `aria2.conf`。关闭后按钮变为「应用更改」，仅修改当前运行中的 aria2。
    - 点任务列表上方的仪表图标可打开「全局限速」调整总下载/上传限速（填 `0` 解除限速，沿用该服务器的「记住设置」开关）。「服务器设置」中的版本菜单显示服务端点与已启用功能，并提供「重新连接」、「保存会话」和「清除本服务器的记忆」（移除记住的运行参数和目录历史，不改动当前运行中的 aria2）。
    - 支持每行一条 HTTP、HTTPS、FTP、SFTP 或磁力链接，或选择本地 `.torrent`、`.metalink`、`.meta4` 文件；按服务器提供最近用过的 12 个下载目录（隐私窗口不记录）。下载参数中的「复制新建任务链接」会生成包含完整下载网址的 AriaNg 兼容链接，打开后仍需手动提交，请勿分享含临时凭证的网址。
    - 在完整管理器或侧边栏中，按 **N** 新建下载，按 **/** 或 **Ctrl+F** 搜索，**Ctrl+A** 全选可见任务，**Delete** 打开移除确认框，**Esc** 退出多选；新建页按 **Ctrl+Enter** 提交当前主操作（macOS 用 Command 替代 Ctrl）。
    - 在完整管理器或侧边栏中，列表超过 80 条时支持按序号跳转：点击任务计数、滚动时短暂出现的位置提示，或按 **G**，输入从 1 开始的序号后按 **Enter**。
    - 搜索覆盖当前分类，支持文件名片段或完整 GID；排序、反选及选择失败/已完成任务作用于全部匹配结果。在未筛选且默认排序的「队列」中，可拖动任务或使用行内按钮调整顺序。
    - 各任务列表分别记住排序方式；在扩展设置中可配置默认任务列表、新建和重试后跳转的位置、自定义窗口标题、刷新间隔及快捷键开关。
    - 重试默认立即开始并保留旧记录，可在扩展设置中分别开启「重试后先暂停」和「重试成功后移除旧任务」。
    - 选择本地多文件 `.torrent` 种子时，提交前可按目录、文件类型或扩展名选文件（磁力链接需先获取元数据）；在任务详情中也可调整选择并点击「应用选择」更新 aria2。任务详情还支持查看来源、编辑任务参数、查看分片图与 Tracker，以及带种群健康度的节点列表（100% 表示已连接节点可拼出一份完整副本）。

6. 通过工具栏徽章图标和任务状态通知监测单个或全部 aria2 服务器（点击任务通知可在对应服务器中打开任务详情）。

7. 右键菜单支持导出单个链接或选中文本、批量导出网页资源（图片、音频、视频、磁力链接），工具栏图标右键菜单可快速开关拦截、监测、网站过滤与默认 RPC 服务器。

8. 可选接受来自其他扩展的 aria2 下载请求。

9. 选项配置页快捷键：保存（<kbd>Alt</kbd>+<kbd>S</kbd>）、重置（<kbd>Alt</kbd>+<kbd>R</kbd>）、导入（<kbd>Alt</kbd>+<kbd>I</kbd>）、导出（<kbd>Alt</kbd>+<kbd>E</kbd>）、上传同步（<kbd>Alt</kbd>+<kbd>U</kbd>）、下载同步（<kbd>Alt</kbd>+<kbd>J</kbd>）。

10. aria2 离线时，在新建页或下载确认页可点击「浏览器下载」处理 HTTP 和 HTTPS 链接，由浏览器使用自身下载目录和请求设置完成下载。

## 🧩 外部调用

允许其他扩展将本扩展作为中间件，通过 aria2 下载文件（需在扩展设置中开启「接受其他扩展的下载请求」）。

示例使用 Firefox 默认扩展 ID。Chromium 用户请替换为实际安装的扩展 ID。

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

## 🔀 流程图

![流程图](FlowChart-CN.SVG)

## 📥 安装

### Firefox

已发布并经 Mozilla 签名的版本可通过 [Firefox 附加组件商店](https://addons.mozilla.org/zh-CN/firefox/addon/aria2-explorer-sitiyou-s-fork/) 安装，支持桌面版 Firefox 140 及以上版本（含 ESR），暂不支持 Android。仓库中尚未发布的改动需待新版本签名发布后才会出现在商店。

从源码测试需要 Python 3、Node.js 22.12 或更高版本和 npx。请在仓库根目录执行以下步骤。

1. 运行 `python3 tools/build_frontend.py` 和 `python3 tools/build.py firefox`。
2. 打开 `about:debugging#/runtime/this-firefox`，点击「临时载入附加组件」，选择 `build/firefox/manifest.json`。

临时载入的扩展会在 Firefox 退出后移除。标准正式版 Firefox 永久安装需要 Mozilla 签名（将未签名 ZIP 改名为 XPI 不会完成签名）。完整构建与测试说明见[开发说明](docs/development.md)。

Firefox 使用原生侧边栏，不支持阻止系统休眠。设置非零大小门槛后，如果直到下载完成仍无法确定文件大小，下载会留在 Firefox 中。

### Chromium（Chrome / Edge 116+）

1. 依次运行 `python3 tools/build_frontend.py` 和 `python3 tools/build.py chromium`。
2. 打开 `chrome://extensions` 或 `edge://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择 `build/chromium/`。

## 💡 常见问题

通用 aria2 配置问题可参考上游 [Aria2 Explorer FAQ 讨论](https://github.com/alexhua/aria2-explorer/issues?q=label%3AFAQ)。请注意，上游 FAQ 不涵盖 Firefox 专属行为或此分支内置的 Svelte 下载管理器。

## 🔒 隐私政策

本扩展会将下载地址、来源页面、文件名、User-Agent 和相关网站 Cookie 发送到用户配置的 aria2 服务端；RPC 请求还可能包含配置的 aria2 认证密钥与自定义 RPC 请求头。请仅使用可信的服务端。设置默认保存在本地；可选的 JSON 配置导出和浏览器云端同步均包含所配置的 RPC 连接信息和密钥。

Firefox 自动拦截下载时，扩展通过 `webRequest` 跟踪跳转，向 aria2 传递最终 GET 下载请求的请求头，可能包含来源页面、语言、网站自定义请求头、Cookie 和 Authorization 等身份凭据（身份凭据仍受服务器信任设置约束）。浏览器未发送来源或扩展无法唯一匹配请求时，不会自动添加来源地址。跳转后最终仍需 POST 提交的下载由浏览器完成。

内置下载管理器仅使用本地打包脚本，只连接用户配置的 aria2 服务器。Firefox 安装提示会声明下载集成所传输的数据类别。

## 📜 开源协议与致谢

![BSD](https://i0.wp.com/opensource.org/wp-content/uploads/2006/07/OSI_Approved_License.png?w=90&ssl=1)

Aria2-Explorer 采用 [BSD 3-Clause License](https://opensource.org/license/bsd-3-clause/) 许可协议。
此分支基于 Alex Hua 的 [Aria2 Explorer](https://github.com/alexhua/Aria2-Explorer) 独立维护，不代表上游背书；原始版权声明、许可条款及免责声明均保留在 [LICENSE](LICENSE) 中。第三方开源致谢（包括 Svelte、Lucide / Feather 图标以及 Mayswind 的 AriaNg 1.3.15 用于 RPC 配置格式和部分译文）见 [acknowledgment.txt](acknowledgment.txt)。
