// 워커의 부품들이 함께 보는 값: 지금 아는 줄·워크스페이스·세션 id, 보고 있는 화면, 설정, 실행 상태.
// 저장해 두는 기록은 store.ts 에 있다. 값마다 바꾸는 부품은 하나로 정해 두고(주석), 나머지는 읽기만 한다
import type { OrcaWorkerApi } from 'orca/worker'
import { parsePrefs, type Prefs } from '../custom'
import type { Folder } from '../frequent'
import { langOf, type Lang } from '../i18n'
import type { AgentState, Focus, Row } from '../sessions'
import type { Layout } from '../tabs'

const DAY_MS = 86_400_000

export const isWaiting = (s: AgentState): s is 'blocked' | 'waiting' => s === 'blocked' || s === 'waiting'

export type Workspace = { id: string; name: string; project?: string | null; projectId?: string | null; path?: string; hostId?: string | null; status?: { state: string; terminalCount: number; lastActivityAt?: number | null } }

/** 칩에 보일 프로젝트 이름. Orca 가 준 것만 쓴다 (프로젝트 묶음 폴더처럼 주지 않으면 보이지 않는다) */
export function projectOf(w: Pick<Workspace, 'project'>): string {
  return w.project?.trim() ?? ''
}

/** Orca 봇의 폴더인가: .orca/bots/ 바로 아래. 플러그인 API(Application Programming Interface)에는 봇 표시가 없어 경로로 안다 (\\ 와 / 를 모두 받는다).
 *  경로가 없거나 다른 모양이면 봇이 아닌 것으로 둔다 */
export const isBotPath = (path: unknown): boolean => typeof path === 'string' && /(^|[\\/])\.orca[\\/]bots[\\/][^\\/]+[\\/]?$/.test(path)

/** host 호출이 거절된 까닭 (Orca 의 오류 코드) */
export const errorCode = (e: unknown) => (e as { code?: string }).code

export type Core = ReturnType<typeof createCore>

