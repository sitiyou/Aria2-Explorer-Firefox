# Aria2 Explorer for Firefox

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
