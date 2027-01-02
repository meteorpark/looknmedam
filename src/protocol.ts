// 패널 <-> 워커 약속. src/panel.ts 와 src/worker.ts 가 함께 읽는다.
import type { Closed } from './closed'
import type { PrefKey, Prefs } from './custom'
import type { FolderPlace, OpenResult } from './folders'
import type { FrequentFolder } from './frequent'
import type { PinView } from './pins'
import type { Diagnostics } from './report'
import type { Counts, Row } from './sessions'

/** 패널에 보내는 목록. rev 는 워커가 만들 때마다 1씩 오른다 (늦게 온 옛 목록을 버리는 데 씀).
 *  closed: 최근에 닫은 세션 (새로 닫은 것이 맨 앞). host API 1.9 전에는 없다 → 패널이 칸을 그리지 않는다
 *  frequent: 자주 연 폴더 (src/frequent.ts). 저장해 둔 설정을 아직 못 읽었으면 없다
 *  update: 업데이트 소식을 띄울 버전 (src/update.ts). 없으면 줄을 그리지 않는다
 *  pins: 책갈피 (꽂은 순서). 저장해 둔 것을 못 읽었으면 null, 세션 id 를 주지 않는 옛 Orca(host API 1.8 전)면 없다 → 패널이 칸을 그리지 않는다
 *  folders: 폴더 줄과 자주 연 폴더의 실제 경로 (groups.ts 의 groupKey → 자리, #28). 아는 것만 있고, 하나도 모르면 없다 → 그 폴더 줄은 이름만 보인다 */
export type Snapshot = { rev: number; rows: Row[]; counts: Counts; closed?: Closed[]; frequent?: FrequentFolder[]; update?: string; pins?: PinView[] | null; folders?: Record<string, FolderPlace> }

declare module 'orca' {
  interface PluginRequests {
    /** 지금 보이는 에이전트 세션 목록과 분류별 개수 */
    'sessions.get': { output: Snapshot }
    /** 그 세션의 터미널로 이동한다 (터미널을 모르면 워크스페이스를 연다) */
    'session.open': { input: { key: string }; output: { opened: boolean } }
    /** 완료 표시 하나를 지운다 (대기로 옮김) */
    'session.dismiss': { input: { key: string }; output: { ok: true } }
    /** 완료·확인함 세션 하나를 목록에서 지운다 (다시 일하면 다시 보임) */
    'session.hide': { input: { key: string }; output: { ok: true } }
    /** 최근에 닫은 세션을 새 탭에서 이어 연다. 열었으면 칸에서 빠진다 */
    'closed.reopen': { input: { sessionId: string }; output: { ok: boolean } }
    /** 최근에 닫은 세션 하나를 칸에서 뺀다 */
    'closed.remove': { input: { sessionId: string }; output: { ok: true } }
    /** 자주 연 폴더를 누르면 그 워크스페이스로 간다 */
    'frequent.open': { input: { workspaceId: string }; output: { ok: boolean } }
    /** 책갈피를 꽂거나(on) 뺀다. at: 꽂을 자리 (되돌리기. 없으면 맨 뒤). key: 누른 줄 (같은 세션이 두 탭에 있을 때 그 탭을 책갈피 줄로 삼는다).
     *  full: 상한을 넘었다 · gone: 그 세션이 목록에 없다 · storage: 저장소를 읽거나 쓰지 못했다 (바뀐 것이 없다) */
    'pins.set': { input: { sessionId: string; on: boolean; at?: number; key?: string }; output: { ok: true } | { ok: false; reason: 'full' | 'gone' | 'storage' } }
    /** 줄이 없는 책갈피를 연다: 대화를 이어 열거나, 채팅이면 워크스페이스를 연다 */
    'pins.open': { input: { sessionId: string }; output: { ok: boolean } }
    /** 패널이 Orca UI 언어(orca.locale)를 워커에 알려 준다 (상태 표시줄·알림 언어) */
    'panel.locale': { input: { locale: string }; output: { ok: true } }
    /** 패널이 살아 있다고 알린다 (3초마다, 그 패널이 시작한 시각과 함께). 끊기면 상태 표시줄 누름이 패널을 다시 띄운다.
     *  visible: 패널이 화면에 보이는지 (false 면 앞 탭 빠른 확인을 쉰다. 없으면 보이는 것으로 본다) */
    'panel.alive': { input: { id: string; mountedAt: number; visible?: boolean }; output: { ok: true } }
    /** 완료 표시를 모두 지운다 */
    'sessions.dismissDone': { output: { ok: true } }
    /** 처음부터 다시 읽는다 */
    'sessions.refresh': { output: Snapshot }
    /** 접거나(false) 펼친(true) 묶음들을 기억한다 (groups.ts 의 groupKey → 펼침). 저장은 워커만 한다: 지운 워크스페이스 정리와 겹쳐도 서로 덮지 않게 */
    'groups.fold': { input: { folds: Record<string, boolean> }; output: { ok: true } }
    /** 그 폴더 줄이나 자주 연 폴더(groupKey)의 폴더를 이 컴퓨터의 파일 관리자로 연다 (#28). 경로는 보내지 않는다: 워커가 Orca 에서 읽은 것만 연다 */
    'folder.open': { input: { key: string }; output: OpenResult }
    /** 업데이트 소식 줄을 닫는다 (다음 버전까지 다시 뜨지 않는다) */
    'update.dismiss': { output: { ok: true } }
    /** 보관·알림 설정 (패널 ⚙ 화면). 워커가 플러그인 저장소에 갖는다 */
    'prefs.get': { output: Prefs }
    /** 설정 하나를 바꾸고 저장한다. 모르는 키·틀린 타입은 거절한다. 바뀐 전체 값을 돌려준다 */
    'prefs.set': { input: { key: PrefKey; value: number | boolean }; output: Prefs }
    /** 의견·문제 보내기에 붙일 진단 정보 (개수·버전만) */
    'report.diagnostics': { output: Diagnostics }
  }
  interface PluginPanelEvents {
    /** 세션이 바뀔 때마다 열린 패널 모두에 보낸다 */
    'sessions.changed': Snapshot
  }
}
