// 패널 칩 HTML 을 만드는 순수 함수 (DOM 을 쓰지 않아 Node 테스트가 된다)
import { type Art } from './characters'
import type { Closed } from './closed'
import { t, type Lang } from './i18n'
import { categoryOf, cut, DEFAULT_ORDER, displayTitle, isBackground, matches, placeOf, type Category, type Counts, type Kind, type Row } from './sessions'

export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
}

/** 몇 분 전 (now 기준) */
export function ago(at: number, now: number, lang: Lang): string {
  const m = t(lang)
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 60) return m.justNow
  const min = Math.floor(s / 60)
  if (min < 60) return m.minutesAgo(min)
  const h = Math.floor(min / 60)
  if (h < 24) return m.hoursAgo(h)
  return m.daysAgo(Math.floor(h / 24))
}

export function tabsHtml(counts: Counts, current: Category, lang: Lang, order: readonly Kind[] = DEFAULT_ORDER): string {
  const m = t(lang)
  return (['all', ...order] as Category[]).map((id) => {
    const cls = ['tab', `t-${id}`, current === id && 'on', !counts[id] && 'zero'].filter(Boolean).join(' ')
    return `<button class="${cls}" data-filter="${id}" type="button"><i></i>${esc(m.tab[id])} <b>${counts[id]}</b></button>`
  }).join('')
}

/** 프로젝트 이름을 끝 몇 글자와 나머지로 나눈다. 좁으면 앞쪽(나머지)만 … 로 줄여, 구별되는 끝부분이 남는다 */
export const PROJECT_TAIL = 10
export function splitProject(name: string): [head: string, tail: string] {
  return name.length > PROJECT_TAIL + 4 ? [name.slice(0, -PROJECT_TAIL), name.slice(-PROJECT_TAIL)] : [name, '']
}

/** 칩 둘째 줄: 프로젝트 › 워크스페이스 · 채팅 · 시간. 좁으면 프로젝트(가운데)부터, 다음 워크스페이스(끝)를 줄인다.
 *  place 가 false 면 장소를 뺀다 (워크스페이스 묶음 안의 칩: 장소는 묶음 머리 줄에 있다) */
export function subHtml(row: Row, now: number, lang: Lang, place = true): string {
  const m = t(lang)
  const workspace = row.workspaceName || m.currentWorkspace
  const project = row.project?.trim() ?? ''
  const [head, tail] = splitProject(project)
  const pj = project && project !== workspace
    ? `<span class="ph${tail ? '' : ' short'}">${esc(head)}</span>${tail ? `<span class="pt">${esc(tail)}</span>` : ''}<span class="sep">›</span>`
    : ''
  // 보고 있는 곳: 눈 아이콘은 aria-hidden 이라 화면 낭독기에는 워크스페이스 이름 뒤에 글자로 알린다 (화면에는 안 보임).
  // 다른 터미널 탭 뒤에 있는 세션(behind)은 '다른 탭'으로 알린다
  const viewing = row.here ? `<span class="sr"> (${esc(row.behind ? m.viewingOther : m.viewing)})</span>` : ''
  const rest = `${row.chat ? `${esc(m.chat)} · ` : ''}${ago(row.since, now, lang)}`
  if (!place) return `<span class="sub"><span class="rest">${rest}</span>${viewing}</span>`
  return `<span class="sub">${pj}<span class="ws">${esc(workspace)}</span>${viewing}<span class="rest">&nbsp;· ${rest}</span></span>`
}

/** 지금 보고 있는 워크스페이스 칩의 제목 앞 눈 아이콘 */
/** 보고 있는 워크스페이스 표시 (설정 화면 미리보기도 쓴다) */
export const EYE = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M1.4 8s2.4-4.6 6.6-4.6S14.6 8 14.6 8s-2.4 4.6-6.6 4.6S1.4 8 1.4 8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8" cy="8" r="2.1" fill="currentColor"/></svg>'

/** 칩의 캐릭터 자리. 내 그림(<img>)이면 상태 표시(badge)를 단다. 설정 화면의 크기 미리보기도 쓴다 (#13) */
export const artHtml = (picture: string): string => `<span class="art${picture.startsWith('<img') ? ' badge' : ''}">${picture}</span>`

