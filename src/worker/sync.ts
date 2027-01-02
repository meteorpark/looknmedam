// 전체 다시 읽기(sync): 모든 워크스페이스의 에이전트를 읽어 목록을 맞춘다
import type { HostResult } from 'orca/host'
import { liveClosed } from '../closed'
import { foldersOf } from '../frequent'
import type { Row } from '../sessions'
import type { Candidate, Closing } from './closing'
import { isBotPath, isWaiting, projectOf, type Core, type Workspace } from './core'
import type { Folders } from './folders'
import type { List } from './list'
import type { Pins } from './pins'
import type { Prefs } from './prefs'
import type { Rows } from './rows'
import type { Screens } from './screens'
import type { Seen } from './seen'
import type { Store } from './store'
import type { Tabs } from './tabs'
import { timerSlot } from './time'
import { goodTitle, type Titles } from './titles'

type Agent = HostResult<'agents.list'>['agents'][number]

/** 워크스페이스 변경 이벤트가 몰릴 때 다시 읽기를 미루는 시간 */
const SYNC_DEBOUNCE_MS = 1_000
/** 쉬는(inactive·터미널 0개) 워크스페이스까지 모두 읽는 간격. 채팅 창만 있는 워크스페이스가 이렇게 보인다 */
const IDLE_SWEEP_MS = 120_000

export type Sync = ReturnType<typeof createSync>

