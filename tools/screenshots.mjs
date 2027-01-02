// README·목록용 스크린샷(assets/screenshot-*.png, 1600×1000)을 실제 패널 코드로 만든다.
// 필요: bun(패널 번들), Google Chrome(헤드리스). 실행: node tools/screenshots.mjs
// 패널은 가짜 orca 객체(예시 세션·저장소)로 띄우고, 왼쪽에 제목·설명을 붙여 찍는다.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const work = mkdtempSync(join(tmpdir(), 'looknmedam-shots-'))
execFileSync('bun', ['build', join(root, 'src/panel.ts'), '--outfile', join(work, 'panel.js'), '--target', 'browser'], { stdio: 'ignore' })

const MIN = 60_000
const rows = (lang) => {
  const ko = lang === 'ko'
  const now = Date.now()
  const web = { project: ko ? '홈페이지' : 'website', projectId: 'web' }
  const app = { project: ko ? '모바일 앱' : 'mobile-app', projectId: 'app' }
  const r = (key, state, title, ws, ago, extra = {}) => ({ key, terminalId: key, workspaceId: ws, workspaceName: ws, project: '', title, agent: 'claude', sessionId: `s-${key}`, state, since: now - ago, dismissed: false, ...extra })
  return [
    r('a', 'blocked', ko ? '로그인 API 수정' : 'Fix the login API', 'login-fix', 2 * MIN, { ...web, preview: ['Bash command', 'npm run migrate', 'Do you want to proceed?'] }),
    r('f', 'done', ko ? '데이터 이전 스크립트' : 'Data migration script', 'db-migration', 8 * MIN, { ...web, stopped: true }),
    r('b', 'done', ko ? '결제 화면 테스트 추가' : 'Add checkout tests', 'checkout-tests', 5 * MIN, web),
    r('c', 'working', ko ? '문서 링크 점검' : 'Check the docs links', ko ? '문서봇' : 'docs-bot', 40 * MIN, { bot: true }), // 봇은 프로젝트 없이 봇마다 폴더 하나
    r('g', 'done', ko ? '아침 소식 모으기' : 'Collect the morning news', ko ? '소식봇' : 'news-bot', 15 * MIN, { bot: true }),
    r('d', 'working', ko ? '푸시 알림 리팩터링' : 'Refactor push notifications', 'push-refactor', 12 * MIN, { ...app, here: true }), // 보고 있는 워크스페이스 (물든 칩 + 눈)
    r('e', 'done', ko ? '주간 보고서 쓰기' : 'Write the weekly report', ko ? '보고서봇' : 'report-bot', 60 * MIN, { bot: true, dismissed: true }), // 책갈피에 꽂은 봇 (이름 앞에 bot 표시)
  ]
}

// 책갈피 (예시 셋): 꽂은 순서대로. a 는 승인 대기라 '내 차례'에서 리본을 달고 있다
const pins = (all) => ['b', 'a', 'e'].flatMap((k) => all.find((r) => r.key === k) ?? []).map(({ key, sessionId, agent, title, workspaceId, workspaceName, project, bot }) => ({ key, sessionId, agent, title, workspaceId, workspaceName, project, ...(bot && { bot }) }))

// 최근에 닫은 세션 칸 (예시 하나)
const closedList = (lang) => {
  const ko = lang === 'ko'
  return [{ sessionId: 'closed-1', agent: 'claude', workspaceId: 'search-speed', workspaceName: 'search-speed', project: ko ? '홈페이지' : 'website', title: ko ? '검색 페이지 속도 개선' : 'Speed up the search page', closedAt: Date.now() - 6 * MIN }]
}

