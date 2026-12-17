<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg" />
    <img src="assets/logo-light.svg" alt="Looknme Dam for Orca" width="380" />
  </picture>
</p>
<h3 align="center">一眼看出所有 Orca 工作区里，哪些智能体在等你，哪些刚刚完成。</h3>

<p align="center"><img src="assets/screenshot-light.png" alt="Looknme Dam 面板：汇集各工作区待批准、已完成、进行中的会话" width="900" /></p>

<p align="center">
  <a href="https://orca.dev/plugins/meteorpark.looknmedam?catalog=community"><strong>在 Orca 中打开</strong></a> &nbsp;·&nbsp;
  <a href="#install"><strong>安装</strong></a> &nbsp;·&nbsp;
  <a href="README.md"><strong>English</strong></a> &nbsp;·&nbsp;
  <a href="README.ko.md"><strong>한국어</strong></a> &nbsp;·&nbsp;
  <a href="README.zh-CN.md"><strong>简体中文</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Orca-plugin-E8590C?style=flat-square" alt="Orca plugin" />
  <img src="https://img.shields.io/badge/license-MIT-22c55e?style=flat-square" alt="MIT license" />
  <img src="https://img.shields.io/badge/version-0.15.1-0891b2?style=flat-square" alt="Version 0.15.1" />
  <img src="https://img.shields.io/badge/network-none-475569?style=flat-square" alt="无网络请求" />
</p>

"Look and me, Dam" —— 看看 Dam 吧。名字和角色都来自一个叫 Dam 的小男孩。

一个 Orca 插件：一眼看出所有 Orca 工作区里，哪些智能体会话（Claude Code 等）**正在等待你批准，或刚刚完成**。

