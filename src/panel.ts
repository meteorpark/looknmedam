// 룩앤미담(Looknme Dam) 사이드바 패널 (HTML). 예전 앱의 화면 칩 모양: 캐릭터 + 이름 + 상태, 완료는 초록 테두리, 승인은 주황 깜빡임.
// 칩을 누르면 그 터미널로 이동하고, 완료 칩의 ✓ 는 완료 표시만 지운다.
// 색은 Orca 테마를 따른다: Orca 가 <html> 에 light/dark 클래스를 붙이고 바뀌면 바로 바꿔 준다.
import type { Snapshot } from './protocol'
import { closedHtml, tabsHtml } from './chips'
import { isBackdropKey } from './backdrop'
import { isCharacterKey, PREFS_KEY, SIZE_KEY, VIEW_KEY } from './custom'
import { frequentHtml } from './frequent'
import { FOLDS_KEY, focusTargets, LAYOUT_KEY, listEntries, movedHeads, retryRead, settledWithin } from './groups'
import { isPinKey } from './pins'
import { loadBackdrop } from './panel/backdrop'
import { placeDecor } from './panel/decor'
import { $, byData, lang, m, mac, setHtml } from './panel/dom'
import { fall } from './panel/fall'
import { focusSelector } from './panel/focus'
import { fitHeads, fitTabs, focusTab, foldClick, listShown, placeTip, setList } from './panel/list'
import { applyLook, foldMem, folds, layout, layoutKnown, layoutReads, loadOrder, loadSize, loadTheme, loadView, look, order } from './panel/look'
import { openingPin, openPin, say, togglePin } from './panel/marks'
import { loadPrefs } from './panel/prefs'
import { connect } from './panel/redraw'
import { dismissedUpdate, dismissUpdate, folderClick, openSession, optimistic, reopen, reopenFailed, reopening, report } from './panel/sessions'
import { charClick, renderChar } from './panel/settings'
import { art, folder, loadCustom } from './panel/slots'
import { pickFilter, state, toggleClosed, toggleFrequent, usePins } from './panel/state'
import { REPO_URL } from './report'
import { ORDER_KEY, sortRows, type Category, type Kind, type Row } from './sessions'
import { finishedNow, kindsOf, THEME_KEY } from './themes'
import { updateHtml } from './update'

/** 워커에 '패널 살아 있음'을 알리는 간격 (워커의 PANEL_STALE_MS 보다 충분히 짧게) */
const ALIVE_MS = 3_000
/** 목록을 못 읽었을 때 다시 읽기까지 */
const RETRY_MS = 3_000

/** 목록을 그려도 되는가. 지난번 모양을 모르면 처음 한 번만 저장소 읽기를 기다린다 (한 목록을 고른 사람에게 묶음이 번쩍이지 않게) */
let layoutReady = layoutKnown
const LAYOUT_WAIT_MS = 500
let loaded = false
let rev = -1
/** 지난번에 그린 세션들 (× 로 막 빠진 칩이 어느 묶음에 있었는지 찾는 데 쓴다) */
let rowsShown: Row[] = []
/** 지난번에 받은 목록의 줄마다 분류 (방금 완료된 세션이 있는지 견준다. 처음에는 없다) */
let kindsGot: Map<string, Kind> | undefined

function render(): void {
  // 다시 그려도 키보드로 고른 칩·탭에 포커스가 남게
  const active = document.activeElement as HTMLElement | null
  // 닫혀 있던 책갈피의 줄에 초점이 있는데 그 세션이 다시 나타났으면 그 세션의 줄이나 칩으로
  const again = active?.dataset.again === undefined ? undefined : state.rows.find((r) => r.sessionId === active.dataset.again)
  const chipFocus = active && focusTargets(again ? { open: again.key } : active.dataset, [...state.rows, ...rowsShown], [...listShown.keys()].filter((k) => k.startsWith('head:')).map((k) => k.slice(5)), state.filter)
  const focusSel = chipFocus ? null : focusSelector(active)
  const headFocus = active?.dataset.fold
  const [was, has] = [rowsShown, byData]
  const restyled = applyLook() // 테마의 CSS 를 먼저 넣고 그린다 (그 글꼴·크기로 잰다)
  renderChar()
  if (setHtml($('tabs'), tabsHtml(state.counts, state.filter, lang, order)) || restyled) fitTabs() // 같은 작업 안에서 재어 깜빡이지 않는다
  if (loaded && layoutReady) {
    setList(listEntries(sortRows(state.rows, order), state.counts, state.filter, Date.now(), art(), lang, layout, folds, order, folder(), state.pins, openingPin, { places: state.folders, mac }))
    fitHeads()
  }
  if (loaded) setHtml($('upd'), state.update ? updateHtml(state.update, lang) : '')
  if (loaded) setHtml($('closed'), closedHtml(state.closed, state.closedOpen, Date.now(), lang, { opening: reopening, failed: reopenFailed }) + frequentHtml(state.frequent, state.frequentOpen, lang, { places: state.folders, mac }))
  rowsShown = state.rows
  placeDecor() // 목록의 길이가 바뀌었을 수 있다
  if (focusSel) document.querySelector<HTMLElement>(focusSel)?.focus()
  // ✓✓ 완료 모두 확인에 초점이 있는 채로 버튼이 사라지면 (Enter 로 완료를 모두 옮겼을 때) 초점이 BODY 로 빠진다 → 탭 줄로
  if (active?.id === 'dismissAll' && !document.getElementById('dismissAll')) focusTab()
  placeTip() // 위의 줄이 늘거나 줄어 제목 줄이 옮겨졌을 수 있다
  // 초점이 있던 머리 줄이 다른 폴더로 합쳐졌으면 그 세션이 들어간 새 머리 줄로
  if (headFocus !== undefined && !has('fold', headFocus)) movedHeads(headFocus, was, state.rows).map((k) => has('fold', k)).find(Boolean)?.focus()
  // 칩·✓·× 는 사라졌을 수 있다 (묶음이 접혔거나 확인함으로 감) → 그다음 가까운 곳 (키보드 자리를 잃지 않게)
  for (const [i, [name, value]] of (chipFocus || []).entries()) {
    const el = has(name, value)
    if (el) return el.focus({ preventScroll: i > 0 }) // 대신 고른 곳이 멀어도 보던 자리에서 화면이 튀지 않게
  }
}

