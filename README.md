<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg" />
    <img src="assets/logo-light.svg" alt="Looknme Dam for Orca" width="380" />
  </picture>
</p>
<h3 align="center">See which agents are waiting for you, or just finished, across every Orca workspace.</h3>

<p align="center"><img src="assets/demo.gif" alt="Animated demo: agents work across workspaces; one asks for approval and moves to the top with its question; another finishes; clicking the approval opens its terminal, and after approval it is back to work" width="900" /></p>

<p align="center">
  <a href="https://orca.dev/plugins/meteorpark.looknmedam?catalog=community"><strong>Open in Orca</strong></a> &nbsp;·&nbsp;
  <a href="#install"><strong>Install</strong></a> &nbsp;·&nbsp;
  <a href="README.md"><strong>English</strong></a> &nbsp;·&nbsp;
  <a href="README.ko.md"><strong>한국어</strong></a> &nbsp;·&nbsp;
  <a href="README.zh-CN.md"><strong>简体中文</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Orca-plugin-E8590C?style=flat-square" alt="Orca plugin" />
  <img src="https://img.shields.io/badge/license-MIT-22c55e?style=flat-square" alt="MIT license" />
  <img src="https://img.shields.io/badge/version-0.29.0-0891b2?style=flat-square" alt="Version 0.29.0" />
  <img src="https://img.shields.io/badge/network-none-475569?style=flat-square" alt="No network requests" />
</p>

"Look and me, Dam" — *look at Dam*. The name and the character come from Dam, a little boy.

An Orca plugin that shows, at a glance, which agent sessions (Claude Code and others) **are waiting for your approval or just finished** — across every Orca workspace.

