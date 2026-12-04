// 룩앤미담(Looknme Dam) 사이드바 패널 (HTML). 예전 앱의 화면 칩 모양: 캐릭터 + 이름 + 상태, 완료는 초록 테두리, 승인은 주황 깜빡임.
// 칩을 누르면 그 터미널로 이동하고, 완료 칩의 ✓ 는 완료 표시만 지운다.
// 색은 Orca 테마를 따른다: Orca 가 <html> 에 light/dark 클래스를 붙이고 바뀌면 바로 바꿔 준다.
import type { Snapshot } from './protocol'
import { DAM } from './characters'
import { esc, listHtml, tabsHtml } from './chips'
import { langOf, t } from './i18n'
import { countByCategory, type Category, type Counts, type Row } from './sessions'

/** Orca UI 언어 (en·ko·zh·ja, 그 밖은 영어) */
const lang = langOf(orca.locale)
const m = t(lang)
document.documentElement.lang = lang

const STYLE = `
/* 밝은 테마 (기본): 흰 바탕 위 연한 회색 칩 */
:root {
  --chip:#F1F3F5; --chip-hover:#E9ECEF; --chip-fg:#212529; --muted:#868E96; --chip-border:#E9ECEF; --shadow:0 1px 2px rgba(0,0,0,.06);
  --bar:#F1F3F5; --bar-fg:#495057; --tab-on:#FFFFFF; --tab-on-fg:#212529; --tab-on-shadow:0 1px 2px rgba(0,0,0,.12); --tab-hover:rgba(0,0,0,.05);
  --wait:#F76707; --wait-fg:#D9480F; --wait-glow:rgba(247,103,7,.28);
  --done:#40C057; --done-fg:#2B8A3E; --work-fg:#4263EB; --idle:#ADB5BD;
  --ok-bg:rgba(0,0,0,.05); --pv-bg:rgba(247,103,7,.08); --pv-fg:#495057;
}
/* 어두운 테마: 예전 앱처럼 짙은 칩 */
html.dark {
  --chip:#2B2D35; --chip-hover:#34363F; --chip-fg:#F1F3F5; --muted:#ADB5BD; --chip-border:#3A3C45; --shadow:0 2px 8px rgba(0,0,0,.25);
  --bar:#2B2D35; --bar-fg:#DEE2E6; --tab-on:#F1F3F5; --tab-on-fg:#1D1F27; --tab-on-shadow:none; --tab-hover:rgba(255,255,255,.08);
  --wait:#E8590C; --wait-fg:#FFA94D; --wait-glow:rgba(232,89,12,.35);
  --done:#2F9E44; --done-fg:#8CE99A; --work-fg:#91A7FF; --idle:#868E96;
  --ok-bg:rgba(255,255,255,.08); --pv-bg:rgba(255,169,77,.1); --pv-fg:#CED4DA;
}
html, body { margin:0; background:var(--orca-background); color:var(--orca-foreground);
  font:12px/1.4 var(--orca-font-sans, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif); }
body { padding:10px; box-sizing:border-box; user-select:none; }
#tabs { display:flex; flex-wrap:wrap; gap:2px; padding:3px; border-radius:14px; background:var(--bar); color:var(--bar-fg); margin-bottom:10px; }
.tab { all:unset; display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:11px; cursor:pointer; font-size:11px; white-space:nowrap; }
.tab:hover { background:var(--tab-hover); } .tab.on { background:var(--tab-on); color:var(--tab-on-fg); box-shadow:var(--tab-on-shadow); } .tab.zero { opacity:.45; }
.tab:focus-visible { outline:2px solid var(--orca-ring, #4263EB); }
.tab i { width:7px; height:7px; border-radius:50%; background:var(--muted); } .tab b { font-weight:700; }
.t-waiting i { background:var(--wait); } .t-done i { background:var(--done); } .t-working i { background:var(--work-fg); } .t-idle i { background:var(--idle); }
#list { display:flex; flex-direction:column; gap:6px; }
.chip { display:flex; align-items:center; gap:8px; padding:4px 10px 4px 5px; border-radius:18px; background:var(--chip); color:var(--chip-fg);
  border:1.5px solid var(--chip-border); box-shadow:var(--shadow); cursor:pointer; outline:none; }
.chip:hover { background:var(--chip-hover); } .chip { transition:transform .08s, opacity .12s; } .chip:active { transform:scale(.98); }
.chip.opening { opacity:.6; transform:scale(.98); } .chip:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:1px; }
.art { flex:none; width:28px; height:28px; align-self:flex-start; margin-top:2px; } .art svg { width:100%; height:100%; display:block; }
.body { flex:1; min-width:0; display:flex; flex-direction:column; }
.line { display:flex; align-items:baseline; gap:8px; min-width:0; }
.name { font-weight:600; font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; }
.st { flex:none; margin-left:auto; font-size:12px; color:var(--muted); }
.sub { font-size:10.5px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.pv { display:flex; flex-direction:column; margin:4px 0 2px; padding:4px 6px; border-radius:6px; background:var(--pv-bg); color:var(--pv-fg);
  font:10.5px/1.35 var(--orca-font-mono, ui-monospace, Menlo, monospace); }
.pv span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.st-waiting { border-color:var(--wait); animation:pulse 1.4s ease-in-out infinite; } .st-waiting .st { color:var(--wait-fg); font-weight:700; }
.st-done { border-color:var(--done); } .st-done .st { color:var(--done-fg); }
.st-working .st { color:var(--work-fg); }
.st-bg .st { color:var(--muted); }
.st-idle { opacity:.7; }
.ok { all:unset; flex:none; width:22px; height:22px; border-radius:50%; text-align:center; line-height:22px; color:var(--done-fg);
  background:var(--ok-bg); cursor:pointer; font-size:12px; } .ok:hover { background:var(--done); color:#fff; }
.ok:focus-visible, .rm:focus-visible { outline:2px solid var(--orca-ring, #4263EB); }
.rm { all:unset; flex:none; width:20px; height:20px; border-radius:50%; text-align:center; line-height:19px; color:var(--muted);
  cursor:pointer; font-size:14px; opacity:0; } .chip:hover .rm, .rm:focus-visible { opacity:1; }
.rm:hover { background:var(--ok-bg); color:var(--chip-fg); }
@media (hover: none) { .rm { opacity:1; } }
.empty { padding:18px 8px; text-align:center; color:var(--orca-muted-foreground, #868e96); line-height:1.6; }
#foot { display:flex; justify-content:flex-end; gap:6px; margin-top:10px; }
#foot button { all:unset; cursor:pointer; padding:3px 8px; border-radius:8px; color:var(--orca-muted-foreground, #868e96); font-size:11px; }
#foot button:hover { background:var(--orca-accent); color:var(--orca-accent-foreground); }
#err { display:none; color:var(--orca-destructive, #e03131); padding:8px 2px; }
@keyframes pulse { 0%,100% { box-shadow:var(--shadow); } 50% { box-shadow:0 0 0 3px var(--wait-glow), var(--shadow); } }
@media (prefers-reduced-motion: reduce) { .st-waiting { animation:none; } }
`

