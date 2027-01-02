// 저장해 두는 기록: 확인함·×·멈춤 표시, 채팅의 paneKey, 최근에 닫은 세션, 책갈피.
// 읽기(시작할 때와 못 읽은 것을 다시 읽을 때)와 쓰기(바뀌었을 때만), 저장해 둔 표시를 지금 상태에 맞추는 일을 맡는다
import type { OrcaWorkerApi } from 'orca/worker'
import { CLOSED_MAX, parseClosed, type Closed } from '../closed'
import { addVisit, mergeVisits, parseVisits, type Visit } from '../frequent'
import { MAX_PINS, parsePins, PINS_KEY, type Pin } from '../pins'
import type { AgentState, Row } from '../sessions'
import type { Core } from './core'

/** 완료를 확인한 세션: key → 확인한 시각 (0.12.0 까지는 key 배열로 저장했다) */
const DISMISSED = 'dismissed'
/** 사람이 × 로 지운 세션: key → 지운 시각 (0.12.0 까지는 그 완료의 since 를 적었다. 다시 일하면 다시 보인다) */
const HIDDEN = 'hidden'
/** 실패·중단으로 끝난(멈춤) 세션: key → 그 완료를 멈춤으로 안 시각. Orca 목록(agents.list)에는 어떻게 끝났는지가 없어,
 *  다시 시작한 뒤에는 이 표시로 되살린다 (다시 일하면 지운다) */
const STOPPED = 'stopped'
/** 채팅 행 key → Orca 의 paneKey (이벤트로만 알 수 있다). 워커가 다시 시작해도 채팅 이름이 바로 붙게 저장한다 */
const PANES = 'panes'
/** 최근에 닫은 세션 (패널 맨 아래 칸, src/closed.ts). 워커가 다시 시작해도 남게 저장한다 */
const CLOSED = 'closed'
/** 폴더를 연 기록 (자주 연 폴더 칸, src/frequent.ts) */
const VISITS = 'visits'

type Saved = Parameters<OrcaWorkerApi['storage']['set']>[1]

export type Store = ReturnType<typeof createStore>

