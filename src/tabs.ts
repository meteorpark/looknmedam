// Orca 탭 줄 정보를 읽는 순수 로직 (Orca 도 Node 도 부르지 않는다).
// 플러그인 API(Application Programming Interface) 에는 탭 이름도, 앞에 있는 탭도 없어서 워커가 `orca` 명령의 JSON 을 읽는다 (src/cli.ts).
// 여기서는 그 JSON 을 해석만 한다. 모양이 예상과 다르면 null 을 돌려주고, 워커는 0.15.1 처럼 동작한다.
//
// 탭 이름: Orca 의 탭 title 은 "사용자가 정한 이름 → … → 터미널 제목 → 워크스페이스 폴더 이름" 순서로 정해지고,
// 사용자가 정했는지는 명령 출력 어디에도 없다. 그래서 자동으로 붙은 이름이 아니라고 볼 수 있을 때만 탭 이름을 쓴다 (autoName).
// 보고 있지 않은 워크스페이스에서는 탭 title 이 터미널 제목을 늦게 따라온다 → 워커가 전에 본 터미널 제목(Seen)과도 견준다.
// 남는 한계: 워커가 시작되기 전에 바뀐 터미널 제목은 기억에 없어서, 그 워크스페이스에 변화가 생길 때까지 옛 자동 이름을
// 탭 이름으로 볼 수 있다. 하위 폴더에서 연 탭의 폴더 이름 기본값도 거르지 못한다.
// 폴더 워크스페이스(worktreeId 가 folder:…)는 배치 응답의 worktreePath 가 비어 있어, 폴더 이름을 `orca worktree ps` 로 따로 얻는다
// (parseFolders → Folders). 그것도 못 얻으면 폴더 이름 기본값을 거르지 못하고 탭 이름으로 본다 (기능은 꺼지지 않는다).

/** 터미널 창 하나가 놓인 자리 */
export type Pane = {
  tabId: string
  /** 탭 줄에 보이는 이름 */
  tabTitle: string
  /** 사람이 정한 창 제목 (없으면 '') */
  paneTitle: string
  /** 터미널이 스스로 붙인 제목 */
  liveTitle: string
  /** 같은 탭의 터미널 id (자기 포함). 2개 이상이면 창을 나눈 탭 */
  tabPanes: string[]
  /** 그 탭이 있는 워크스페이스 (visualLayouts[].worktreeId, 모르면 '') */
  worktreeId: string
  /** 워크스페이스 폴더 이름 (worktreePath 의 마지막 마디, 경로가 비어 왔으면 '') */
  folder: string
  /** 그 탭이 자기 묶음에서 앞에 있는 터미널 탭인가 */
  front: boolean
}
/** 터미널 id(handle) → 자리 */
export type Layout = Map<string, Pane>
/** 터미널 id → 워커가 전에 본 터미널 제목 (앞 기호를 뗀 값, 서로 다른 것 최근 SEEN_MAX 개). 메모리에만 둔다 */
export type Seen = Map<string, string[]>
/** worktreeId → 폴더 이름 (경로의 마지막 마디만. 응답에 없던 id 는 '' 로 넣어 다시 묻지 않는다) */
export type Folders = Map<string, string>

/** 배치 트리를 훑는 한도. 넘으면 믿지 않는다 (null) */
const MAX_DEPTH = 16
const MAX_NODES = 5000
const SEEN_MAX = 8

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
/** 경로의 마지막 마디 (구분자 / 와 \ 모두, 끝 구분자 무시) */
const folderOf = (path: unknown) => text(path).replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''

