// 목록 묶기: '내 차례'(승인·멈춤)를 늘 펼쳐 두고, 나머지 세션은 워크스페이스별 묶음으로 접어 둔다.
// 순수 함수 (DOM 을 쓰지 않아 Node 테스트가 된다). 화면에 넣는 일과 저장은 panel.ts 가 한다.
import { DAM, type Art } from './characters'
import { chipHtml, esc, listItems, splitProject } from './chips'
import { t, type Lang } from './i18n'
import { categoryOf, countByCategory, isBackground, matches, placeOf, type Category, type Counts, type Kind, type Row } from './sessions'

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

/** 읽어서 쓴다(use). 못 읽으면 알리고(failed) ms 뒤에 저절로 다시 읽는다, 읽힐 때까지. 패널에 새로 고침 버튼이 없어서 쓴다 (0.24 까지는 못 읽으면 버튼을 눌러야 했다).
 *  기다리는 다시 읽기는 늘 하나다: 그 사이 다른 까닭으로 또 읽으면 기다리던 것은 버린다. 받은 것을 쓰다가 난 오류도 못 읽은 것으로 친다.
 *  applied: 목록이 제대로 그려졌다고 알린다 (이 읽기가 성공했을 때는 스스로 부르고, 다른 길로 온 목록을 그린 쪽도 부른다).
 *  그러면 기다리던 다시 읽기를 버리고, 그 전에 시작한 읽기가 뒤늦게 실패해도 알리지 않는다: 방금 그린 목록 위에 오류가 다시 뜨지 않는다.
 *  clock 은 시험에서 가짜 시계를 넣는 자리다 */
