// 세션을 연다: 그 터미널로 가기, 닫은 세션과 책갈피 이어 열기, 오른쪽 사이드바 여닫기
import type { HostParams } from 'orca/host'
import { t } from '../i18n'
import { displayTitle, oldestWaiting, type Row } from '../sessions'
import { errorCode, type Core } from './core'
import type { List } from './list'
import type { Pins } from './pins'
import type { Rows } from './rows'
import type { Store } from './store'
import type { Sync } from './sync'
import { PANEL_STALE_MS, type Tabs } from './tabs'
import { sleep } from './time'

/** 사이드바를 연 뒤 패널이 다시 신호를 보내기를 기다리는 시간 */
const PANEL_WAIT_MS = 2_000
/** 책갈피를 이어 연 뒤 이 시간까지는 다시 눌러도 그 탭으로만 간다 (에이전트가 뜨는 중에 두 번 열지 않게) */
const OPENED_WAIT_MS = 30_000

export type Open = ReturnType<typeof createOpen>

export function createOpen(core: Core, store: Store, { publish }: List, { layoutNow }: Tabs, { dismissNow }: Rows, { openedPins, pinRow, canResume }: Pins, { settled, syncSoon }: Sync) {
  const { orca, rows, closedOn, logError } = core
  const { dropClosed } = store
  /** 그 세션의 터미널로 이동 (안 되면 워크스페이스를 연다). 열면 완료 표시는 지운다 */
  const openRow = async (row: Row): Promise<boolean> => {
    let opened = false
    try {
      if (row.terminalId) opened = (await orca.host.call('terminal.focus', { terminalId: row.terminalId })).focused
      if (opened) layoutNow() // 그 탭이 앞으로 왔다
      if (!opened && row.workspaceId) {
        await orca.host.call('workspace.open', { workspaceId: row.workspaceId })
        opened = true
      }
    } catch (e) {
      logError(`열기 실패: ${(e as Error).message}`)
    }
    if (opened) dismissNow([row.key])
    return opened
  }

  /**
   * 오른쪽 사이드바를 열고 닫는다. 멈춘 패널은 사이드바를 다시 열어야 새로 뜨므로 그것도 여기서 한다.
   * - 패널 신호가 살아 있고 force 가 아니면: 한 번 뒤집는다 (보통의 열기/닫기)
   * - force(팔레트의 '패널 다시 띄우기')인데 살아 있으면: 먼저 닫고 아래로
   * - 그다음: 뒤집을 때마다 새 패널이 뜨기를 기다린다. 새 패널은 자기가 시작한 시각(mountedAt)을 알려 주므로
   *   어느 뒤집기가 그 패널을 열었는지 알 수 있다. 신호가 늦게 와 그 뒤에 한 번 더 뒤집었으면(=지금 닫힘) 한 번 더 연다.
   *   끝까지 새 패널이 없으면(사이드바에 다른 탭이 떠 있음) 세 번 뒤집어, 한 번 누른 것과 같은 상태로 끝난다.
   * 겹쳐 눌러도 한 번만 돈다.
   */
  let reviving: Promise<void> | null = null
  const toggleOrRevivePanel = (force = false): Promise<void> => {
    reviving ??= (async () => {
      const flips: number[] = []
      const flip = async () => {
        flips.push(Date.now())
        await orca.host.call('commands.run', { action: 'sidebar.right.toggle' }).catch(() => {})
      }
      const fresh = Date.now() - core.panelAliveAt < PANEL_STALE_MS
      if (fresh && !force) return flip()
      if (fresh) await flip()
      const before = core.panelLatest.id
      for (let i = 0; i < 3 && !core.stopped; i++) {
        await flip()
        for (let waited = 0; waited < PANEL_WAIT_MS && core.panelLatest.id === before && !core.stopped; waited += 100) await sleep(100)
        if (core.panelLatest.id !== before) {
          const opener = flips.filter((t) => t <= core.panelLatest.mountedAt).length
          if ((flips.length - opener) % 2 === 1 && !core.stopped) await flip()
          return
        }
      }
    })().finally(() => { reviving = null })
    return reviving
  }

  /** 가장 오래 기다린 승인 세션으로 이동 */
  const openNextWaiting = async (): Promise<{ row: Row | null; opened: boolean }> => {
    await settled()
    const row = oldestWaiting([...rows.values()]) ?? null
    return { row, opened: row ? await openRow(row) : false }
  }
  const moveMessage = ({ row, opened }: { row: Row | null; opened: boolean }) => {
    const m = t(core.lang)
    if (!row) return m.noneWaiting
    const title = displayTitle(row, core.lang)
    return opened ? m.movedTo(title) : m.moveFailed(title)
  }

  /** 최근에 닫은 세션을 새 탭에서 이어 연다 (Orca 의 Resume 과 같은 방식). 이미 다른 탭에서 열려 있으면 그 탭으로만 간다.
   *  열면 칸에서 뺀다. 실패하면 칸에 둔다 (로그에는 오류 종류만: 문구에 경로가 섞일 수 있다) */
  const reopenClosed = async (sessionId: string): Promise<{ ok: boolean }> => {
    if (!core.ready) await settled()
    const c = store.closed.find((x) => x.sessionId === sessionId)
    if (!c || !closedOn()) return { ok: false }
    if ((await resume(c.workspaceId, c.agent, sessionId)) === null) return { ok: false }
    dropClosed(sessionId)
    syncSoon() // 새 탭의 줄을 바로 읽는다
    publish(0)
    return { ok: true }
  }
  /** 대화를 새 탭에서 이어 열고(이미 열려 있으면 그 탭) 그 탭으로 간다. 열린 터미널 id, 못 열었으면 null */
  const resume = async (workspaceId: string, agentId: string, sessionId: string): Promise<string | null> => {
    let terminalId: string
    try {
      const agent = agentId as HostParams<'agent.resume'>['agent'] // RESUMABLE 에 든 것만 온다
      terminalId = (await orca.host.call('agent.resume', { workspaceId, agent, sessionId })).terminalId
    } catch (e) {
      logError(`다시 열기 실패: ${errorCode(e) ?? 'error'}`)
      return null
    }
    // 새로(또는 이미) 연 탭으로 간다. 못 가면 워크스페이스라도 연다
    let focused = false
    try {
      focused = (await orca.host.call('terminal.focus', { terminalId })).focused
    } catch {}
    if (!focused) await orca.host.call('workspace.open', { workspaceId }).catch(() => {})
    layoutNow()
    return terminalId
  }

  const openPin = async (sessionId: string): Promise<{ ok: boolean }> => {
    if (!core.ready) await settled()
    const pin = store.pins.find((p) => p.sessionId === sessionId)
    if (!pin) return { ok: false }
    const row = pinRow(sessionId)
    if (row) return { ok: await openRow(row) } // 누르는 사이 다시 나타났다
    const { workspaceId } = pin
    if (!workspaceId) return { ok: false }
    // 방금 이어 연 탭이면 그 탭으로만 간다. 한참 지나도 줄이 없으면 에이전트가 뜨지 못하고 셸만 남았을 수 있다 → 아래에서 다시 이어 연다
    // (그 대화가 이미 돌고 있으면 agent.resume 이 그 탭을 돌려준다)
    const opened = openedPins.get(sessionId)
    if (opened && Date.now() - opened.at < OPENED_WAIT_MS) {
      try {
        const { focused } = await orca.host.call('terminal.focus', { terminalId: opened.terminalId })
        if (!focused) await orca.host.call('workspace.open', { workspaceId })
        layoutNow()
        return { ok: true }
      } catch {
        openedPins.delete(sessionId) // 그 탭이 없어졌다 → 아래에서 다시 이어 연다
      }
    }
    if (canResume(pin)) {
      const terminalId = await resume(workspaceId, pin.agent as string, sessionId)
      if (terminalId === null) return { ok: false }
      openedPins.set(sessionId, { terminalId, at: Date.now() })
      dropClosed(sessionId)
      syncSoon()
      publish(0)
      return { ok: true }
    }
    return openWorkspace(workspaceId)
  }
  /** 그 워크스페이스로 간다 (Orca 사이드바에서 누른 것과 같다) */
  const openWorkspace = async (workspaceId: string): Promise<{ ok: boolean }> => {
    try {
      await orca.host.call('workspace.open', { workspaceId })
      return { ok: true }
    } catch (e) {
      logError(`열기 실패: ${errorCode(e) ?? 'error'}`)
      return { ok: false }
    }
  }

  return { openRow, toggleOrRevivePanel, openNextWaiting, moveMessage, reopenClosed, openPin, openWorkspace }
}