/** `orca terminal list --include-visual-layouts --json` 의 응답 → Layout. 모양이 다르면 null */
export function parseLayout(json: unknown): Layout | null {
  if (!isObj(json) || json.ok !== true || !isObj(json.result) || !Array.isArray(json.result.terminals)) return null
  const layouts = json.result.visualLayouts
  const out: Layout = new Map()
  // 터미널이 하나도 없으면 visualLayouts 키 자체가 없다. 터미널이 있는데 없으면 옛 명령이 옵션을 무시한 것 → 읽지 못한 것으로 본다
  if (layouts === undefined) return json.result.terminals.length ? null : out
  if (!Array.isArray(layouts)) return null
  let nodes = 0
  let over = false
  /** 한 노드를 지날 때마다 센다. 한도를 넘으면 over */
  const step = (depth: number) => {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) over = true
    return !over
  }
  /** 탭 안에서 터미널 창(handle 이 문자열인 객체)을 모은다. 창을 나눈 탭은 pane-split 이 겹겹이 들어 있다 */
  const panesIn = (node: unknown, depth: number, acc: Obj[]) => {
    if (!isObj(node) || !step(depth)) return
    if (typeof node.handle === 'string') return void acc.push(node)
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) for (const x of v) panesIn(x, depth + 1, acc)
      else panesIn(v, depth + 1, acc)
    }
  }
  /** 탭 묶음(tabs 가 배열인 객체)을 찾는다. 탭 묶음을 나눈 모양은 보지 못해 트리를 일반적으로 훑는다 */
  const walk = (node: unknown, depth: number, worktreeId: string, folder: string) => {
    if (!isObj(node) || !step(depth)) return
    if (Array.isArray(node.tabs)) {
      const tabs: { tabId: string; title: string; found: Obj[] }[] = []
      for (const tab of node.tabs) {
        if (!isObj(tab) || !step(depth + 1)) continue
        const found: Obj[] = []
        panesIn(tab.panes, depth + 2, found)
        tabs.push({ tabId: typeof tab.tabId === 'string' ? tab.tabId : '', title: text(tab.title), found })
      }
      // activeTabId 를 모르거나 읽은 어느 탭과도 맞지 않으면 앞/뒤를 알 수 없다 → 모두 앞으로 둔다 (뒤에 있는 것이 확실한 것만 옅게)
      const active = typeof node.activeTabId === 'string' && tabs.some((x) => x.tabId === node.activeTabId) ? node.activeTabId : null
      for (const { tabId, title, found } of tabs) {
        const ids = found.map((p) => p.handle as string)
        for (const p of found) {
          out.set(p.handle as string, {
            tabId,
            tabTitle: title,
            paneTitle: text(p.paneTitle),
            liveTitle: text(p.title),
            tabPanes: ids,
            worktreeId,
            folder,
            front: active === null || !tabId || tabId === active
          })
        }
      }
      return
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) for (const x of v) walk(x, depth + 1, worktreeId, folder)
      else walk(v, depth + 1, worktreeId, folder)
    }
  }
  for (const l of layouts) if (isObj(l)) walk(l.root, 0, typeof l.worktreeId === 'string' ? l.worktreeId : '', folderOf(l.worktreePath))
  return over ? null : out
}

/** `orca worktree ps --json` 의 응답 → worktreeId → 폴더 이름 (빈 경로는 건너뛴다). 모양이 다르면 null.
 *  경로 전체는 남기지 않는다 (마지막 마디만) */
export function parseFolders(json: unknown): Folders | null {
  if (!isObj(json) || json.ok !== true || !isObj(json.result) || !Array.isArray(json.result.worktrees)) return null
  const out: Folders = new Map()
  for (const w of json.result.worktrees) {
    if (!isObj(w) || typeof w.worktreeId !== 'string' || !w.worktreeId) continue
    const folder = folderOf(w.path)
    if (folder) out.set(w.worktreeId, folder)
  }
  return out
}

/** 폴더 이름을 모르는 워크스페이스 id (배치에 경로가 없고 folders 에도 없다) */
export function unknownFolders(layout: Layout, folders: Folders): string[] {
  const out = new Set<string>()
  for (const p of layout.values()) if (!p.folder && p.worktreeId && !folders.has(p.worktreeId)) out.add(p.worktreeId)
  return [...out]
}

/** 이름 비교용: 유니코드 정규화(NFC) 뒤 앞의 기호(터미널이 붙였다 뗐다 하는 스피너 ✳·⠐ 등)를 뗀다 */
export const bare = (name: string) => name.normalize('NFC').trim().replace(/^[^\p{L}\p{N}]+/u, '').trim()

