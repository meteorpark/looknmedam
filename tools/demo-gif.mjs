// README·소개 글용 시연 그림(assets/demo.gif, assets/demo-ko.gif)을 실제 패널 코드로 만든다.
// 필요: bun(패널 번들), Google Chrome(헤드리스), Python 3 + Pillow(GIF 묶기). 실행: node tools/demo-gif.mjs
// 패널을 가짜 orca 객체(예시 세션)로 띄우고, 장면마다 세션 상태를 바꿔 보낸 뒤 찍어 이어 붙인다.
// 시연은 상태가 바뀌는 칩이 모두 보이게 '한 목록' 모양으로 찍는다 (묶으면 접힌 묶음 안에서 바뀐다).
// 왼쪽에는 지금 장면을 짚는 설명 네 줄을 붙인다.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const SCALE = 2 // 찍는 배율 (800×420 → 1600×840), GIF 로 묶을 때 OUT_WIDTH 로 줄인다
const OUT_WIDTH = 1200
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const work = mkdtempSync(join(tmpdir(), 'looknmedam-demo-'))
execFileSync('bun', ['build', join(root, 'src/panel.ts'), '--outfile', join(work, 'panel.js'), '--target', 'browser'], { stdio: 'ignore' })

const MIN = 60_000
const TEXT = {
  en: {
    title: 'Who needs you right now?',
    steps: ['Agents work across your workspaces', 'One asks for approval: it jumps to the top, with the question', 'Another one finishes: Done', 'Click it to open its terminal. Approve, and it is back to work'],
    rows: { a: 'Fix the login API', b: 'Add checkout tests', c: 'Local preview server', d: 'Refactor push notifications', e: 'Write the API docs', f: 'Clean up build warnings' },
    ws: { website: 'website', docs: 'docs', app: 'mobile-app' },
  },
  ko: {
    title: '지금 나를 기다리는 에이전트는?',
    steps: ['워크스페이스마다 에이전트가 일하는 중', '승인을 물으면 맨 위로, 무엇을 묻는지까지', '다른 하나가 끝나면 완료로', '누르면 그 터미널로, 승인하면 다시 작업'],
    rows: { a: '로그인 API 수정', b: '결제 화면 테스트 추가', c: '로컬 미리보기 서버', d: '푸시 알림 리팩터링', e: 'API 문서 쓰기', f: '빌드 경고 정리' },
    ws: { website: '홈페이지', docs: '문서', app: '모바일 앱' },
  },
}

/** 장면별 세션 상태. a: 일하다 승인 대기 → 다시 작업, d: 일하다 완료 */
const SCENES = [
  { step: 0, a: 'working', d: 'working' },
  { step: 1, a: 'blocked', d: 'working', pulse: 3 },
  { step: 2, a: 'blocked', d: 'done', pulse: 2 },
  { step: 3, a: 'blocked', d: 'done', click: 'a' },
  { step: 3, a: 'working', d: 'done', hold: 2600, fresh: true }, // 승인한 뒤: 방금 다시 일하기 시작
]

const snapOf = (lang, scene, rev, t0) => {
  const t = TEXT[lang]
  const r = (key, state, ws, ago, extra = {}) => ({ key, terminalId: key, workspaceId: ws, workspaceName: t.ws[ws], title: t.rows[key], agent: 'claude', state, since: t0 - ago, dismissed: false, ...extra })
  const rows = [
    r('a', scene.a, 'website', scene.a === 'blocked' || scene.fresh ? 0 : 3 * MIN, scene.a === 'blocked' ? { preview: ['Bash command', 'npm run migrate', 'Do you want to proceed?'] } : {}),
    r('b', 'done', 'website', 5 * MIN),
    r('c', 'working', 'docs', 40 * MIN),
    r('d', scene.d, 'app', scene.d === 'done' ? 0 : 12 * MIN),
    r('e', 'working', 'docs', 7 * MIN),
    r('f', 'done', 'app', 60 * MIN, { dismissed: true }), // 확인함
  ]
  const n = (f) => rows.filter(f).length
  const counts = {
    all: rows.length,
    waiting: n((x) => x.state === 'blocked'),
    stopped: n((x) => x.state === 'done' && x.stopped),
    done: n((x) => x.state === 'done' && !x.stopped && !x.dismissed),
    working: n((x) => x.state === 'working'),
    idle: n((x) => x.dismissed),
  }
  return { rev, rows, counts }
}