/** 받아 둔 목록을 화면에 그린다. 목록을 실제로 그렸으면 true.
 *  목록 모양을 아직 못 읽었으면 목록은 그리지 못하고 false 다 (읽히면 그때 그린다: 맨 아래 layoutReads 를 기다리는 곳).
 *  sessionReads 는 true 인 때에만 제대로 온 것으로 친다 (기다리던 다시 읽기를 버리고, 그 전에 시작한 읽기의 실패를 알리지 않는다).
 *  그리다 예외가 나면 여기서 끝나지 않아, 그 목록은 실패로 남는다 (오류 글씨, 다시 읽기) */
function paint(): boolean {
  $('err').style.display = 'none'
  render()
  return layoutReady
}

/** 받은 목록을 넣고 그린다. 목록을 실제로 그렸는지를 돌려준다 (늦게 도착한 옛 목록은 그리지 않는다 → false) */
function apply(snap: Snapshot): boolean {
  if (snap.rev < rev) return false // 늦게 도착한 옛 목록: 건너뛴다 (제대로 온 것으로 치지 않는다. 맞춰 둔 다시 읽기가 남는다)
  rev = snap.rev
  if (finishedNow(kindsGot, snap.rows)) fall(look.piece) // 세션이 방금 완료됐다: 테마의 조각을 한 번 날린다 (조각은 목록 위에 뜨므로 그리기 전에 띄워도 같다)
  kindsGot = kindsOf(snap.rows)
  state.rows = snap.rows
  state.counts = snap.counts
  state.closed = snap.closed
  state.frequent = snap.frequent
  state.serverPins = snap.pins
  state.folders = snap.folders ?? {}
  usePins()
  state.update = snap.update && snap.update !== dismissedUpdate ? snap.update : undefined
  // 칸에서 빠진 세션의 '열지 못함' 표시는 버린다
  for (const id of [...reopenFailed]) if (!state.closed?.some((c) => c.sessionId === id)) reopenFailed.delete(id)
  loaded = true
  return paint()
}

/** 목록을 읽는다. 못 읽으면 알리고 잠시 뒤 저절로 다시 읽는다 (새로 고침 버튼이 없다). 읽히면 apply 가 알림을 지운다.
 *  워커의 알림(sessions.changed)으로 온 목록도 같은 길(sessionReads.draw → apply)로 그리며, 목록을 실제로 그린 때에 기다리던 다시 읽기를 버린다.
 *  어느 길로 온 목록이든 그리다가 예외가 나면 알리고 다시 읽는다 (화면이 옛 목록에 조용히 멈추지 않게).
 *  목록 모양을 기다리다 나중에 그리는 첫 화면도 같은 길(sessionReads.guard)로 감싼다 */
const sessionReads = retryRead(() => orca.plugin.request('sessions.get'), apply, (e) => {
  $('err').textContent = m.loadError((e as Error).message)
  $('err').style.display = 'block'
}, RETRY_MS)
const load = sessionReads.read
connect({ render, load })

