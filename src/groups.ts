// 목록 묶기: '내 차례'(승인·멈춤)를 늘 펼쳐 두고, 나머지 세션은 워크스페이스별 묶음으로 접어 둔다.
// 순수 함수 (DOM 을 쓰지 않아 Node 테스트가 된다). 화면에 넣는 일과 저장은 panel.ts 가 한다.
import type { Art } from './characters'
import { chipHtml, esc, listItems, splitProject } from './chips'
import { t, type Lang } from './i18n'
import { categoryOf, countByCategory, matches, placeOf, type Category, type Counts, type Kind, type Row } from './sessions'

/** 목록 모양: 워크스페이스로 묶기(기본) / 한 목록(묶지 않음) */
export const LIST_LAYOUTS = ['groups', 'flat'] as const
export type ListLayout = (typeof LIST_LAYOUTS)[number]
export const LAYOUT_KEY = 'layout'

/** 저장소 값 검사. 모르는 값은 묶기 */
export function parseLayout(v: unknown): ListLayout {
  return LIST_LAYOUTS.find((x) => x === v) ?? 'groups'
}

/** 사람이 직접 접거나(false) 펼친(true) 묶음. 여기 없는 묶음은 기본(보고 있는 곳만 펼침)을 따른다 */
export type Folds = Record<string, boolean>
export const FOLDS_KEY = 'folds'
/** 기억하는 묶음 수 한도. 저장 요청 하나(64KiB)에 들어가게 */
export const MAX_FOLDS = 200

export function parseFolds(v: unknown): Folds {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  return Object.fromEntries(Object.entries(v).filter(([, open]) => typeof open === 'boolean').slice(-MAX_FOLDS))
}

/** 묶음들을 접거나 펼친 것으로 적는다. 방금 적은 것이 맨 뒤이고, 한도를 넘으면 앞(오래된 것)부터 버린다 */
export function withFolds(folds: Folds, keys: readonly string[], open: boolean): Folds {
  const rest = Object.entries(folds).filter(([k]) => !keys.includes(k))
  return Object.fromEntries([...rest, ...keys.map((k) => [k, open] as const)].slice(-MAX_FOLDS))
}

/** 그 묶음들의 기억을 지운다. 지울 것이 없으면 받은 객체 그대로 */
export function withoutFolds(folds: Folds, keys: readonly string[]): Folds {
  const left = Object.entries(folds).filter(([k]) => !keys.includes(k))
  return left.length === Object.keys(folds).length ? folds : Object.fromEntries(left)
}

const WITH_ID = 'w:'
/** 묶음을 가르는 값. 이름이 같은 다른 워크스페이스를 합치지 않게 id 로 나눈다.
 *  id 를 모르는 세션(옛 Orca 등)은 프로젝트·워크스페이스 이름으로 묶는다 */
export function groupKey(row: Row): string {
  return row.workspaceId ? WITH_ID + row.workspaceId : `n:${JSON.stringify([row.project?.trim() ?? '', row.workspaceName])}`
}

/** 기억한 묶음 가운데 워크스페이스가 사라진 것. 세션이 잠시 없을 뿐인 워크스페이스는 남긴다.
 *  rows 의 묶음은 목록(workspace.list)에 없어도 살아 있는 것으로 본다 (이벤트가 준 id 는 목록의 id 와 다를 수 있다) */
export function goneGroups(keys: readonly string[], workspaceIds: Pick<ReadonlySet<string>, 'has'>, rows: readonly Row[]): string[] {
  const shown = new Set(rows.map(groupKey))
  return keys.filter((k) => !shown.has(k) && !(k.startsWith(WITH_ID) && workspaceIds.has(k.slice(WITH_ID.length))))
}

export type Group = { key: string; rows: Row[]; here: boolean; open: boolean }

/** 정렬된 목록을 내 차례(승인·멈춤)와 워크스페이스 묶음으로 나눈다. 세션 하나는 한 곳에만 들어간다.
 *  묶음 순서는 남은 첫 세션이 앞선 순서, 안의 순서는 받은 그대로 */
export function groupRows(sorted: readonly Row[], folds: Folds): { turn: Row[]; groups: Group[] } {
  const turn: Row[] = []
  const byKey = new Map<string, Row[]>()
  // 보고 있는지는 내 차례로 빠진 세션까지 보고 정한다
  const here = new Set(sorted.filter((r) => r.here).map(groupKey))
  for (const r of sorted) {
    const cat = categoryOf(r)
    if (cat === 'waiting' || cat === 'stopped') {
      turn.push(r)
      continue
    }
    const key = groupKey(r)
    const list = byKey.get(key)
    if (list) list.push(r)
    else byKey.set(key, [r])
  }
  const groups = [...byKey].map(([key, rows]) => ({ key, rows, here: here.has(key), open: Object.hasOwn(folds, key) ? folds[key] : here.has(key) }))
  return { turn, groups }
}

