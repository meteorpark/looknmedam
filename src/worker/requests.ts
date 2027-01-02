// 패널이 보내는 요청에 답한다 (이름과 모양은 src/protocol.ts)
import { mergeFolds, parseFolds } from '../groups'
import { PLUGIN_VERSION } from '../report'
import { SEEN_KEY } from '../update'
import type { Boot } from './boot'
import type { Core } from './core'
import type { Folders } from './folders'
import type { List } from './list'
import type { Open } from './open'
import type { Pins } from './pins'
import type { Prefs } from './prefs'
import type { Rows } from './rows'
import type { Store } from './store'
import type { Sync } from './sync'
import type { Tabs } from './tabs'

export function answerPanel(
  core: Core, store: Store, parts: { boot: Boot; pins: Pins; list: List; tabs: Tabs; rows: Rows; prefs: Prefs; open: Open; sync: Sync; folders: Folders }
): void {
  const { orca, rows, recentErrors } = core
  const { hidden, mark, saveHidden, dropClosed } = store
  const { boot, prefs, open, tabs } = parts
  const { pinKeys, setPin } = parts.pins
  const { snapshot, publish } = parts.list
  const { sync, settled } = parts.sync
  const { dismissNow } = parts.rows
  const { openRow, reopenClosed, openPin, openWorkspace } = open
  // ── 패널 요청 ──────────────────────────────────────────────────────────
  orca.panels.handle('sessions.get', async () => {
    await settled()
    return snapshot()
  })
  orca.panels.handle('sessions.refresh', async () => {
    await sync()
    return snapshot()
  })

  orca.panels.handle('session.open', async ({ key }) => {
    const row = rows.get(key)
    return { opened: row ? await openRow(row) : false }
  })
  orca.panels.handle('session.dismiss', async ({ key }) => {
    if (!core.ready) await settled() // 막 시작한 때: 저장해 둔 표시와 목록을 읽은 뒤에 처리한다 (그 전에는 줄이 없어 요청이 버려진다)
    dismissNow([key])
    return { ok: true as const }
  })
  /** × : 완료·확인함 세션을 목록에서 지운다. 그 세션이 다시 일하면(상태가 바뀌면) 다시 보인다 */
  orca.panels.handle('session.hide', async ({ key }) => {
    if (!core.ready) await settled()
    const row = rows.get(key)
    if (row && row.state === 'done' && !pinKeys().has(key)) {
      mark(hidden, row)
      saveHidden()
      publish(0)
    }
    return { ok: true as const }
  })
  /** 여는 중인 세션 → 그 결과. 같은 세션을 겹쳐 누르면(패널이 다시 뜬 사이 등) 한 번만 연다 */
  const reopenRuns = new Map<string, Promise<{ ok: boolean }>>()
  const openOnce = (sessionId: string, open: (sessionId: string) => Promise<{ ok: boolean }>): Promise<{ ok: boolean }> => {
    const running = reopenRuns.get(sessionId)
    if (running) return running
    const run = open(sessionId).finally(() => reopenRuns.delete(sessionId))
    reopenRuns.set(sessionId, run)
    return run
  }
  orca.panels.handle('closed.reopen', ({ sessionId }) => openOnce(sessionId, reopenClosed))
  orca.panels.handle('frequent.open', ({ workspaceId }) => openWorkspace(workspaceId))
  orca.panels.handle('pins.set', async (input) => {
    if (!core.ready) await settled()
    const res = await setPin(input)
    if (res.ok) publish(0)
    return res
  })
  orca.panels.handle('pins.open', ({ sessionId }) => openOnce(sessionId, openPin))
  /** 보관·알림 설정. 시작할 때 읽고 옮기는 것(boot)과 진행 중인 저장만 기다린다 (목록 읽기는 기다리지 않는다).
   *  저장해 둔 값을 아직 못 읽었으면 다시 읽어 보고, 또 못 읽으면 실패를 돌려준다 (기본값을 저장된 값처럼 내주지 않는다) */
  orca.panels.handle('prefs.get', async () => {
    await boot.done
    return prefs.getPrefs()
  })
  orca.panels.handle('prefs.set', ({ key, value }) => prefs.savePref(key, value))
  /** 업데이트 소식 줄을 닫는다: 본 버전을 지금 버전으로 적고 열린 패널 모두에서 뺀다 */
  orca.panels.handle('update.dismiss', async () => {
    await boot.done
    if (core.updateNotice) {
      core.updateNotice = null
      await orca.storage.set(SEEN_KEY, PLUGIN_VERSION).catch(() => {}) // 못 적으면 이번 실행에서만 숨는다
      publish(0)
    }
    return { ok: true as const }
  })
  /** × : 최근에 닫은 세션을 칸에서 뺀다 */
  orca.panels.handle('closed.remove', async ({ sessionId }) => {
    if (!core.ready) await settled()
    if (dropClosed(sessionId)) publish(0)
    return { ok: true as const }
  })
  /** ⌘(Windows·Linux 는 Ctrl)을 누른 채 폴더 줄을 누름: 그 폴더를 파일 관리자로 연다 (#28). 겹쳐 누르면 한 번만 연다 */
  const folderRuns = new Map<string, ReturnType<Folders['open']>>()
  orca.panels.handle('folder.open', ({ key }) => {
    const running = folderRuns.get(key)
    if (running) return running
    const run = parts.folders.open(key).finally(() => folderRuns.delete(key))
    folderRuns.set(key, run)
    return run
  })
  orca.panels.handle('groups.fold', async ({ folds: changes }) => {
    await prefs.changeFolds((folds) => mergeFolds(folds, parseFolds(changes)))
    return { ok: true as const }
  })
  /** 패널이 살아 있다고 알린다 (언제 시작한 패널인지와 함께) */
  orca.panels.handle('panel.alive', async ({ id, mountedAt, visible: shown }) => {
    core.panelAliveAt = Date.now()
    core.panelVisible = shown !== false
    // 패널이 가려졌다(또는 신호가 끊겼다) 다시 보이면 쉬던 빠른 확인을 다시 시작한다
    tabs.watchFront()
    // 가장 나중에 시작한 패널을 기억한다 (닫힌 옛 패널의 늦은 신호는 무시)
    if (id !== core.panelLatest.id && Number.isFinite(mountedAt) && mountedAt >= core.panelLatest.mountedAt) core.panelLatest = { id, mountedAt }
    return { ok: true as const }
  })
  /** 패널이 Orca UI 언어를 알려 준다 → 상태 표시줄·알림도 같은 언어로 */
  orca.panels.handle('panel.locale', async ({ locale }) => {
    await boot.useLocale(locale, publish)
    return { ok: true as const }
  })
  orca.panels.handle('report.diagnostics', async () => {
    const all = [...rows.values()]
    const { syncStats, lastSyncAt } = parts.sync.stats()
    return {
      api: `${orca.api.major}.${orca.api.minor}`,
      workspaces: { total: syncStats.total, read: syncStats.read, idle: syncStats.idle },
      agents: {
        terminal: all.filter((r) => r.terminalId).length,
        chat: all.filter((r) => r.chat).length,
        // 터미널도 세션 id 도 없이 온 줄 (Orca 가 id 를 주지 않은 채팅 등)
        noId: all.filter((r) => !r.terminalId && !r.key.startsWith('s:')).length
      },
      untitled: all.filter((r) => !r.title.trim()).length,
      lastSyncSec: lastSyncAt === null ? null : Math.round((Date.now() - lastSyncAt) / 1000),
      failed: syncStats.failed,
      settings: { ...core.prefs },
      errors: [...recentErrors],
      tabs: tabs.cliState() ?? 'none'
    }
  })
  orca.panels.handle('sessions.dismissDone', async () => {
    if (!core.ready) await settled()
    // 완료만 옮긴다. 실패해 멈춘 세션은 하나씩 보고 넘기도록 그대로 둔다
    dismissNow([...rows.values()].filter((r) => !r.stopped).map((r) => r.key))
    return { ok: true as const }
  })
}
