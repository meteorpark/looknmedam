// 설정 화면 (⚙): 여닫기, 그리기, 누름
import { settingsHtml, parseSize, parseView, pickColor, stepFrequent, stepKeep, TOGGLE_KEYS, type PictureSlot } from '../custom'
import { parseLayout } from '../groups'
import { DEFAULT_ORDER, moveKind, type Kind } from '../sessions'
import { fitFor, NO_THEME, parsePick, pickTheme, themeSectionHtml, toggleFall, toggleSeason } from '../themes'
import { backdrop, clearBackdrop, forgetOwnError, ownNote, putBackdrop } from './backdrop'
import { $, byData, fileDrops, lang } from './dom'
import { fitTabs } from './list'
import { layout, look, order, pick, saveLayout, saveOrder, saveSize, saveTheme, saveView, size, view } from './look'
import { loadPrefs, prefs, savePref } from './prefs'
import { render } from './redraw'
import { clearSlot, custom, pickFile, resetDam, showNotes, slotNotes } from './slots'

let setOpen = false
/** 설정 화면을 열 때의 목록 스크롤 위치 (닫으면 되돌린다) */
let setScroll = 0

let charShown = ''
export function renderChar(): void {
  const box = $('set')
  box.classList.toggle('open', setOpen)
  document.body.classList.toggle('set-open', setOpen) // 패널 전체가 설정 화면 (맨 위 바·탭·목록은 숨김)
  $('setBtn').setAttribute('aria-expanded', String(setOpen))
  if (!setOpen) return
  const section = themeSectionHtml(pick, new Date().getMonth(), backdrop, lang, ownNote)
  const html = settingsHtml(custom, order, size, view, prefs, lang, layout, { section, dams: look.dams, view: look.view })
  if (html === charShown) return // 같은 내용이면 다시 그리지 않는다 (30초 새로 그림·끌어 놓기 표시 유지)
  box.innerHTML = html
  charShown = html
  showNotes()
}

function openChar(): void {
  setScroll = window.scrollY
  setOpen = true
  if (!prefs) void loadPrefs() // 보관·알림을 아직 못 받았다 (워커가 저장해 둔 설정을 못 읽는 동안에는 답하지 않는다) → 열 때마다 다시 읽어 본다
  render()
  window.scrollTo(0, 0)
  document.querySelector<HTMLElement>('#setClose')?.focus()
}

/** 설정 화면의 ← 는 ⚙ 와 같은 자리에 있다. 마우스로 ← 를 눌러 돌아오면 커서가 ⚙ 위에 놓여, 가만히 있어도 ⚙ 설명이 곧바로 업데이트 소식과 탭을 덮는다.
 *  그래서 커서가 ⚙ 밖에서 움직일 때까지 ⚙ 의 커서 설명을 쉰다 (그다음에 다시 대면 뜬다) */
function restGearTip(): void {
  const gear = $('setBtn')
  if (gear.classList.contains('rest')) return
  gear.classList.add('rest')
  const wake = (ev: Event) => {
    if (gear.contains(ev.target as Node)) return
    gear.classList.remove('rest')
    document.removeEventListener('pointermove', wake)
  }
  document.addEventListener('pointermove', wake)
}

function closeChar(focusButton: boolean): void {
  setOpen = false
  for (const [s, n] of slotNotes) if (!n.busy) slotNotes.delete(s)
  showNotes()
  forgetOwnError()
  render()
  // 숨어 있는 동안 fitTabs 는 높이 0 으로 재므로, 탭이 다시 보이는 이 작업 안에서 다시 잰다 (깜빡이지 않게)
  fitTabs()
  window.scrollTo(0, setScroll)
  if (focusButton) $('setBtn').focus({ preventScroll: true })
  restGearTip()
}

/** 누른 버튼에 초점을 둔다. 끝에 닿아 못 누르게 됐으면 반대쪽 버튼에 */
const focusUsable = (same: HTMLElement | null, other: HTMLElement | null): void => (same && !(same as HTMLButtonElement).disabled ? same : other)?.focus()

/** 보관·알림의 누름 */
function prefClick(t: HTMLElement): boolean {
  const keep = t.closest<HTMLElement>('[data-keep]')
  if (keep) {
    if (!prefs) return true
    const delta = keep.dataset.keep === '-1' ? -1 : 1
    void savePref('keepDays', stepKeep(prefs.keepDays, delta))
    // 다시 그린 뒤 누른 쪽 버튼에 포커스, 0 에 닿아 못 누르면 반대쪽 버튼
    focusUsable(byData('keep', String(delta)), byData('keep', String(-delta)))
    return true
  }
  const count = t.closest<HTMLElement>('[data-count]')
  if (count) {
    if (!prefs) return true
    const delta = Number(count.dataset.count)
    void savePref('frequentCount', stepFrequent(prefs.frequentCount, delta))
    focusUsable(byData('count', String(delta)), byData('count', String(-delta)))
    return true
  }
  const toggle = t.closest<HTMLElement>('[data-toggle]')
  if (toggle) {
    const key = TOGGLE_KEYS.find((k) => k === toggle.dataset.toggle)
    if (!prefs || !key) return true
    void savePref(key, !prefs[key])
    byData('toggle', key)?.focus()
    return true
  }
  return false
}