If it helps you, a [star on GitHub](https://github.com/meteorpark/looknmedam) helps other Orca users find it.

## Where to find it

<p align="center"><img src="assets/where.png" alt="Bell icon in the Orca right sidebar opens the panel; the status bar item jumps to the oldest approval" width="900" /></p>

## Why, when Orca already shows agent status?

Orca shows agent state on tabs, on worktree cards and in its Agents feed. That tells you **what every agent is doing**. Looknme Dam answers one narrower question, fast: **who needs me right now, and what do they want?**

- **Approvals first, in one list.** Every workspace in one sidebar panel, sorted approval → stopped → done → working, longest wait on top. No scanning worktree cards one by one, no experimental dashboard to turn on.
- **One key to get there.** `Cmd+Option+L`, or a click on the status bar, jumps to the terminal that has waited longest. The status bar names that session, so you know before you switch.
- **See the question before you jump.** An approval chip shows the terminal's last lines — the command and the question — so you know if it is a quick "yes".
- **A ping when it needs you.** A desktop notification the moment an agent starts waiting for approval, not only when it finishes.
- **Stopped is not Done.** A session that ended on a failure, such as running out of tokens, shows as a red `Stopped` instead of hiding among `Done`.
- **Done stays out of the way.** Done moves to `Seen` once you look, from the panel or in Orca itself, leaves after 7 days, or goes now with `×`.
- **Background shells aren't "working".** A finished agent that left a dev server running turns grey (`Background shell`) instead of looking busy forever.
- And Dam's face tells you the state before you read a word.

## See it in action

<p align="center">
  <img src="assets/screenshot-dark.png" alt="The panel in the dark theme" width="440" />
  <img src="assets/screenshot-settings.png" alt="Settings: the themes with a small preview each, and your own character for every state or per state" width="440" />
</p>
<p align="center"><img src="assets/screenshot-themes.png" alt="The panel in six themes: Cherry blossom, First snow, Knit, Fireside, Pixel and My picture" width="890" /></p>
<p align="center"><img src="assets/screenshot-folders.png" alt="The panel with project folders and the Frequent folders list, where the focused folder shows its path and how to open it" width="890" /></p>

## Features

- **Status bar**: a bell icon (the same one as the sidebar panel) with counts like `Done 1 · Working 3`. When something needs approval it switches to the session that has waited longest, e.g. `Approval: Fix the login API +1` (orange, warning icon). With nothing waiting but a stopped session, it reads `Stopped 1 · Done 1` and turns red. Click it to jump to that terminal; with nothing waiting, it toggles the right sidebar.
- **Shortcut `Cmd+Option+L`** (command palette: `Looknme Dam: Go to the session waiting for approval`): jump straight to the terminal that has waited longest for approval.
- **Sidebar panel (bell icon)**: a stack of chips — Dam, the session name and its state. Filter with the `All · Approval · Stopped · Done · Working · Seen` tabs. In a narrow sidebar the tab row tightens its spacing and then hides the color dots to stay on one line, and wraps only when even that does not fit.
  - The bar at the top has three icons and no text: ⚙ settings, a speech bubble (send feedback) and ☆ (star on GitHub). Hover an icon, or move keyboard focus to it, and a description of what it does shows right away. There is no refresh button: the list updates itself when a state changes, and if the list cannot be read the panel tries again after 3 seconds.
  - Approval chips pulse with an orange border and show the last few lines of the terminal (what the agent is asking). Done chips have a green border, stopped chips a red one.
  - Under `All`, approval and stopped sessions stay open at the top as **Your turn**. The rest is grouped into folders, one per project, even when its sessions run in different workspaces (worktrees); sessions without a project are grouped by workspace. Each folder is one row: a small folder with your character's face looking out, its name, and a pill per state with its count (`Done 4`, `Working 2`). The face shows the state that comes first in your order. Where the panel is too narrow for the name, the pills shrink to colored dots with numbers, and a longer name wraps beside them, so the name stays readable. Inside a folder, the second line of each chip names its workspace, unless it has the same name as the folder. Only the folder with the workspace you are viewing starts unfolded. Click a folder to fold or unfold it, or use **Collapse all** / **Expand all**. Point at a folder, or move keyboard focus to it, to see where it is on your disk: a project folder shows the project's folder, a workspace or bot folder its own. The row itself still shows only the name. `Cmd`+click (`Ctrl`+click on Windows and Linux), or `Cmd`/`Ctrl`+`Enter` with the keyboard, opens that folder in Finder or File Explorer instead of folding it. A folder on another computer (SSH) shows its path but cannot be opened from here. What you fold or unfold yourself is remembered and wins over that default, also when you go to a workspace in that folder later. The other tabs show a plain list, and **⚙ Settings** → *List layout* → *One list* brings the plain list back under `All` too.
  - Orca bots get a **Bots** section of their own, above **Folders**: one folder per bot, with `bot` written on its front. Where bots and other sessions are listed together (Your turn, Bookmarks, the other tabs, One list), a small `bot` mark stands before the bot's name. **Collapse all** / **Expand all** in each title works on that section only. Without bot sessions the list looks the same as before.
  - Order: approval → stopped → done → working → seen; within a group, the one waiting longest comes first.
  - Click a chip to jump to its terminal. Opening a done or stopped chip, or pressing `✓`, moves it to `Seen`. **✓✓ Mark all done as seen**, on the right of the list's title row under `All` and `Done`, does it for every done chip (stopped ones stay). Its label gets shorter in a narrow panel, down to just ✓✓, and it is hidden while nothing is done.
  - A done or stopped session also moves to `Seen` when you look at it in Orca itself, without the panel. It follows the eye icon. One that was in another workspace or behind another tab moves once you go to it and stay for about 1.5 seconds (passing through does not count). One that finishes on the screen you are viewing stays until you switch to another tab or workspace, so that what finished while you were away still shows as `Done` when you come back; switching away right as it finishes leaves it as `Done`. In a workspace with two or more terminals the count starts once the front tab has been read again after the move, so it takes a little longer, and it starts over if the computer sleeps in between. A tab switch inside a workspace is noticed within about 3 seconds while the panel is open and within about 30 seconds while it is closed. While you are viewing a chat, file or browser tab the eye is also on the first terminal tab, so a done session there counts as seen too, and a move from the first terminal tab to such a tab goes unnoticed. A screen change made by a program rather than by you counts the same way. Without the `orca` command this works only in workspaces with at most one terminal. A session moved by mistake is still under the `Seen` tab, and **⚙ Settings** → *Seen* turns this off.
  - Hover a done, stopped or seen chip to show `×`, which removes it from the list. It comes back if that session starts working again.
  - `Stopped` is what Orca marks with a red dot: the main agent's turn ended on a failure (out of tokens or usage limit, an authentication error, …) or was cut off. A session you stopped yourself with `Esc` shows as `Done`, and while subagents are still running it stays `Working` until they finish. Orca does not tell plugins why a session stopped, so the reason is not shown. A session that stopped while the plugin was off, or on an older Orca that does not report how a turn ended, shows as `Done`.
  - When the agent has answered but a background shell (a dev server, say) is still running, Claude Code keeps reporting "working". For terminals working longer than a minute, the plugin reads the bottom lines once a minute; if there is a shell marker like `1 shell` and no busy marker ("esc to interrupt"), the chip turns grey and reads `Background shell`. This is a guess from screen text: if Claude Code changes its wording, the chip simply stays "working".
  - After you approve, Orca keeps reporting "needs approval" until the approved command finishes, which can take a while. While a terminal waits for approval, the plugin re-reads its bottom lines every 3 seconds (every 10 seconds once it has lasted over 2 minutes); once the approval prompt it saw is gone and a busy marker ("esc to interrupt") shows, the chip turns to `Working`. If the prompt comes back or the busy marker disappears, so does the approval chip (a prompt that comes back within 10 seconds of your approval does not notify again). This too is a guess from screen text: when it cannot tell, the chip stays on approval until Orca updates it.
  - A terminal session's title is the name shown on its Orca tab, including a name you gave it by hand; the plugin reads it with the `orca` command and updates within 20 seconds. A tab with a single pane shows the tab name even if you set a pane title (just like Orca's tab row). In a tab split into several panes, a pane title you set is used, otherwise that pane's name. A chat updates within about a minute once it has reported its status at least once. If the command cannot be used, the session title Orca gives plugins (the Claude Code conversation name) is used, and a renamed tab may then show its terminal title. While the tab still shows the default `Claude Code` (for example when Claude Code does not summarize the topic), the title from Orca's session history (the conversation name or the start of the first message) is used instead.
  - Agents running in Orca's chat pane are marked `chat`. They have no terminal, so clicking opens their workspace.
  - The chips of the workspace you are viewing in Orca get a light teal background, an eye icon before the title and a bold workspace name, so you can tell which chips belong to what is on screen. A session whose tab is behind another tab keeps only the bold teal workspace name. Orca tells plugins only about terminal tabs, and while a chat, file or browser tab is in front it reports the first terminal tab as the one in front. So chats are marked unless the workspace's tabs are not split and a terminal tab other than the first is in front, and while you look at a chat, file or browser tab, the first terminal tab of that workspace is marked too (the two cannot be told apart). If you split the tabs and keep only a chat on one side, Orca leaves that side out, so the chat may lose its eye while the other side shows a terminal tab other than the first. A `Seen` chip is not dimmed while it is on screen. If Orca does not pass the id of the workspace on screen to plugins, it is found through its terminals, so a workspace that only has chat agents is not marked.
  - Tab names and which terminal tab is in front are not in the plugin API, so the plugin runs the `orca` command on this computer to read them (every 20 seconds, and every 2.5 seconds while the panel is open and the workspace you are viewing has a session and two or more terminal tabs, so the eye follows a tab you click in Orca within about 3 seconds). What it reads never leaves your computer. If the command cannot be used, everything works as before.
  - Opening a folder is not in the plugin API either, so the plugin starts Finder (`open`) or File Explorer (`explorer.exe`; `xdg-open` on Linux) itself. It does so only when you `Cmd`/`Ctrl`+click a folder, and only with the folder path Orca reported for it. On macOS a folder whose name has an extension (it could be an app bundle, which `open` would run) is shown selected in Finder instead of opened. Folder paths are shown only: they are not stored, logged or added to feedback.
  - Colors follow your Orca theme (light or dark).