const FILTER_KEY = 'looknmedam.filter'
/** 워커에 '패널 살아 있음'을 알리는 간격 (워커의 PANEL_STALE_MS 보다 충분히 짧게) */
const ALIVE_MS = 3_000
const EMPTY: Counts = { all: 0, waiting: 0, done: 0, working: 0, idle: 0 }

let rows: Row[] = []
let counts: Counts = EMPTY
let loaded = false
let rev = -1
let filter: Category = 'all'
try {
  const saved = localStorage.getItem(FILTER_KEY)
  if (saved && ['all', 'waiting', 'done', 'working', 'idle'].includes(saved)) filter = saved as Category
} catch {}

document.head.insertAdjacentHTML('beforeend', `<style>${STYLE}</style>`)
document.body.innerHTML = `<div id="tabs"></div><div id="err"></div><div id="list"><div class="empty">${esc(m.loading)}</div></div>
<div id="foot"><button id="dismissAll" type="button">${esc(m.markAllSeen)}</button><button id="refresh" type="button">${esc(m.refresh)}</button></div>`
const $ = (id: string) => document.getElementById(id) as HTMLElement

function render(): void {
  // 다시 그려도 키보드로 고른 칩·탭에 포커스가 남게
  const active = document.activeElement as HTMLElement | null
  const focusSel = active?.dataset.open !== undefined
    ? `[data-open="${CSS.escape(active.dataset.open)}"]`
    : active?.dataset.filter !== undefined
      ? `[data-filter="${CSS.escape(active.dataset.filter)}"]`
      : null
  $('tabs').innerHTML = tabsHtml(counts, filter, lang)
  if (loaded) $('list').innerHTML = listHtml(rows, counts, filter, Date.now(), DAM, lang)
  $('dismissAll').style.display = counts.done ? '' : 'none'
  if (focusSel) document.querySelector<HTMLElement>(focusSel)?.focus()
}

