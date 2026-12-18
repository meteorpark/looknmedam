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
  const r = (key, state, title, ws, ago, extra = {}) => ({ key, terminalId: key, workspaceId: ws, workspaceName: ws, title, agent: 'claude', state, since: now - ago, dismissed: false, ...extra })
  return [
    r('a', 'blocked', ko ? '로그인 API 수정' : 'Fix the login API', ko ? '홈페이지' : 'website', 2 * MIN, { preview: ['Bash command', 'npm run migrate', 'Do you want to proceed?'] }),
    r('f', 'done', ko ? '데이터 이전 스크립트' : 'Data migration script', ko ? '홈페이지' : 'website', 8 * MIN, { stopped: true }),
    r('b', 'done', ko ? '결제 화면 테스트 추가' : 'Add checkout tests', ko ? '홈페이지' : 'website', 5 * MIN),
    r('c', 'working', ko ? '로컬 미리보기 서버' : 'Local preview server', ko ? '문서' : 'docs', 40 * MIN, { background: 1 }),
    r('d', 'working', ko ? '푸시 알림 리팩터링' : 'Refactor push notifications', ko ? '모바일 앱' : 'mobile-app', 12 * MIN, { here: true }), // 보고 있는 워크스페이스 (물든 칩 + 눈)
    r('e', 'done', ko ? '빌드 경고 정리' : 'Clean up build warnings', ko ? '모바일 앱' : 'mobile-app', 60 * MIN, { dismissed: true, here: true, behind: true }), // 보고 있는 워크스페이스의 다른 탭 뒤 (물들임·눈 없이 이름만, 확인함은 흐리게)
  ]
}

// 최근에 닫은 세션 칸 (예시 하나)
const closedList = (lang) => {
  const ko = lang === 'ko'
  return [{ sessionId: 'closed-1', agent: 'claude', workspaceId: 'website', workspaceName: ko ? '홈페이지' : 'website', title: ko ? '검색 페이지 속도 개선' : 'Speed up the search page', closedAt: Date.now() - 6 * MIN }]
}

const panelPage = `<!doctype html><html><head><meta charset="utf-8"><style>
html.light { --orca-background:#fff; --orca-foreground:#212529; }
html.dark { --orca-background:#1f2128; --orca-foreground:#f1f3f5; }
html, body { overflow:hidden; }
.st-waiting { animation:none !important; } /* 깜빡임 중간이 찍히지 않게 */
</style></head><body><script>
const q = new URLSearchParams(location.search)
document.documentElement.className = q.get('theme')
if (q.get('zoom')) document.documentElement.style.zoom = q.get('zoom')
const store = {}; const listeners = []
const prefs = { keepDays: 7, notifyWaiting: true, notifyDone: false }; const prefListeners = []
const snap = JSON.parse(decodeURIComponent(q.get('snap')))
window.orca = { locale: q.get('lang'),
  plugin: { request: async (n) => (n === 'sessions.get' || n === 'sessions.refresh') ? snap : { ok: true, opened: true }, on() {} },
  storage: { get: async (k) => (k in store ? store[k] : null), set: async (k, v) => { store[k] = v; listeners.forEach((l) => l({ key: k })) },
    delete: async (k) => { delete store[k]; listeners.forEach((l) => l({ key: k })) }, keys: async () => Object.keys(store), onDidChange(l) { listeners.push(l); return { dispose() {} } } },
  settings: { get: async (k) => (k === undefined ? { ...prefs } : prefs[k]), set: async (k, v) => { prefs[k] = v; prefListeners.forEach((l) => l({ key: k })) },
    onDidChange(l) { prefListeners.push(l); return { dispose() {} } } } }
</script><script type="module" src="panel.js"></script></body></html>`
writeFileSync(join(work, 'panel.html'), panelPage)

