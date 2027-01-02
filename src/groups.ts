// 목록 묶기: '내 차례'(승인·멈춤)를 늘 펼쳐 두고, 나머지 세션은 프로젝트별 폴더로 접어 둔다 (프로젝트가 없으면 워크스페이스별).
// 순수 함수 (DOM 을 쓰지 않아 Node 테스트가 된다). 화면에 넣는 일은 panel/list.ts, 저장은 panel/look.ts 가 한다.
import { DAM, type Art } from './characters'
import { chipHtml, choiceHtml, esc, ICON_CHECKS, listItems, markHtml } from './chips'
import type { FolderPlaces } from './folders'
import { t, type Lang } from './i18n'
import { pinnedKeys, type PinView } from './pins'
import { categoryOf, countByCategory, isBackground, matches, type Category, type Counts, type Kind, type Row } from './sessions'

/** 목록 모양: 폴더로 묶기(기본) / 한 목록(묶지 않음) */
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
/** id 로 나눈 묶음의 key 앞머리 (groupKey): 프로젝트 id, 프로젝트가 없는 세션의 워크스페이스 id.
 *  0.24 까지는 모두 워크스페이스로 나눴다. 그때 저장한 프로젝트 워크스페이스의 값은 맞는 묶음이 없어 쓰이지 않고 남았다가, 지운 워크스페이스 정리나 한도로 빠진다 */
const PROJECT = 'p:'
const WORKSPACE = 'w:'
/** 저장하는 기억의 한도. 넘으면 지금 목록에 없는 묶음의 오래된 기억부터 버린다 (capFolds) */
export const MAX_FOLDS = 200

/** 저장된 값(또는 저장하려는 값) 검사. id 로 나눈 묶음만 남긴다: id 없는 묶음의 key 에는 프로젝트·워크스페이스 이름이 들어 있어 저장하지 않는다 */
export function parseFolds(v: unknown): Folds {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  return Object.fromEntries(Object.entries(v).filter(([k, open]) => (k.startsWith(PROJECT) || k.startsWith(WORKSPACE)) && typeof open === 'boolean'))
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
 *  기다리는 다시 읽기는 늘 하나다. 이미 맞춰 둔 것이 있으면 또 실패해도 미루지 않고 그대로 둔다 (실패가 이어져도 ms 안에 읽는다. ms 에 하나를 넘지도 않는다).
 *  맞춰 둔 것은 울려서 읽기 시작할 때, 다른 까닭으로 읽기 시작할 때, 목록이 제대로 그려졌을 때에만 비운다.
 *  use 가 false 를 돌려주면 그리지 않고 건너뛴 것이다 (이미 더 새 목록을 받았다): 제대로 온 것으로 치지 않는다 → 맞춰 둔 다시 읽기를 버리지 않는다.
 *  applied: 목록이 제대로 그려졌다고 알린다 (받은 것을 다 쓴 뒤에 스스로 부른다).
 *  그러면 기다리던 다시 읽기를 버리고, 그 전에 시작한 읽기가 뒤늦게 '읽다가' 실패해도 알리지 않는다: 방금 그린 목록 위에 옛 오류가 다시 뜨지 않는다.
 *  draw: 받은 것을 쓴다. 다른 길(워커의 알림)로 온 것도 이것으로 쓴다. 쓰다가 난 예외는 읽기 실패와 다르다:
 *  화면이 옛 목록에 멈춘 것이므로, 그 읽기가 시작된 뒤에 다른 목록이 그려졌어도 늘 알리고 다시 읽는다.
 *  guard: 받아 둔 것을 나중에 그리는 일(paint)을 같은 길로 감싼다. false 를 돌려주면 그리지 않은 것, 예외가 나면 알리고 다시 읽는다.
 *  clock 은 시험에서 가짜 시계를 넣는 자리다 */
export function retryRead<T>(
  read: () => Promise<T>,
  use: (v: T) => unknown,
  failed: (e: unknown) => void,
  ms: number,
  clock: { set(run: () => void, ms: number): unknown; clear(id: unknown): void } = {
    set: (run, wait) => setTimeout(run, wait),
    clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>)
  }
): { read: () => Promise<void>; applied: () => void; draw: (v: T) => void; guard: (paint: () => unknown) => void } {
  /** 맞춰 둔 다시 읽기. 없으면 null */
  let waiting: { id: unknown } | null = null
  /** 시작한 읽기의 수 (= 가장 최근 읽기의 번호) */
  let started = 0
  /** 이 번호까지의 읽기는 읽다가 실패해도 알리지 않는다: 그 읽기들이 시작된 뒤에 목록이 제대로 그려졌다 */
  let settled = 0
  const cancel = (): void => {
    if (!waiting) return
    clock.clear(waiting.id)
    waiting = null
  }
  const applied = (): void => {
    settled = started
    cancel()
  }
  /** 알리고, ms 뒤 다시 읽기를 하나 맞춘다. 이미 맞춰 둔 것이 있으면 그대로 둔다 (미루지 않는다) */
  const retry = (e: unknown): void => {
    failed(e)
    waiting ??= {
      id: clock.set(() => {
        waiting = null
        void run()
      }, ms)
    }
  }
  const guard = (paint: () => unknown): void => {
    try {
      if (paint() !== false) applied()
    } catch (e) {
      retry(e)
    }
  }
  const draw = (v: T): void => guard(() => use(v))
  const run = async (): Promise<void> => {
    const mine = ++started
    cancel() // 지금 읽는다: 맞춰 둔 것은 필요 없다 (이 읽기가 실패하면 그때 다시 맞춘다)
    let v: T
    try {
      v = await read()
    } catch (e) {
      if (mine > settled) retry(e)
      return
    }
    draw(v)
  }
  return { read: run, applied, draw, guard }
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
        console.warn('looknmedam: could not save folder folds', e)
        return
      }
      // 보낸 묶음은 놓는다. 보낸 뒤에 또 바꾼 묶음만 그 저장이 끝날 때까지 붙든다
      unsaved = withoutFolds(unsaved, Object.keys(changes).filter((k) => (changedAt.get(k) ?? 0) <= mine))
      await reads.run()
    }
  }
}