const panelPage = `<!doctype html><html><head><meta charset="utf-8"><style>
html.light { --orca-background:#fff; --orca-foreground:#212529; }
html, body { overflow:hidden; }
.st-waiting { animation:none !important; } /* 깜빡임은 찍는 쪽이 .glow 로 정한다 (장면마다 같은 그림) */
.st-working .st { animation:none !important; } /* 작업 중 글자의 숨쉬기도 멈춰 찍는다 */
html.glow .st-waiting { box-shadow:0 0 0 3px var(--wait-glow), var(--shadow) !important; }
</style></head><body><script>
const q = new URLSearchParams(location.search)
document.documentElement.className = 'light'
document.documentElement.style.zoom = q.get('zoom')
const store = { layout: 'flat' }; const listeners = []; const on = {}
window.__snap = JSON.parse(decodeURIComponent(q.get('snap')))
window.__push = (s) => { window.__snap = s; (on['sessions.changed'] || []).forEach((f) => f(s)) }
window.orca = { locale: q.get('lang'),
  plugin: { request: async (n) => (n === 'sessions.get' || n === 'sessions.refresh') ? window.__snap : n === 'prefs.get' ? { keepDays: 7, notifyWaiting: true, notifyDone: false } : n === 'session.open' ? new Promise(() => {}) : { ok: true },
    on(n, f) { (on[n] ||= []).push(f); return { dispose() {} } } },
  storage: { get: async (k) => (k in store ? store[k] : null), set: async (k, v) => { store[k] = v; listeners.forEach((l) => l({ key: k })) },
    delete: async (k) => { delete store[k]; listeners.forEach((l) => l({ key: k })) }, keys: async () => Object.keys(store), onDidChange(l) { listeners.push(l); return { dispose() {} } } } }
</script><script type="module" src="panel.js"></script></body></html>`
writeFileSync(join(work, 'panel.html'), panelPage)

const esc = (s) => s.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
const frame = (lang, url) => `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin:0; width:800px; height:420px; overflow:hidden; font-family:-apple-system, "Apple SD Gothic Neo", sans-serif; background:#f6f3ee; color:#212529; }
.text { position:absolute; left:48px; top:58px; width:300px; }
h1, li { word-break:keep-all; }
h1 { margin:0 0 26px; font-size:29px; line-height:1.18; letter-spacing:-.5px; }
ol { margin:0; padding:0; list-style:none; counter-reset:s; }
li { position:relative; padding-left:34px; margin-bottom:14px; font-size:15.5px; line-height:1.4; color:#adb5bd; transition:none; }
li::before { counter-increment:s; content:counter(s); position:absolute; left:0; top:0; width:22px; height:22px; border-radius:11px; background:#e9ecef; color:#868e96; font-size:12.5px; font-weight:700; text-align:center; line-height:22px; }
li.on { color:#212529; font-weight:600; } li.on::before { background:#F76707; color:#fff; } li.done { color:#5c636a; }
.card { position:absolute; left:380px; top:16px; width:370px; height:388px; border-radius:20px; overflow:hidden; border:1px solid #e3e0da; background:#fff; box-shadow:0 10px 30px rgba(0,0,0,.06); }
iframe { border:0; width:100%; height:100%; }
#ptr { position:absolute; width:26px; height:26px; display:none; filter:drop-shadow(0 2px 3px rgba(0,0,0,.3)); }
</style></head><body><div class="text"><h1>${esc(TEXT[lang].title)}</h1><ol>${TEXT[lang].steps.map((s, i) => '<li data-i="' + i + '">' + esc(s) + '</li>').join('')}</ol></div>
<div class="card"><iframe src="${url}"></iframe></div>
<svg id="ptr" viewBox="0 0 24 24"><path d="M5 2.5v17.2l4.4-4.1 2.9 6.6 3-1.3-2.9-6.5h6.1z" fill="#fff" stroke="#212529" stroke-width="1.5" stroke-linejoin="round"/></svg></body></html>`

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
await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 420, deviceScaleFactor: SCALE, mobile: false })