- **Bookmarks**: pin a session you will come back to by clicking the pink bow on Dam's head (or on the upper left edge of your own picture). It appears when you point at a chip, and always on touch screens; the `B` key does the same for the focused session. Pinned sessions sit under **Bookmarks**, between **Your turn** and the folders, one 40px row each: face, name, project, state. They keep the order you pinned them in, whatever their state, never fade, never leave after the retention period, and are not repeated in the folders. While one needs approval or is stopped, it shows only under **Your turn**, with its bow, and goes back to its own place in the order once you have dealt with it. The number in the title counts the rows shown there, and the section is hidden while every pinned session is under Your turn. Close the tab and the row stays: **Resume** carries on with the conversation in a new tab. Orca does not let a plugin reopen a closed chat, so a closed chat offers **Open workspace** instead, and so does an agent Orca cannot resume. Click the bow again to remove the bookmark; a short notice offers **Undo** both ways. Up to 30. A bookmark belongs to the conversation (its agent session ID), so it survives restarts and moved tabs, and a new conversation in the same tab (`/clear`) does not inherit it. A session whose ID the agent has not reported yet cannot be pinned. Not shown on older Orca versions that do not report session IDs.
- **Recently closed**: close a tab by mistake and its session waits for a day at the bottom of the panel, under **Recently closed**. **↻ Reopen** opens a new tab in the same workspace and carries on with that conversation, the way Orca's own Resume does; if the conversation is already open in another tab, it takes you there instead. `×` removes it from the list, and the section folds with its header. The section stays visible with a one-line hint when nothing has been closed. It only lists terminal sessions whose tab is really gone: a workspace put to sleep, or an agent you quit with its tab left open, does not show up there. Not shown on older Orca versions that cannot resume a session from a plugin.
- **Frequent folders**: the folders you open most are listed at the bottom of the panel, under **Recently closed**, whether or not an agent is working there. Click one to go to the workspace you last viewed in it. As with the folders in the list, pointing at one shows its real path, and `Cmd`/`Ctrl`+click opens it. Orca does not tell plugins how often a folder was opened, so Looknme Dam counts it itself from this version on: each time you switch to a workspace in another folder (going back within 10 minutes counts once), with older visits counting less and less (half after 14 days). Until there are enough counts, the remaining places go to the folders with the latest activity in Orca. Bot folders are left out. Choose how many to show in **⚙ Settings** (5 by default, up to 20, 0 hides the section); the section folds with its header.
- **Dam**: raises a hand when approval is needed, squeezes his eyes shut when stopped, sticks his tongue out when done, looks at his laptop while working, and sleeps once seen. A big badge in the corner (orange !, red ■, green ✓, blue …, grey Z) keeps the states easy to tell apart even on small chips.
- **Themes**: under *Theme*, at the top of **⚙ Settings** (the gear at the top of the panel), pick Cherry blossom, First snow, Knit, Fireside, Pixel or My picture. A theme changes the colors of the panel and adds small decorations at the top right and along the bottom, with a light and a dark version that follow your Orca theme. The Pixel theme also brings a pixel font and a pixel Dam (a character of your own stays as it is). Approval, stopped and done colors stay the same in every theme, and *Default* is the look the panel has always had.
  - **Follow the seasons** (off by default, offered with Cherry blossom and the three winter themes) shows the winter theme you picked last (First snow if you never picked one) from December to February and Cherry blossom from March to May, by the date of this computer. Summer and autumn show Default until their themes arrive. If you pick a theme of another season, the switch turns off, so the theme you pressed is the one you see.
  - **Falling pieces**: when a session is done, petals, snowflakes, sparks or stars, depending on the theme, fall over the panel once. Each theme has its own switch (*Scatter petals when a session is done*, on by default), and nothing falls while Reduce motion is on in your system settings. Default and My picture have none.
  - **My picture** puts your own still picture (PNG, JPG or WebP, up to 20 MB) behind the list. Choose its *Placement*: *Fit to top* (at least 840 px wide, any height; when the panel is longer than the picture, the picture fades out and the rest continues in the color of its bottom edge), *Fill* (a tall picture of about 840×2000 px; the sides or the bottom are cropped to the panel) or *Tile* (a 256×256 px square that repeats seamlessly; it fills a panel of any length). The settings tell you when a picture does not suit the placement. *Picture strength* is Subtle, Normal or Strong, and text that sits right on the picture gets a translucent backing. Large pictures are made smaller and stay on this computer. **Remove** takes the picture out and goes back to Default.