/** 묶음을 가르는 값: 프로젝트 id → 워크스페이스 id → 이름. 프로젝트가 같으면 워크스페이스가 달라도 한 묶음이다.
 *  이름이 같은 다른 프로젝트를 합치지 않게 이름은 id 를 하나도 모를 때만 쓴다: 프로젝트 이름만 알고 id 는 모르면(옛 Orca) 워크스페이스마다 나눈다.
 *  Orca 의 프로젝트 id 는 등록한 저장소마다 하나라, 같은 저장소를 두 번 등록했으면(다른 호스트 등) 묶음도 둘이다 */
export function groupKey(row: Row): string {
  if (row.projectId) return PROJECT + row.projectId
  return row.workspaceId ? WORKSPACE + row.workspaceId : `n:${JSON.stringify([row.project?.trim() ?? '', row.workspaceName])}`
}

/** 묶음 key 가 가리키는 Orca 의 것: 프로젝트(p:)나 워크스페이스(w:)와 그 id. 이름으로 나눈 묶음(id 를 모른다)은 null */
export function groupTarget(key: string): { kind: 'project' | 'workspace'; id: string } | null {
  if (key.startsWith(PROJECT)) return { kind: 'project', id: key.slice(PROJECT.length) }
  if (key.startsWith(WORKSPACE)) return { kind: 'workspace', id: key.slice(WORKSPACE.length) }
  return null
}

/** 묶음(폴더)의 이름 하나: 프로젝트 이름, 프로젝트가 없으면 워크스페이스 이름. 이름을 아직 모르는 줄이 섞여 있을 수 있어 아는 줄의 것을 쓴다 */
export function groupName(rows: readonly Row[], fallback: string): string {
  const first = (name: (r: Row) => string | undefined) => rows.map((r) => name(r)?.trim()).find(Boolean)
  return first((r) => r.project) ?? first((r) => r.workspaceName) ?? fallback
}

