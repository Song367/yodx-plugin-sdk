# YoDX Plugin SDK · API 1

在资料详情添加章节索引、标签视图，或接入一个新的公开 HTTPS JSON 来源。只需要 Node.js 22 或更高版本。预览不需要 YoDX、账号、Docker 或模型密钥。

## 十分钟入门

下载 [v1.0.0 源码](https://github.com/Song367/yodx-plugin-sdk/archive/refs/tags/v1.0.0.zip)，解压后在目录打开终端。也可以用 Git 和 npm 安装命令行工具。

```sh
npm install -g github:Song367/yodx-plugin-sdk#v1.0.0
yodx init chapters --template action
cd chapters
yodx dev
```

不全局安装时，在解压目录运行 `node cli.mjs init chapters --template action`，再进入 chapters，使用 `node ../cli.mjs dev`。下文每个 yodx 命令均可如此替换。修改 plugin.json 的 label 后保存，终端会自动刷新。VS Code 会加载项目内的 schema.json，提供字段补全。Ctrl+C 结束预览。

| 想做的功能 | 起点 | 用户在哪里看到 |
| --- | --- | --- |
| 章节索引 | `--template action` | 资料详情 → 插件，点击后从现有证据定位 |
| 摘要或标签 | `--template view` | 资料详情 → 插件，用列表或表格查看 |
| 新公开来源 | `--template source` | 添加 → 网址，或插件详情按页导入 |

`yodx dev --once --scenario empty` 预览空资料。也可选 long、duplicate、timeout、cancel、denied、quota。它们只模拟显示，不会访问真实网络或验证模型权限。调试来源时，请用真实接口结构的**公开样例**替换 fixture.json 的 page。运行 `yodx test` 验证当前插件，SDK 本身的回归测试用 `node --test`。

## 定义契约

使用稳定的 author.plugin 标识、自己的 publisher 和三段数字版本。contributes 可同时包含 actions、views、source。action 和 view 只在用户同意后，在当前资料中展示声明的字段。可选 selection.chapters、selection.summary、selection.tags。list 和 table 通用，timeline 限章节。没有证据时展示空状态。TypeScript 作者可导入 definePlugin 与 Plugin 类型，生成同一份 JSON，宿主只接收签名数据。

[完整课程示例](https://github.com/Song367/yodx-open-courses) 演示独立发布。source.scope 是以 / 结束的 HTTPS 路径，start 是首页。items 是数组字段路径，顶层数组用 $。next 是下一页的绝对地址字段，末页省略或设为 null。fields.id、title、url 必填，text、media、sha256 可选。支持最多六层普通字段路径，不执行表达式。单条链接必须返回该条目的 JSON，url 与请求地址完全一致。默认禁止重定向、私网、认证、任意请求头、自由参数和脚本。

允许的公开链接使用 ASCII 路径及简单查询字段。列表每页最多 50 条、512 KiB。媒体需另声明 mediaScope，支持直接返回的 WAV、MP3、Ogg 音频和 MP4，单个至多 32 MiB，建议总是声明 SHA-256。确认后保存资料及待下载记录，按稳定 ID 去重。停止或失败后从插件详情继续。首版不会调用模型、上传媒体或创建定时计划。自定义登录、原生代码、脚本和 WASM 不属于此清单，旧版 WASM 包继续走其独立的受信任安装入口。

## 打包和发布

1. 将模板的 id、publisher、名称、权限对应的字段和链接改成自己的。发布后保持 id 和签名密钥不变。可用 `yodx test` 检查兼容性，升级只接受更高版本，需要用户重新确认权限。
2. 首次运行 `yodx keygen`。默认在用户主目录 .yodx-publish 下生成私钥。请在受保护的个人目录操作，另做加密备份。不要提交密钥、账号信息或真实用户数据。可以指定仓库外的 `--key <path>`，打包时也可从 `--key -` 读取标准输入的 PKCS#8 PEM。
3. `yodx pack` 先列出推导的权限并暂停。核对后运行 `yodx pack --confirm-permissions`，得到 dist/yodx-source.json。包只含清单、公钥和签名。用独立渠道向用户提供 Publisher 指纹。
4. 在自己的公开 GitHub 仓库提交示例和说明。执行 `yodx publish --repo Owner/Repo --dry-run` 预览，确认后改为 `--confirm-release`。实际发布需要已登录的 GitHub CLI，也可手动建一个 v1.0.0 Release 并附上该文件。请勿在源码中加入私钥。
5. YoDX → 插件 → 从 GitHub 安装。粘贴公开仓库链接和独立核对的 64 位指纹，检查权限并安装。点击更新会沿用原指纹。拒绝更新保留旧版。停用和卸载保留资料及导入位置。

本仓库的 Release 同时提供可安装的章节索引和标签视图。开发者请下载源码。许可证为 Apache-2.0。

## 本地知识连接器

在 contributes 中单独声明 {"connector":"obsidian-v1"}。运行 yodx test 检查权限。当前只允许已登记的 Song367/yodx-obsidian 签名包启用该宿主连接器。声明不会授予任意文件访问、脚本执行或网络能力。连接和笔记范围需要用户在 Obsidian 中单独授权，附件另行确认。写入仅限 YoDX/ 托管区域，保留手写区。停用前需要先断开配对。旧版客户端需要先升级到支持连接器的版本。
