// Orca 가 알려 오는 이벤트를 목록에 반영한다
import { removedKeys, withoutFolds } from '../groups'
import { stopVerdict, type AgentState, type Focus } from '../sessions'
import { isWaiting, type Core } from './core'
import type { Boot } from './boot'
import type { List } from './list'
import type { Prefs } from './prefs'
import type { Rows } from './rows'
import type { Screens } from './screens'
import type { Seen } from './seen'
import type { Store } from './store'
import type { Sync } from './sync'
import type { Tabs } from './tabs'
import { mono } from './time'
import { goodTitle } from './titles'

/** 같은 pane 의 이벤트가 앞서 받은 것보다 이 시간 안쪽으로 앞선 시각이면 늦게 도착한 옛 이벤트로 보고 버린다.
 *  이보다 더 앞선 시각이면 늦은 것이 아니라 컴퓨터 시각이 뒤로 맞춰진 것이다 → 받는다 (안 그러면 그 차이만큼 이벤트를 모두 버린다) */
const LATE_EVENT_MS = 60_000

export function listenEvents(
  core: Core, store: Store, parts: { boot: Boot; list: List; tabs: Tabs; screens: Screens; rows: Rows; seen: Seen; prefs: Prefs; sync: Sync }
): void {
  const { orca, rows, workspaceInfo, paneAlias, paneHeard, sessionAlias, touchedGen, removedWorkspaces, knowSession, logError } = core
  const { chatPanes, countVisit, dropClosed, savePanes, saveDismissed, saveStops } = store
  const { boot, screens, prefs } = parts
  const { publish } = parts.list
  const { apply, mainVerdicts } = parts.rows
  const { syncSoon } = parts.sync
  const { seenCheck } = parts.seen
  const { layoutNow } = parts.tabs
  const { refreshPreviews, watchWaits } = screens
  // ── 이벤트 ─────────────────────────────────────────────────────────────
  orca.events.on('agent.status.changed', function onStatus(e): void {
    if (core.stopped) return
    if (boot.defer(() => onStatus(e))) return
    // 늦게 도착한 옛 이벤트(이 pane 이 이미 알려 온 것보다 앞선 시각)는 버린다: 옛 상태로 지금 상태를 덮거나(멈춤 → 승인 대기), 알리거나,
    // 옛 연결(pane → 터미널)로 줄을 옮기지 않게, 연결과 상태를 건드리기 전에 가린다. 시각은 모두 Orca 가 이벤트를 받은 때라 서로 견줄 수 있다
    const heard = paneHeard.get(e.paneKey)
    if (heard !== undefined && e.receivedAt < heard && heard - e.receivedAt <= LATE_EVENT_MS) return
    paneHeard.set(e.paneKey, e.receivedAt)
    if (e.terminalId) paneAlias.set(e.paneKey, e.terminalId)
    const key =
      e.terminalId ??
      paneAlias.get(e.paneKey) ??
      (e.sessionId ? sessionAlias.get(e.sessionId) ?? `s:${e.sessionId}` : undefined) ??
      e.paneKey
    if (e.sessionId) {
      sessionAlias.set(e.sessionId, key)
      knowSession(key, e.sessionId, e.receivedAt)
      if (dropClosed(e.sessionId)) publish() // 닫힌 줄 칸에 있던 세션이 다시 돈다 (아래에서 일찍 끝나는 경우에도 패널에 보낸다)
    }
    // 터미널 id 없이 온 이벤트(채팅)로만 행 key 와 Orca 의 paneKey 를 정확히 이을 수 있다 → 채팅 탭 이름을 찾을 때 쓴다
    if (!e.terminalId && !paneAlias.has(e.paneKey) && !rows.get(key)?.terminalId && key !== e.paneKey && chatPanes.get(key) !== e.paneKey) {
      chatPanes.set(key, e.paneKey)
      savePanes()
    }
    touchedGen.set(key, core.gen)
    const workspaceId = e.workspaceListId ?? e.workspaceId
    const prev = rows.get(key)
    // 메인 에이전트가 실패·중단으로 끝났는지 (합친 상태가 완료일 때 '멈춤'으로 보인다). 판정이 안 실렸으면 undefined
    const verdict = stopVerdict(e.mainAgent)
    // 메인 에이전트가 다시 일하거나 줄이 완료에서 벗어나면(새 턴) 앞의 판정은 버리고, 판정이 실려 왔으면 적어 둔다 (줄이 새로 완료가 될 때 apply 가 쓴다)
    if ((e.mainAgent && e.mainAgent.state !== 'done') || (prev?.state === 'done' && e.state !== 'done')) mainVerdicts.delete(key)
    if (verdict !== undefined) mainVerdicts.set(key, verdict)
    // 화면을 보고 작업 중으로 바꿔 둔 줄에 승인 대기가 또 왔다. Orca 는 훅이 올 때마다 상태를 그대로 다시 알리므로
    // (허용한 도구가 도는 동안의 서브에이전트·병렬 도구 훅 등) 이 이벤트만으로는 새 승인인지 알 수 없고,
    // 이벤트에는 그 대기가 시작된 시각도 없다 → 상태는 그대로 두고 화면을 바로 다시 본다.
    // 새 승인 창이 떴으면 화면에서, 새로 시작된 대기면 목록(stateStartedAt)에서 승인 필요로 되돌린다
    if (prev && screens.resumedAt(key) !== undefined && isWaiting(e.state as AgentState)) {
      if (screens.waitAgain(key)) syncSoon()
      return
    }
    apply({
      key,
      terminalId: e.terminalId ?? prev?.terminalId ?? null,
      workspaceId: prev?.workspaceId ?? workspaceId ?? null,
      ...workspaceInfo(workspaceId, prev),
      // 터미널 제목은 자주 바뀐다(스피너 등). 이미 아는 제목(작업 제목)이 있으면 그대로 둔다
      title: prev?.title || goodTitle(e.title, prev?.agent ?? null) || '',
      agent: prev?.agent ?? null,
      // Orca 는 서브에이전트·백그라운드 작업까지 합친 상태(state)와 메인 에이전트만의 상태(mainAgent)를 따로 준다.
      // 메인 에이전트가 턴을 끝내도 서브에이전트가 돌고 있으면 state 는 working 이고 Orca 화면도 그렇게 보인다.
      // agents.list 도 합친 상태를 주므로 이벤트도 그것을 따른다 (mainAgent 를 따르면 일하는 중인데 완료로 보인다)
      state: e.state as AgentState,
      // mainAgent.stateStartedAt 은 메인 에이전트만의 시계라 합친 상태보다 앞설 수 있다 (시각이 거꾸로 가면
      // 늦게 읽힌 목록이 더 새 상태를 덮어쓴다) → 이 상태를 받은 시각을 쓴다
      since: e.receivedAt,
      dismissed: false,
      ...(verdict === undefined ? {} : { stopped: verdict })
    })
    saveDismissed()
    saveStops()
    publish()
    seenCheck()
    void refreshPreviews()
    watchWaits()
  })
  orca.events.on('workspace.changed', (e: { context: { workspaceId?: string; displayName?: string; terminals: { id: string }[] } | null }) => {
    syncSoon()
    // 보고 있는 워크스페이스가 바뀌었을 때만 패널에 바로 알린다 (탭 제목·순서만 바뀐 이벤트는 건너뜀)
    const next: Focus = e.context && { workspaceId: e.context.workspaceId, name: e.context.displayName, terminals: e.context.terminals.map((x) => ({ id: x.id })) }
    const sig = (f: Focus) => JSON.stringify(f && [f.workspaceId ?? null, f.terminals.map((x) => x.id).sort()])
    if (sig(next) === sig(core.focus)) return
    core.focus = next
    core.focusAt = mono()
    countVisit()
    if (core.ready) publish(0) // 첫 sync 전에는 목록이 비어 있다. 그 뒤의 publish() 가 focus 를 읽어 here 를 붙인다
    seenCheck() // 떠난 워크스페이스에서 보고 있던 완료를 내리고, 새로 온 곳의 완료는 머문 뒤에 내린다
    layoutNow() // 새로 본 워크스페이스의 앞 탭 (빠른 확인도 다시 시작한다)
  })
  orca.events.on('workspace.created', (e) => {
    for (const id of [e.workspaceId, e.workspaceListId]) if (id) removedWorkspaces.delete(id)
    syncSoon()
  })
  orca.events.on('workspace.removed', (e) => {
    for (const id of [e.workspaceId, e.workspaceListId]) if (id) removedWorkspaces.add(id)
    syncSoon()
    prefs.changeFolds((folds) => withoutFolds(folds, removedKeys(e))).catch((err) => logError(`접힘 기억 정리 실패: ${(err as Error).message}`))
  })
}
