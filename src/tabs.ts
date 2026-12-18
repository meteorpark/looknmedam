// Orca 탭 줄 정보를 읽는 순수 로직 (Orca 도 Node 도 부르지 않는다).
// 플러그인 API(Application Programming Interface) 에는 탭 이름도, 앞에 있는 탭도 없어서 워커가 `orca` 명령의 JSON 을 읽는다 (src/cli.ts).
// 여기서는 그 JSON 을 해석만 한다. 모양이 예상과 다르면 null 을 돌려주고, 워커는 0.15.1 처럼 동작한다.
//
// 탭 이름: 배치 응답의 탭 title·창 title 만으로는 사람이 정한 이름을 가릴 수 없다. 창 title 은 창이 렌더러에 올라와 있으면
// 터미널 제목, 쉬고 있으면 탭 표시 이름이고, 어느 쪽인지 알려 주는 값이 없다 → 같은 탭이 (이름, 터미널 제목) ↔ (이름, 이름) 을 오간다.
// 그래서 판정하지 않고, 탭 표시 이름을 그대로 알려 주는 `orca agent list` 의 title 을 창의 paneKey(`tabId:leafId`)로 찾아 쓴다.

/** 터미널 창 하나가 놓인 자리 */
export type Pane = {
  tabId: string
  /** 탭 줄에 보이는 이름 */
  tabTitle: string
  /** 사람이 정한 창 제목 (없으면 '') */
  paneTitle: string
  /** 창 title. 창이 올라와 있으면 터미널 제목, 쉬고 있으면 탭 표시 이름이라 터미널 제목이라고 믿으면 안 된다 (바뀐 것을 알아챌 때만 쓴다) */
  liveTitle: string
  /** 창 id (pane 의 leafId, 없으면 ''). 에이전트 목록의 paneKey 는 `tabId:leafId` */
  leafId: string
  /** 같은 탭의 터미널 id (자기 포함). 2개 이상이면 창을 나눈 탭 */
  tabPanes: string[]
  /** 그 탭이 자기 묶음에서 앞에 있는 터미널 탭인가 */
  front: boolean
  /** 이 창의 워크스페이스에서 보이는 탭이 터미널 탭인 것이 확실한가 (= 채팅·파일·브라우저 탭은 뒤에 있다).
   *  Orca(1.4.313 의 배치 만들기 기준)는 배치에 터미널 탭만 담고, 채팅·파일·브라우저 탭이 앞이면 그 묶음의 첫 터미널 탭을 앞이라고 알려 준다.
   *  그래서 탭 묶음이 하나이고 첫 탭이 아닌 터미널 탭이 앞일 때만 참이다. 묶음이 둘 이상이면 다른 묶음의 첫 탭 자리에서 채팅이 앞일 수 있어 거짓.
   *  한계: 터미널 탭이 없는 묶음(화면을 나눠 채팅만 둔 쪽)은 Orca 가 아예 빼고 알려 줘서 묶음이 하나로 보인다 → 그 채팅이 보여도 참일 수 있다 */
  sure: boolean
}
/** 터미널 id(handle) → 자리 */
export type Layout = Map<string, Pane>

/** 배치 트리를 훑는 한도. 넘으면 믿지 않는다 (null) */
const MAX_DEPTH = 16
const MAX_NODES = 5000

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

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
  type Group = { tabs: { tabId: string; title: string; found: Obj[] }[]; active: string | null }
  /** 탭 묶음(tabs 가 배열인 객체)을 찾아 groups 에 담는다. 탭 묶음을 나눈 모양은 보지 못해 트리를 일반적으로 훑는다 */
  const walk = (node: unknown, depth: number, groups: Group[]) => {
    if (!isObj(node) || !step(depth)) return
    if (Array.isArray(node.tabs)) {
      const tabs: Group['tabs'] = []
      for (const tab of node.tabs) {
        if (!isObj(tab) || !step(depth + 1)) continue
        const found: Obj[] = []
        panesIn(tab.panes, depth + 2, found)
        tabs.push({ tabId: typeof tab.tabId === 'string' ? tab.tabId : '', title: text(tab.title), found })
      }
      // activeTabId 를 모르거나 읽은 어느 탭과도 맞지 않으면 앞/뒤를 알 수 없다 → 모두 앞으로 둔다 (뒤에 있는 것이 확실한 것만 옅게)
      const active = typeof node.activeTabId === 'string' && tabs.some((x) => x.tabId === node.activeTabId) ? node.activeTabId : null
      groups.push({ tabs, active })
      return
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) for (const x of v) walk(x, depth + 1, groups)
      else walk(v, depth + 1, groups)
    }
  }
  // 워크스페이스(visualLayout)마다 묶음을 모은 뒤 창을 적는다: sure 는 그 워크스페이스의 묶음 수를 알아야 정할 수 있다
  for (const l of layouts) {
    if (!isObj(l)) continue
    const groups: Group[] = []
    walk(l.root, 0, groups)
    for (const { tabs, active } of groups) {
      const sure = groups.length === 1 && active !== null && !!tabs[0]?.tabId && active !== tabs[0].tabId
      for (const { tabId, title, found } of tabs) {
        const ids = found.map((p) => p.handle as string)
        for (const p of found) {
          out.set(p.handle as string, {
            tabId,
            tabTitle: title,
            paneTitle: text(p.paneTitle),
            liveTitle: text(p.title),
            leafId: typeof p.leafId === 'string' ? p.leafId : '',
            tabPanes: ids,
            front: active === null || !tabId || tabId === active,
            sure
          })
        }
      }
    }
  }
  return over ? null : out
}