export function createStore(core: Core) {
  const { orca, rows } = core
  const store = {
    dismissed: new Map<string, number>(),
    hidden: new Map<string, number>(),
    stops: new Map<string, number>(),
    /** 최근에 닫은 세션 (storage 'closed'). 새로 닫은 것이 맨 앞 */
    closed: [] as Closed[],
    /** 폴더를 연 기록 (storage 'visits'). 방금 연 것이 맨 앞 */
    visits: [] as Visit[],
    /** 책갈피 (storage 'pins', src/pins.ts). 꽂은 순서. 세션 id 로 기억한다 */
    pins: [] as readonly Pin[]
  }
  const { hidden } = store
  /** 지난 실행에서 저장해 둔 확인함·× 표시 가운데, 지금 상태에도 맞는지 아직 목록과 맞춰 보지 않은 줄 (settleMarks) */
  const unchecked = new Set<string>()
  /** 지난 실행에서 저장해 둔 멈춤 표시 가운데, 지금 상태에도 맞는지 아직 목록과 맞춰 보지 않은 줄 (settleMarks) */
  const uncheckedStops = new Set<string>()
  /** 채팅 행 key → paneKey (storage 'panes') */
  const chatPanes = new Map<string, string>()

  // ── 완료 확인 표시 저장 (바뀌었을 때만) ────────────────────────────────
  /** 저장해 둔 기록 가운데 아직 읽어 내지 못한 것 (시작할 때 저장소 읽기가 실패했다). 못 읽은 기록은 저장하지 않는다:
   *  이번 실행에서 생긴 것만으로 저장해 둔 것을 덮게 된다. 다시 읽기(sync)마다 다시 읽어, 읽히면 그 사이 생긴 것과 합친다 (설정의 prefsRead 와 같다) */
  const unloaded = new Set<string>([DISMISSED, HIDDEN, STOPPED, PANES, CLOSED, VISITS, PINS_KEY])
  /** 못 읽은 기록이 있는 동안 이번 실행에서 상태가 바뀐 줄. 뒤늦게 읽힌 옛 표시를 이 줄에는 붙이지 않는다 (그 표시를 한 뒤에 다시 일했다) */
  const turned = new Set<string>()
  /** 못 읽은 기록이 있는 동안 이번 실행에서 이벤트가 판정(성공이든 실패든)을 알려 준 줄. 상태가 그대로 완료여도, 뒤늦게 읽힌 옛 멈춤 표시를 이 줄에는 붙이지 않는다 (이번 판정이 더 새롭다) */
  const judged = new Set<string>()
  /** 저장할 모양: 키 순서로 늘어놓은 객체 (같은 내용이면 같은 글자가 되게) */
  const byKey = <T>(marks: ReadonlyMap<string, T>) => Object.fromEntries([...marks].sort(([a], [b]) => a.localeCompare(b)))
  /** 저장소의 기록 하나를 바뀌었을 때만 쓴다. 아직 못 읽은 기록이면 쓰지 않고 value 도 부르지 않는다 (unloaded) */
  const record = (key: string) => {
    let last = ''
    return {
      /** 저장돼 있는 것을 읽었다: 같은 내용은 다시 쓰지 않는다 */
      loaded(value: unknown): void {
        last = JSON.stringify(value)
      },
      save(value: () => Saved): void {
        if (unloaded.has(key)) return
        const now = value()
        const sig = JSON.stringify(now)
        if (sig === last) return
        last = sig
        orca.storage.set(key, now).catch(() => {
          if (last === sig) last = ''
        })
      }
    }
  }
  const records = { dismissed: record(DISMISSED), hidden: record(HIDDEN), stops: record(STOPPED), panes: record(PANES), closed: record(CLOSED), visits: record(VISITS) }
  /** 목록에서 사라진 세션의 것을 버린다 */
  const prune = (marks: Map<string, unknown>): void => {
    for (const key of [...marks.keys()]) if (!rows.has(key)) marks.delete(key)
  }
  const saveDismissed = () => records.dismissed.save(() => byKey(store.dismissed))
  const saveStops = () => records.stops.save(() => byKey(store.stops))
  const saveClosed = () => records.closed.save(() => store.closed)
  /** complete: 모든 워크스페이스를 다 읽어 낸 뒤에만 사라진 세션 표시를 버린다 (일부만 읽힌 때 버리면 안 됨) */
  const saveHidden = (complete = false) =>
    records.hidden.save(() => {
      if (complete) prune(hidden)
      return byKey(hidden)
    })
  /** complete: saveHidden 과 같다 (사라진 행의 paneKey 를 버린다) */
  const savePanes = (complete = false) =>
    records.panes.save(() => {
      if (complete) prune(chatPanes)
      return byKey(chatPanes)
    })
  /** 그 세션을 칸에서 뺀다 (다시 열었거나 ×, 또는 목록·이벤트로 다시 나타났다). 뺐으면 true */
  const dropClosed = (sessionId: string): boolean => {
    const next = store.closed.filter((c) => c.sessionId !== sessionId)
    if (next.length === store.closed.length) return false
    store.closed = next
    saveClosed()
    return true
  }

  /** 마지막으로 센 워크스페이스. 그곳을 계속 보고 있는 동안은 다시 세지 않는다 */
  let counted: string | undefined
  /** 보고 있는 워크스페이스가 바뀌었으면 그 폴더를 연 것으로 센다 (봇은 세지 않는다).
   *  Orca 가 알려 준 id 가 목록의 것과 다르거나 없으면(focusedKeys 와 같은 까닭) 그 화면의 터미널이 있는 줄, 그것도 없으면 목록에 하나뿐인 같은 이름으로 찾는다.
   *  아직 목록에 없는 워크스페이스(첫 sync 전, 막 만든 것)는 sync 가 목록을 읽은 뒤 다시 불러 센다 */
  const countVisit = (): void => {
    const { focus, names } = core
    if (!focus) return
    const row = [...rows.values()].find((r) => r.terminalId && focus.terminals.some((x) => x.id === r.terminalId))
    const named = [...names].filter(([, name]) => name === focus.name)
    const id = [focus.workspaceId, row?.workspaceId, named.length === 1 ? named[0][0] : null].find((x) => !!x && names.has(x))
    if (!id || id === counted) return
    counted = id
    const folder = core.folders.find((f) => f.workspaces.some((w) => w.id === id))
    if (!folder) return
    store.visits = addVisit(store.visits, folder.key, id, Date.now())
    records.visits.save(() => store.visits)
  }

  /** 책갈피를 꽂은 세션들 */
  const pinnedIds = () => new Set(store.pins.map((p) => p.sessionId))

  /** 사람이 방금 한 표시를 적는다. 그 완료 시각(Orca 가 적은 것)이 이 컴퓨터의 시계보다 앞서 있으면 그 시각으로 둔다 (settleMarks) */
  const mark = (marks: Map<string, number>, row: Row) => {
    unchecked.delete(row.key)
    marks.set(row.key, Math.max(Date.now(), row.since))
  }

  /**
   * 목록이 알려 준 상태와 그 시작 시각(stateStartedAt)에 확인함·×·멈춤 표시를 맞춘다 (이벤트에는 시작 시각이 없어 목록을 읽을 때 한다).
   * - 지난 실행에서 저장해 둔 표시는 그 표시를 한 때의 완료에만 맞는다. 워커가 꺼져 있던 사이 세션이 다시 일했으면
   *   (지금 완료가 아니거나, 표시한 뒤에 새로 끝났으면) 버린다. 줄마다 한 번만 가리고, 켜져 있는 동안의 변화는 apply 가 본다.
   * - 이번 실행에서 한 표시인데 완료 시각이 그보다 뒤로 적혀 있으면 시계가 어긋난 것이다. 표시 시각은 이 컴퓨터의 시계로 적고
   *   완료 시각은 Orca 가 적는데, 원격 세션의 완료 시각은 그쪽 컴퓨터의 시계다 → 표시 시각을 그 완료 시각으로 올려 둔다.
   *   안 그러면 다음에 다시 시작했을 때 같은 완료를 "표시한 뒤의 새 완료"로 잘못 보고 표시를 버린다.
   * 시계가 어긋난 원격 세션에 남는 한계: 이벤트로 안 완료를 표시하고 다음 목록 읽기 전에 다시 시작하면 그쪽 시계가 앞설 때 표시가
   * 한 번 풀릴 수 있고, 그쪽 시계가 늦으면 표시한 직후의 새 완료를 알아채지 못할 수 있다 (뒤의 것은 0.12.0 까지의 동작과 같다).
   * 돌려주는 값: 지난 실행의 표시가 이 완료에 맞았으면 그 표시의 시각 (없으면 undefined). 그 시각까지의 완료는 같은 완료다 (listedDone)
   */
  const settleMarks = (key: string, state: AgentState, startedAt: number): number | undefined => {
    const stored = unchecked.delete(key)
    const storedStop = uncheckedStops.delete(key)
    let cover: number | undefined
    for (const marks of [hidden, store.dismissed, store.stops]) {
      const markedAt = marks.get(key)
      if (markedAt === undefined) continue
      if (state === 'done' && startedAt <= markedAt) {
        if (marks === store.stops ? storedStop : stored) cover = Math.max(cover ?? markedAt, markedAt)
        continue
      }
      if (state === 'done' && !(marks === store.stops ? storedStop : stored)) {
        marks.set(key, startedAt)
        continue
      }
      marks.delete(key)
      const row = rows.get(key)
      if (marks === store.dismissed && row?.dismissed) rows.set(key, { ...row, dismissed: false })
      if (marks === store.stops && row?.stopped) {
        // 꺼져 있던 사이의 새 완료는 어떻게 끝났는지 알 수 없다 → 완료로 둔다
        const { stopped: _s, ...rest } = row
        rows.set(key, rest)
      }
    }
    return cover
  }

  /** 0.12.0 까지의 저장값인가: 확인함이 key 배열이고(확인한 시각이 없다), × 에는 그 완료를 처음 안 시각이 적혀 있다 */
  let legacy = false
  /** 저장소에서 읽은 값 → key → 시각 (모양이 틀린 것은 버린다) */
  const marksOf = (v: unknown): Map<string, number> =>
    new Map(v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number') : [])
  /** 저장해 둔 표시를 지금 가진 것에 합친다. 시작할 때는 가진 것도 줄도 없어 그대로 읽는 것과 같다.
   *  뒤늦게 읽혔을 때: 이번 실행에서 한 표시가 있으면 그것을 두고, 그 줄이 이번 실행에서 다시 일했으면(지금 완료가 아니거나 상태가 바뀐 적이 있으면)
   *  옛 표시는 버린다. 옛 멈춤은 이번 실행에서 판정을 받은 줄에도 붙이지 않는다 (judged). 남긴 것은 아직 목록과 맞춰 보지 않은 것으로 두고(pending → settleMarks), 이미 있는 줄에는 flag 를 켠다 (apply 가 표시를 지우지 않게) */
  const adopt = (marks: Map<string, number>, saved: ReadonlyMap<string, number>, pending: Set<string>, flag?: 'dismissed' | 'stopped') => {
    for (const [key, at] of saved) {
      if (marks.has(key)) continue
      const row = rows.get(key)
      if (row && (row.state !== 'done' || turned.has(key) || (flag === 'stopped' && judged.has(key)))) continue
      marks.set(key, at)
      pending.add(key)
      if (row && flag) rows.set(key, { ...row, [flag]: true })
    }
  }
  /** 저장해 둔 기록 하나를 읽어 들인다 (시작할 때, 그리고 그때 못 읽은 것을 다시 읽을 때) */
  const loaders: Record<string, (v: unknown) => void> = {
    [DISMISSED]: (v) => {
      if (Array.isArray(v)) {
        legacy = true // records 에 알리지 않는다 → 다음 저장 때 새 형식으로 쓴다
        // 옛 저장값에는 시각이 없다 → 읽은 때를 표시한 시각으로 둔다
        return adopt(store.dismissed, new Map(v.filter((x): x is string => typeof x === 'string').map((k) => [k, Date.now()])), unchecked, 'dismissed')
      }
      const saved = marksOf(v)
      records.dismissed.loaded(byKey(saved))
      adopt(store.dismissed, saved, unchecked, 'dismissed')
    },
    [HIDDEN]: (v) => {
      const saved = marksOf(v)
      records.hidden.loaded(byKey(saved))
      adopt(hidden, saved, unchecked)
    },
    [STOPPED]: (v) => {
      const saved = marksOf(v)
      records.stops.loaded(byKey(saved))
      adopt(store.stops, saved, uncheckedStops, 'stopped')
    },
    [PANES]: (v) => {
      const saved = new Map<string, string>()
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        for (const [k, p] of Object.entries(v)) if (typeof p === 'string' && p && p !== k) saved.set(k, p)
      }
      records.panes.loaded(byKey(saved))
      for (const [k, p] of saved) if (!chatPanes.has(k)) chatPanes.set(k, p) // 이번 실행의 이벤트로 알게 된 것이 더 새롭다
    },
    [CLOSED]: (v) => {
      const max = CLOSED_MAX + MAX_PINS // 책갈피를 꽂은 것은 칸의 개수에 치지 않는다 (recordClosed). 보일 개수는 snapshot 이 맞춘다
      const saved = parseClosed(v, max)
      records.closed.loaded(saved)
      store.closed = parseClosed([...store.closed, ...saved], max) // 이번 실행에서 닫은 것과 합친다 (최근 순, 같은 세션은 나중 것, 개수 제한)
    },
    [VISITS]: (v) => {
      const saved = parseVisits(v)
      records.visits.loaded(saved)
      store.visits = mergeVisits(store.visits, saved) // 이번 실행에서 센 것과 합친다
      records.visits.save(() => store.visits)
    },
    [PINS_KEY]: (v) => {
      store.pins = parsePins(v)
    }
  }
  /** 못 읽으면 unloaded 에 남는다 (저장하지 않고, 다음 다시 읽기 때 다시 읽는다) */
  const load = (key: string): Promise<void> =>
    orca.storage.get(key).then((v) => {
      if (unloaded.delete(key)) loaders[key](v)
    })

  /** 옛 저장값의 시각은 목록의 완료 시각과 견줄 수 없다 → 읽은 때를 표시한 시각으로 둔다
   *  (그때까지 끝난 것의 표시는 그대로 두고, 그 뒤의 완료부터 가린다) */
  const settleBoot = () => {
    const now = Date.now()
    if (legacy) for (const marks of [store.dismissed, hidden]) for (const key of marks.keys()) marks.set(key, now)
    for (const key of [...store.dismissed.keys(), ...hidden.keys()]) unchecked.add(key)
    for (const key of store.stops.keys()) uncheckedStops.add(key)
  }

  return Object.assign(store, {
    chatPanes, unloaded, turned, judged, uncheckedStops, mark, settleMarks,
    saveDismissed, saveHidden, saveStops, savePanes, saveClosed, dropClosed, countVisit, pinnedIds, load, settleBoot
  })
}