export function createSync(
  core: Core, store: Store, parts: { pins: Pins; list: List; tabs: Tabs; screens: Screens; rows: Rows; seen: Seen; closing: Closing; titles: Titles; prefs: Prefs; folders: Folders }, boot: Promise<void>
) {
  const { orca, rows, names, projects, projectIds, bots, workspaceInfo, sessionAlias, lastSession, sessionAt, sessionUnsure, knowSession, touchedGen, removedWorkspaces, minor, logError } = core
  const { settleMarks, dropClosed, saveDismissed, saveHidden, saveStops, savePanes, saveClosed, countVisit, unloaded, turned, judged, load } = store
  const { tabs, screens, folders } = parts
  const { openedPins, checkOpenedPins, refreshPins } = parts.pins
  const { publish } = parts.list
  const { apply, forget, listedDone, mainVerdicts } = parts.rows
  const { seenCheck } = parts.seen
  const { closedCandidate, recordClosed, hasPending } = parts.closing
  const { loadSessionTitles, historyTitleOf } = parts.titles
  const { rereadPrefs } = parts.prefs
  let idleSweepAt = 0
  let syncStats = { total: 0, read: 0, idle: 0, failed: 0 }
  let lastSyncAt: number | null = null
  /** 워크스페이스 목록을 읽는다. 못 읽으면 null (이번 다시 읽기는 여기서 그친다) */
  const readWorkspaces = async (): Promise<readonly Workspace[] | null> => {
    try {
      const res = minor() >= 7
        ? await orca.host.call('workspace.list', { includeStatus: true })
        : await orca.host.call('workspace.list')
      core.listedAll = !(res as { truncated?: boolean }).truncated
      return res.workspaces
    } catch (e) {
      logError(`workspace.list 실패: ${(e as Error).message}`)
      return null
    }
  }
  /** 읽은 워크스페이스의 이름·프로젝트를 기억한다 */
  const learnWorkspaces = (workspaces: readonly Workspace[]): void => {
    names.clear()
    projects.clear()
    projectIds.clear()
    bots.clear()
    for (const w of workspaces) {
      names.set(w.id, w.name)
      const project = projectOf(w)
      if (project) projects.set(w.id, project)
      if (w.projectId) projectIds.set(w.id, w.projectId)
      if (isBotPath(w.path)) bots.add(w.id)
    }
    folders.learnWorkspaces(workspaces)
    core.folders = foldersOf(workspaces, (w) => bots.has(w.id))
    countVisit()
    // 최근에 닫은 세션: 하루가 지난 것과, 지운 워크스페이스의 것(다시 열 곳이 없다)은 뺀다
    store.closed = liveClosed(store.closed, Date.now()).filter((c) => !core.listedAll || names.has(c.workspaceId))
  }
  /** 이번에 에이전트를 읽을 워크스페이스들 (undefined = 지금 보는 곳). missing: 잘린 목록에 빠졌지만 줄이 있는 워크스페이스 */
  const pickTargets = (workspaces: readonly Workspace[]): { targets: (string | undefined)[]; missing: string[] } => {
    // 워크스페이스별 조회는 host API 1.10 부터. 그 전에는 지금 보는 워크스페이스만.
    // Orca 채팅 창만 있는 워크스페이스는 상태가 inactive·터미널 0개로 와서 빈 워크스페이스와 구별되지 않는다.
    // 그래서 쉬는 워크스페이스도 2분마다(처음 한 번 포함) 모두 읽고, 그 사이에는
    // 일하는 워크스페이스와 이미 줄이 있는(이벤트로 생긴 것 포함) 워크스페이스만 읽는다
    const known = new Set([...rows.values()].map((r) => r.workspaceId))
    const sweepIdle = Date.now() - idleSweepAt >= IDLE_SWEEP_MS
    if (sweepIdle) idleSweepAt = Date.now()
    // 워크스페이스 목록이 잘려 왔으면(truncated), 거기 빠졌지만 줄이 있는 워크스페이스는 없어진 것이 아니다 → 따로 읽어 본다 (못 읽으면 그 줄을 그대로 둔다)
    // 지웠다고 확인된 것(removedWorkspaces)은 읽지 않는다: 그 줄은 dropGone 이 거둔다
    for (const id of removedWorkspaces) if (names.has(id)) removedWorkspaces.delete(id)
    const missing = core.listedAll ? [] : [...known].filter((id): id is string => !!id && !names.has(id) && !removedWorkspaces.has(id))
    const targets: (string | undefined)[] = minor() >= 10
      ? workspaces
          .filter((w) => sweepIdle || core.unread.has(w.id) || !w.status || w.status.state !== 'inactive' || w.status.terminalCount > 0 || known.has(w.id))
          .map((w) => w.id)
          .concat(missing)
      : [undefined]
    syncStats = {
      total: workspaces.length,
      read: targets.length,
      idle: workspaces.filter((w) => w.status?.state === 'inactive' && !w.status.terminalCount).length,
      failed: 0
    }
    return { targets, missing }
  }

  /** 다시 읽기 한 번에서 모으는 것 */
  type Pass = {
    /** 이번 다시 읽기의 세대 */
    gen: number
    tabNames: ReturnType<Tabs['namesNow']>
    /** 목록에 있던 줄 */
    seen: Set<string>
    /** 못 읽은 워크스페이스 */
    failed: Set<string | null>
    /** 제목을 세션 기록에서 찾아야 하는 워크스페이스 */
    missingTitle: Set<string>
  }
  /** 목록이 알려 준 에이전트 하나를 그 줄에 반영한다 */
  const mergeAgent = (a: Agent, workspaceId: string | undefined, pass: Pass): void => {
    const key = a.terminalId ?? (a.sessionId ? `s:${a.sessionId}` : `${workspaceId ?? 'focused'}:${a.agent ?? '?'}`)
    pass.seen.add(key)
    if (a.sessionId) {
      sessionAlias.set(a.sessionId, key)
      knowSession(key, a.sessionId, a.stateStartedAt)
      dropClosed(a.sessionId) // 닫힌 줄 칸에 있던 세션이 다시 돈다 (깨운 워크스페이스, 다른 곳에서 이어 엶)
    } else if (a.agent && rows.get(key)?.agent && rows.get(key)?.agent !== a.agent) {
      lastSession.delete(key) // 같은 탭에서 다른 에이전트를 띄웠다: 앞 에이전트의 세션이 아니다
    } else if (a.stateStartedAt > (sessionAt.get(key) ?? Infinity)) {
      sessionUnsure.add(key)
    }
    // 확인함·× 표시를 목록이 알려 준 상태에 맞춘다.
    // 이벤트로 먼저 알게 된 상태와 목록이 다르면(목록이 더 옛 것일 수 있다) 다음 바퀴로 미룬다
    const live = rows.get(key)
    const cover = !live || live.state === a.state ? settleMarks(key, a.state, a.stateStartedAt) : undefined
    const prev = rows.get(key)
    const chat = !a.terminalId // 터미널이 없는 에이전트 = Orca 채팅 창
    if (a.sessionId && historyTitleOf(a.sessionId) === undefined && (chat || !goodTitle(a.title, a.agent ?? null))) pass.missingTitle.add(workspaceId ?? '')
    // 상태와 상관없는 정보(이름·제목·에이전트 종류): 이벤트는 이것을 모르므로 조회 결과로 채운다
    // 옛 Orca(host API 1.10 전)는 워크스페이스를 지정하지 않고 읽으므로, 이벤트로 알게 된 워크스페이스 id 로 이름을 찾는다
    const wsId = workspaceId ?? prev?.workspaceId ?? null
    // Orca 탭 줄에 보이는 이름 (사람이 바꾼 탭 이름 포함). 터미널은 배치 정보에서, 채팅은 이벤트로 알게 된 paneKey 로 찾는다.
    // 못 읽었거나 paneKey 를 모르면 '' → 아래 순서대로 0.15.1 과 같은 제목
    const tabTitle = a.terminalId
      ? goodTitle(pass.tabNames.terminal(a.terminalId), a.agent ?? null)
      : goodTitle(pass.tabNames.chat(key), a.agent ?? null)
    const meta = {
      ...workspaceInfo(wsId, prev),
      // 제목을 모르면 빈 값으로 두고, 화면에서 언어에 맞춰 채운다 (displayTitle)
      title:
        a.task?.title ||
        tabTitle ||
        // 세션 기록 제목은 채팅 창 에이전트에만 (터미널 줄은 터미널 제목이 더 정확하다)
        (chat && a.sessionId && goodTitle(historyTitleOf(a.sessionId), a.agent ?? null)) ||
        // agents.list 의 title (창이 올라와 있으면 터미널 제목, 쉬고 있으면 탭 이름). 탭 이름은 위의 tabTitle 이 먼저 맡는다
        goodTitle(a.title, a.agent ?? null) ||
        // 탭 제목이 "Claude Code" 같은 기본값이면 세션 기록 제목(대화 이름·첫 메시지)으로 채운다
        (a.sessionId && goodTitle(historyTitleOf(a.sessionId), a.agent ?? null)) ||
        goodTitle(prev?.title, a.agent ?? null) ||
        '',
      agent: a.agent ?? null
    }
    // 이번 sync 가 도는 사이 이벤트가 바꾼 줄, 또는 이벤트가 이미 더 새 상태를 알려 준 줄은
    // 상태는 그대로 두고 이름·제목만 맞춘다 (계속 일하는 세션은 매번 이벤트가 와서, 안 그러면 제목을 영영 못 받는다)
    // 화면을 보고 작업 중으로 바꿔 둔 줄: Orca 는 허용한 도구가 끝날 때까지 그 승인 대기를 그대로 준다.
    // 알아챈 때보다 먼저 시작된 대기는 따르지 않고, 그 뒤에 시작된 새 대기만 따른다
    const resumedAt = screens.resumedAt(key)
    const sameWait = resumedAt !== undefined && isWaiting(a.state) && a.stateStartedAt <= resumedAt
    if (
      prev &&
      (sameWait || touchedGen.get(key) === pass.gen || (touchedGen.has(key) && a.state !== prev.state && a.stateStartedAt < prev.since))
    ) {
      const kept: Row = { ...prev, ...meta, ...(chat ? { chat: true } : {}) }
      delete kept[meta.bot ? 'projectId' : 'bot'] // 앞의 줄에만 있던 것이 남지 않게: 봇이면 프로젝트가 없고, 봇이 아니면 봇 표시가 없다
      rows.set(key, kept)
      return
    }
    // 목록이 앞서 알려 준 완료보다 뒤에 시작된 완료 = 그 사이 다시 일하고 새로 끝났다 (작업 중 이벤트를 받지 못했다) → 확인함·×·멈춤을 풀고 새 완료로 올린다.
    // 두 시각 모두 Orca 가 그 세션에 적은 것이라 서로 견줄 수 있다 (이벤트를 받은 시각이나 이 컴퓨터의 시계와는 견주지 않는다: 원격 세션은 시계가 다르다)
    // 같은 완료에 머무는 동안에는 그 시각을 뒤로 물리지 않는다: 목록이 같은 완료의 시각을 앞뒤로 달리 주면(뒤로 갔다가 제자리로) 새 완료로 잘못 본다.
    // 지난 실행의 표시가 맞은 완료는 그 표시의 시각까지 같은 완료다 (settleMarks 가 그렇게 가렸다)
    // 터미널 id 도 세션 id 도 없이 올라온 채팅은 견주지 않는다 (0.25.0 과 같게 둔다): 같은 종류가 한 key 에 겹쳐 있어, 다른 채팅의 완료 시각과 견주게 된다
    const listedAt = listedDone.get(key)
    const fresh = a.state === 'done' && listedAt !== undefined && a.stateStartedAt > listedAt
    if (a.state !== 'done') {
      if (prev?.state === 'done') mainVerdicts.delete(key) // 다시 일한다 → 앞 완료에 온 판정은 버린다
    } else if (a.terminalId || a.sessionId) listedDone.set(key, Math.max(a.stateStartedAt, listedAt ?? a.stateStartedAt, cover ?? a.stateStartedAt))
    apply(
      {
        key,
        terminalId: a.terminalId ?? null, // 빠져 오면 undefined 가 되어 Orca 가 응답을 거절한다
        workspaceId: wsId,
        ...meta,
        state: a.state,
        since: a.stateStartedAt,
        dismissed: false,
        chat
      },
      fresh
    )
  }
  /** 목록에 없는 줄을 거둔다. 닫힌 세션일 수 있는 것을 돌려준다 */
  const dropGone = (pass: Pass): Candidate[] => {
    const gone: Candidate[] = []
    for (const [key, row] of [...rows]) {
      if (pass.seen.has(key) || touchedGen.get(key) === pass.gen || pass.failed.has(row.workspaceId)) continue
      if (pass.failed.has(null) && (row.workspaceId === null || minor() < 10)) continue // 옛 Orca 는 한 번에 읽으므로 실패하면 모두 둔다
      const candidate = closedCandidate(row) // 세션 id 는 forget 이 지우므로 먼저 챙긴다
      if (candidate) gone.push(candidate)
      forget(key)
    }
    return gone
  }

  /** 모든 워크스페이스를 다시 읽어 목록을 맞춘다. 닫힌 터미널은 빠진다 */
  const syncOnce = async () => {
    await tabs.readForSync()
    if (core.stopped) return
    // 이벤트를 "이번 sync 중에 건드림"으로 보는 구간은 명령 읽기 뒤부터 (0.15.1 과 같게)
    const pass: Pass = { gen: ++core.gen, tabNames: tabs.namesNow(), seen: new Set(), failed: new Set(), missingTitle: new Set() }
    const workspaces = await readWorkspaces()
    if (!workspaces || core.stopped) return
    learnWorkspaces(workspaces)
    const { targets, missing } = pickTargets(workspaces)
    // 옛 Orca(host API 1.10 전)는 워크스페이스를 골라 읽지 못한다 → 잘린 목록에 빠진 것은 못 읽은 것으로 둔다
    if (minor() < 10) for (const id of missing) pass.failed.add(id)
    for (const workspaceId of targets) {
      let agents
      try {
        agents = (await orca.host.call('agents.list', workspaceId ? { workspaceId } : {})).agents
      } catch {
        pass.failed.add(workspaceId ?? null) // 못 읽은 워크스페이스의 줄은 지우지 않고 둔다
        continue
      }
      if (core.stopped) return
      for (const a of agents) mergeAgent(a, workspaceId, pass)
    }
    const gone = dropGone(pass)
    syncStats.failed = pass.failed.size
    core.unread = pass.failed
    lastSyncAt = Date.now()
    if (pass.missingTitle.size) loadSessionTitles(new Set([...pass.missingTitle].filter(Boolean)))
    void screens.refreshPreviews()
    void screens.checkBackground() // 다시 읽기(20초)마다 불리지만, 한 터미널은 1분에 한 번만 읽는다
    screens.watchWaits()
    // 저장해 둔 확인 표시는 모두 읽어 낸 때에만 거른다 (일부만 읽힌 상태로 거르면 지워지면 안 될 것까지 지워진다).
    // 워크스페이스 목록이 잘려 온 때도 일부만 읽힌 것이다: 거기 빠진 워크스페이스의 세션은 아직 줄이 없을 수 있다
    const complete = core.listedAll && pass.failed.size === 0
    if (complete) {
      store.dismissed = new Map([...store.dismissed].filter(([k]) => rows.has(k)))
      store.stops = new Map([...store.stops].filter(([k]) => rows.has(k)))
    }
    saveDismissed()
    saveHidden(complete)
    saveStops()
    savePanes(complete)
    // 빠진 터미널 줄 가운데 터미널까지 닫힌 것을 칸에 넣는다 (Orca 에 터미널 목록을 묻는다. 빠진 줄이 없으면 묻지 않는다)
    if (gone.length || hasPending()) await recordClosed(gone)
    if (openedPins.size) await checkOpenedPins()
    await folders.readProjects() // 프로젝트 폴더 줄의 실제 경로 (#28). 2분에 한 번, 또는 처음 보는 프로젝트가 있을 때만 묻는다
    if (core.stopped) return
    saveClosed()
    refreshPins()
    publish()
    tabs.watchFront()
  }

  let running: Promise<void> | null = null
  let again = false
  /** 다시 읽기. 이미 돌고 있으면 끝난 뒤 한 번만 더 돈다 */
  const sync = (): Promise<void> => {
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      await boot
      do {
        again = false
        if (!core.prefsRead) await rereadPrefs().catch(() => {})
        // 시작할 때 못 읽은 기록도 다시 읽어 본다. 목록을 맞추기 전에 읽어, 되살린 표시를 이번 목록에 바로 맞춘다 (settleMarks)
        if (unloaded.size) await Promise.allSettled([...unloaded].map(load))
        if (!unloaded.size) {
          turned.clear()
          judged.clear()
        }
        await syncOnce()
        core.ready = true
        seenCheck()
      } while (again && !core.stopped)
    })().finally(() => {
      running = null
    })
    return running
  }
  /** 지금 도는 sync 만 기다린다 (뒤에 줄 선 것까지 기다리지 않음) */
  const settled = () => running ?? boot

  const soon = timerSlot()
  const syncSoon = () => {
    if (soon.pending || core.stopped) return
    soon.set(() => void sync(), SYNC_DEBOUNCE_MS)
  }

  return { sync, syncSoon, settled, stats: () => ({ syncStats, lastSyncAt }), stop: soon.stop }
}