export function chipHtml(row: Row, now: number, art: Art, lang: Lang, showPlace = true): string {
  const m = t(lang)
  const cat = categoryOf(row)
  const key = esc(row.key)
  const title = displayTitle(row, lang)
  const workspace = row.workspaceName || m.currentWorkspace
  // 백그라운드 셸만 도는 작업 중: 회색 칩, 쉬는 캐릭터
  const bg = isBackground(row)
  const label = bg ? m.background(row.background as number) : m.state[cat]
  const look = bg ? 'bg' : cat
  const picture = bg ? art.idle : art[cat]
  const place = placeOf(row, m.currentWorkspace)
  // 보고 있는 워크스페이스인데 다른 터미널 탭 뒤에 있다: 물들임·눈 없이 워크스페이스 이름만 강조한다 (패널 CSS 의 .here.behind)
  const behind = !!row.here && !!row.behind
  const where = row.here ? `${behind ? m.viewingOther : m.viewing}\n` : ''
  const tip = esc(`${title}\n${place} · ${label} · ${ago(row.since, now, lang)}\n${where}${row.chat ? m.openWorkspace : m.openTerminal}`)
  // 완료·멈춤: ✓(확인함으로) · 완료·멈춤·확인함: ×(목록에서 지우기)
  const finished = cat === 'done' || cat === 'stopped'
  const actions =
    (finished ? `<button class="ok" data-dismiss="${key}" type="button" title="${esc(m.markSeen)}">✓</button>` : '') +
    (finished || cat === 'idle' ? `<button class="rm" data-hide="${key}" type="button" title="${esc(m.remove)}">×</button>` : '')
  const preview = cat === 'waiting' && row.preview?.length
    ? `<span class="pv">${row.preview.map((l) => `<span>${esc(cut(l, 80))}</span>`).join('')}</span>`
    : ''
  return (
    `<div class="chip st-${look}${row.here ? ' here' : ''}${behind ? ' behind' : ''}" data-open="${key}" role="button" tabindex="0" title="${tip}">` +
    artHtml(picture) +
    `<span class="body"><span class="line">${row.here && !behind ? `<span class="eye" aria-hidden="true">${EYE}</span>` : ''}<span class="name">${esc(cut(title, 40))}</span></span>` +
    subHtml(row, now, lang, showPlace) +
    preview +
    `</span>` +
    // 상태 글자와 ✓·× 를 한 묶음으로: 같은 높이에 나란히 (승인 대기처럼 미리보기가 있으면 첫 줄에 맞춤)
    `<span class="side"><span class="st">${esc(label)}</span>${actions}</span>` +
    `</div>`
  )
}

/** 목록의 맨 바깥 요소 하나하나 (칩마다 하나, 없으면 빈 안내 하나). 묶지 않은 목록이고, 워크스페이스로 묶는 일은 groups.ts 가 한다 */
export function listItems(rows: readonly Row[], counts: Counts, filter: Category, now: number, art: Art, lang: Lang): string[] {
  const m = t(lang)
  const shown = rows.filter((r) => matches(r, filter))
  if (shown.length) return shown.map((r) => chipHtml(r, now, art, lang))
  return [counts.all
    ? `<div class="empty">${esc(m.emptyFilter)}</div>`
    : `<div class="empty"><b>${esc(m.emptyTitle)}</b><br>${esc(m.emptyBody)}</div>`]
}

export function listHtml(rows: readonly Row[], counts: Counts, filter: Category, now: number, art: Art, lang: Lang): string {
  return listItems(rows, counts, filter, now, art, lang).join('')
}

/** 목록 아래 '최근에 닫은 세션' 칸. 닫은 것이 없거나 옛 Orca 라 목록이 없으면 '' (칸을 숨긴다).
 *  open: 펼쳤는지 (접으면 머리와 개수만). opening: 지금 여는 세션 (그동안 모든 다시 열기 버튼을 막는다). failed: 열지 못한 세션 (빨간 안내) */