- **My character**: press **⚙** at the top of the panel and the whole panel becomes the settings screen; **←** at the top takes you back to the list. In these **⚙ Settings** you can use your own picture (your child, your pet, yourself) instead of Dam. Put one picture in *Every state*, or a different one per state. A small corner badge (!, ■, ✓, •, z) still shows the state. A square picture of 128×128 px or larger works best (the middle is cropped to a square, so keep the face centered). PNG, JPG, GIF, WebP and SVG work; pictures are cut to a 128px circle (a GIF keeps moving: up to about 43 KB it is kept as it is, and a larger one, up to 20 MB, is made into a small moving WebP; an extremely long or wide one is saved as a still, and the screen says so) and kept in the plugin's own storage on this computer. **Back to Dam** brings Dam back.
- **Picture in the folders**: the folders show your character as well (Dam's face until you add a picture). To put one picture in every folder whatever its state, add it under *Picture in the folders*, right below the character slots in the same **⚙ Settings**; the slot previews it inside a folder. It takes the same files and sizes as the character slots, but the picture is not cropped: the whole picture is scaled down to fit. **Remove** brings your character back to the folders, and **Back to Dam** removes this picture too.
- **Character size**: in the same **⚙ Settings**, choose Small, Normal, Large, Extra large, Huge or Largest for the character on each chip (22, 28, 36, 48, 64 or 80 px). A preview chip right below the buttons shows the size you picked with your Working character, so you see it without going back to the list. Normal is the size it has always been; Small also makes the folders and the space inside each chip smaller, so more sessions fit on screen; the chips grow with the larger sizes, and the larger the character, the less room is left for the title, so the two largest sizes suit a wider panel.
- **Color of the workspace you are viewing**: in the same **⚙ Settings**, pick one of eight colors, or your own, for the chip background, the eye and the workspace name of the workspace you are viewing, and choose Subtle, Normal or Strong. It is adjusted for light and dark themes, and the dark theme's default is stronger than before. With a theme on, the theme's own color is used until you pick one, and **Theme color** at the start of the row brings it back.
- **List layout**: in the same **⚙ Settings**, choose *By folder* (default) or *One list* for the `All` tab.
- **Order**: in the same **⚙ Settings**, move Approval, Stopped, Done, Working and Seen up or down with ↑ ↓. The tabs and the chips under All follow your order; **Default order** puts it back. An order you set in an earlier version is kept, with Stopped placed right after Approval.
- **Notifications**: a desktop notification when an agent starts waiting for approval or stops on a failure. The title says what happened and where, e.g. `Done — my-app › develop` (project › workspace, as on the chip). Done notifications are off by default.
- **Send feedback or report a problem**: the speech bubble button next to ⚙ at the top of the panel opens a new GitHub issue. Ideas for making it better are as welcome as problems. The issue comes with diagnostics filled in (plugin and Orca API versions, OS, workspace and agent counts, recent errors). No workspace names, paths, session titles or terminal text are included, and you can edit or remove it before submitting.
- **Star on GitHub**: the ☆ button next to the speech bubble opens this repository in your browser. If Looknme Dam is useful to you, a ★ Star there helps others find it.
- **What's new after an update**: when Looknme Dam moves to a new version, a line at the top of the panel says so. *What's new* opens that version's release notes and closes the line; × just closes it. Either way it stays hidden until the next update. Nothing is checked online: the panel only compares its own version with the one whose notice you last closed.
- Covers every workspace, not just the one you are looking at.
- **Languages**: the panel, status bar and notifications follow Orca's UI language (English, Korean, Simplified Chinese, Japanese; anything else falls back to English). Command names in Orca's command palette are in English.

## Session lifecycle

```
Working ──(needs a human to allow something)──▶ Needs approval ──(allowed)──▶ Working
Working ──(finished the instructions and stopped)──▶ Done ──(opened / viewed in Orca / ✓)──▶ Seen
Working ──(ended on a failure or was cut off, e.g. out of tokens)──▶ Stopped ──(opened / viewed in Orca / ✓)──▶ Seen
Done / Stopped / Seen ──(new instructions)──▶ Working
```

- **Done** means "the agent finished what it was asked and is waiting for the next instruction", not that the whole project is finished.
- **Stopped** means the turn ended on a failure or was cut off before the agent finished (Orca's red dot).
- **Seen** is a done or stopped session you have already looked at.
- Sessions leave the list when: done, stopped and seen ones are **7 days old** or removed with `×`; any session's **terminal or chat tab is closed** (within 20 seconds). A closed terminal session then waits under **Recently closed** for a day. Approval and working sessions never expire, and neither do bookmarked sessions.

## Settings

Press **⚙** at the top of the panel. Next to the theme, your character, its size, the list layout, the order and the color of the workspace you are viewing, the settings screen has these four:

| Setting | Default | Meaning |
|---|---|---|
| Frequent folders → *Folders to show* | 5 | How many folders to list under Recently closed (0 to 20). 0 hides the section |
| Seen → *Mark as seen when viewed in Orca* | on | Also move a done or stopped session to `Seen` when you look at it in Orca itself. Off: only opening it from the panel or pressing `✓` moves it |
| Retention → *Keep finished sessions* | 7 days | How long done, stopped and seen sessions stay. 0 keeps them until the terminal closes |
| Notifications → *When approval is needed* | on | Notification when an agent waits for approval or stops on a failure |
| Notifications → *When an agent is done* | off | Notification when an agent finishes (can be frequent) |

Since 0.20.0 the keep and notification settings are no longer in Orca Settings → Plugins → Looknme Dam. Values you changed there in an earlier version are carried over when you update.

## Everything stays local

- No network requests, no external fonts or scripts, no analytics. The font of the Pixel theme comes with the plugin.
- Terminal text is read only for the last lines of a chip waiting for approval and the bottom lines of long-running ones. It is shown, never stored or sent.
- Saved, in the plugin's own storage on this computer: seen, removed and stopped sessions, recently closed sessions (title, workspace and project names, agent and session ID; removed a day after closing, at the next check while Orca runs), bookmarks (the same details and whether it is a bot's, kept until you remove them, at most 30), how often and when you last opened a folder (project ID, or workspace ID without a project, and the ID of the workspace last viewed there; no names or paths, at most 100 folders), the language, your character pictures (and the picture in the folders), the theme with its options and the picture of My picture, the character size, the color of the workspace you are viewing, the list layout, the folders you folded or unfolded (by project ID, or by workspace ID without a project; the latter is forgotten when you remove the workspace while the plugin runs, and at most about 200 are kept), your order, how long to keep finished sessions, how many frequent folders to show, your notification choices and whether viewing in Orca marks as seen, and the last version whose update notice you closed.
- The feedback and ☆ buttons and *What's new* only open a GitHub page in your browser (a prefilled issue, this repository, or the release notes). Nothing leaves your computer until you submit or star it yourself.

<a id="install"></a>

## Install

1. In Orca Settings → Plugins, turn plugins on ("Turn on plugins").
2. Open [Looknme Dam in the Orca plugin directory](https://orca.dev/plugins/meteorpark.looknmedam?catalog=community) and press **Open in Orca**, then install it from the page Orca shows. Or find `Looknme Dam` in Settings → Plugins yourself, or use Add plugin → From a Git URL… with `https://github.com/meteorpark/looknmedam`.
3. Review the access list Orca shows and approve it.

| Access | Used for |
|---|---|
| `agent:read` | Receive agent status changes |
| `agent:launch` | Reopen a recently closed session in a new tab, only when you press ↻ Reopen, or a closed bookmarked session, only when you press Resume |
| `workspace:read` | Read workspace and project names, their folder paths (to tell which ones are bots, and to show a folder's path when you point at it) and the agents in them |
| `workspace:write` | Jump to a terminal (or workspace) when you click a chip or a frequent folder; open the sidebar |
| `terminal:read` | Read the last few lines of a terminal waiting for approval (again every 3 to 10 seconds, to notice that you approved), and the bottom lines of long-running ones (shown only, never stored) |
| `history:read` | Read session titles of chat-pane agents (not the conversation) |
| `notifications:show` | Approval, stopped and done notifications |
| `storage:own` | Remember seen/removed/stopped and recently closed sessions, bookmarks, the folders you open often, the language, your own character pictures, the theme and its picture, the character size, the color of the workspace you are viewing, the list layout and folded folders, your order, how long to keep finished sessions, your notification choices and whether viewing in Orca marks as seen (plugin-private storage) |
| `settings:own` | Read, once, the keep-days and notification settings an earlier version saved in Orca's settings, to carry them over |

It does not ask to type into terminals or read your files, it starts an agent only when you press ↻ Reopen, and it opens Finder or File Explorer only when you `Cmd`/`Ctrl`+click a folder.

## If the panel says it stopped responding

When Orca itself freezes for a few seconds, it may suspend the panel ("This plugin panel stopped responding and was suspended."), and Orca keeps it suspended until the panel is opened again. Click the **Looknme Dam status bar item** (with no approval waiting), or run `Looknme Dam: Reload the panel` from the command palette: the plugin closes and reopens the right sidebar so the panel comes back.

## Uninstall

Disable or remove Looknme Dam in Orca Settings → Plugins. Nothing is left behind.

## Development

```bash
orca plugin test . --json        # tests
orca plugin validate . --json    # manifest and API checks
npx -p typescript tsc -p . --noEmit
orca plugin dev watch . --json   # load into Orca and reload on save
```

- `src/sessions.ts`: grouping, sorting, status-bar text, notification rules, preview lines (pure functions)
- `src/groups.ts`: Your turn, the bot folders and the project folders, what is folded, their HTML (pure functions)
- `src/closed.ts`: the recently closed list: keep for a day, at most 10, read what was saved (pure functions)
- `src/frequent.ts`: the frequent folders list: counting visits, ranking, markup (pure functions)
- `src/pins.ts`: bookmarks: order, limit, read what was saved, match them to the listed sessions (pure functions)
- `src/themes.ts`: themes: the list (colours, decorations, falling pieces), the CSS made from it, the season rule, the theme section of the settings (pure functions). To add a theme, add one entry to `THEMES` and put its pictures in `assets/themes/`
- `src/backdrop.ts`: the My picture theme: saving the picture in parts, picture checks and size advice, colours taken from the picture (pure functions)
- `src/color.ts`: colour math (mixing, contrast)
- `src/folders.ts`: where a folder row's folder is, on which computer (pure functions); `src/opener.ts`: the command that opens it in Finder or File Explorer (worker only)
- `src/worker.ts`: builds the worker parts, connects them, registers shortcut and commands. The parts are in `src/worker/`:
  - `core.ts` (what every part shares), `store.ts` (stored marks), `prefs.ts` (settings and folds)
  - `sync.ts` (reads every workspace), `events.ts` (what Orca reports), `rows.ts` (state changes of one session), `screens.ts` (reads terminal screens), `tabs.ts` (tab names, front tab), `titles.ts`, `seen.ts`, `closing.ts`
  - `list.ts` (panel list, status bar, notifications), `requests.ts` (panel requests), `open.ts`, `pins.ts`, `folders.ts` (folder paths, opening a folder)
- `panel/index.html` → `src/panel.ts`: the sidebar panel: reads the list, draws it, handles clicks. The parts are in `src/panel/`:
  - `style.ts` (colour variables and layout CSS), `list.ts` (puts the list on screen), `look.ts` (order, size, theme, colour, list style, folds), `backdrop.ts` (the picture of the My picture theme), `decor.ts` (theme decorations), `fall.ts` (pieces that fall when a session finishes), `settings.ts` (the ⚙ screen), `slots.ts` and `pictures.ts` (your pictures), `marks.ts` (bookmarks)
  - chip HTML lives in `src/chips.ts`
- `src/i18n.ts`: UI text (English, Korean, Chinese, Japanese)
- `src/characters.ts`: Dam drawings generated from `art/dam/` (`node tools/gen-characters.mjs`; do not edit by hand)
- `tools/screenshots.mjs`: regenerates `assets/screenshot-*.png` from the real panel code (`node tools/screenshots.mjs`, needs bun and Chrome)
- `tools/demo-gif.mjs`: makes the animated demo `assets/demo.gif`·`demo-ko.gif` from the real panel code with example sessions (`node tools/demo-gif.mjs`, needs bun, Chrome and Python with Pillow)

## Also by the author

[Dev Tools](https://github.com/meteorpark/devtools-orca) — another Orca plugin: decode JWTs (JSON Web Tokens), timestamps and JSON in a sidebar panel.

## License

The code is MIT ([LICENSE](LICENSE)). The Dam artwork (`art/dam/`, the Dam drawings in `src/characters.ts`, and `assets/`) is not covered by the MIT License; all rights are reserved. Please do not reuse, modify or redistribute it outside this plugin.

The pixel font of the Pixel theme is Galmuri11 (`assets/themes/fonts/`), © 2019-2025 Lee Minseo, under the SIL Open Font License 1.1 ([OFL.txt](assets/themes/fonts/OFL.txt)).
