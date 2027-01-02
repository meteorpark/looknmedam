// 목록을 내보낸다: 패널에 보내는 목록(snapshot), 상태 표시줄, 알림
import { CLOSED_MAX, liveClosed } from '../closed'
import { frequentFolders } from '../frequent'
import { t } from '../i18n'
import { PINS_KEY } from '../pins'
import type { Snapshot } from '../protocol'
import { screenOf } from '../seen'
import { countByCategory, displayTitle, expired, placeOf, sortRows, statusIcon, statusLine, statusTone, type Row } from '../sessions'
import type { Core } from './core'
import type { Folders } from './folders'
import type { Pins } from './pins'
import type { Store } from './store'
import { timerSlot } from './time'

const STATUS_ITEM = 'status'
const PUBLISH_MS = 1_000

export type List = ReturnType<typeof createList>

export function createList(core: Core, store: Store, { pinKeys, pinView }: Pins, { places }: Folders) {
  const { orca, rows, sessionOf, closedOn, pinsOn, retryAfter } = core
  const { hidden, unloaded, pinnedIds } = store
  let rev = 0
  /** 목록에 보일 세션: × 로 지운 것과 보관 기간이 지난 완료는 뺀다. 책갈피를 꽂은 것은 남긴다 */
  const visible = (now = Date.now()) => {
    const kept = pinKeys()
    return [...rows.values()].filter((r) => kept.has(r.key) || (!hidden.has(r.key) && !expired(r, now, core.keepMs)))
  }

  const snapshot = (): Snapshot => {
    const list = sortRows(visible())
    // 지금 화면은 '본 완료'의 판단(seenCheck)과 같은 곳에서 정리한다: 눈 표시와 그 판단이 어긋나지 않게
    const screen = screenOf(list, core.focus, core.layout, core.layoutFrom)
    const here = screen.here ?? new Set<string>()
    // 보고 있는 워크스페이스의 터미널 행인데 그 탭이 다른 터미널 탭 뒤에 있는 것이 확실하면 behind (배치 정보에 없으면 붙이지 않는다).
    // 채팅은 어느 채팅 탭이 앞인지 알 수 없지만, 그 워크스페이스에서 터미널 탭이 앞인 것이 확실하면(Pane.sure) 채팅은 모두 뒤에 있다
    const behind = (r: Row) => (r.terminalId ? core.layout?.get(r.terminalId)?.front === false : !!r.chat && screen.terminalShown)
    const pinned = pinnedIds()
    // 책갈피를 꽂을 수 있는 줄에는 세션 id 를 붙인다 (저장해 둔 책갈피를 못 읽은 동안에는 붙이지 않는다 → 리본이 없다)
    const canPin = pinsOn() && !unloaded.has(PINS_KEY)
    const withId = (r: Row): Row => {
      const sessionId = canPin ? sessionOf(r.key) : undefined
      return sessionId ? { ...r, sessionId } : r
    }
    // 설정을 못 읽은 동안은 보내지 않는다 (0개로 숨겨 둔 칸이 보이지 않게)
    const frequent = core.prefsRead ? frequentFolders(core.folders, store.visits, core.prefs.frequentCount, Date.now()) : undefined
    const folders = places(list, (frequent ?? []).map((f) => f.key))
    return {
      rev: ++rev,
      rows: list.map((r) => withId(here.has(r.key) ? { ...r, here: true, ...(behind(r) ? { behind: true } : {}) } : r)),
      counts: countByCategory(list),
      // 다시 열기(agent.resume)는 host API 1.9 부터 → 그 전에는 칸을 보내지 않는다 (패널은 칸을 그리지 않는다)
      // 책갈피를 꽂은 세션은 책갈피 칸에 있으므로 여기서는 뺀다
      ...(closedOn() ? { closed: liveClosed(store.closed, Date.now()).filter((c) => !pinned.has(c.sessionId)).slice(0, CLOSED_MAX) } : {}),
      ...(frequent ? { frequent } : {}),
      ...(pinsOn() ? { pins: canPin ? store.pins.map(pinView) : null } : {}),
      // 폴더 줄의 실제 경로 (#28). 하나도 모르면 싣지 않는다
      ...(Object.keys(folders).length ? { folders } : {}),
      ...(core.updateNotice ? { update: core.updateNotice } : {})
    }
  }

  // ── 패널·상태 표시줄 갱신 ──────────────────────────────────────────────
  const post = timerSlot()
  let lastPanel = ''
  let lastStatus = ''
  let postAt = 0
  /** 패널·상태 표시줄에 보낸다. 잦은 갱신은 1초씩 모으고, 사람이 누른 동작(delay 0)은 기다리던 것도 당겨서 바로 보낸다 */
  const publish = (delay = PUBLISH_MS) => {
    if (core.stopped) return
    const at = Date.now() + delay
    if (post.pending && at >= postAt) return
    postAt = at
    post.set(() => {
      if (core.stopped) return
      const snap = snapshot()
      const panelSig = JSON.stringify([snap.rows, snap.closed ?? null, snap.frequent ?? null, snap.update ?? null, snap.pins ?? null, snap.folders ?? null])
      if (panelSig !== lastPanel) {
        lastPanel = panelSig
        orca.panels.post('sessions.changed', snap)
      }
      const status = {
        id: STATUS_ITEM,
        text: statusLine(snap.rows, snap.counts, core.lang),
        icon: statusIcon(snap.counts),
        tone: statusTone(snap.counts),
        tooltip: t(core.lang).tooltip(snap.counts)
      } as const
      const statusSig = JSON.stringify(status)
      if (statusSig === lastStatus) return
      lastStatus = statusSig // 보내는 중에 또 보내지 않게 먼저 적고, 실패하면 지워서 다시 보낸다
      orca.host.call('statusBar.update', status).catch((e) => {
        if (lastStatus === statusSig) lastStatus = ''
        publish(retryAfter(e))
      })
    }, delay)
  }

  const notify = async (kind: 'waiting' | 'stopped' | 'done', row: Row) => {
    // 멈춤은 사람이 봐야 하는 일이라 승인 알림 설정을 따른다 (완료 알림은 기본으로 꺼져 있다)
    const on = kind === 'done' ? core.prefs.notifyDone : core.prefs.notifyWaiting
    if (!on || core.stopped) return
    const m = t(core.lang)
    const head = kind === 'waiting' ? m.notifyWaiting : kind === 'stopped' ? m.notifyStopped : m.notifyDone
    await orca.host
      // 장소는 칩 둘째 줄과 같은 "프로젝트 › 워크스페이스" (#9). 제목 앞의 플러그인 id 는 Orca 가 붙인다
      .call('notifications.show', { title: `${head} — ${placeOf(row, m.currentWorkspace)}`, body: displayTitle(row, core.lang) })
      .catch(() => {})
  }

  return { visible, snapshot, publish, notify, stop: post.stop }
}