document.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement
  if (charClick(t) || folderClick(ev) || foldClick(t)) return
  const tab = t.closest<HTMLElement>('[data-filter]')
  if (tab) {
    pickFilter(tab.dataset.filter as Category)
    render()
    return
  }
  if (t.closest('#updGo') || t.closest('#updX')) {
    dismissUpdate(!!t.closest('#updGo'))
    return
  }
  if (t.closest('#closedToggle')) {
    toggleClosed()
    render()
    return
  }
  if (t.closest('#frequentToggle')) {
    toggleFrequent()
    render()
    return
  }
  const go = t.closest<HTMLElement>('[data-go]')
  if (go) {
    void orca.plugin.request('frequent.open', { workspaceId: go.dataset.go as string }).catch(() => ({ ok: false })).then(({ ok }) => {
      if (!ok) say(m.frequentFailed)
    })
    return
  }
  const again = t.closest<HTMLElement>('[data-reopen]')
  if (again) {
    void reopen(again.dataset.reopen as string)
    return
  }
  const forget = t.closest<HTMLElement>('[data-forget]')
  if (forget) {
    const sessionId = forget.dataset.forget as string
    if (sessionId === reopening) return // 여는 중인 줄은 빼지 않는다
    state.closed = state.closed?.filter((c) => c.sessionId !== sessionId) // 화면부터 뺀다
    render()
    void orca.plugin.request('closed.remove', { sessionId }).catch(() => void load())
    return
  }
  const ribbon = t.closest<HTMLElement>('[data-pin]')
  if (ribbon) {
    togglePin(ribbon.dataset.pin as string, ribbon.closest<HTMLElement>('.chip'))
    return
  }
  const resumed = t.closest<HTMLElement>('[data-again]')
  if (resumed) {
    void openPin(resumed.dataset.again as string)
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
  if (t.closest('#reportBtn')) void report()
  // ☆ GitHub 에서 별 주기: 플러그인은 GitHub 로그인을 모르니 저장소 페이지만 연다 (★ Star 는 사용자가 거기서)
  if (t.closest('#starBtn')) void orca.shell?.openExternal(REPO_URL).catch(() => {})
  if (t.closest('#dismissAll')) void orca.plugin.request('sessions.dismissDone')
})

document.addEventListener('keydown', (ev) => {
  const t = ev.target as HTMLElement
  const session = t.closest?.<HTMLElement>('.chip[data-open], .mk')
  if (session && isPinKey(ev)) {
    ev.preventDefault()
    const id = session.dataset.mark ?? session.querySelector<HTMLElement>('[data-pin]')?.dataset.pin
    if (id !== undefined) togglePin(id, session)
    else if (state.pins !== undefined) say(state.pins ? m.markNoId : m.marksUnread)
    return
  }
  if (t.closest?.('[data-dismiss], [data-hide], [data-pin]')) return // ✓·×·리본 버튼은 버튼 자체의 click 으로 처리
  // ⌘/Ctrl+Enter: 초점이 있는 폴더 줄이나 자주 연 폴더의 폴더를 연다. 그냥 Enter·Space 는 버튼 자체의 click 으로 접고 펴거나 그 워크스페이스로 간다
  if (ev.key === 'Enter' && folderClick(ev)) {
    ev.preventDefault()
    return
  }
  const chip = t.closest?.<HTMLElement>('[data-open]')
  if (chip && (ev.key === 'Enter' || ev.key === ' ')) {
    ev.preventDefault()
    void openSession(chip.dataset.open as string)
  }
})

orca.plugin.on('sessions.changed', sessionReads.draw)
// 살아 있다고 워커에 알린다. Orca 가 패널을 '응답 없음'으로 멈추면 이 신호가 끊기고,
// 워커는 상태 표시줄을 눌렀을 때 사이드바를 닫았다 열어 패널을 다시 띄운다
const mountedAt = Date.now()
const panelId = `${mountedAt}-${Math.random().toString(36).slice(2)}`
// 화면에 보이는지도 알린다: 안 보이면 워커가 앞 탭 빠른 확인(orca 명령)을 쉰다
const alive = () => void orca.plugin.request('panel.alive', { id: panelId, mountedAt, visible: document.visibilityState === 'visible' }).catch(() => {})
alive()
setInterval(alive, ALIVE_MS)
void orca.plugin.request('panel.locale', { locale: orca.locale }).catch(() => {})
void load()
void loadCustom()
// 다른 패널·창에서 바꾼 캐릭터도 따라간다
void loadOrder()
void loadSize()
void loadView()
void loadTheme()
void loadBackdrop()
void settledWithin(layoutReads.run(), LAYOUT_WAIT_MS).then(() => {
  if (layoutReady) return
  layoutReady = true
  // 받아 둔 목록을 여기서 처음 그린다 → 읽기·알림으로 온 목록과 같은 길로 감싼다 (그리다 예외가 나면 오류 글씨와 다시 읽기로 이어진다)
  sessionReads.guard(() => {
    if (loaded) return paint()
    render()
    return false // 목록을 아직 못 받았다: 그린 것이 아니다
  })
})
void foldMem.load()
// 보관·알림: 다른 패널에서 바꾼 값도 따라간다 (워커가 저장소에 쓰면 아래 구독으로 다시 읽는다)
void loadPrefs()
orca.storage.onDidChange(({ key }) => {
  if (key === PREFS_KEY) void loadPrefs()
  if (isCharacterKey(key)) void loadCustom()
  if (key === ORDER_KEY) void loadOrder()
  if (key === SIZE_KEY) void loadSize()
  if (key === VIEW_KEY) void loadView()
  if (key === THEME_KEY) void loadTheme()
  if (isBackdropKey(key)) void loadBackdrop()
  if (key === LAYOUT_KEY) void layoutReads.run()
  if (key === FOLDS_KEY) void foldMem.load()
})

// "몇 분 전" 글자만 30초마다 다시 그린다
setInterval(() => { if (loaded) render() }, 30_000)
