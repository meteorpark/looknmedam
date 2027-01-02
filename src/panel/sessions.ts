// 세션 칩과 닫은 세션의 누름: 열기, 확인함·× 먼저 바꾸기, 이어 열기, 업데이트 소식, 의견 보내기, 폴더 줄의 폴더 열기
import { ISSUE_NEW_URL, issueUrl, osOf } from '../report'
import { countByCategory } from '../sessions'
import { releaseUrl } from '../update'
import { $, byData, lang, m, refocusIfLost } from './dom'
import { focusTab } from './list'
import { say } from './marks'
import { load, render } from './redraw'
import { state } from './state'

/** 이 패널에서 닫은 버전: 닫기 전에 만들어진 목록이 늦게 와도 다시 띄우지 않는다 */
export let dismissedUpdate: string | undefined

/** 업데이트 소식 줄을 닫는다 (새로워진 점이면 그 버전의 릴리스 노트를 먼저 연다). 화면에서 먼저 빼고 워커에 알린다.
 *  줄 안에 키보드 초점이 있었으면 탭 줄로 옮긴다 (버튼이 사라져 초점을 잃지 않게) */
export function dismissUpdate(openNotes: boolean): void {
  const version = state.update
  if (!version) return
  const hadFocus = $('upd').contains(document.activeElement)
  if (openNotes) void orca.shell?.openExternal(releaseUrl(version)).catch(() => {})
  dismissedUpdate = version
  state.update = undefined
  render()
  if (hadFocus) focusTab()
  void orca.plugin.request('update.dismiss').catch(() => {
    dismissedUpdate = undefined // 닫지 못했다 → 워커가 아는 대로 다시 그린다
    void load()
  })
}

/** 의견·문제 보내기: 진단 정보(개수·버전)를 붙인 GitHub 새 이슈 화면을 기본 브라우저로 연다 */
export async function report(): Promise<void> {
  try {
    const diag = await orca.plugin.request('report.diagnostics')
    await orca.shell?.openExternal(issueUrl(diag, { os: osOf(navigator.userAgent), lang }))
  } catch {
    // 진단 정보를 못 받아도 빈 양식이라도 연다
    await orca.shell?.openExternal(ISSUE_NEW_URL).catch(() => {})
  }
}

/** 워커 응답을 기다리지 않고 화면부터 바꾼다 (워커가 보내는 다음 목록이 최종 상태) */
export function optimistic(key: string, change: 'seen' | 'hide'): void {
  const row = state.rows.find((r) => r.key === key)
  if (!row || row.state !== 'done') return
  if (change === 'hide') state.rows = state.rows.filter((r) => r.key !== key)
  else if (!row.dismissed) state.rows = state.rows.map((r) => (r.key === key ? { ...r, dismissed: true } : r))
  else return
  state.counts = countByCategory(state.rows)
  render()
}

/** 칩을 누르면 바로 눌림 표시 → 이동. 이동이 안 되면 목록을 다시 받아 원래대로 */
export async function openSession(key: string): Promise<void> {
  optimistic(key, 'seen')
  const chip = () => byData('open', key)
  chip()?.classList.add('opening')
  try {
    const { opened } = await orca.plugin.request('session.open', { key })
    if (!opened) void load()
  } catch {
    void load()
  } finally {
    chip()?.classList.remove('opening')
  }
}

/** 지금 다시 여는 세션, 열지 못한 세션들 */
export let reopening: string | null = null
export const reopenFailed = new Set<string>()

/** 최근에 닫은 세션을 새 탭에서 이어 연다. 여는 동안 그 줄을 흐리게, 못 열면 그 줄에 안내를 남긴다 */
export async function reopen(sessionId: string): Promise<void> {
  if (reopening) return // 한 번에 하나만
  reopening = sessionId
  reopenFailed.delete(sessionId)
  render()
  let ok = false
  try {
    ok = (await orca.plugin.request('closed.reopen', { sessionId })).ok
  } catch {}
  reopening = null
  if (ok) {
    state.closed = state.closed?.filter((c) => c.sessionId !== sessionId) // 워커가 보내는 다음 목록에서도 빠져 있다
    render() // 포커스는 옮기지 않는다: Orca 가 새 탭으로 옮겨 둔 키보드 포커스를 패널로 빼앗지 않게
    return
  }
  reopenFailed.add(sessionId)
  render()
  refocusIfLost('reopen', sessionId)
}

/** 지금 여는 중인 폴더 줄 (겹쳐 누르면 한 번만) */
const openingFolders = new Set<string>()
/** 그 폴더 줄의 폴더를 이 컴퓨터의 파일 관리자로 연다 (#28). 경로는 보내지 않고 묶음 key 만 보낸다: 워커가 Orca 에서 읽은 자리를 연다.
 *  열리면 Finder·탐색기가 앞에 뜨므로 따로 알리지 않고, 못 열었을 때만 패널 아래쪽에 알린다 */
async function openFolder(key: string): Promise<void> {
  if (openingFolders.has(key)) return
  openingFolders.add(key)
  try {
    const result = await orca.plugin.request('folder.open', { key })
    if (!result.ok) say(result.reason === 'missing' ? m.folderMissing : m.folderOpenFailed)
  } catch {
    say(m.folderOpenFailed)
  } finally {
    openingFolders.delete(key)
  }
}

/** ⌘(Windows·Linux 는 Ctrl)을 누른 채 폴더 줄이나 자주 연 폴더의 줄을 누르거나 Enter 를 치면 접거나 이동하지 않고 그 폴더를 연다. 처리했으면 true.
 *  열 수 있는 폴더(data-place="open")가 아니면 false 다: 평소처럼 접고 펴거나 그 워크스페이스로 간다.
 *  - 키보드의 Space 가 만든 click(detail 0)도 false: 여는 키는 Enter 하나이고, Ctrl+Space 는 전처럼 접고 편다
 *  - 누르고 있어 되풀이되는 Enter 는 처리한 것으로 치되(접지 않는다) 다시 열지는 않는다: 창이 여러 개 뜨지 않는다 */
export function folderClick(ev: MouseEvent | KeyboardEvent): boolean {
  if (!ev.metaKey && !ev.ctrlKey) return false
  if (ev.type === 'click' && ev.detail === 0) return false
  const head = (ev.target as HTMLElement).closest?.<HTMLElement>('[data-place="open"]')
  if (!head) return false
  if (!(ev as KeyboardEvent).repeat) void openFolder((head.dataset.fold ?? head.dataset.folder) as string)
  return true
}