// 폴더 화면(screenshot-folders*.png): 자주 연 폴더 칸(예시 셋)과 폴더의 실제 경로
const frequentList = (lang) => {
  const ko = lang === 'ko'
  return [['p:web', ko ? '홈페이지' : 'website', 'checkout-tests'], ['p:app', ko ? '모바일 앱' : 'mobile-app', 'push-refactor'], ['w:notes', ko ? '메모' : 'notes', ko ? '메모' : 'notes']]
    .map(([key, name, workspaceName]) => ({ key, name, workspaceId: workspaceName, workspaceName }))
}
const PLACES = { 'p:web': { path: '/Users/me/code/website', open: true }, 'p:app': { path: '/Users/me/code/mobile-app', open: true }, 'w:notes': { path: '/Users/me/notes', open: true } }
/** 폴더 화면의 짧은 목록: 프로젝트 폴더 둘 */
const folderRows = (lang) => rows(lang).filter((r) => r.key === 'b' || r.key === 'd')

const panelPage = `<!doctype html><html><head><meta charset="utf-8"><style>
html.light { --orca-background:#fff; --orca-foreground:#212529; }
html.dark { --orca-background:#1f2128; --orca-foreground:#f1f3f5; }
html, body { overflow:hidden; }
.st-waiting { animation:none !important; } /* 깜빡임 중간이 찍히지 않게 */
.st-working .st { animation:none !important; } /* 작업 중 글자의 숨쉬기도 멈춰 찍는다 */
</style></head><body><script>
const q = new URLSearchParams(location.search)
document.documentElement.className = q.get('theme')
if (q.get('zoom')) document.documentElement.style.zoom = q.get('zoom')
const store = JSON.parse(q.get('store') || '{}'); const listeners = []
const prefs = { keepDays: 7, notifyWaiting: true, notifyDone: false, seenByViewing: true, frequentCount: 5 }
const snap = JSON.parse(decodeURIComponent(q.get('snap')))
window.orca = { locale: q.get('lang'),
  plugin: { request: async (n) => (n === 'sessions.get' || n === 'sessions.refresh') ? snap : n === 'prefs.get' ? { ...prefs } : { ok: true, opened: true }, on() {} },
  storage: { get: async (k) => (k in store ? store[k] : null), set: async (k, v) => { store[k] = v; listeners.forEach((l) => l({ key: k })) },
    delete: async (k) => { delete store[k]; listeners.forEach((l) => l({ key: k })) }, keys: async () => Object.keys(store), onDidChange(l) { listeners.push(l); return { dispose() {} } } } }
</script><script type="module" src="panel.js"></script></body></html>`
writeFileSync(join(work, 'panel.html'), panelPage)

const SHOTS = [
  { file: 'screenshot-light.png', lang: 'en', theme: 'light', title: 'One glance, every agent',
    bullets: ['Approval requests first, with what they ask', 'Pin a session with the pink bow and it keeps its place', 'One folder per project, and one per bot', 'Click a chip to jump to its terminal'] },
  { file: 'screenshot-settings.png', lang: 'en', theme: 'light', settings: true, title: 'Make it yours',
    bullets: ['Themes for the whole panel, or your own picture behind it', 'Your own character instead of Dam, one for every state or one per state', 'Choose the character size, the colors and the tab order', 'Pictures stay on this computer'] },
  { file: 'screenshot-folders.png', lang: 'en', theme: 'light', folders: true, title: 'Your folders, close at hand',
    bullets: ['Point at a folder to see where it is on your disk', 'Cmd/Ctrl+click opens it in Finder or File Explorer', 'The folders you open most, at the bottom of the panel'] },
  { file: 'screenshot-folders-ko.png', lang: 'ko', theme: 'light', folders: true, title: '폴더를 가까이',
    bullets: ['폴더에 커서를 대면 실제 경로가 보임', 'Cmd/Ctrl+클릭하면 Finder나 파일 탐색기로 열림', '자주 연 폴더는 패널 맨 아래에'] },
  { file: 'screenshot-dark.png', lang: 'en', theme: 'dark', title: 'Follows your Orca theme',
    bullets: ['Light and dark', 'English, 한국어, 中文, 日本語', 'Status bar count + Cmd+Option+L jumps to the oldest approval'] },
  { file: 'screenshot-ko.png', lang: 'ko', theme: 'light', title: '한눈에 보는 에이전트',
    bullets: ['승인이 필요한 세션을 맨 위에, 무엇을 묻는지까지', '분홍 리본으로 꽂은 세션은 늘 같은 자리에', '나머지는 봇별, 프로젝트별 폴더로', '칩을 누르면 그 터미널로 이동'] },
  { file: 'screenshot-settings-ko.png', lang: 'ko', theme: 'light', settings: true, title: '내 마음대로',
    bullets: ['패널 전체의 테마, 또는 내 그림 배경', '담이 대신 내 캐릭터: 한 장으로 모든 상태, 또는 상태마다 따로', '캐릭터 크기와 색, 탭 순서도 내가 정하기', '그림은 이 컴퓨터에만 저장'] },
]

