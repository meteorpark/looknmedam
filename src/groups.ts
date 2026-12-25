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
/** id 로 나눈 묶음의 key 앞머리 (groupKey) */
const WITH_ID = 'w:'
/** 저장하는 기억의 한도. 넘으면 지금 목록에 없는 묶음의 오래된 기억부터 버린다 (capFolds) */
export const MAX_FOLDS = 200

/** 저장된 값(또는 저장하려는 값) 검사. id 로 나눈 묶음만 남긴다: id 없는 묶음의 key 에는 프로젝트·워크스페이스 이름이 들어 있어 저장하지 않는다 */
export function parseFolds(v: unknown): Folds {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  return Object.fromEntries(Object.entries(v).filter(([k, open]) => k.startsWith(WITH_ID) && typeof open === 'boolean'))
}

/** 바뀐 접힘을 더한다. 방금 더한 것이 맨 뒤이고, 바뀐 것이 없으면 받은 객체 그대로 */
export function mergeFolds(folds: Folds, changes: Folds): Folds {
  if (!Object.keys(changes).length) return folds
  return Object.fromEntries([...Object.entries(folds).filter(([k]) => !Object.hasOwn(changes, k)), ...Object.entries(changes)])
}

/** 묶음들을 접거나 펼친 것으로 적는다 */
export const withFolds = (folds: Folds, keys: readonly string[], open: boolean): Folds => mergeFolds(folds, Object.fromEntries(keys.map((k) => [k, open])))

/** 저장하기 전에 한도에 맞춘다. 지금 있는 묶음(keep)은 한도를 넘어도 버리지 않는다 (화면의 접힘이 저절로 바뀌지 않게) */
export function capFolds(folds: Folds, keep: ReadonlySet<string>): Folds {
  let extra = Object.keys(folds).length - MAX_FOLDS
  return Object.fromEntries(Object.entries(folds).filter(([k]) => extra <= 0 || keep.has(k) || extra-- <= 0))
}

/** 그 묶음들의 기억을 지운다. 지울 것이 없으면 받은 객체 그대로 */
export function withoutFolds(folds: Folds, keys: readonly string[]): Folds {
  const left = Object.entries(folds).filter(([k]) => !keys.includes(k))
  return left.length === Object.keys(folds).length ? folds : Object.fromEntries(left)
}

/** 저장소 읽기가 겹치면 마지막에 시작한 것만 쓴다 (늦게 온 옛 값이 화면을 덮지 않게). 못 읽으면 지금 값을 둔다.
 *  run 이 준 약속은 자기 읽기가 아니라 유효한(마지막) 읽기가 끝날 때 끝난다.
 *  drop: 사람이 값을 바꿨다. 지금 읽는 중인 값은 더 옛것이라 버리고, 기다리던 쪽도 놓아준다 */
export function latestRead(read: () => Promise<unknown>, use: (v: unknown) => void): { run(): Promise<void>; drop(): void } {
  let last = 0
  let waiting: (() => void)[] = []
  const finish = () => {
    for (const done of waiting) done()
    waiting = []
  }
  const start = async (mine: number) => {
    const got = await read().then((v) => ({ v }), () => null)
    if (mine !== last) return
    finish()
    if (got) use(got.v)
  }
  return {
    run: () => new Promise((done) => {
      waiting.push(done)
      void start(++last)
    }),
    drop() {
      last++
      finish()
    }
  }
}

/** 약속이 끝나거나(실패 포함) ms 가 지날 때까지 기다린다 */
export const settledWithin = (p: Promise<unknown>, ms: number): Promise<void> =>
  new Promise((done) => {
    const timer = setTimeout(done, ms)
    p.catch(() => {}).then(() => { clearTimeout(timer); done() })
  })

/** 패널의 접힘 기억. 화면(use)은 먼저 바꾸고 저장(save)은 뒤에 한다.
 *  아직 저장되지 않은 변경은 붙들어 두어, 다시 읽어도 화면에 남기고 다음 저장 때 함께 보낸다. id 없는 묶음의 것은 보내지 않고 계속 붙든다 */
