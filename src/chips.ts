// 패널 칩 HTML 을 만드는 순수 함수 (DOM 을 쓰지 않아 Node 테스트가 된다)
import { type Art } from './characters'
import type { Closed } from './closed'
import { t, type Lang } from './i18n'
import type { PinOpen, PinView } from './pins'
import { categoryOf, cut, DEFAULT_ORDER, displayTitle, isBackground, matches, placeOf, type Category, type Counts, type Kind, type Row } from './sessions'

export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
}

/** 여럿 가운데 하나를 고르는 버튼 줄 (설정 화면): 버튼마다 data-<name> 에 값을 적고 지금 값에 aria-pressed 를 단다.
 *  title 을 주면 줄에 그 이름을 단다 (화면 읽기 프로그램이 읽는다) */
export function choiceHtml<T extends string>(name: string, all: readonly T[], now: T, label: Record<T, string>, title?: string): string {
  const buttons = all.map((v) => `<button type="button" data-${name}="${v}" aria-pressed="${v === now}">${esc(label[v])}</button>`).join('')
  return `<div class="sizes"${title ? ` role="group" aria-label="${esc(title)}"` : ''}>${buttons}</div>`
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

/** 봇의 세션이라는 표시. 봇과 일반 세션이 섞이는 곳에서 워크스페이스 이름 바로 앞에 둔다. 네 언어에서 같은 글자이고, 화면 낭독기도 이 글자를 읽는다 */
const botMark = (of: { bot?: true }): string => (of.bot ? '<span class="bt">bot</span>' : '')

/** 칩 둘째 줄: 프로젝트 › 워크스페이스 · 채팅 · 시간. 좁으면 프로젝트(가운데)부터, 다음 워크스페이스(끝)를 줄인다.
 *  inFolder: 폴더 안의 칩이면 그 폴더의 이름. 프로젝트는 머리 줄에 있으니 워크스페이스 이름만 쓰고, 그것도 폴더 이름과 같으면 뺀다 */
export function subHtml(row: Row, now: number, lang: Lang, inFolder?: string): string {
  const m = t(lang)
  const workspace = row.workspaceName || m.currentWorkspace
  const project = row.project?.trim() ?? ''
  const [head, tail] = splitProject(project)
  const pj = inFolder === undefined && project && project !== workspace
    ? `<span class="ph${tail ? '' : ' short'}">${esc(head)}</span>${tail ? `<span class="pt">${esc(tail)}</span>` : ''}<span class="sep">›</span>`
    : ''
  // 보고 있는 곳: 눈 아이콘은 aria-hidden 이라 화면 낭독기에는 워크스페이스 이름 뒤에 글자로 알린다 (화면에는 안 보임).
  // 다른 터미널 탭 뒤에 있는 세션(behind)은 '다른 탭'으로 알린다
  const viewing = row.here ? `<span class="sr"> (${esc(row.behind ? m.viewingOther : m.viewing)})</span>` : ''
  const rest = `${row.chat ? `${esc(m.chat)} · ` : ''}${ago(row.since, now, lang)}`
  if (inFolder === workspace) return `<span class="sub"><span class="rest">${rest}</span>${viewing}</span>`
  return `<span class="sub">${pj}${inFolder === undefined ? botMark(row) : ''}<span class="ws">${esc(workspace)}</span>${viewing}<span class="rest">&nbsp;· ${rest}</span></span>`
}

/** 지금 보고 있는 워크스페이스 칩의 제목 앞 눈 아이콘 */
/** 보고 있는 워크스페이스 표시 (설정 화면 미리보기도 쓴다) */
export const EYE = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M1.4 8s2.4-4.6 6.6-4.6S14.6 8 14.6 8s-2.4 4.6-6.6 4.6S1.4 8 1.4 8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8" cy="8" r="2.1" fill="currentColor"/></svg>'

/** 칩의 캐릭터 자리. 내 그림(<img>)이면 상태 표시(badge)를 단다. 설정 화면의 크기 미리보기도 쓴다 (#13) */
export const artHtml = (picture: string, over = ''): string => `<span class="art${isOwn(picture) ? ' badge' : ''}">${picture}${over}</span>`
/** 직접 넣은 그림인가 (담이는 SVG) */
const isOwn = (picture: string): boolean => picture.startsWith('<img')

/** 리본 그림. 색(그라데이션)은 패널에 한 번만 두고 (shellHtml 의 BOW_COLORS) 모두가 같은 것을 가리킨다 */
const BOW =
  '<svg viewBox="0 0 28 18" aria-hidden="true"><path d="M14 9.6C10.8 4.2 5.2.9 2.7 2.3.6 3.5.7 13.6 2.8 15.3 5 17 10.9 14.6 14 9.6z" fill="url(#bowL)"/><path d="M14 9.6C17.2 4.2 22.8.9 25.3 2.3c2.1 1.2 2 11.3-.1 13C23 17 17.1 14.6 14 9.6z" fill="url(#bowR)"/>' +
  '<path d="M12 9.6C9 8 6.5 7.6 4.6 8.3M12 10.3C9.4 10.7 7.4 11.5 6 12.7M16 9.6c3-1.6 5.5-2 7.4-1.3M16 10.3c2.6.4 4.6 1.2 6 2.4" fill="none" stroke="#B8295F" stroke-opacity=".45" stroke-width=".9" stroke-linecap="round"/><rect x="11.3" y="6.3" width="5.4" height="6.7" rx="2.3" fill="url(#bowK)"/></svg>'
const shade = (id: string, to: string, stops: string) => `<linearGradient id="${id}" ${to}>${stops}</linearGradient>`
const LOOP = '<stop offset="0" stop-color="#E8578A"/><stop offset=".55" stop-color="#FF8FB1"/><stop offset="1" stop-color="#F0709B"/>'
const BOW_COLORS =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  shade('bowL', 'x1="1" y1="0" x2="0" y2="1"', LOOP) + shade('bowR', 'x1="0" y1="0" x2="1" y2="1"', LOOP) +
  shade('bowK', 'x1="0" y1="0" x2="0" y2="1"', '<stop offset="0" stop-color="#FF9DBB"/><stop offset="1" stop-color="#D9487C"/>') + '</defs></svg>'

/** 책갈피 리본: 표시이자 누르는 곳이다 (src/pins.ts). 캐릭터 그림 위에 겹쳐 그리고 그림은 바꾸지 않는다.
 *  꽂지 않았으면 커서를 올리거나 초점이 왔을 때만 흐리게 보인다 (패널 CSS 의 .rb). own: 직접 넣은 동그란 그림 → 왼쪽 위 가장자리에 단다 */
function ribbonHtml(sessionId: string, title: string, on: boolean, own: boolean, lang: Lang): string {
  const m = t(lang)
  return `<button class="rb${own ? ' own' : ''}${on ? ' on' : ''}" type="button" data-pin="${esc(sessionId)}" aria-pressed="${on}" aria-label="${esc(m.markName(title))}" title="${esc(on ? m.markOff : m.markOn)}"><i>${BOW}</i></button>`
}

/** 책갈피 한 줄 (40px): 얼굴 · 이름 · 프로젝트 · 상태. 얼굴 위에 리본.
 *  row: 지금 그 세션의 줄. 없으면(탭이 닫힘) 누르면 되는 일(PinView.open)을 상태 자리에 적는다.
 *  승인·멈춤인 세션은 여기 오지 않는다: 내 차례의 칩으로만 보인다 (groups.ts 의 listEntries) */
export function markHtml(pin: PinView, row: Row | undefined, now: number, art: Art, lang: Lang, opening: boolean): string {
  const m = t(lang)
  const title = displayTitle(row ?? pin, lang)
  const name = `<span class="mkn">${esc(cut(title, 60))}</span>`
  const cat = row ? categoryOf(row) : 'idle'
  const bg = !!row && isBackground(row)
  const picture = art[bg ? 'idle' : cat]
  const ribbon = ribbonHtml(pin.sessionId, title, true, isOwn(picture), lang)
  const id = esc(pin.sessionId)
  const workspace = (row ?? pin).workspaceName || m.currentWorkspace
  const project = (row ?? pin).project?.trim() || workspace
  const place = placeOf({ workspaceName: workspace, project }, workspace)
  const face = `${artHtml(picture)}${name}${botMark(row ?? pin)}<span class="mkp">${esc(project)}</span>`
  if (!row) {
    const todo: Record<PinOpen, string> = { resume: m.markResume, workspace: m.markWorkspace, opened: m.markOpened, checking: m.markChecking, none: m.markNone }
    const open = pin.open ?? 'checking'
    const label = opening ? m.reopening : todo[open]
    return `<div class="mk shut st-idle" data-mark="${id}"><button class="mkb" type="button" data-again="${id}" title="${esc(`${title}\n${place} · ${label}`)}"${opening ? ' disabled' : ''}>${face}` +
      `${open === 'opened' ? '' : `<span class="sr">${esc(m.markNotOpen)}</span>`}<span class="mks${open === 'checking' || open === 'none' ? '' : ' again'}">${esc(label)}</span></button>${ribbon}</div>`
  }
  const when = ago(row.since, now, lang)
  const label = bg ? m.background(row.background as number) : cat === 'idle' ? when : m.state[cat]
  const viewing = row.here ? `<span class="sr">${esc(row.behind ? m.viewingOther : m.viewing)}</span>` : ''
  return `<div class="mk st-${bg ? 'bg' : cat}" data-mark="${id}"><button class="mkb" type="button" data-open="${esc(row.key)}" title="${esc(`${title}\n${place} · ${bg ? label : m.state[cat]} · ${when}\n${row.chat ? m.openWorkspace : m.openTerminal}`)}">` +
    `${face}${viewing}<span class="mks">${esc(label)}</span></button>${ribbon}</div>`
}

export function chipHtml(row: Row, now: number, art: Art, lang: Lang, inFolder?: string): string {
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
    // 책갈피를 꽂은 세션은 지우지 못하게 한다 (리본을 빼면 다시 나온다)
    ((finished || cat === 'idle') && !row.pinned ? `<button class="rm" data-hide="${key}" type="button" title="${esc(m.remove)}">×</button>` : '')
  const preview = cat === 'waiting' && row.preview?.length
    ? `<span class="pv">${row.preview.map((l) => `<span>${esc(cut(l, 80))}</span>`).join('')}</span>`
    : ''
  return (
    `<div class="chip st-${look}${row.here ? ' here' : ''}${behind ? ' behind' : ''}" data-open="${key}" role="button" tabindex="0" title="${tip}">` +
    artHtml(picture, row.sessionId === undefined ? '' : ribbonHtml(row.sessionId, title, !!row.pinned, isOwn(picture), lang)) +
    `<span class="body"><span class="line">${row.here && !behind ? `<span class="eye" aria-hidden="true">${EYE}</span>` : ''}<span class="name">${esc(cut(title, 40))}</span></span>` +
    subHtml(row, now, lang, inFolder) +
    preview +
    `</span>` +
    // 상태 글자와 ✓·× 를 한 묶음으로: 같은 높이에 나란히 (승인 대기처럼 미리보기가 있으면 첫 줄에 맞춤)
    `<span class="side"><span class="st">${esc(label)}</span>${actions}</span>` +
    `</div>`
  )
}

/** 목록의 맨 바깥 요소 하나하나 (칩마다 하나, 없으면 빈 안내 하나). 묶지 않은 목록이고, 폴더로 묶는 일은 groups.ts 가 한다 */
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

/** 목록 아래 칸의 머리 (누르면 접고 편다): 제목과 개수. id 로 버튼(…Toggle)과 접히는 목록(…List)을 잇는다 */
export const sectionHead = (id: string, title: string, count: number, open: boolean): string =>
  `<button id="${id}Toggle" class="cl-head" type="button" aria-expanded="${open}" aria-controls="${id}List">` +
  `<span>${esc(title)}</span> <b>${count}</b><span class="cl-grow"></span><span class="cl-caret" aria-hidden="true">▾</span></button>`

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
  const head = sectionHead('closed', m.closedTitle, list.length, open)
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

/** 패널 맨 위 바의 아이콘: ⚙ 설정 · 말풍선(의견 보내기) · 별 */
const ICON_GEAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
const ICON_BUBBLE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/></svg>'
/** 목록 제목 줄의 '완료 모두 확인' 버튼 그림 ✓✓ (src/groups.ts) */
export const ICON_CHECKS = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L7 17l-5-5"/><path d="M22 10l-7.5 7.5L13 16"/></svg>'
const ICON_STAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.49l-5.87 3.09 1.12-6.54L2.5 9.41l6.56-.95z"/></svg>'

/** 패널의 뼈대. 화면 순서가 곧 탭 키 순서다: 바(⚙·의견·별) → 업데이트 소식 → 분류 탭 → 목록 → 최근에 닫은 세션 → 자주 연 폴더 (뒤의 둘은 #closed 안에 그린다).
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
    `</div>` +
    `<div id="set" role="region" aria-labelledby="setT"></div><div id="upd" role="status"></div><div id="tabs"></div><div id="err"></div>` +
    `<div id="list"><div class="empty">${esc(m.loading)}</div></div><div id="closed"></div>` +
    `<input id="file" type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" hidden>` +
    // 책갈피를 꽂거나 뺀 뒤의 짧은 안내 (글자와 되돌리기는 panel/marks.ts 의 say 가 넣는다)
    `<div id="say" role="status"></div>${BOW_COLORS}`
  )
}

/** 넉넉한 쪽부터 재어 들어가는 첫 단계. 하나도 안 들어가면 첫 단계 (그때는 줄을 바꾼다) */
export function firstFit<T>(levels: readonly T[], fits: (level: T) => boolean): T {
  return levels.find(fits) ?? levels[0]
}