// 테마 여섯을 한 장에 (assets/screenshot-themes.png): 이름, 테마 id, 밝게·어둡게
const THEMES = [['Cherry blossom', 'sakura', 'light'], ['First snow', 'snow', 'dark'], ['Knit', 'knit', 'light'], ['Fireside', 'hearth', 'dark'], ['Pixel', 'dot', 'light'], ['My picture', 'own', 'light']]
/** 아래 장식까지 보이게 짧은 목록: 승인(내 차례) 하나와 책갈피에 꽂은 완료 하나 */
const themeRows = () => rows('en').filter((r) => r.key === 'a' || r.key === 'b').map((r) => ({ ...r, preview: undefined }))

const esc = (s) => s.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
const frame = (s, url) => `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin:0; width:800px; height:500px; overflow:hidden; font-family:-apple-system, "Apple SD Gothic Neo", sans-serif;
  background:${s.theme === 'dark' ? '#1a1b20' : '#f6f3ee'}; color:${s.theme === 'dark' ? '#f1f3f5' : '#212529'}; }
.text { position:absolute; left:${s.settings ? 40 : 50}px; top:96px; width:${s.settings ? 296 : 300}px; }
h1 { margin:0 0 22px; font-size:31px; line-height:1.15; letter-spacing:-.5px; }
ul { margin:0; padding-left:18px; color:${s.theme === 'dark' ? '#adb5bd' : '#5c636a'}; font-size:15.5px; line-height:1.45; }
li { margin-bottom:10px; }
.card { position:absolute; left:${s.settings ? 352 : 380}px; top:12px; width:${s.settings ? 428 : 370}px; height:476px; border-radius:20px; overflow:hidden;
  border:1px solid ${s.theme === 'dark' ? '#33353d' : '#e3e0da'}; background:${s.theme === 'dark' ? '#1f2128' : '#fff'}; box-shadow:0 10px 30px rgba(0,0,0,.06); }
iframe { border:0; width:100%; height:100%; }
</style></head><body><div class="text"><h1>${esc(s.title)}</h1><ul>${s.bullets.map((b) => '<li>' + esc(b) + '</li>').join('')}</ul></div>
<div class="card"><iframe src="${url}"></iframe></div></body></html>`

const themesFrame = (urls) => `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin:0; width:800px; height:500px; overflow:hidden; font-family:-apple-system, "Apple SD Gothic Neo", sans-serif; background:#f6f3ee; color:#212529; }
h1 { margin:15px 24px 11px; font-size:23px; line-height:1.15; letter-spacing:-.4px; }
.grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:9px 14px; padding:0 24px; }
.card { height:193px; overflow:hidden; outline:1px solid #e3e0da; border-radius:12px; box-shadow:0 4px 14px rgba(0,0,0,.06); }
iframe { display:block; border:0; width:200%; height:200%; transform:scale(.5); transform-origin:0 0; } /* 실제 크기로 그려 줄인다: 아래 장식의 자리가 패널에서와 같게 */
p { margin:4px 0 0; text-align:center; font-size:12px; font-weight:600; color:#5c636a; }
</style></head><body><h1>Six themes, one of them your own picture</h1><div class="grid">${urls.map((u, i) => `<div><div class="card"><iframe src="${esc(u)}"></iframe></div><p>${THEMES[i][0]}</p></div>`).join('')}</div></body></html>`