export function closedHtml(
  list: readonly Closed[] | undefined,
  open: boolean,
  now: number,
  lang: Lang,
  state: { opening: string | null; failed: ReadonlySet<string> }
): string {
  if (!list) return '' // 옛 Orca: 다시 열 수 없어 칸을 보내지 않는다
  const m = t(lang)
  const head =
    `<button id="closedToggle" class="cl-head" type="button" aria-expanded="${open}" aria-controls="closedList">` +
    `<span>${esc(m.closedTitle)}</span> <b>${list.length}</b><span class="cl-grow"></span><span class="cl-caret" aria-hidden="true">▾</span></button>`
  if (!open) return `<div class="cl-sec">${head}</div>`
  // 비어 있어도 칸은 보인다: 이런 기능이 있다는 것을 탭을 잃기 전에 알게
  if (!list.length) return `<div class="cl-sec">${head}<div id="closedList" class="cl-list"><div class="cl-empty">${esc(m.closedEmpty)}</div></div></div>`
  const rows = list.map((c) => {
    const id = esc(c.sessionId)
    const workspace = c.workspaceName || m.currentWorkspace
    const place = c.project && c.project !== workspace ? `${c.project} › ${workspace}` : workspace
    const opening = state.opening === c.sessionId
    const sub = state.failed.has(c.sessionId)
      ? `<span class="cl-fail">${esc(m.reopenFailed)}</span>`
      : `${esc(place)} · ${ago(c.closedAt, now, lang)}`
    return (
      `<div class="cl-row${opening ? ' opening' : ''}" data-closed="${id}">` +
      `<span class="cl-body"><span class="cl-name">${esc(cut(c.title.trim() || c.agent, 40))}</span>` +
      `<span class="cl-sub">${sub}</span></span>` +
      // 한 번에 하나만 연다: 여는 동안에는 모든 다시 열기 버튼을 막는다
      `<button class="cl-open" data-reopen="${id}" type="button" title="${esc(m.reopenTip)}"${state.opening ? ' disabled' : ''}>${esc(opening ? m.reopening : m.reopen)}</button>` +
      `<button class="cl-rm" data-forget="${id}" type="button" title="${esc(m.remove)}">×</button>` +
      `</div>`
    )
  })
  return `<div class="cl-sec">${head}<div id="closedList" class="cl-list">${rows.join('')}</div></div>`
}

/** 패널 맨 위 바의 아이콘: ⚙ 설정 · 말풍선(의견 보내기) · 별 · ✓✓(완료 전체 읽음 처리) */
const ICON_GEAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
const ICON_BUBBLE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/></svg>'
const ICON_CHECKS = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L7 17l-5-5"/><path d="M22 10l-7.5 7.5L13 16"/></svg>'
const ICON_STAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.49l-5.87 3.09 1.12-6.54L2.5 9.41l6.56-.95z"/></svg>'

/** 패널의 뼈대. 화면 순서가 곧 탭 키 순서다: 바(⚙·의견·별·✓✓ 완료 전체 읽음 처리) → 업데이트 소식 → 분류 탭 → 목록 → 최근에 닫은 세션.
 *  바는 0.23 까지 맨 아래에 있었다. 줄 수는 그대로라 패널 길이는 같고, 긴 목록에서도 ⚙ 가 바로 보인다.
 *  바의 버튼은 그림뿐이다: 짧은 이름은 화면 낭독기에(aria-label), 무엇을 하는지는 커서를 올리거나 키보드 초점이 오면 바로 뜨는 설명에 둔다
 *  (data-tip 을 패널 CSS 가 그린다. 브라우저의 title 은 늦게 뜨고 우리 설명과 겹쳐서 쓰지 않는다). CSS 로 그린 글자는 화면 낭독기가 읽지 않아 aria-description 에도 넣는다.
 *  새로 고침 버튼은 없다: 목록은 저절로 바뀌고, 못 읽으면 패널이 저절로 다시 읽는다.
 *  설정 화면(#set)은 ⚙ 가 여는 곳이라 바 바로 다음에 둔다 (열리면 나머지를 모두 숨겨 패널 전체가 된다) */
export function shellHtml(lang: Lang): string {
  const m = t(lang)
  const icon = (id: string, label: string, tip: string, svg: string, more = '') =>
    `<button id="${id}" type="button"${more} aria-label="${esc(label)}" aria-description="${esc(tip)}" data-tip="${esc(tip)}">${svg}</button>`
  return (
    `<div id="bar">` +
    icon('setBtn', m.settings, m.settingsTip, ICON_GEAR, ' aria-expanded="false" aria-controls="set"') +
    icon('reportBtn', m.feedback, m.feedbackTip, ICON_BUBBLE) +
    icon('starBtn', m.star, m.starTip, ICON_STAR) +
    // ✓✓ 의 설명에는 개수가 들어간다: 패널이 그릴 때마다 넣는다 (그 전에는 이름)
    icon('dismissAll', m.markAllSeen, m.markAllSeen, ICON_CHECKS) +
    `</div>` +
    `<div id="set" role="region" aria-labelledby="setT"></div><div id="upd" role="status"></div><div id="tabs"></div><div id="err"></div>` +
    `<div id="list"><div class="empty">${esc(m.loading)}</div></div><div id="closed"></div>` +
    `<input id="file" type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" hidden>`
  )
}

/** 넉넉한 쪽부터 재어 들어가는 첫 단계. 하나도 안 들어가면 첫 단계 (그때는 줄을 바꾼다) */
export function firstFit<T>(levels: readonly T[], fits: (level: T) => boolean): T {
  return levels.find(fits) ?? levels[0]
}