/** 이름 비교용: 유니코드 정규화(NFC) 뒤 앞의 기호(터미널이 붙였다 뗐다 하는 스피너 ✳·⠐ 등)를 뗀다 */
export const bare = (name: string) => name.normalize('NFC').trim().replace(/^[^\p{L}\p{N}]+/u, '').trim()

/** 에이전트 목록에서 이 창을 찾는 key (`tabId:leafId`). 둘 중 하나라도 없으면 '' */
export const paneKey = (p: Pane | undefined): string => (p?.tabId && p.leafId ? `${p.tabId}:${p.leafId}` : '')

/** 터미널 행에 쓸 탭 줄 이름. names 는 에이전트 목록의 paneKey → 탭 표시 이름 (터미널 종류). 없으면 ''
 *  (= 탭 줄 이름 없음, 0.15.1 처럼 터미널 제목 등으로 내려간다)
 *  - 창 하나: 에이전트 목록의 이름 → 사람이 정한 창 제목
 *  - 창을 나눈 탭: 사람이 정한 창 제목 → 그 창의 에이전트 목록 이름 (옆 창의 이름은 쓰지 않는다) */
export function tabName(layout: Layout, names: ReadonlyMap<string, string>, id: string): string {
  const p = layout.get(id)
  if (!p) return ''
  const key = paneKey(p)
  const listed = key ? names.get(key) ?? '' : ''
  return p.tabPanes.length >= 2 ? p.paneTitle || listed : listed || p.paneTitle
}

/** 터미널 id → 탭 줄 이름 (이름이 있는 것만) */
export function tabNames(layout: Layout | null, names: ReadonlyMap<string, string>): Map<string, string> {
  const out = new Map<string, string>()
  if (layout) for (const id of layout.keys()) {
    const name = tabName(layout, names, id)
    if (name) out.set(id, name)
  }
  return out
}

/** `orca agent list --json` 의 응답 → 종류별 paneKey → 탭 표시 이름 (chat·terminal 만, 빈 이름·paneKey 없는 것 제외,
 *  같은 paneKey 는 먼저 온 것). 모양이 다르면 null */
export function parseNames(json: unknown): { chat: Map<string, string>; terminal: Map<string, string> } | null {
  if (!isObj(json) || json.ok !== true || !isObj(json.result) || !Array.isArray(json.result.agents)) return null
  const out = { chat: new Map<string, string>(), terminal: new Map<string, string>() }
  for (const a of json.result.agents) {
    if (!isObj(a) || (a.kind !== 'chat' && a.kind !== 'terminal') || typeof a.paneKey !== 'string' || !a.paneKey) continue
    const title = text(a.title)
    const map = out[a.kind]
    if (title && !map.has(a.paneKey)) map.set(a.paneKey, title)
  }
  return out
}

/** 한 터미널의 눈에 보이는 탭이 같은가: 자리(tabId·leafId), 탭 title(스피너 기호만 바뀐 것은 같다), 창 제목. 한쪽만 없으면 다르다.
 *  창 title 은 보지 않는다 (에이전트가 자주 바꾸고, 행 제목의 탭 이름과는 따로다) */
export function sameTab(a: Pane | undefined, b: Pane | undefined): boolean {
  if (!a || !b) return a === b
  return a.tabId === b.tabId && a.leafId === b.leafId && bare(a.tabTitle) === bare(b.tabTitle) && a.paneTitle === b.paneTitle
}

/** sameTab 에 더해 창 title 도 같은가 (스피너 기호만 바뀐 것은 같다). 다르면 탭 표시 이름도 바뀌었을 수 있다 */
export function sameTitles(a: Pane | undefined, b: Pane | undefined): boolean {
  return sameTab(a, b) && (!a || !b || bare(a.liveTitle) === bare(b.liveTitle))
}

/** 두 Layout 의 앞/뒤가 같은가 (터미널·탭·앞에 있는 탭, 터미널 탭이 앞인 것이 확실한지가 하나도 안 바뀜) */
export function sameFront(a: Layout | null, b: Layout | null): boolean {
  if (!a || !b) return a === b
  if (a.size !== b.size) return false
  for (const [id, p] of a) {
    const q = b.get(id)
    if (!q || p.tabId !== q.tabId || p.front !== q.front || p.sure !== q.sure) return false
  }
  return true
}