const SHOTS = [
  { file: 'screenshot-light.png', lang: 'en', theme: 'light', title: 'One glance, every agent',
    bullets: ['Approval requests first, with what they ask', 'Click a chip to jump to its terminal', 'Done stays 7 days, or remove it with ×', '"Background shell": finished, but a server it started is still running'] },
  { file: 'screenshot-settings.png', lang: 'en', theme: 'light', settings: true, title: 'Make it yours',
    bullets: ['Your own picture instead of Dam', 'One picture for every state, or one per state', 'Choose the character size and the tab order', 'Pictures stay on this computer'] },
  { file: 'screenshot-dark.png', lang: 'en', theme: 'dark', title: 'Follows your Orca theme',
    bullets: ['Light and dark', 'English, 한국어, 中文, 日本語', 'Status bar count + Cmd+Option+L jumps to the oldest approval'] },
  { file: 'screenshot-ko.png', lang: 'ko', theme: 'light', title: '한눈에 보는 에이전트',
    bullets: ['승인이 필요한 세션을 맨 위에, 무엇을 묻는지까지', '칩을 누르면 그 터미널로 이동', '완료는 7일 보관, × 로 바로 빼기', '설정에서 내 그림·탭 순서로 바꾸기'] },
  { file: 'screenshot-settings-ko.png', lang: 'ko', theme: 'light', settings: true, title: '내 마음대로',
    bullets: ['담이 대신 내 그림', '한 장으로 모든 상태, 또는 상태마다 따로', '캐릭터 크기와 탭 순서도 내가 정하기', '그림은 이 컴퓨터에만 저장'] },
]

const esc = (s) => s.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
const frame = (s, url) => `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin:0; width:800px; height:500px; overflow:hidden; font-family:-apple-system, "Apple SD Gothic Neo", sans-serif;
  background:${s.theme === 'dark' ? '#1a1b20' : '#f6f3ee'}; color:${s.theme === 'dark' ? '#f1f3f5' : '#212529'}; }
.text { position:absolute; left:${s.settings ? 40 : 50}px; top:96px; width:${s.settings ? 296 : 300}px; }
h1 { margin:0 0 22px; font-size:31px; line-height:1.15; letter-spacing:-.5px; }
ul { margin:0; padding-left:18px; color:${s.theme === 'dark' ? '#adb5bd' : '#5c636a'}; font-size:15.5px; line-height:1.45; }
li { margin-bottom:10px; }
.card { position:absolute; left:${s.settings ? 352 : 380}px; top:${s.settings ? 12 : 16}px; width:${s.settings ? 428 : 370}px; height:${s.settings ? 476 : 468}px; border-radius:20px; overflow:hidden;
  border:1px solid ${s.theme === 'dark' ? '#33353d' : '#e3e0da'}; background:${s.theme === 'dark' ? '#1f2128' : '#fff'}; box-shadow:0 10px 30px rgba(0,0,0,.06); }
iframe { border:0; width:100%; height:100%; }
</style></head><body><div class="text"><h1>${esc(s.title)}</h1><ul>${s.bullets.map((b) => '<li>' + esc(b) + '</li>').join('')}</ul></div>
<div class="card"><iframe src="${url}"></iframe></div></body></html>`

const srv = http.createServer((q, r) => {
  const p = q.url.split('?')[0]
  let body
  try {
    body = readFileSync(join(work, p))
  } catch {
    r.writeHead(404)
    return r.end()
  }
  r.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : 'text/html' })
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

for (const s of SHOTS) {
  const snapRows = rows(s.lang)
  const counts = { all: 6, waiting: 1, stopped: 1, done: 1, working: 2, idle: 1 }
  const snap = encodeURIComponent(JSON.stringify({ rev: 1, rows: snapRows, counts, closed: closedList(s.lang) }))
  const url = base + '/panel.html?lang=' + s.lang + '&theme=' + s.theme + '&snap=' + snap + '&zoom=' + (s.settings ? 0.78 : 0.84) // 설정 칸은 여섯 칸이 한 줄에, 목록은 탭 여섯 개가 한 줄에 + 최근에 닫은 세션 칸과 아래 버튼 줄까지 들어가게
  writeFileSync(join(work, 'frame.html'), frame(s, url))
  await send('Page.navigate', { url: base + '/frame.html?' + Date.now() })
  await sleep(300)
  const inFrame = (code) => run('const w = document.querySelector("iframe").contentWindow; const document_ = w.document; return await (async (document, window) => {' + code + '})(document_, w)')
  for (let i = 0; i < 100 && !(await inFrame("return document.querySelectorAll('.chip').length === 6")); i++) await sleep(50)
  await inFrame("document.activeElement?.blur()")
  if (s.settings) {
    await inFrame("document.getElementById('setBtn').click()")
    await inFrame('await ' + PICTURE)
    for (let i = 0; i < 100 && !(await inFrame("return document.querySelectorAll('.chip .art.badge img').length === 6")); i++) await sleep(50)
    await inFrame("document.activeElement?.blur()")
  }
  await sleep(200)
  const shot = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(root, 'assets', s.file), Buffer.from(shot.result.data, 'base64'))
  console.log('assets/' + s.file)
}
proc.kill()
srv.close()
await sleep(200)
rmSync(work, { recursive: true, force: true })
rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
process.exit(0)