const TYPES = { js: 'text/javascript', html: 'text/html', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2' }
const srv = http.createServer((q, r) => {
  const p = q.url.split('?')[0]
  let body
  try {
    body = readFileSync(join(p.startsWith('/assets/') ? root : work, p)) // 테마의 그림·글꼴은 저장소의 것을 준다
  } catch {
    r.writeHead(404)
    return r.end()
  }
  r.writeHead(200, { 'content-type': TYPES[p.split('.').pop()] ?? 'application/octet-stream' })
  r.end(body)
}).listen(0)
const base = 'http://127.0.0.1:' + srv.address().port

// Chrome (DevTools Protocol)
if (!existsSync(CHROME)) throw new Error('Chrome not found at ' + CHROME + ' (set CHROME)')
const prof = mkdtempSync(join(tmpdir(), 'looknmedam-chrome-'))
const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--disable-extensions', 'about:blank'], { stdio: 'ignore' })
let port = ''
for (let i = 0; i < 200 && !port; i++) {
  await sleep(50)
  const f = join(prof, 'DevToolsActivePort')
  if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0]
}
const { webSocketDebuggerUrl } = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json()
const ws = new WebSocket(webSocketDebuggerUrl)
await new Promise((ok) => (ws.onopen = ok))
let seq = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m)
    pending.delete(m.id)
  }
}
const send = (method, params = {}) => new Promise((ok) => { const id = ++seq; pending.set(id, ok); ws.send(JSON.stringify({ id, method, params })) })
const run = async (expr) => {
  const m = await send('Runtime.evaluate', { expression: '(async () => {' + expr + '\n})()', awaitPromise: true, returnByValue: true })
  if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description ?? 'page error')
  return m.result?.result?.value
}
const waitFor = async (expr) => {
  for (let i = 0; i < 200; i++) {
    if (await run('return !!(' + expr + ')')) return
    await sleep(50)
  }
  throw new Error('timed out: ' + expr)
}
await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 500, deviceScaleFactor: 2, mobile: false })

// 내 캐릭터 예시 그림: 동그란 고양이 (canvas 로 그림)
const PICTURE = `(async () => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#ffd8a8'); g.addColorStop(1, '#ffa94d'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.font = '170px "Apple Color Emoji"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🐱', 128, 142);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png')); const dt = new DataTransfer(); dt.items.add(new File([blob], 'cat.png', { type: 'image/png' }));
  document.querySelector('[data-slot=all]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`

const save = async (file) => {
  const shot = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(root, 'assets', file), Buffer.from(shot.result.data, 'base64'))
  console.log('assets/' + file)
}

// 묶은 목록이라 보이는 칩은 셋: 내 차례 둘(승인·멈춤) + 펼쳐진 '보고 있는 폴더'의 하나 (나머지는 책갈피 줄)
for (const s of SHOTS) {
  const snapRows = s.folders ? folderRows(s.lang) : rows(s.lang)
  const counts = s.folders ? { all: 2, waiting: 0, stopped: 0, done: 1, working: 1, idle: 0 } : { all: 7, waiting: 1, stopped: 1, done: 2, working: 2, idle: 1 }
  const chips = s.folders ? 1 : 3
  const snap = encodeURIComponent(JSON.stringify({ rev: 1, rows: snapRows, counts, closed: closedList(s.lang), ...(s.folders ? { frequent: frequentList(s.lang), folders: PLACES } : { pins: pins(snapRows) }) }))
  const url = base + '/panel.html?lang=' + s.lang + '&theme=' + s.theme + '&snap=' + snap + (s.settings ? '&zoom=0.78' : s.folders ? '&zoom=0.95' : '&zoom=0.72') // 설정 칸은 여섯 칸이 한 줄에, 목록은 맨 위 바와 탭 여섯 개가 한 줄씩 + 최근에 닫은 세션 칸까지 들어가게
  writeFileSync(join(work, 'frame.html'), frame(s, url))
  await send('Page.navigate', { url: base + '/frame.html?' + Date.now() })
  await sleep(300)
  const inFrame = (code) => run('const w = document.querySelector("iframe").contentWindow; const document_ = w.document; return await (async (document, window) => {' + code + '})(document_, w)')
  for (let i = 0; i < 100 && !(await inFrame("return document.querySelectorAll('.chip').length === " + chips)); i++) await sleep(50)
  await inFrame("document.activeElement?.blur()")
  if (s.settings) {
    await inFrame("document.getElementById('setBtn').click()")
    await inFrame('await ' + PICTURE)
    for (let i = 0; i < 100 && !(await inFrame("return document.querySelectorAll('#list .chip .art.badge img').length === 3")); i++) await sleep(50)
    await inFrame("document.activeElement?.blur()")
  }
  // 커서의 풍선 도움말은 찍히지 않으므로, 키보드 초점에 뜨는 같은 글을 찍는다
  if (s.folders) {
    await send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await inFrame("document.body.style.overflow = 'visible'; window.focus(); document.querySelector('[data-folder=\"w:notes\"]').focus({ focusVisible: true })")
  }
  await sleep(200)
  await save(s.file)
}

