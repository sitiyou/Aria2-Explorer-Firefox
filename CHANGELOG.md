# Aria2 Explorer for Firefox

## Unreleased

### English

- Replaced the built-in AngularJS AriaNg frontend with a locally bundled Svelte download manager (and shared options-page components), keeping existing RPC profile compatibility and supporting 11 languages plus light, dark, and system themes.
- Added a compact toolbar preview popup with inline new-download creation and draft-preserving expansion into a separate manager window, alongside direct window, new tab, and native sidebar / side panel modes.
- Added per-server RPC settings persistence (**Remember settings**) with automatic restoration on reconnection, a quick global speed limits dialog, a server info menu (reconnect, save session, forget saved settings), and per-server directory history (up to 12 paths, skipped in private windows).
- Added virtual scrolling for large task lists, row jump for lists over 80 tasks, full-category search by filename or GID, per-list saved sort order, batch actions, queue drag-and-drop reordering, keyboard shortcuts, and manager preferences (initial list, post-add and post-retry destinations, window title, refresh interval, and independent pause/cleanup retry options).
- Added BitTorrent file tree selection for local multi-file torrents and task details, piece map, peers list with swarm health, editable task options, AriaNg-compatible task and RPC command links requiring explicit confirmation, and offline **Download in browser** fallback for HTTP(S) links.
- Improved per-server RPC isolation, multi-server monitoring with independent backoff, capture filtering (extension ID priority and single-use Alt-click bypass), isolated download confirmation and notification detail tabs, and redesigned extension settings with rule validation, a Firefox toolbar settings shortcut, and JSON config import/export.

### 简体中文

- 使用本地打包的 Svelte 下载管理器（及共享选项页组件）替换内置 AngularJS AriaNg 前端，保留现有 RPC 配置格式兼容，支持 11 种界面语言以及浅色、深色和跟随系统主题。
- 新增工具栏预览弹窗，支持在预览中直接新建下载，并可带着当前草稿展开为独立管理窗口；同时支持直接窗口、新标签页和原生侧边栏模式。
- 新增按服务器记住运行参数（「记住设置」）并在重连时自动恢复，提供全局限速快捷弹窗、服务器信息菜单（重新连接、保存会话、清除本服务器记忆）以及按服务器记录的最近 12 个下载目录（隐私窗口不记录）。
- 新增大型队列虚拟滚动、超过 80 条任务时的按序号跳转、按文件名或完整 GID 搜索当前分类的全部任务、各列表独立排序记忆、批量操作、队列拖拽排序、键盘快捷键，以及管理器偏好设置（默认列表、新建与重试后跳转位置、自定义窗口标题、刷新间隔、重试后先暂停与移除旧任务开关）。
- 新增本地多文件种子及任务详情的目录树文件选择、分片图、带种群健康度的节点列表、任务参数编辑、可预填新任务或 RPC 设置的 AriaNg 命令链接，以及 aria2 离线时的 HTTP(S)「浏览器下载」回退。
- 改进多服务器配置隔离、独立退避监测、拦截过滤规则（扩展 ID 优先、单次按住 Alt 跳过拦截）、独立确认与通知详情页，并重新设计扩展设置页，支持规则校验、Firefox 工具栏菜单设置入口及 JSON 配置导入导出。

## 2.8.3.1

### English

- Fixed downloads that returned HTTP 403 when Firefox withheld the referring page. Automatic capture now uses the Referer header Firefox actually sent.
- Follow redirects and pass the final download request's headers to aria2. The new webRequest permission allows Firefox to share this information with the extension.
- Match simultaneous downloads more accurately using file names, sizes and content types. Downloads that still require a POST request stay in Firefox.
- Idle AriaNg task lists now follow RPC changes. While you edit a task, you can choose when to reload.
- Keep the selected task visible in the toolbar popup and adjust the popup size for browser zoom.

### 简体中文

- 修复部分网站在 Firefox 隐藏来源页时返回 HTTP 403 的问题。自动捕获现在使用浏览器实际发送的来源信息。
- 跟踪重定向，将最终下载请求的请求头传给 aria2。新增的 webRequest 权限用于读取这些信息。
- 结合文件名、大小和内容类型区分同时发起的下载。跳转后仍需 POST 请求的下载由 Firefox 完成。
- 修改 RPC 服务器后，空闲的 AriaNg 任务列表会自动刷新。编辑任务时保留输入内容，由你选择何时刷新。
- 工具栏弹窗可直接打开指定任务，并根据浏览器默认缩放比例调整尺寸。

## 2.8.3

### English

- First Firefox Add-ons release of this fork, based on Alex Hua's Aria2 Explorer 2.8.3.

### 简体中文

- 本分支首次在 Firefox 附加组件商店发布，基于 Alex Hua 的 Aria2 Explorer 2.8.3。
