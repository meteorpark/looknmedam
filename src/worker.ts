// 룩앤미담(Looknme Dam) 워커: Orca 의 모든 워크스페이스에서 에이전트 상태를 모아
// 상태 표시줄 개수 · 사이드바 패널 목록 · 승인/멈춤/완료 알림으로 보여 준다.
// 저장 파일을 고치면 워커가 다시 시작되므로, 남겨야 하는 것(완료 확인·×·멈춤 표시)은 storage 에 둔다.
//
// Orca 는 잦은 호출을 "요청이 너무 많습니다"(rate_limited)로 거절한다. 그래서
//  - 전체 다시 읽기(sync)는 한 번에 하나만 돌고, 도는 중에 들어온 요청은 끝난 뒤 한 번으로 합친다
//  - 패널·상태 표시줄·저장은 바뀐 것만, 1초씩 모아서 보낸다
import type { OrcaWorkerApi } from 'orca/worker'
import { startBoot } from './worker/boot'
import { createClosing } from './worker/closing'
import { createCore } from './worker/core'
import { listenEvents } from './worker/events'
import { createFolders } from './worker/folders'
import { createList } from './worker/list'
import { createOpen } from './worker/open'
import { createPins } from './worker/pins'
import { createPrefs } from './worker/prefs'
import { answerPanel } from './worker/requests'
import { createRows } from './worker/rows'
import { createScreens } from './worker/screens'
import { createSeen } from './worker/seen'
import { createStore } from './worker/store'
import { createSync } from './worker/sync'
import { createTabs } from './worker/tabs'
import { createTitles } from './worker/titles'

/** 터미널이 닫혀 에이전트가 사라진 것을 거두는 주기. 상태 변화 자체는 이벤트로 바로 온다 */
const RESYNC_MS = 20_000

let deactivateHook: (() => void) | null = null

export default function activate(orca: OrcaWorkerApi): void {
  // 부품을 만들고 잇는다. 뒤에 만들어지는 부품의 일은 부를 때 찾는다 (later)
  const core = createCore(orca)
  const store = createStore(core)
  const pins = createPins(core, store)
  const folders = createFolders(core)
  const list = createList(core, store, pins, folders)
  const prefs = createPrefs(core, list, { boot: () => boot.done, seenCheck: () => seen.seenCheck() })
  const tabs = createTabs(core, store, list, { syncSoon: () => sync.syncSoon(), seenCheck: () => seen.seenCheck(), seenBreak: () => seen.seenBreak() })
  const screens = createScreens(core, list)
  const rows = createRows(core, store, list, tabs, screens)
  const seen = createSeen(core, list, tabs, rows)
  const closing = createClosing(core, store)
  const titles = createTitles(core, list)
  const boot = startBoot(core, store, prefs)
  const sync = createSync(core, store, { pins, list, tabs, screens, rows, seen, closing, titles, prefs, folders }, boot.done)
  const open = createOpen(core, store, list, tabs, rows, pins, sync)

  listenEvents(core, store, { boot, list, tabs, screens, rows, seen, prefs, sync })
  answerPanel(core, store, { boot, pins, list, tabs, rows, prefs, open, sync, folders })

  // 단축키·팔레트: 승인 대기 세션으로 바로 가기
  orca.commands.register('looknmedam.nextWaiting', async () => open.moveMessage(await open.openNextWaiting()))
  // 상태 표시줄을 누르면: 승인 대기가 있으면 그리로, 없으면 오른쪽 사이드바(룩앤미담 패널) 열기/닫기
  orca.commands.register('looknmedam.statusPress', async () => {
    const result = await open.openNextWaiting()
    if (!result.row) await open.toggleOrRevivePanel()
    return open.moveMessage(result)
  })
  // 팔레트: 패널이 '응답 없음'으로 멈췄을 때 다시 띄우기
  orca.commands.register('looknmedam.reloadPanel', async () => {
    await open.toggleOrRevivePanel(true)
  })

  // 시작: 저장해 둔 완료 확인 표시를 읽고 전체를 한 번 맞춘다 (시작할 때는 알림 없음)
  void sync.sync()
  const timer = setInterval(() => void sync.sync(), RESYNC_MS)
  // 이 타이머 때문에 프로세스가 끝나지 못하는 일이 없게 (테스트가 실패해 deactivate 가 안 불려도)
  ;(timer as { unref?: () => void }).unref?.()

  deactivateHook = () => {
    core.stopped = true
    clearInterval(timer)
    for (const part of [list, sync, screens, tabs, seen]) part.stop()
  }
}

export function deactivate(): void {
  deactivateHook?.()
  deactivateHook = null
}