export function createCore(orca: OrcaWorkerApi) {
  const rows = new Map<string, Row>()
  const names = new Map<string, string>()
  /** 워크스페이스 id → 프로젝트(레포) 이름 */
  const projects = new Map<string, string>()
  /** 워크스페이스 id → 프로젝트 id. 프로젝트가 없거나(폴더 워크스페이스) Orca 가 주지 않으면 없다 */
  const projectIds = new Map<string, string>()
  /** 봇인 워크스페이스의 id (isBotPath) */
  const bots = new Set<string>()
  /** 그 워크스페이스가 봇인가. 마지막으로 읽은 목록에 없으면(잘려 왔거나 아직 못 읽었다) 앞에서 알던 것을 잇는다 */
  const isBot = (workspaceId: string | null | undefined, prev: { bot?: true } | undefined): boolean =>
    workspaceId && names.has(workspaceId) ? bots.has(workspaceId) : !!prev?.bot
  /** 줄에 넣을 프로젝트 id. 모르면 필드를 아예 넣지 않는다 (Orca 는 undefined 값이 든 응답을 거절한다) */
  const projectIdOf = (workspaceId: string | null | undefined, prev: Row | undefined): Pick<Row, 'projectId'> => {
    const projectId = (workspaceId && projectIds.get(workspaceId)) || prev?.projectId
    return projectId ? { projectId } : {}
  }
  /** 줄에 적을 그 워크스페이스의 정보. 마지막으로 읽은 워크스페이스 목록이 우선이고 (이름을 바꾸면 바로 따라간다), 모르면 앞의 줄의 것을 잇는다.
   *  이름을 모르면 빈 값으로 두고, 화면에서 언어에 맞춰 채운다 */
  const workspaceInfo = (workspaceId: string | null | undefined, prev: Row | undefined): Pick<Row, 'workspaceName' | 'project' | 'projectId' | 'bot'> => {
    const workspaceName = (workspaceId && names.get(workspaceId)) || prev?.workspaceName || ''
    if (isBot(workspaceId, prev)) return { workspaceName, project: '', bot: true }
    return { workspaceName, project: (workspaceId && projects.get(workspaceId)) || prev?.project || '', ...projectIdOf(workspaceId, prev) }
  }
  /** 이벤트의 pane 키 → 목록 키 (이벤트에 터미널 id 가 빠져 와도 같은 줄로 모으려고) */
  const paneAlias = new Map<string, string>()
  /** 에이전트 세션 id → 목록 키 */
  const sessionAlias = new Map<string, string>()
  /** 이벤트의 pane 키 → 그 pane 에서 마지막으로 받은 이벤트의 시각 (receivedAt). 늦게 도착한 옛 이벤트를 가린다 */
  const paneHeard = new Map<string, number>()
  /** 목록 키 → 마지막으로 알게 된 세션 id (/clear 하면 바뀐다). 터미널이 닫혔을 때 다시 열 세션을 고르는 데 쓴다 */
  const lastSession = new Map<string, string>()
  /** 행 key → 그 세션 id 를 마지막으로 확인한 상태의 시각 (Orca 시각). 그 뒤에 시작한 상태를 목록이 세션 id 없이 알리면
   *  같은 탭에서 새 대화를 시작했을 수 있다 → 다시 확인될 때까지 책갈피에는 쓰지 않는다 (sessionOf) */
  const sessionAt = new Map<string, number>()
  const sessionUnsure = new Set<string>()
  const knowSession = (key: string, sessionId: string, at: number) => {
    lastSession.set(key, sessionId)
    sessionAt.set(key, at)
    sessionUnsure.delete(key)
  }
  /** 책갈피가 쓰는, 그 줄의 확실한 세션 id */
  const sessionOf = (key: string): string | undefined => (sessionUnsure.has(key) ? undefined : lastSession.get(key))
  /** 마지막으로 이벤트가 그 줄을 바꾼 시점의 sync 세대 */
  const touchedGen = new Map<string, number>()
  /** Orca 가 지웠다고 알려 준 워크스페이스 (workspace.removed 의 두 id). 워크스페이스 목록이 잘려 와도 이것은 따로 읽지 않고 그 줄을 거둔다
   *  (물어도 거절만 돌아오고, 그 거절은 못 읽은 것과 가릴 수 없어 줄이 남는다). 다시 생기거나(workspace.created) 목록에 보이면 뺀다 */
  const removedWorkspaces = new Set<string>()

  /** host API 버전 (1.x 의 x) */
  const minor = () => (orca.api.major > 1 ? 99 : orca.api.minor)
  /** 최근에 닫은 세션 칸을 쓰는가 (agent.resume 이 세션 기록으로 이어 여는 host API 1.9 부터) */
  const closedOn = () => minor() >= 9
  const retryAfter = (e: unknown) => (e as { retryAfterMs?: number })?.retryAfterMs ?? 2_000
  /** 이벤트와 목록이 세션 id 를 주는 Orca 인가 (host API 1.8 부터). 아니면 책갈피를 쓸 수 없다 */
  const pinsOn = () => minor() >= 8
  // ── 문제 제보용 진단 정보 (개수·버전만) ──────────────────────────────────
  const recentErrors: string[] = []
  /** 로그에 남기고, 제보에 붙이도록 최근 5줄을 기억한다 */
  const logError = (msg: string) => {
    orca.log(msg)
    recentErrors.push(`${new Date().toTimeString().slice(0, 8)} ${msg}`)
    if (recentErrors.length > 5) recentErrors.shift()
  }

  /** 설정의 기본값. 저장해 둔 값은 prefs.ts 가 읽는다 */
  const defaults = parsePrefs(undefined)
  const core = {
    orca, rows, names, projects, projectIds, bots, isBot, workspaceInfo,
    paneAlias, sessionAlias, paneHeard, lastSession, sessionAt, sessionUnsure, knowSession, sessionOf,
    touchedGen, removedWorkspaces, minor, closedOn, pinsOn, retryAfter, recentErrors, logError,
    /** 마지막으로 읽은 워크스페이스 목록이 잘리지 않았는가 (아직 못 읽었으면 거짓) */
    listedAll: false,
    /** 마지막으로 읽은 워크스페이스 목록의 폴더들 (봇은 뺀다). 자주 연 폴더 칸이 쓴다 */
    folders: [] as Folder[],
    /** 지난 바퀴에 못 읽은 워크스페이스. 쉬는 워크스페이스여도 다음 바퀴에 다시 읽는다: 다 읽어 내기 전에는
     *  사라진 세션의 표시를 버리지 않는데, 다시 읽지 않으면 "못 읽은 것이 없는 바퀴"가 되어 그 표시가 버려진다 */
    unread: new Set<string | null>(),
    /** 업데이트 소식을 띄울 버전 (시작할 때 정한다, 닫으면 null). src/update.ts */
    updateNotice: null as string | null,
    /** 다시 읽기(sync)의 세대 */
    gen: 0,
    ready: false, // 첫 sync 가 끝나기 전에는 알림을 띄우지 않는다
    stopped: false,
    /** 처음엔 이 컴퓨터의 언어, 패널이 열리면 Orca UI 언어로 맞춘다 */
    lang: langOf(Intl.DateTimeFormat().resolvedOptions().locale) as Lang,
    panelAliveAt: 0,
    panelLatest: { id: '', mountedAt: 0 },
    /** 패널이 화면에 보이는지 (panel.alive 의 visible. 알려 주지 않으면 보이는 것으로 본다) */
    panelVisible: true,
    /** 보관·알림 설정 (패널 ⚙ 화면). 플러그인 저장소 PREFS_KEY 에 두고, 이 워커만 쓴다 */
    prefs: defaults,
    /** 완료·확인함 보관 기간 (설정 keepDays, 0 이면 계속 보관) */
    keepMs: defaults.keepDays * DAY_MS,
    /** 저장해 둔 설정을 읽어 냈는가. 저장소를 못 읽은 동안 prefs 는 기본값이다 → 그 값으로 Orca 에서 본 완료를 내리지 않고(꺼 뒀을 수 있다),
     *  설정을 내주거나 저장하지도 않는다 (기본값에 한 가지만 바꾼 것으로 저장해 둔 값을 덮지 않게). 다시 읽기(sync)와 설정 요청 때마다 다시 읽어 본다 */
    prefsRead: false,
    /** 보관·알림 값을 바꾼다. 보관 기간(일, 정수)은 0 이하면 계속 보관 */
    usePrefs(p: Prefs): void {
      core.prefs = p
      core.keepMs = p.keepDays * DAY_MS
    },
    /** 지금 Orca 에서 보고 있는 워크스페이스 (workspace.changed). 칩에 눈 표시를 붙일 때와, Orca 에서 직접 본 완료를 가릴 때 쓴다 */
    focus: null as Focus,
    /** 그 화면을 알게 된 시각 (단조 시계). 이보다 먼저 읽기 시작한 배치는 Orca 에서 본 완료의 어떤 계산에도 쓰지 않는다 (옮겨 오기 전의 화면이다. src/seen.ts 의 since).
     *  관측이 끊긴 때(컴퓨터가 잠들었다 깸: seenBreak)에도 지금으로 옮긴다 → 그때까지 읽은 배치를 모두 버린다 */
    focusAt: 0,
    /** 터미널 id → 탭 자리 (앞/뒤를 볼 때만 쓴다). 못 읽었거나 실패하면 null (= behind 를 붙이지 않는다). tabs.ts 가 읽는다 */
    layout: null as Layout | null,
    /** 지금 가진 배치 정보를 읽기 시작한 시각 (단조 시계). Orca 에서 본 완료를 가릴 때, 이 시각 뒤에 알게 된 줄에는 이 정보를 쓰지 않는다 (src/seen.ts 의 asOf) */
    layoutFrom: 0
  }
  return core
}