export function retryRead<T>(
  read: () => Promise<T>,
  use: (v: T) => void,
  failed: (e: unknown) => void,
  ms: number,
  clock: { set(run: () => void, ms: number): unknown; clear(id: unknown): void } = {
    set: (run, wait) => setTimeout(run, wait),
    clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>)
  }
): { read: () => Promise<void>; applied: () => void } {
  let waiting: unknown
  /** 시작한 읽기의 수 (= 가장 최근 읽기의 번호) */
  let started = 0
  /** 이 번호까지의 읽기는 실패해도 알리지 않는다: 그 읽기들이 시작된 뒤에 목록이 제대로 그려졌다 */
  let settled = 0
  const applied = (): void => {
    settled = started
    clock.clear(waiting)
  }
  const run = async (): Promise<void> => {
    const mine = ++started
    clock.clear(waiting)
    try {
      use(await read())
      applied()
    } catch (e) {
      if (mine <= settled) return
      failed(e)
      clock.clear(waiting) // 겹친 읽기가 먼저 맞춰 둔 것
      waiting = clock.set(() => void run(), ms)
    }
  }
  return { read: run, applied }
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

/** 담이 그림에서 얼굴만 보이게 한다: 그림은 그대로 두고 보이는 곳(viewBox)만 머리로 좁힌다 (오른쪽 위 상태 표시는 빠진다) */
export const damFace = (svg: string): string => svg.replace('viewBox="0 0 128 128"', 'viewBox="16 42 66 66"')

/** 폴더에 넣는 그림 하나. 담이(SVG)는 얼굴에 맞춰 자른다. 직접 넣은 그림(<img>)은 얼굴이 어디 있는지 모르므로 자르지 않고 통째로 넣는다 (.own) */
export const folderPicture = (picture: string): string =>
  picture.startsWith('<img') ? `<span class="fa own">${picture}</span>` : `<span class="fa">${damFace(picture)}</span>`

/** 폴더 뒷판(왼쪽 위에 귀가 달린 모양)과 앞판. 색은 패널 CSS 의 --fd 변수들 */
const FOLDER_BACK =
  '<svg class="bk" viewBox="0 0 36 25"><path d="M1.5 5a3.5 3.5 0 0 1 3.5-3.5h8l3.5 3.5h14.5a3.5 3.5 0 0 1 3.5 3.5v12a3.5 3.5 0 0 1-3.5 3.5h-26a3.5 3.5 0 0 1-3.5-3.5z" fill="var(--fd-back)" stroke="var(--fd-line)" stroke-width="1.3"/></svg>'
const FOLDER_FRONT =
  '<svg class="fr" viewBox="0 0 36 13"><rect x="1.5" y="1" width="33" height="11" rx="3.5" fill="var(--fd)" stroke="var(--fd-line)" stroke-width="1.3"/></svg>'

/** 폴더 그림: 틀(뒷판·앞판)은 고정이고 그 사이의 그림(folderPicture)만 바뀐다. 묶음 머리 줄과 설정 화면의 미리보기가 쓴다.
 *  이름과 상태는 글자로 따로 알리므로 화면 낭독기에는 읽히지 않는다 */
export const folderHtml = (inner: string): string => `<span class="fo" aria-hidden="true">${FOLDER_BACK}${inner}${FOLDER_FRONT}</span>`

/** 내 그림이 없을 때 폴더에 넣는 그림: 상태마다 담이 얼굴 */
export const DAM_FOLDER: Art = {
  name: 'folder', waiting: folderPicture(DAM.waiting), stopped: folderPicture(DAM.stopped), done: folderPicture(DAM.done), working: folderPicture(DAM.working), idle: folderPicture(DAM.idle)
}

/** 묶음의 표정: 그 묶음에서 사용자 순서로 가장 앞선 상태.
 *  백그라운드 셸만 도는 세션은 칩과 같은 규칙이다: 분류는 작업 그대로이고, 그 상태의 세션이 모두 그렇다면 쉬는 표정 */
export function faceKind(rows: readonly Row[], order: readonly Kind[]): Kind {
  const lead = order.find((k) => rows.some((r) => categoryOf(r) === k))
  if (!lead) return 'idle'
  return rows.filter((r) => categoryOf(r) === lead).every(isBackground) ? 'idle' : lead
}

/** 머리 줄의 상태 개수 모양, 넉넉한 쪽부터: 글자 알약("작업 중 2") → 색 점과 숫자 → 색 점과 숫자를 이름 아래 줄에 →
 *  프로젝트를 화면에서 빼고 다시 글자 알약(bare-pills) → 색 점과 숫자(bare-dots) →
 *  이름만(bare: 프로젝트를 빼고 개수도 아래 줄로 내린다. 그래도 길면 이름을 줄바꿈한다. 이 모양에서는 이름이 잘리지 않는다).
 *  0.24.0 은 프로젝트를 빼면 곧바로 bare 였다: 프로젝트가 빠져 이름 옆에 자리가 남아도 개수가 아래 줄에 남았다 */
export const COUNT_SHAPES = ['pills', 'dots', 'under', 'bare-pills', 'bare-dots', 'bare'] as const
export type CountShape = (typeof COUNT_SHAPES)[number]

/** 모양마다 머리 줄에 붙이는 클래스 (패널 CSS 의 .gh.dots·.gh.under·.gh.bare): dots 색 점과 숫자, under 개수를 이름 아래 줄에, bare 프로젝트를 화면에서 뺌 */
export const SHAPE_CLASSES: Record<CountShape, readonly ('dots' | 'under' | 'bare')[]> = {
  pills: [],
  dots: ['dots'],
  under: ['dots', 'under'],
  'bare-pills': ['bare'],
  'bare-dots': ['bare', 'dots'],
  bare: ['bare', 'dots', 'under']
}

/** 이름이 먼저다: 줄마다 워크스페이스 이름이 한 줄에 다 보이는 가장 넉넉한 모양을 고른다. 어느 모양에서도 한 줄에 안 들어가면 마지막 모양으로 둔다
 *  (이름을 줄바꿈하므로 그때도 끝까지 보인다).
 *  단계마다 남은 줄을 한꺼번에 바꾸고(use) 한꺼번에 잰다(fits): 줄이 많아도 화면 배치는 단계 수만큼만 다시 잡는다.
 *  프로젝트 앞쪽이 … 로 줄어드는 것은 0.23 처럼 그대로 둔다 (끝 글자와 워크스페이스 이름이 남는다) */
export function fitCounts<T>(heads: readonly T[], use: (head: T, shape: CountShape) => void, fits: (head: T) => boolean): void {
  let left = heads
  for (const shape of COUNT_SHAPES) {
    for (const h of left) use(h, shape)
    left = left.filter((h) => !fits(h))
    if (!left.length) return
  }
}

/** 이름이 다 보이는가: 글자 너비가 칸 너비를 넘지 않고, 글자의 오른쪽 끝이 이름 줄(.gn)의 오른쪽 끝을 넘지 않는다. 소수점까지 잰 값으로 본다:
 *  칸이 0.02px 만 좁아도 … 이 붙으며 글자가 빠지는데, 정수로 재면(scrollWidth) 그것을 놓친다.
 *  줄 끝도 보는 까닭: 짧은 이름은 칸의 최소 너비(2em)보다 좁아서 칸 너비만으로는 늘 통과한다. 그런데 알약이 자리를 다 차지하면
 *  이름 줄이 0 까지 줄고 칸이 그 밖으로 밀려나 알약과 겹친다 (알약도 오른쪽으로 넘친다). 글자가 줄 안에 있으면 알약도 줄 안에 든 것이다 */
export const nameFits = (textWidth: number, boxWidth: number, textRight = 0, lineRight = Infinity): boolean =>
  textWidth <= boxWidth + 0.005 && textRight <= lineRight + 0.005

/** 묶음 머리 줄: 폴더 그림(접기 표시를 겸한다) · 프로젝트 › 워크스페이스 · 상태별 알약(상태 글자와 개수, 사용자 순서).
 *  좁으면 프로젝트 앞쪽부터 줄인다 (칩 둘째 줄과 같게). 알약의 색 점(<i>)은 좁아서 점으로 줄였을 때만 보인다 (패널 CSS 의 .gh.dots, fitCounts) */
function headHtml(g: Group, lang: Lang, order: readonly Kind[], folder: Art): string {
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
  // 화면 낭독기에는 이름 뒤에 ", 완료 2, 작업 중 1" 로 이어 읽힌다 (쉼표는 화면에 안 보임)
  const counts = order.filter((k) => c[k]).map((k) =>
    `<span class="t-${k}" title="${esc(`${m.state[k]} ${c[k]}`)}"><i></i><span class="sr">, </span><span class="gl">${esc(m.state[k])} </span>${c[k]}</span>`
  ).join('')
  return (
    `<button class="gh${g.here ? ' here' : ''}" type="button" data-fold="${esc(g.key)}" aria-expanded="${g.open}" title="${esc(placeOf(named, m.currentWorkspace))}">` +
    folderHtml(folder[faceKind(g.rows, order)]) +
    `<span class="gx"><span class="gn">${pj}<b class="gw">${esc(workspace)}</b>${g.here ? `<span class="sr"> (${esc(m.viewing)})</span>` : ''}</span>` +
    `<span class="gc">${counts}</span></span></button>`
  )
}

/** 목록의 맨 바깥 요소 하나. key 는 목록 안에서 하나뿐이라, 패널이 바뀐 줄만 갈아 끼울 때 쓴다 */
export type Entry = { key: string; html: string }

export type Drawn<E> = Map<string, { html: string; el: E }>
/** 목록을 items 에 맞춘다: key 와 HTML 이 그대로인 줄은 요소를 남기고, 바뀐 줄만 새로 만든다. 다음에 넘길 상태를 돌려준다.
 *  제자리인 줄은 건드리지 않는다 (DOM 에서 빼거나 옮기면 애니메이션이 처음부터 다시 돈다). dom 은 패널이 넘기는 실제 목록.
 *  dom.patch: 바뀐 줄을 새로 만들지 않고 그 요소를 고쳐 쓸 수 있으면 고치고 true (묶음 머리 줄: 접고 펼 때 폴더가 움직이고 포커스가 남는다) */
export function patchList<E>(
  drawn: Drawn<E>, items: readonly Entry[],
  dom: { make(html: string): E; children(): E[]; remove(el: E): void; insertBefore(el: E, at: E | null): void; patch?(el: E, html: string): boolean }
): Drawn<E> {
  const next: Drawn<E> = new Map()
  for (const { key, html } of items) {
    const old = drawn.get(key)
    next.set(key, old?.html === html ? old : old && dom.patch?.(old.el, html) ? { html, el: old.el } : { html, el: dom.make(html) })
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

/** 목록에 그릴 줄들. 묶는 것은 '전체' 탭의 묶기 모양뿐이고, 그 밖에는 listItems 그대로.
 *  folder: 묶음 머리 줄의 폴더에 넣을 그림 (상태마다. 패널이 folderArtOf 로 고른다) */
export function listEntries(
  sorted: readonly Row[], counts: Counts, filter: Category, now: number, art: Art, lang: Lang,
  layout: ListLayout, folds: Folds, order: readonly Kind[], folder: Art = DAM_FOLDER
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
      out.push({ key: `head:${g.key}`, html: headHtml(g, lang, order, folder) })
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