const ZOOM = 0.84
for (const lang of ['en', 'ko']) {
  const t0 = Date.now()
  const url = base + '/panel.html?lang=' + lang + '&zoom=' + ZOOM + '&snap=' + encodeURIComponent(JSON.stringify(snapOf(lang, SCENES[0], 1, t0)))
  writeFileSync(join(work, 'frame.html'), frame(lang, url))
  await send('Page.navigate', { url: base + '/frame.html?' + Date.now() })
  await sleep(300)
  const inFrame = (code) => run('const w = document.querySelector("iframe").contentWindow; const document_ = w.document; return await (async (document, window) => {' + code + '})(document_, w)')
  for (let i = 0; i < 100 && !(await inFrame("return document.querySelectorAll('.chip').length === 6")); i++) await sleep(50)
  await inFrame('document.activeElement?.blur()')

  const frames = [] // { file, ms }
  const shoot = async (ms) => {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    const file = join(work, `${lang}-${String(frames.length).padStart(3, '0')}.png`)
    writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
    frames.push({ file, ms })
  }
  let rev = 1
  for (const scene of SCENES) {
    await run(`document.querySelectorAll('li').forEach((li) => { const i = +li.dataset.i; li.className = i === ${scene.step} ? 'on' : i < ${scene.step} ? 'done' : '' })`)
    await inFrame(`window.__push(${JSON.stringify(snapOf(lang, scene, ++rev, t0))})`)
    await sleep(350) // 다시 그리기·칩 전환이 끝나게
    if (scene.click) {
      // 칩 가운데에 화살표를 올리고, 누른 모습(.opening)을 보인다
      const pos = await run(`const f = document.querySelector('iframe'); const fr = f.getBoundingClientRect();
        const c = f.contentWindow.document.querySelector('[data-open="${scene.click}"]').getBoundingClientRect(); const z = ${ZOOM};
        return { x: fr.left + (c.left + c.width * 0.55) * z, y: fr.top + (c.top + c.height * 0.5) * z }`)
      await run(`const p = document.getElementById('ptr'); p.style.left = '${pos.x}px'; p.style.top = '${pos.y}px'; p.style.display = 'block'`)
      await shoot(700)
      await inFrame(`document.querySelector('[data-open="${scene.click}"]').classList.add('opening')`)
      await sleep(150)
      await shoot(700)
      await run(`document.getElementById('ptr').style.display = 'none'`)
      await inFrame(`document.querySelector('[data-open="${scene.click}"]')?.classList.remove('opening')`)
      continue
    }
    if (scene.pulse) {
      for (let i = 0; i < scene.pulse; i++) {
        await inFrame("document.documentElement.classList.add('glow')")
        await shoot(450)
        await inFrame("document.documentElement.classList.remove('glow')")
        await shoot(450)
      }
      continue
    }
    await shoot(scene.hold ?? 2000)
  }
  writeFileSync(join(work, lang + '.json'), JSON.stringify(frames))
  const out = join(root, 'assets', lang === 'en' ? 'demo.gif' : 'demo-ko.gif')
  // 같은 팔레트로 모든 장면을 줄여 묶는다 (장면마다 색이 흔들리지 않게)
  execFileSync('python3', ['-c', `
import json, sys
from PIL import Image
frames = json.load(open(sys.argv[1])); width = int(sys.argv[3])
imgs = []
for f in frames:
    im = Image.open(f['file']).convert('RGB')
    imgs.append(im.resize((width, round(im.height * width / im.width)), Image.LANCZOS))
sheet = Image.new('RGB', (imgs[0].width, imgs[0].height * len(imgs)))
for i, im in enumerate(imgs): sheet.paste(im, (0, im.height * i))
pal = sheet.quantize(colors=255, method=Image.Quantize.MEDIANCUT)
out = [im.quantize(palette=pal, dither=Image.Dither.NONE) for im in imgs]
out[0].save(sys.argv[2], save_all=True, append_images=out[1:], duration=[f['ms'] for f in frames], loop=0, optimize=True)
`, join(work, lang + '.json'), out, String(OUT_WIDTH)])
  console.log('assets/' + (lang === 'en' ? 'demo.gif' : 'demo-ko.gif'), frames.length + ' frames')
}
proc.kill()
srv.close()
await sleep(200)
rmSync(work, { recursive: true, force: true })
rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
process.exit(0)