function apply(snap: Snapshot): void {
  if (snap.rev < rev) return // 늦게 도착한 옛 목록
  rev = snap.rev
  rows = snap.rows
  counts = snap.counts
  loaded = true
  $('err').style.display = 'none'
  render()
}

async function load(name: 'sessions.get' | 'sessions.refresh'): Promise<void> {
  try {
    apply(await orca.plugin.request(name))
  } catch (e) {
    $('err').textContent = m.loadError((e as Error).message)
    $('err').style.display = 'block'
  }
}

/** 워커 응답을 기다리지 않고 화면부터 바꾼다 (워커가 보내는 다음 목록이 최종 상태) */
function optimistic(key: string, change: 'seen' | 'hide'): void {
  const row = rows.find((r) => r.key === key)
  if (!row || row.state !== 'done') return
  if (change === 'hide') rows = rows.filter((r) => r.key !== key)
  else if (!row.dismissed) rows = rows.map((r) => (r.key === key ? { ...r, dismissed: true } : r))
  else return
  counts = countByCategory(rows)
  render()
}

/** 칩을 누르면 바로 눌림 표시 → 이동. 이동이 안 되면 목록을 다시 받아 원래대로 */
async function openSession(key: string): Promise<void> {
  optimistic(key, 'seen')
  const chip = () => document.querySelector<HTMLElement>(`[data-open="${CSS.escape(key)}"]`)
  chip()?.classList.add('opening')
  try {
    const { opened } = await orca.plugin.request('session.open', { key })
    if (!opened) void load('sessions.get')
  } catch {
    void load('sessions.get')
  } finally {
    chip()?.classList.remove('opening')
  }
}

document.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement
  const tab = t.closest<HTMLElement>('[data-filter]')
  if (tab) {
    const id = tab.dataset.filter as Category
    filter = filter === id && id !== 'all' ? 'all' : id
    try { localStorage.setItem(FILTER_KEY, filter) } catch {}
    render()
    return
  }
  const ok = t.closest<HTMLElement>('[data-dismiss]')
  if (ok) {
    ev.stopPropagation()
    const key = ok.dataset.dismiss as string
    optimistic(key, 'seen')
    void orca.plugin.request('session.dismiss', { key })
    return
  }
  const rm = t.closest<HTMLElement>('[data-hide]')
  if (rm) {
    ev.stopPropagation()
    const key = rm.dataset.hide as string
    optimistic(key, 'hide')
    void orca.plugin.request('session.hide', { key })
    return
  }
  const chip = t.closest<HTMLElement>('[data-open]')
  if (chip) void openSession(chip.dataset.open as string)
  if (t.id === 'refresh') void load('sessions.refresh')
  if (t.id === 'dismissAll') void orca.plugin.request('sessions.dismissDone')
})
document.addEventListener('keydown', (ev) => {
  const t = ev.target as HTMLElement
  if (t.closest?.('[data-dismiss], [data-hide]')) return // ✓·× 버튼은 버튼 자체의 click 으로 처리
  const chip = t.closest?.<HTMLElement>('[data-open]')
  if (chip && (ev.key === 'Enter' || ev.key === ' ')) {
    ev.preventDefault()
    void openSession(chip.dataset.open as string)
  }
})

orca.plugin.on('sessions.changed', apply)
// 살아 있다고 워커에 알린다. Orca 가 패널을 '응답 없음'으로 멈추면 이 신호가 끊기고,
// 워커는 상태 표시줄을 눌렀을 때 사이드바를 닫았다 열어 패널을 다시 띄운다
const mountedAt = Date.now()
const panelId = `${mountedAt}-${Math.random().toString(36).slice(2)}`
const alive = () => void orca.plugin.request('panel.alive', { id: panelId, mountedAt }).catch(() => {})
alive()
setInterval(alive, ALIVE_MS)
void orca.plugin.request('panel.locale', { locale: orca.locale }).catch(() => {})
void load('sessions.get')
// "몇 분 전" 글자만 30초마다 다시 그린다
setInterval(() => { if (loaded) render() }, 30_000)