export const anyOpen = (groups: readonly Group[]): boolean => groups.some((g) => g.open)

/** 묶음 머리 줄: 접기 표시 · 프로젝트 › 워크스페이스 · 상태별 색 점과 개수. 좁으면 프로젝트 앞쪽부터 줄인다 (칩 둘째 줄과 같게) */
function headHtml(g: Group, lang: Lang, order: readonly Kind[]): string {
  const m = t(lang)
  // 이름을 아직 모르는 줄이 섞여 있을 수 있다 → 아는 줄의 이름
  const named = g.rows.find((r) => r.workspaceName) ?? g.rows[0]
  const workspace = named.workspaceName || m.currentWorkspace
  const project = named.project?.trim() ?? ''
  const [head, tail] = splitProject(project)
  const pj = project && project !== workspace
    ? `<span class="gp">${esc(head)}</span>${tail ? `<span class="gt">${esc(tail)}</span>` : ''}<span class="gs">›</span>`
    : ''
  const c = countByCategory(g.rows)
  const counts = order.filter((k) => c[k]).map((k) =>
    `<span class="t-${k}" title="${esc(`${m.tab[k]} ${c[k]}`)}"><i></i><span class="sr">, ${esc(m.tab[k])} </span>${c[k]}</span>`
  ).join('')
  return (
    `<button class="gh${g.here ? ' here' : ''}" type="button" data-fold="${esc(g.key)}" aria-expanded="${g.open}" title="${esc(placeOf(named, m.currentWorkspace))}">` +
    `<span class="gc-caret" aria-hidden="true">▾</span>` +
    `<span class="gn">${pj}<b class="gw">${esc(workspace)}</b>${g.here ? `<span class="sr"> (${esc(m.viewing)})</span>` : ''}</span>` +
    `<span class="gc">${counts}</span></button>`
  )
}

/** 목록의 맨 바깥 요소 하나. key 는 목록 안에서 하나뿐이라, 패널이 바뀐 줄만 갈아 끼울 때 쓴다 */
export type Entry = { key: string; html: string }

/** 목록에 그릴 줄들. 묶는 것은 '전체' 탭의 묶기 모양뿐이고, 그 밖에는 listItems 그대로 */
export function listEntries(
  sorted: readonly Row[], counts: Counts, filter: Category, now: number, art: Art, lang: Lang,
  layout: ListLayout, folds: Folds, order: readonly Kind[]
): Entry[] {
  if (layout === 'flat' || filter !== 'all' || !sorted.length) {
    const shown = sorted.filter((r) => matches(r, filter))
    return listItems(sorted, counts, filter, now, art, lang).map((html, i) => ({ key: shown[i] ? `chip:${shown[i].key}` : 'empty', html }))
  }
  const m = t(lang)
  const { turn, groups } = groupRows(sorted, folds)
  const out: Entry[] = []
  if (turn.length) {
    out.push({ key: 'turn', html: `<div class="sec"><span role="heading" aria-level="2">${esc(m.myTurn)} <b>${turn.length}</b></span></div>` })
    for (const r of turn) out.push({ key: `chip:${r.key}`, html: chipHtml(r, now, art, lang) })
  }
  if (groups.length) {
    out.push({
      key: 'groups',
      html: `<div class="sec"><span role="heading" aria-level="2">${esc(m.groupsTitle)} <b>${groups.length}</b></span>` +
        `<button id="foldAll" type="button">${esc(anyOpen(groups) ? m.foldAll : m.unfoldAll)}</button></div>`
    })
    for (const g of groups) {
      out.push({ key: `head:${g.key}`, html: headHtml(g, lang, order) })
      if (g.open) for (const r of g.rows) out.push({ key: `kid:${r.key}`, html: `<div class="kid">${chipHtml(r, now, art, lang, false)}</div>` })
    }
  }
  return out
}

/** 설정 화면의 '목록 모양' 부분 */
export function layoutSectionHtml(layout: ListLayout, lang: Lang): string {
  const m = t(lang)
  const buttons = LIST_LAYOUTS.map((x) => `<button type="button" data-layout="${x}" aria-pressed="${x === layout}">${esc(m.layout[x])}</button>`).join('')
  return (
    `<section aria-labelledby="layoutT"><h4 id="layoutT">${esc(m.layoutTitle)}</h4><p>${esc(m.layoutHint)}</p>` +
    `<div class="sizes">${buttons}</div></section>`
  )
}