/** 순서·크기·목록 모양·색의 누름 */
function lookClick(t: HTMLElement): boolean {
  const up = t.closest<HTMLElement>('[data-up]')
  const down = t.closest<HTMLElement>('[data-down]')
  if (up || down) {
    const [way, back] = up ? ['up', 'down'] : ['down', 'up']
    const kind = (up ?? down)?.dataset[way] as Kind
    void saveOrder(moveKind(order, kind, up ? -1 : 1))
    // 옮긴 줄의 같은 버튼에 포커스, 끝에 닿아 못 누르면 반대 버튼
    focusUsable(byData(way, kind), byData(back, kind))
    return true
  }
  if (t.id === 'resetOrder') {
    void saveOrder([...DEFAULT_ORDER])
    document.querySelector<HTMLElement>('#set [data-up]:not([disabled]), #set [data-down]')?.focus()
    return true
  }
  const sized = t.closest<HTMLElement>('[data-size]')
  if (sized) {
    void saveSize(parseSize(sized.dataset.size))
    return true
  }
  const shaped = t.closest<HTMLElement>('[data-layout]')
  if (shaped) {
    void saveLayout(parseLayout(shaped.dataset.layout))
    return true
  }
  const colored = t.closest<HTMLElement>('[data-view-color]')
  if (colored) {
    void saveView(pickColor(view, colored.dataset.viewColor))
    return true
  }
  const strength = t.closest<HTMLElement>('[data-view-strength]')
  if (strength) {
    void saveView(parseView({ ...view, strength: strength.dataset.viewStrength }))
    return true
  }
  return false
}

/** 내 그림 테마에 그림을 넣는다. 넣었으면 놓는 방법을 그 그림에 맞춘다 (작은 정사각형은 무늬 반복, 아니면 위에 맞추기) */
async function putOwn(file: File | undefined): Promise<void> {
  const pic = await putBackdrop(file)
  if (pic) await saveTheme({ ...pick, fit: fitFor(pic.w, pic.h) })
}
/** 내 그림 테마의 그림을 고르는 창: PNG·JPG·WebP 만 보인다 (화면에는 두지 않는 input) */
const ownInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp' })
ownInput.addEventListener('change', () => {
  const file = ownInput.files?.[0]
  ownInput.value = ''
  void putOwn(file)
})
fileDrops('[data-backdrop]', (_, file) => void putOwn(file))

/** 테마 칸의 누름: 미리보기 버튼, 완료되면 날리기·계절 따라 바꾸기, 내 그림의 고르기·빼기·놓는 방법·진하기 */
function themeClick(t: HTMLElement): boolean {
  const d = t.closest<HTMLElement>('[data-theme], [data-fall], [data-season], [data-fit], [data-veil], [data-own]')?.dataset
  if (!d) return false
  if (d.theme !== undefined) void saveTheme(pickTheme(pick, d.theme, new Date().getMonth()))
  else if (d.fall !== undefined) void saveTheme(toggleFall(pick, d.fall))
  else if (d.season !== undefined) void saveTheme(toggleSeason(pick))
  else if (d.fit !== undefined || d.veil !== undefined) void saveTheme(parsePick({ ...pick, ...d }))
  else if (d.own === 'pick') ownInput.click()
  // 그림을 빼면 기본 테마로 돌아간다
  else void clearBackdrop().then((gone) => {
    if (gone) void saveTheme({ ...pick, id: NO_THEME })
  })
  return true
}

/** 내 그림 칸의 누름 */
function pictureClick(t: HTMLElement): boolean {
  if (t.id === 'resetDam') {
    void resetDam().then(() => document.querySelector<HTMLElement>('#set [data-pick]')?.focus())
    return true
  }
  const pick = t.closest<HTMLElement>('[data-pick]')
  if (pick) {
    pickFile(pick.dataset.pick as PictureSlot)
    return true
  }
  const clear = t.closest<HTMLElement>('[data-clear]')
  if (clear) {
    const slot = clear.dataset.clear as PictureSlot
    void clearSlot(slot).then(() => byData('pick', slot)?.focus())
    return true
  }
  return false
}

/** ⚙ 와 설정 화면의 누름. 처리했으면 true */
export function charClick(t: HTMLElement): boolean {
  if (t.closest('#setBtn')) {
    if (setOpen) closeChar(false)
    else openChar()
    return true
  }
  if (t.id === 'setClose') {
    closeChar(true)
    return true
  }
  return prefClick(t) || themeClick(t) || lookClick(t) || pictureClick(t)
}

document.addEventListener('keydown', (ev) => {
  // 설정 화면이 열려 있으면 포커스가 어디 있든 Escape 로 닫는다
  if (ev.key === 'Escape' && setOpen) {
    ev.preventDefault()
    closeChar(true)
  }
})