如果它对你有帮助，欢迎在 [GitHub 上点个 Star](https://github.com/meteorpark/looknmedam)，让更多 Orca 用户找到它。

## 在哪里打开？

<p align="center"><img src="assets/where.png" alt="Orca 右侧边栏的铃铛图标打开面板；状态栏项跳到等待最久的批准" width="900" /></p>

## Orca 已经显示智能体状态，为什么还需要它？

Orca 会在标签页、工作树卡片和 Agents 动态中显示智能体状态，让你知道**每个智能体在做什么**。Looknme Dam 只快速回答一个更具体的问题：**现在谁在等我？它要什么？**

- **待批准优先，一个列表。** 所有工作区汇集在一个侧边栏面板中，按 待批准 → 已停止 → 已完成 → 进行中 排序，等待最久的在最上面。无需逐个查看工作树卡片，也无需开启实验性的仪表板。
- **一个快捷键直达。** `Cmd+Option+L` 或点击状态栏，即跳到等待最久的终端。状态栏会显示该会话名称，切换前就知道是哪个。
- **跳转前先看问题。** 待批准卡片显示终端最后几行（要执行的命令和问题），一眼判断是否只需点"是"。
- **需要你时就提醒。** 不只是完成时——智能体一开始等待批准就弹出桌面通知。
- **停止的单独显示。** 因令牌用尽等失败而停下的会话不会混在 `已完成` 里，而是显示为红色的 `已停止`。
- **看过的不再碍事。** 已完成打开后移到 `已查看`，7 天后移除，也可以用 `×` 立即删除。
- **后台 shell 不算"进行中"。** 工作已完成、只留着开发服务器的会话会变成灰色的 `后台 shell`，不会一直显得很忙。
- 还有，不用读字，看 Dam 的表情就知道状态。

## 实际效果

<p align="center">
  <img src="assets/screenshot-dark.png" alt="深色主题下的面板" width="440" />
  <img src="assets/screenshot-settings.png" alt="设置：自己的角色图片、大小和分组顺序" width="440" />
</p>

## 功能

- **状态栏**：与侧边栏面板相同的铃铛图标，旁边显示 `已完成 1 · 进行中 3` 这样的数量。有会话等待批准时，会换成等待最久的会话名，例如 `待批准：修复登录 API 等 2 个`（橙色、警告图标）。没有待批准但有已停止的会话时，会显示 `已停止 1 · 已完成 1` 并变为红色。点击即跳到该终端；没有待批准时，点击会打开或关闭右侧边栏。
- **快捷键 `Cmd+Option+L`**（命令面板：`Looknme Dam: Go to the session waiting for approval`）：直接跳到等待批准最久的终端。
- **侧边栏面板（铃铛图标）**：Dam + 会话名 + 状态，一张张卡片排列。用顶部的 `全部 · 待批准 · 已停止 · 已完成 · 进行中 · 已查看` 标签筛选。侧边栏较窄时，标签行会先缩小间距，再隐藏颜色圆点，尽量保持在一行；只有这样仍放不下时才换行。
  - 待批准卡片有闪烁的橙色边框，并在下方显示该终端最后几行（智能体在问什么）。已完成卡片是绿色边框，已停止卡片是红色边框。
  - 顺序：待批准 → 已停止 → 已完成 → 进行中 → 已查看；同一组内等待最久的排在前面。
  - 点击卡片跳到对应终端。打开已完成或已停止的卡片，或点 `✓`，它会移到 `已查看`。也可以用 `将已完成全部标为已查看` 一次处理所有已完成的卡片（已停止的保持不动）。
  - 鼠标移到已完成、已停止或已查看卡片上会出现 `×`，点击即从列表移除；该会话再次工作时会重新出现。
  - `已停止` 就是 Orca 用红点标记的会话：主智能体的这一轮因失败（令牌或用量额度用尽、认证错误等）或被中断而结束。你自己按 `Esc` 停下的会话显示为 `已完成`；子智能体还在运行时，会一直显示 `进行中`，直到它们结束。Orca 不会告诉插件停止的原因，所以无法显示原因。插件关闭期间停止的会话，以及不报告结束方式的旧版 Orca 上的会话，都显示为 `已完成`。
  - 智能体已经答完，但后台 shell（例如开着的开发服务器）还在运行时，Claude Code 会一直报告"进行中"。对进行中超过 1 分钟的终端，插件每分钟读一次最底部几行：如果只有 `1 shell` 之类的标记、没有忙碌标记（"esc to interrupt"），卡片就变成灰色的 `后台 shell`。这是根据屏幕文字推测的，Claude Code 改了措辞时就会仍显示"进行中"。
  - 在批准提示里点了允许之后，Orca 仍会一直报告"待批准"，直到被批准的命令执行完（命令耗时长的话会持续很久）。因此，对待批准的终端，插件每 3 秒（持续超过 2 分钟后每 10 秒）重新读取最底部几行：之前看到的批准提示消失、并出现忙碌标记（"esc to interrupt"）时，卡片就变为 `进行中`；批准提示再次出现或忙碌标记消失时，卡片会变回待批准（批准后 10 秒内再次出现的提示不会再次通知）。这同样是根据屏幕文字推测的，无法判断时会保持待批准，直到 Orca 更新状态。
  - 标题跟随 Orca 提供给插件的会话标题（Claude Code 对话名），变化后 20 秒内更新。手动改过的标签页名称插件看不到，因此不会跟随。标签页标题仍是默认的 `Claude Code` 时（例如 Claude Code 不生成话题摘要的环境），改用 Orca 会话历史中的标题（对话名或第一条消息的开头）。
  - 在 Orca 聊天窗口中运行的智能体会标注 `聊天`。它们没有终端，点击会打开其工作区。
  - 你正在 Orca 中查看的工作区，其卡片会有淡青色背景，在标题前显示一个眼睛图标，工作区名称也会加粗，方便看出哪些卡片对应当前屏幕上的内容。该工作区有多个会话时，它们都会被标出（Orca 不会告诉插件哪个终端标签页在最前面）。属于正在查看的工作区的 `已查看` 卡片也不会变淡。Orca 没有把正在查看的工作区 id 告诉插件时，会通过终端来匹配，因此只有聊天智能体的工作区不会被标出。
  - 颜色跟随 Orca 主题（浅色或深色）。
- **Dam**：需要批准时举手，停止时紧闭双眼，完成时吐舌头，进行中时看笔记本电脑，已查看后睡觉。角落里的大标记（橙色 !、红色 ■、绿色 ✓、蓝色 …、灰色 Z）让小卡片上也能一眼分清状态。
- **我的角色**：点击面板底部的 **⚙**，整个面板会变成设置界面，点顶部的 **←** 回到列表。在这个 **⚙ 设置**里，就能用你自己的图片（你的孩子、宠物或你自己）代替 Dam。可以在*所有状态*放一张，也可以每个状态各放一张。角落的小标记（!、■、✓、•、z）仍会显示状态。建议使用 128×128px 以上的正方形图片（会从中间裁成正方形，请把脸放在中间）。支持 PNG、JPG、GIF、WebP 和 SVG；图片会裁成 128px 圆形，只保存在这台电脑上的插件专用存储中。点**恢复为 Dam** 即可换回 Dam。
- **角色大小**：在同一个 **⚙ 设置**里，为卡片上的角色选择标准、大或特大。标准是原来的大小；选得越大，卡片也会略高一些。
- **顺序**：在同一个 **⚙ 设置**里，用 ↑ ↓ 调整待批准、已停止、已完成、进行中、已查看的顺序。顶部标签和“全部”列表中的卡片会按这个顺序排列；点**恢复默认顺序**即可还原。之前版本中设置的顺序会保留，已停止会插在待批准之后。
- **通知**：智能体开始等待批准或因失败而停止时弹出桌面通知。完成通知默认关闭。
- **发送意见或反馈问题**：点击面板底部 ⚙ 旁的对话气泡按钮，会打开 GitHub 新 issue 页面。不只是问题，改进建议也欢迎。页面会预先填好诊断信息（插件和 Orca API 版本、操作系统、工作区和智能体数量、最近的错误）。不包含工作区名称、路径、会话标题或终端内容，提交前可以修改或删除。
- 同时查看所有工作区，而不只是当前打开的那个。
- **语言**：面板、状态栏和通知跟随 Orca 界面语言（英语、韩语、简体中文、日语，其他语言显示英语）。Orca 设置页和命令面板中的名称为英文。

## 会话流程

```
进行中 ──(需要人来允许某个操作)──▶ 待批准 ──(允许)──▶ 进行中
进行中 ──(完成收到的指令并停下)──▶ 已完成 ──(打开 / ✓)──▶ 已查看
进行中 ──(因失败或中断而结束，例如令牌用尽)──▶ 已停止 ──(打开 / ✓)──▶ 已查看
已完成 / 已停止 / 已查看 ──(新指令)──▶ 进行中
```

- **已完成** 表示"智能体做完了收到的指令，在等下一条"，并不是整个项目完成。
- **已停止** 表示这一轮因失败或被中断而结束，没有做完收到的指令（Orca 的红点）。
- **已查看** 是你已经看过的已完成或已停止会话。
- 从列表移除的时机：已完成、已停止和已查看在**结束 7 天后**或用 `×` 删除时；所有会话在**终端或聊天标签页关闭时**（最迟 20 秒内）。待批准和进行中不会过期。

## 设置

Orca 设置 → 插件 → Looknme Dam

下面三个值（保留天数、批准通知、完成通知）也可以在面板的 ⚙ 设置界面中修改。无论在哪里修改，都是同一个值。

| 设置 | 默认 | 含义 |
|---|---|---|
| `Keep finished sessions (days)` | 7 | 已完成、已停止和已查看会话保留的天数。0 或更小则保留到终端关闭 |
| `Notify when approval is needed` | 开 | 等待批准或因失败停止时通知 |
| `Notify when done` | 关 | 完成时通知（会话多时可能频繁） |

## 一切都在本地

- 没有网络请求，没有外部字体或脚本，没有统计。
- 只在显示待批准卡片的最后几行、以及长时间运行终端的最底部几行时读取终端文字。只显示，不保存也不发送。
- 保存的只有：已查看、已移除和已停止的会话、语言、你的角色图片、角色大小和顺序，都放在本机的插件专用存储中。
- 意见反馈按钮只会在浏览器中打开已填好内容的 GitHub issue 页面。你自己提交之前，什么都不会发出去。

<a id="install"></a>

## 安装

1. 在 Orca 设置 → 插件中开启插件功能（"Turn on plugins"）。
2. 打开 [Orca 插件目录中的 Looknme Dam 页面](https://orca.dev/plugins/meteorpark.looknmedam?catalog=community)，点击 **Open in Orca**，然后在 Orca 打开的页面中安装。也可以在设置 → 插件中自行搜索 `Looknme Dam`，或者用 Add plugin → From a Git URL… 填入 `https://github.com/meteorpark/looknmedam`。
3. 查看 Orca 显示的权限列表并批准。

| 权限 | 用途 |
|---|---|
| `agent:read` | 接收智能体状态变化 |
| `workspace:read` | 读取工作区名称及其中的智能体 |
| `workspace:write` | 点击卡片时跳到终端（或工作区），打开侧边栏 |
| `terminal:read` | 读取待批准终端的最后几行（每 3～10 秒重读一次，以便发现你已批准），以及长时间运行终端的最底部几行（只显示，不保存） |
| `history:read` | 读取聊天窗口智能体的会话标题（不读取对话内容） |
| `notifications:show` | 待批准、已停止和完成通知 |
| `storage:own` | 保存已查看/已移除/已停止标记、语言、你的角色图片、角色大小和顺序（插件专用存储） |
| `settings:own` | 保留天数和通知设置 |

它不会请求向终端输入、运行智能体或读取你的文件的权限。

## 面板显示"已停止响应"时

Orca 本身卡住几秒时，可能会暂停面板（"This plugin panel stopped responding and was suspended."），并一直保持暂停，直到面板被重新打开。请点击**状态栏上的 Looknme Dam**（没有待批准时），或在命令面板运行 `Looknme Dam: Reload the panel`：插件会关闭再打开右侧边栏，让面板重新显示。

## 卸载

在 Orca 设置 → 插件中停用或移除 Looknme Dam，不会留下任何东西。

## 开发

```bash
orca plugin test . --json        # 测试
orca plugin validate . --json    # 清单与 API 检查
npx -p typescript tsc -p . --noEmit
orca plugin dev watch . --json   # 加载到 Orca，保存时自动重新加载
```

- `src/sessions.ts`：分组、排序、状态栏文字、通知判断、预览行（纯函数）
- `src/worker.ts`：状态收集、状态栏、通知、快捷键与命令、面板请求
- `panel/index.html` → `src/panel.ts`：侧边栏面板；卡片 HTML 在 `src/chips.ts`
- `src/i18n.ts`：界面文字（英语、韩语、中文、日语）
- `src/characters.ts`：由 `art/dam/` 生成的 Dam 图（`node tools/gen-characters.mjs`，请勿手动修改）
- `tools/screenshots.mjs`：用真实面板代码重新生成 `assets/screenshot-*.png`（`node tools/screenshots.mjs`，需要 bun 和 Chrome）

## 同一作者的其他插件

[Dev Tools](https://github.com/meteorpark/devtools-orca)：另一个 Orca 插件，在侧边栏面板中解码 JWT（JSON Web Token）、时间戳和 JSON。

## 许可

代码采用 MIT 许可（[LICENSE](LICENSE)）。Dam 角色图（`art/dam/`、`src/characters.ts` 中的 Dam 图以及 `assets/`）不在 MIT 许可范围内，保留所有权利。请勿在本插件之外使用、修改或再分发。