export function foldMemory(io: { read(): Promise<unknown>; save(changes: Folds): Promise<unknown>; use(folds: Folds): void }) {
  let unsaved: Folds = {}
  /** 묶음마다 마지막으로 바꾼 차례 */
  const changedAt = new Map<string, number>()
  let turn = 0
  const reads = latestRead(io.read, (v) => io.use(mergeFolds(parseFolds(v), unsaved)))
  return {
    load: reads.run,
    async fold(now: Folds, keys: readonly string[], open: boolean): Promise<void> {
      const mine = ++turn
      for (const k of keys) changedAt.set(k, mine)
      unsaved = withFolds(unsaved, keys, open)
      reads.drop()
      io.use(withFolds(now, keys, open))
      const changes = parseFolds(unsaved)
      if (!Object.keys(changes).length) return
      try {
        await io.save(changes)
      } catch (e) {
        console.warn('looknmedam: could not save folded workspaces', e)
        return
      }
      // 보낸 묶음은 놓는다. 보낸 뒤에 또 바꾼 묶음만 그 저장이 끝날 때까지 붙든다
      unsaved = withoutFolds(unsaved, Object.keys(changes).filter((k) => (changedAt.get(k) ?? 0) <= mine))
      await reads.run()
    }
  }
}

/** 묶음을 가르는 값. 이름이 같은 다른 워크스페이스를 합치지 않게 id 로 나눈다.
 *  id 를 모르는 세션(옛 Orca 등)은 프로젝트·워크스페이스 이름으로 묶는다 */
export function groupKey(row: Row): string {
  return row.workspaceId ? WITH_ID + row.workspaceId : `n:${JSON.stringify([row.project?.trim() ?? '', row.workspaceName])}`
}

/** 지운 워크스페이스(workspace.removed)의 묶음. 이벤트의 두 id 는 다를 수 있고, 행에는 어느 쪽이든 들어 있을 수 있다 */
export function removedKeys(e: { workspaceId: string; workspaceListId?: string }): string[] {
  return [e.workspaceId, e.workspaceListId].filter((id) => !!id).map((id) => WITH_ID + id)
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

export type Drawn<E> = Map<string, { html: string; el: E }>
/** 목록을 items 에 맞춘다: key 와 HTML 이 그대로인 줄은 요소를 남기고, 바뀐 줄만 새로 만든다. 다음에 넘길 상태를 돌려준다.
 *  제자리인 줄은 건드리지 않는다 (DOM 에서 빼거나 옮기면 애니메이션이 처음부터 다시 돈다). dom 은 패널이 넘기는 실제 목록 */
export function patchList<E>(
  drawn: Drawn<E>, items: readonly Entry[],
  dom: { make(html: string): E; children(): E[]; remove(el: E): void; insertBefore(el: E, at: E | null): void }
): Drawn<E> {
  const next: Drawn<E> = new Map()
  for (const { key, html } of items) {
    const old = drawn.get(key)
    next.set(key, old?.html === html ? old : { html, el: dom.make(html) })
  }
  const want = [...next.values()].map((x) => x.el)
  const keep = new Set(want)
  // 빠진 줄을 먼저 치우고, 제자리가 아닌 줄만 넣는다
  for (const el of dom.children()) if (!keep.has(el)) dom.remove(el)
  const left = dom.children()
  for (const el of want) {
    if (left[0] === el) {
      left.shift()
      continue
    }
    dom.insertBefore(el, left[0] ?? null)
    const at = left.indexOf(el)
    if (at >= 0) left.splice(at, 1)
  }
  return next
}

/** 다시 그린 뒤 포커스를 줄 곳 [data-이름, 값], 앞에서부터 있는 것. 칩이나 칩의 ✓·× 에 포커스가 있었을 때만 (아니면 null).
 *  버튼이 사라졌으면 그 칩, 칩도 사라졌으면 그 묶음의 머리 줄, 묶음도 사라졌으면 가까운 머리 줄(아래쪽 먼저), 없으면 켜진 탭.
 *  heads: 다시 그리기 전에 보이던 머리 줄의 묶음 key 들 */
export function focusTargets(
  data: { open?: string; dismiss?: string; hide?: string } & Record<string, string | undefined>,
  rows: readonly Row[], heads: readonly string[], filter: Category
): [name: string, value: string][] | null {
  const name = (['dismiss', 'hide', 'open'] as const).find((n) => data[n] !== undefined)
  if (!name) return null
  const key = data[name] as string
  const row = rows.find((r) => r.key === key)
  const own = row && groupKey(row)
  const at = own ? heads.indexOf(own) : -1
  const near = heads.map((h, i) => ({ h, far: Math.abs(i - at) - (i > at ? 0.5 : 0) })).filter((x) => x.h !== own).sort((a, b) => a.far - b.far)
  const out: [string, string][] = [[name, key]]
  if (name !== 'open') out.push(['open', key])
  if (own) out.push(['fold', own])
  return [...out, ...near.map((x): [string, string] => ['fold', x.h]), ['filter', filter]]
}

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