// 테마 여섯을 한 장에. '내 그림'의 그림은 설정 화면에서 사람이 넣는 것처럼 놓는다 (canvas 로 그린 산 풍경)
const LANDSCAPE = `const c = document.createElement('canvas'); c.width = 1000; c.height = 1600; const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, 700); sky.addColorStop(0, '#8ec5e8'); sky.addColorStop(1, '#fde4cc'); x.fillStyle = sky; x.fillRect(0, 0, 1000, 1600);
  for (const [color, base, high, wave] of [['#b3cbd6', 590, 60, 120], ['#7ba6a9', 660, 42, 80], ['#4b8576', 735, 26, 52]]) { x.fillStyle = color; x.beginPath(); x.moveTo(0, 1600); for (let i = 0; i <= 1000; i += 4) x.lineTo(i, base - high * (Math.sin(i / wave + base) + Math.sin(i / wave / 2.3))); x.lineTo(1000, 1600); x.fill() }
  const blob = await new Promise((r) => c.toBlob(r, 'image/png')); const dt = new DataTransfer(); dt.items.add(new File([blob], 'mountains.png', { type: 'image/png' }));
  document.querySelector('[data-backdrop]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))`
{
  const list = themeRows()
  const snap = encodeURIComponent(JSON.stringify({ rev: 1, rows: list, counts: { all: 2, waiting: 1, stopped: 0, done: 1, working: 0, idle: 0 }, closed: [], pins: pins(list) }))
  const urls = THEMES.map(([, id, mode]) => `${base}/panel.html?lang=en&theme=${mode}&store=${encodeURIComponent(JSON.stringify({ theme: { id } }))}&snap=${snap}`)
  writeFileSync(join(work, 'themes.html'), themesFrame(urls))
  await send('Page.navigate', { url: base + '/themes.html?' + Date.now() })
  const each = (code) => `[...document.querySelectorAll('iframe')].every((f) => ((document) => ${code})(f.contentWindow.document))`
  await waitFor(`document.querySelectorAll('iframe').length === 6 && ${each("document.querySelectorAll('.chip').length > 0")}`)
  const own = (code) => run(`const document_ = document.querySelectorAll('iframe')[5].contentWindow.document; return await (async (document) => {${code}})(document_)`)
  await own("document.getElementById('setBtn').click()")
  await own(LANDSCAPE)
  await waitFor(`document.querySelectorAll('iframe')[5].contentWindow.document.querySelector('[data-own=clear]')`)
  await own("document.getElementById('setClose').click()")
  await waitFor(each("document.fonts.status === 'loaded'"))
  await run("for (const f of document.querySelectorAll('iframe')) { const d = f.contentWindow.document; d.getElementById('closedToggle').click(); d.activeElement?.blur() }") // 빈 '최근에 닫은 세션' 칸은 접는다
  await sleep(500)
  await save('screenshot-themes.png')
}
proc.kill()
srv.close()
await sleep(200)
rmSync(work, { recursive: true, force: true })
rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
process.exit(0)
