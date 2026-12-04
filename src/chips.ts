// 패널 칩 HTML 을 만드는 순수 함수 (DOM 을 쓰지 않아 Node 테스트가 된다)
import { CHARACTERS, DEFAULT_CHARACTER, type Art } from './characters'
import { t, type Lang } from './i18n'
import { CATEGORIES, categoryOf, cut, displayTitle, isBackground, matches, type Category, type Counts, type Row } from './sessions'

export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
}

/** 설정값으로 캐릭터를 고른다. 모르는 값이면 기본 캐릭터 */
export function artOf(id: unknown): Art {
  // hasOwn: "constructor" 같은 값이 Object 기본 속성을 집어 오지 않게
  return (typeof id === 'string' && Object.hasOwn(CHARACTERS, id) && CHARACTERS[id]) || CHARACTERS[DEFAULT_CHARACTER]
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

export function tabsHtml(counts: Counts, current: Category, lang: Lang): string {
  const m = t(lang)
  return CATEGORIES.map((id) => {
    const cls = ['tab', `t-${id}`, current === id && 'on', !counts[id] && 'zero'].filter(Boolean).join(' ')
    return `<button class="${cls}" data-filter="${id}" type="button"><i></i>${esc(m.tab[id])} <b>${counts[id]}</b></button>`
  }).join('')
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
  const tip = esc(`${title}\n${workspace} · ${label} · ${ago(row.since, now, lang)}\n${row.chat ? m.openWorkspace : m.openTerminal}`)
  // 완료: ✓(확인함으로) · 완료·확인함: ×(목록에서 지우기)
  const actions =
    (cat === 'done' ? `<button class="ok" data-dismiss="${key}" type="button" title="${esc(m.markSeen)}">✓</button>` : '') +
    (cat === 'done' || cat === 'idle' ? `<button class="rm" data-hide="${key}" type="button" title="${esc(m.remove)}">×</button>` : '')
  const preview = cat === 'waiting' && row.preview?.length
    ? `<span class="pv">${row.preview.map((l) => `<span>${esc(cut(l, 80))}</span>`).join('')}</span>`
    : ''
  return (
    `<div class="chip st-${look}" data-open="${key}" role="button" tabindex="0" title="${tip}">` +
    `<span class="art">${picture}</span>` +
    `<span class="body"><span class="line"><span class="name">${esc(cut(title, 40))}</span>` +
    `<span class="st">${esc(label)}</span></span>` +
    `<span class="sub">${esc(workspace)} · ${row.chat ? `${esc(m.chat)} · ` : ''}${ago(row.since, now, lang)}</span>` +
    preview +
    `</span>` +
    actions +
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