/** 지운 워크스페이스(workspace.removed)의 묶음 (프로젝트 묶음은 다른 워크스페이스가 남아 있을 수 있어 지우지 않는다). 이벤트의 두 id 는 다를 수 있고, 행에는 어느 쪽이든 들어 있을 수 있다 */
export function removedKeys(e: { workspaceId: string; workspaceListId?: string }): string[] {
  return [e.workspaceId, e.workspaceListId].filter((id) => !!id).map((id) => WORKSPACE + id)
}

/** 내 차례(승인·멈춤)인가 */
const isTurn = (r: Row): boolean => ['waiting', 'stopped'].includes(categoryOf(r))

export type Group = { key: string; rows: Row[]; bot: boolean; here: boolean; open: boolean }

/** 정렬된 목록을 내 차례(승인·멈춤)와 묶음(groupKey)으로 나눈다. 세션 하나는 한 곳에만 들어간다.
 *  묶음 순서는 남은 첫 세션이 앞선 순서, 안의 순서는 받은 그대로.
 *  taken: 책갈피 칸이 맡은 줄의 key 들 → 묶음과 그 개수에서 뺀다 (승인·멈춤이면 그래도 내 차례에 둔다) */
export function groupRows(sorted: readonly Row[], folds: Folds, taken: ReadonlySet<string> = new Set()): { turn: Row[]; groups: Group[] } {
  const turn: Row[] = []
  const byKey = new Map<string, Row[]>()
  // 보고 있는지는 내 차례와 책갈피로 빠진 세션까지 보고 정한다
  const here = new Set(sorted.filter((r) => r.here).map(groupKey))
  for (const r of sorted) {
    if (isTurn(r)) {
      turn.push(r)
      continue
    }
    if (taken.has(r.key)) continue
    const key = groupKey(r)
    const list = byKey.get(key)
    if (list) list.push(r)
    else byKey.set(key, [r])
  }
  const groups = [...byKey].map(([key, rows]) => ({ key, rows, bot: rows.some((r) => r.bot), here: here.has(key), open: Object.hasOwn(folds, key) ? folds[key] : here.has(key) }))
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
  '<rect x="1.5" y="1" width="33" height="11" rx="3.5" fill="var(--fd)" stroke="var(--fd-line)" stroke-width="1.3"/>'
/** 봇 폴더의 앞판에 쓰는 "bot". 글꼴로는 이 크기(높이 6px)에서 뭉개져 선으로 그린다. 앞판 말고는 자리를 차지하지 않는다 */
const FOLDER_BOT =
  '<path d="M9.2 2.7v7.4M9.2 7.7a2.4 2.4 0 1 1 4.8 0a2.4 2.4 0 1 1-4.8 0M16.4 7.7a2.4 2.4 0 1 1 4.8 0a2.4 2.4 0 1 1-4.8 0M24.8 3v5.4q0 1.7 1.8 1.7M23 5.4h3.8" fill="none" stroke="var(--fd-ink)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'

/** 폴더 그림: 틀(뒷판·앞판)은 고정이고 그 사이의 그림(folderPicture)만 바뀐다. 묶음 머리 줄과 설정 화면의 미리보기가 쓴다.
 *  이름과 상태는 글자로 따로 알리므로 화면 낭독기에는 읽히지 않는다 */
export const folderHtml = (inner: string, bot = false): string =>
  `<span class="fo" aria-hidden="true">${FOLDER_BACK}${inner}<svg class="fr${bot ? ' bot' : ''}" viewBox="0 0 36 13">${FOLDER_FRONT}${bot ? FOLDER_BOT : ''}</svg></span>`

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

/** 머리 줄의 상태 개수 모양, 넉넉한 쪽부터: 글자 알약("작업 중 2") → 색 점과 숫자 → 색 점과 숫자를 둔 채 이름을 줄바꿈.
 *  개수는 늘 이름 옆에 있다 (0.24.0 은 이름이 길면 개수를 아래 줄로 내렸다) */
export const COUNT_SHAPES = ['pills', 'dots', 'wrap'] as const
export type CountShape = (typeof COUNT_SHAPES)[number]

/** 모양마다 머리 줄에 붙이는 클래스 (패널 CSS 의 .gh.dots·.gh.wrap): dots 색 점과 숫자, wrap 이름 줄바꿈 */
export const SHAPE_CLASSES: Record<CountShape, readonly ('dots' | 'wrap')[]> = { pills: [], dots: ['dots'], wrap: ['dots', 'wrap'] }

/** 이름이 먼저다: 줄마다 폴더 이름이 한 줄에 다 보이는 가장 넉넉한 모양을 고른다. 어느 모양에서도 한 줄에 안 들어가면 마지막 모양으로 둔다
 *  (이름을 줄바꿈하므로 그때도 끝까지 보인다).
 *  단계마다 남은 줄을 한꺼번에 바꾸고(use) 한꺼번에 잰다(fits): 줄이 많아도 화면 배치는 단계 수만큼만 다시 잡는다 */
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

/** 제목 줄의 설명을 줄 위쪽에 띄울까: 보이는 영역(0 ~ viewHeight) 안에서 아래에 자리가 있으면 아래(false),
 *  없고 위에 있으면 위, 둘 다 없으면 더 넓은 쪽. gap 은 줄과 설명 사이 (패널 CSS 와 같은 4px) */
export function tipAbove(rowTop: number, rowBottom: number, tipHeight: number, viewHeight: number, gap = 4): boolean {
  const below = viewHeight - rowBottom - gap
  return below < tipHeight && rowTop - gap > below
}

/** 폴더 줄에 붙일 실제 경로 (#28). places: 묶음 key → 자리 (워커가 준다), mac: 여는 키가 ⌘ 인가 (아니면 Ctrl) */
export type FolderTips = { places: FolderPlaces; mac: boolean }
export const NO_TIPS: FolderTips = { places: {}, mac: false }

/** 폴더 줄의 풍선 도움말과 표시. 줄에는 지금처럼 이름만 보이고, 실제 경로는 도움말에만 있다 (#28).
 *  자리를 알면: 첫 줄에 경로, 둘째 줄에 여는 법(이 컴퓨터의 폴더)이나 열 수 없는 까닭(다른 컴퓨터의 폴더). data-place 로 열 수 있는지 가른다.
 *  커서를 올리면 title 이 뜨고, 키보드 초점에는 title 이 뜨지 않으므로 패널 CSS 가 같은 글을 줄 아래에 띄운다 (.gh[data-place]).
 *  자리를 모르면 0.28 까지처럼 이름만.
 *  go: 그냥 눌렀을 때 하는 일 (자주 연 폴더의 줄, src/frequent.ts). 그 줄은 긴 이름이 잘리므로 이름도 함께 적는다 */
export function placeAttrs(key: string, name: string, lang: Lang, tips: FolderTips, go?: string): string {
  const m = t(lang)
  const place = Object.hasOwn(tips.places, key) ? tips.places[key] : undefined
  if (!place) return ` title="${esc(go ? `${name}\n${go}` : name)}"`
  const how = place.open ? m.folderOpenHint(tips.mac ? '⌘' : 'Ctrl') : m.folderElsewhere
  return ` title="${esc((go ? [name, place.path, go, how] : [place.path, how]).join('\n'))}" data-place="${place.open ? 'open' : 'far'}"${place.open ? ` aria-keyshortcuts="${tips.mac ? 'Meta' : 'Control'}+Enter"` : ''}`
}

/** 묶음 머리 줄: 폴더 그림(접기 표시를 겸한다) · 폴더 이름(groupName) · 상태별 알약(상태 글자와 개수, 사용자 순서).
 *  알약의 색 점(<i>)은 좁아서 점으로 줄였을 때만 보인다 (패널 CSS 의 .gh.dots, fitCounts) */
function headHtml(g: Group, name: string, lang: Lang, order: readonly Kind[], folder: Art, tips: FolderTips): string {
  const m = t(lang)
  const c = countByCategory(g.rows)
  // 화면 낭독기에는 이름 뒤에 ", 완료 2, 작업 중 1" 로 이어 읽힌다 (쉼표는 화면에 안 보임)
  const counts = order.filter((k) => c[k]).map((k) =>
    `<span class="t-${k}" title="${esc(`${m.state[k]} ${c[k]}`)}"><i></i><span class="sr">, </span><span class="gl">${esc(m.state[k])} </span>${c[k]}</span>`
  ).join('')
  return (
    `<button class="gh${g.here ? ' here' : ''}" type="button" data-fold="${esc(g.key)}" aria-expanded="${g.open}"${placeAttrs(g.key, name, lang, tips)}>` +
    folderHtml(folder[faceKind(g.rows, order)], g.bot) +
    `<span class="gx"><span class="gn">${g.bot ? '<span class="sr">bot </span>' : ''}<b class="gw">${esc(name)}</b>${g.here ? `<span class="sr"> (${esc(m.viewingInside)})</span>` : ''}</span>` +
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

/** 다시 그린 뒤 포커스를 줄 곳 [data-이름, 값], 앞에서부터 있는 것. 칩이나 칩의 ✓·×·리본, 책갈피 줄에 포커스가 있었을 때만 (아니면 null).
 *  버튼이 사라졌으면 그 칩, 칩도 사라졌으면 그 묶음의 머리 줄, 묶음도 사라졌으면 가까운 머리 줄(아래쪽 먼저), 없으면 켜진 탭.
 *  heads: 다시 그리기 전에 보이던 머리 줄의 묶음 key 들 */
export function focusTargets(
  data: { open?: string; dismiss?: string; hide?: string; pin?: string } & Record<string, string | undefined>,
  rows: readonly Row[], heads: readonly string[], filter: Category
): [name: string, value: string][] | null {
  const name = (['dismiss', 'hide', 'pin', 'open'] as const).find((n) => data[n] !== undefined)
  if (!name) return null
  const key = data[name] as string
  // 리본(pin)의 값은 세션 id, 나머지는 줄의 key 다
  const row = rows.find((r) => (name === 'pin' ? r.sessionId : r.key) === key)
  const own = row && groupKey(row)
  const at = own ? heads.indexOf(own) : -1
  const near = heads.map((h, i) => ({ h, far: Math.abs(i - at) - (i > at ? 0.5 : 0) })).filter((x) => x.h !== own).sort((a, b) => a.far - b.far)
  const out: [string, string][] = [[name, key]]
  if (name !== 'open' && (row || name !== 'pin')) out.push(['open', row?.key ?? key])
  if (own) out.push(['fold', own])
  return [...out, ...near.map((x): [string, string] => ['fold', x.h]), ['filter', filter]]
}

/** 사라진 묶음(key)의 세션이 지금 들어 있는 다른 묶음들 (프로젝트 id 를 뒤늦게 알아 폴더가 합쳐진 때). 머리 줄의 초점을 옮길 때 쓴다 */
export function movedHeads(key: string, was: readonly Row[], now: readonly Row[]): string[] {
  const keys = new Set(was.filter((r) => groupKey(r) === key).map((r) => r.key))
  return [...new Set(now.filter((r) => keys.has(r.key)).map(groupKey))].filter((k) => k !== key)
}

/** 목록의 제목 줄: 왼쪽에 제목과 개수, 오른쪽에 버튼들 */
const titleHtml = (title: string, n: number | null, buttons = ''): string =>
  `<div class="sec"><span role="heading" aria-level="2">${esc(title)}${n === null ? '' : ` <b>${n}</b>`}</span>${buttons}</div>`

/** ✓✓ 완료 모두 확인: 보이는 것만이 아니라 완료 전체를 확인함으로 옮긴다 (멈춤은 그대로). 완료가 없으면 ''.
 *  글자는 두 길이를 함께 두고, 줄에 들어가는 쪽을 패널이 재어 고른다 (panel/list.ts 의 fitTitles) */
function checkAllHtml(done: number, lang: Lang): string {
  if (!done) return ''
  const m = t(lang)
  const tip = esc(m.markAllSeenTip(done))
  return `<button id="dismissAll" type="button" aria-label="${esc(m.markAllSeen)}" aria-description="${tip}" data-tip="${tip}">${ICON_CHECKS}` +
    `<span class="full">${esc(m.markAllSeen)}</span><span class="short">${esc(m.markAllSeenShort)}</span></button>`
}

/** 책갈피 칸 ('전체' 탭): 꽂은 순서대로 한 줄씩. 꽂은 것이 없으면 쓰는 법 한 줄, 못 읽었으면(null) 그렇다고 알리는 한 줄.
 *  승인·멈춤인 세션은 칩으로 따로 보이므로 여기서는 뺀다 (한 세션은 한 번만). 처리되면 꽂은 순서의 제자리로 돌아온다. 남는 줄이 없으면 칸도 없다 */
function markEntries(pins: readonly PinView[] | null, sorted: readonly Row[], now: number, art: Art, lang: Lang, buttons: string, opening: string | null): Entry[] {
  const m = t(lang)
  if (!pins?.length) {
    return [{ key: 'marks', html: titleHtml(m.marks, null, buttons) }, { key: 'marksHint', html: `<div class="mk-hint">${esc(pins ? m.marksHint : m.marksUnread)}</div>` }]
  }
  const byKey = new Map(sorted.map((r) => [r.key, r]))
  const lines = pins.map((pin) => ({ pin, row: pin.key === undefined ? undefined : byKey.get(pin.key) })).filter((x) => !x.row || !isTurn(x.row))
  if (!lines.length) return []
  return [
    { key: 'marks', html: titleHtml(m.marks, lines.length, buttons) },
    ...lines.map(({ pin, row }) => ({ key: `mark:${pin.sessionId}`, html: markHtml(pin, row, now, art, lang, opening === pin.sessionId) }))
  ]
}

/** '모두 접기·펼치기' 버튼의 id → 봇 칸의 것인가. 누르면 자기 칸의 폴더만 접고 편다 (패널의 foldClick) */
export const FOLD_BUTTONS = { foldBots: true, foldAll: false } as const

/** 목록에 그릴 줄들. 묶는 것은 '전체' 탭의 묶기 모양뿐이고, 그 밖에는 listItems 그대로.
 *  folder: 묶음 머리 줄의 폴더에 넣을 그림 (상태마다. 패널이 folderArtOf 로 고른다).
 *  pins: 책갈피. undefined 면 책갈피를 쓸 수 없는 Orca 라 칸이 없고, null 이면 저장해 둔 것을 못 읽었다. opening: 지금 이어 여는 책갈피의 세션.
 *  tips: 폴더 줄의 실제 경로 (#28) */
export function listEntries(
  sorted: readonly Row[], counts: Counts, filter: Category, now: number, art: Art, lang: Lang,
  layout: ListLayout, folds: Folds, order: readonly Kind[], folder: Art = DAM_FOLDER,
  pins?: readonly PinView[] | null, opening: string | null = null, tips: FolderTips = NO_TIPS
): Entry[] {
  const m = t(lang)
  const chip = (r: Row): Entry => ({ key: `chip:${r.key}`, html: chipHtml(r, now, art, lang) })
  const checkAll = checkAllHtml(counts.done, lang)
  const marked = filter === 'all' && pins !== undefined && (sorted.length > 0 || !!pins?.length)
  const marks = (buttons: string): Entry[] => (marked ? markEntries(pins ?? null, sorted, now, art, lang, buttons, opening) : [])
  if (marked && !sorted.length) return [...marks(''), ...listItems(sorted, counts, filter, now, art, lang).map((html) => ({ key: 'empty', html }))]
  if (marked && layout === 'flat') {
    // 한 목록: 맨 앞에 이어진 승인·멈춤 → 책갈피 → 나머지. 승인을 책갈피보다 먼저 보이되, 사용자가 정한 순서(완료를 맨 앞에 둔 경우 등)는 바꾸지 않는다.
    // 나머지에는 제목을 둔다: 없으면 책갈피가 어디서 끝나는지 알 수 없다
    const taken = pinnedKeys(pins)
    const end = sorted.findIndex((r) => !isTurn(r))
    const turn = end < 0 ? sorted : sorted.slice(0, end)
    const rest = sorted.slice(turn.length).filter((r) => isTurn(r) || !taken.has(r.key))
    const above = [
      ...(turn.length ? [{ key: 'turn', html: titleHtml(m.myTurn, turn.length) }, ...turn.map(chip)] : []),
      ...marks(rest.length ? '' : checkAll)
    ]
    // 위에 아무 칸도 없으면(순서를 바꿨고 꽂은 세션이 모두 승인·멈춤) '그 밖'이 아니라 전체다
    return rest.length ? [...above, { key: 'title', html: titleHtml(above.length ? m.others : m.tab.all, rest.length, checkAll) }, ...rest.map(chip)] : above
  }
  if (layout === 'flat' || filter !== 'all' || !sorted.length) {
    const shown = sorted.filter((r) => matches(r, filter))
    const items = listItems(sorted, counts, filter, now, art, lang).map((html, i) => ({ key: shown[i] ? `chip:${shown[i].key}` : 'empty', html }))
    // '완료 모두 확인'을 둘 제목 줄은 전체(한 목록)와 완료 탭에만 있다
    if (!shown.length || (filter !== 'all' && filter !== 'done')) return items
    return [{ key: 'title', html: titleHtml(m.tab[filter], counts[filter], checkAll) }, ...items]
  }
  const { turn, groups } = groupRows(sorted, folds, pinnedKeys(pins))
  const out: Entry[] = []
  if (turn.length) {
    out.push({ key: 'turn', html: titleHtml(m.myTurn, turn.length) })
    out.push(...turn.map(chip))
  }
  out.push(...marks(groups.length ? '' : checkAll))
  /** 폴더들의 칸 하나: 제목 줄과 그 폴더들. 폴더가 없으면 칸도 없다 */
  const section = (key: string, title: string, button: keyof typeof FOLD_BUTTONS, buttons: string): void => {
    const mine = groups.filter((g) => g.bot === FOLD_BUTTONS[button])
    if (!mine.length) return
    out.push({ key, html: titleHtml(title, mine.length, buttons + `<button id="${button}" type="button">${esc(anyOpen(mine) ? m.foldAll : m.unfoldAll)}</button>`) })
    for (const g of mine) {
      const name = groupName(g.rows, m.currentWorkspace)
      out.push({ key: `head:${g.key}`, html: headHtml(g, name, lang, order, folder, tips) })
      if (g.open) for (const r of g.rows) out.push({ key: `kid:${r.key}`, html: `<div class="kid">${chipHtml(r, now, art, lang, name)}</div>` })
    }
  }
  // 완료는 내 차례로 빠지지 않는다 → 완료가 있으면 폴더들의 첫 제목 줄이나 책갈피 제목 줄(폴더가 하나도 없을 때)에 '완료 모두 확인'이 있다
  section('bots', m.botsTitle, 'foldBots', checkAll)
  section('groups', m.groupsTitle, 'foldAll', groups.some((g) => g.bot) ? '' : checkAll)
  return out
}

/** 설정 화면의 '목록 모양' 부분 */
export function layoutSectionHtml(layout: ListLayout, lang: Lang): string {
  const m = t(lang)
  return (
    `<section aria-labelledby="layoutT"><h4 id="layoutT">${esc(m.layoutTitle)}</h4><p>${esc(m.layoutHint)}</p>` +
    `${choiceHtml('layout', LIST_LAYOUTS, layout, m.layout)}</section>`
  )
}
