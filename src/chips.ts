// 패널 칩 HTML 을 만드는 순수 함수 (DOM 을 쓰지 않아 Node 테스트가 된다)
import { type Art } from './characters'
import { t, type Lang } from './i18n'
import { categoryOf, cut, DEFAULT_ORDER, displayTitle, isBackground, matches, type Category, type Counts, type Kind, type Row } from './sessions'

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

/** 칩 둘째 줄: 프로젝트 › 워크스페이스 · 채팅 · 시간. 좁으면 프로젝트(가운데)부터, 다음 워크스페이스(끝)를 줄인다 */
export function subHtml(row: Row, now: number, lang: Lang): string {
  const m = t(lang)
  const workspace = row.workspaceName || m.currentWorkspace
  const project = row.project?.trim() ?? ''
  const [head, tail] = splitProject(project)
  const pj = project && project !== workspace
    ? `<span class="ph${tail ? '' : ' short'}">${esc(head)}</span>${tail ? `<span class="pt">${esc(tail)}</span>` : ''}<span class="sep">›</span>`
    : ''
  return `<span class="sub">${pj}<span class="ws">${esc(workspace)}</span><span class="rest">&nbsp;· ${row.chat ? `${esc(m.chat)} · ` : ''}${ago(row.since, now, lang)}</span></span>`
}

export function chipHtml(row: Row, now: number, art: Art, lang: Lang): string {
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
  const place = row.project && row.project !== workspace ? `${row.project} › ${workspace}` : workspace
  const tip = esc(`${title}\n${place} · ${label} · ${ago(row.since, now, lang)}\n${row.chat ? m.openWorkspace : m.openTerminal}`)
  // 완료·멈춤: ✓(확인함으로) · 완료·멈춤·확인함: ×(목록에서 지우기)
  const finished = cat === 'done' || cat === 'stopped'
  const actions =
    (finished ? `<button class="ok" data-dismiss="${key}" type="button" title="${esc(m.markSeen)}">✓</button>` : '') +
    (finished || cat === 'idle' ? `<button class="rm" data-hide="${key}" type="button" title="${esc(m.remove)}">×</button>` : '')
  const preview = cat === 'waiting' && row.preview?.length
    ? `<span class="pv">${row.preview.map((l) => `<span>${esc(cut(l, 80))}</span>`).join('')}</span>`
    : ''
  return (
    `<div class="chip st-${look}" data-open="${key}" role="button" tabindex="0" title="${tip}">` +
    `<span class="art${picture.startsWith('<img') ? ' badge' : ''}">${picture}</span>` +
    `<span class="body"><span class="line"><span class="name">${esc(cut(title, 40))}</span></span>` +
    subHtml(row, now, lang) +
    preview +
    `</span>` +
    // 상태 글자와 ✓·× 를 한 묶음으로: 같은 높이에 나란히 (승인 대기처럼 미리보기가 있으면 첫 줄에 맞춤)
    `<span class="side"><span class="st">${esc(label)}</span>${actions}</span>` +
    `</div>`
  )
}

export function listHtml(rows: readonly Row[], counts: Counts, filter: Category, now: number, art: Art, lang: Lang): string {
  const m = t(lang)
  const shown = rows.filter((r) => matches(r, filter))
  if (shown.length) return shown.map((r) => chipHtml(r, now, art, lang)).join('')
  return counts.all
    ? `<div class="empty">${esc(m.emptyFilter)}</div>`
    : `<div class="empty"><b>${esc(m.emptyTitle)}</b><br>${esc(m.emptyBody)}</div>`
}
