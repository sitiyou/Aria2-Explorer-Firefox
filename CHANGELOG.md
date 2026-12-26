# Aria2 Explorer for Firefox

## 3.0.0

### English

- The new download manager replaces the bundled AngularJS version of AriaNg. It keeps your existing RPC servers and offers 11 languages and light, dark and system themes.
- Click the toolbar icon to check speeds or add a download. Choose **Open manager** to keep editing the same draft in a larger window. You can also open a tab or the native browser sidebar.
- Adjust global speed limits from the task list. **Remember settings** stores supported changes in the extension for each server and restores them on reconnection. Your aria2.conf file stays unchanged.
- Search a whole category by filename or GID, sort lists independently, manage tasks in batches and reorder the queue. In lists with more than 80 tasks, press **G** to jump to a row.
- Select files before adding a local torrent. Task details show individual files, pieces, peers and swarm health. When aria2 is offline, you can send HTTP and HTTPS downloads to the browser.
- Batch downloads now look up cookies separately for each destination. Download confirmations and notification links keep the selected server, and monitoring handles slow servers independently.

### 简体中文

- 新版下载管理器取代了内置的 AngularJS 版 AriaNg，沿用已有的 RPC 服务器配置，支持 11 种语言和浅色、深色、跟随系统三种主题。
- 点击工具栏图标即可查看传输速度或新建下载。点「展开大窗口」可继续编辑同一份草稿，也可在设置中选择标签页或浏览器原生侧边栏。
- 在任务列表中即可调整全局限速。开启「记住设置」后，扩展会按服务器保存支持的参数，重连时自动恢复，不改写 aria2.conf。
- 支持按文件名或 GID 搜索当前分类的全部任务、独立记忆各列表的排序、批量操作和拖动调整队列顺序。列表超过 80 条时，按 **G** 可跳到指定行。
- 添加本地种子前即可选择文件，任务详情支持查看分片、节点和种群健康度。aria2 离线时可改用浏览器下载 HTTP 和 HTTPS 链接。
- 批量下载会为每个目标网址分别获取 Cookie。下载确认和通知详情会打开对应的服务器，单台服务器响应缓慢也不会拖慢其他服务器的监测。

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