/** 터미널 id 가 전에 쓴 제목을 기억한다 (앞 기호를 떼고, 같은 값은 한 번만, 오래된 것부터 버린다) */
export function remember(seen: Seen, id: string, title: string | null | undefined): void {
  const t = bare(title ?? '')
  if (!id || !t) return
  const list = (seen.get(id) ?? []).filter((x) => x !== t)
  list.push(t)
  seen.set(id, list.slice(-SEEN_MAX))
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 탭 title 이 Orca 가 자동으로 붙인 이름으로 보이는가: 비었음 / 그 탭의 어느 창의 지금·전에 본 터미널 제목 /
 *  폴더 이름 기본값(`폴더`, `폴더 · 2`) / `Terminal 2` 꼴 */
function autoName(p: Pane, layout: Layout, seen: Seen, folders: Folders | undefined): boolean {
  const t = bare(p.tabTitle)
  if (!t || /^terminal(\s+\d+)?$/i.test(t)) return true
  for (const id of p.tabPanes) {
    if (bare(layout.get(id)?.liveTitle ?? '') === t || seen.get(id)?.includes(t)) return true
  }
  // 배치에서 읽은 폴더 이름이 비었으면(폴더 워크스페이스) worktree ps 로 얻은 이름을 쓴다
  const f = bare(p.folder || folders?.get(p.worktreeId) || '')
  return !!f && (t === f || new RegExp(`^${escape(f)} \u00b7 \\d+$`).test(t))
}

/** 터미널 행에 쓸 탭 줄 이름. 없으면 '' (= 탭 줄 이름 없음, 0.15.1 처럼 터미널 제목 등으로 내려간다)
 *  - 창 하나: 자동이 아닌 탭 이름 → 창 제목
 *  - 창을 나눈 탭: 창 제목 → 자동이 아닌 탭 이름 */
export function tabName(layout: Layout, seen: Seen, id: string, folders?: Folders): string {
  const p = layout.get(id)
  if (!p) return ''
  const custom = autoName(p, layout, seen, folders) ? '' : p.tabTitle
  return p.tabPanes.length >= 2 ? p.paneTitle || custom : custom || p.paneTitle
}

/** 터미널 id → 탭 줄 이름 (이름이 있는 것만) */
export function tabNames(layout: Layout | null, seen: Seen, folders?: Folders): Map<string, string> {
  const out = new Map<string, string>()
  if (layout) for (const id of layout.keys()) {
    const name = tabName(layout, seen, id, folders)
    if (name) out.set(id, name)
  }
  return out
}

/** `orca agent list --json` 의 응답 → paneKey → 탭 이름 (kind 가 'chat' 인 것만, 빈 이름 제외). 모양이 다르면 null */
export function parseChatNames(json: unknown): Map<string, string> | null {
  if (!isObj(json) || json.ok !== true || !isObj(json.result) || !Array.isArray(json.result.agents)) return null
  const out = new Map<string, string>()
  for (const a of json.result.agents) {
    if (!isObj(a) || a.kind !== 'chat' || typeof a.paneKey !== 'string') continue
    const title = text(a.title)
    if (title) out.set(a.paneKey, title)
  }
  return out
}

/** 두 Layout 의 앞/뒤가 같은가 (터미널·탭·앞에 있는 탭이 하나도 안 바뀜) */
export function sameFront(a: Layout | null, b: Layout | null): boolean {
  if (!a || !b) return a === b
  if (a.size !== b.size) return false
  for (const [id, p] of a) {
    const q = b.get(id)
    if (!q || p.tabId !== q.tabId || p.front !== q.front) return false
  }
  return true
}

/** 같은 터미널의 탭 줄 이름이 같은가 (스피너 기호만 바뀐 것은 같다고 본다) */
export const sameName = (a: string | undefined, b: string | undefined) => bare(a ?? '') === bare(b ?? '')
