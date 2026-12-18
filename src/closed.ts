// 최근에 닫은 세션 (패널 맨 아래 칸). 터미널 탭을 닫은 세션을 하루 동안 두고, 누르면 새 탭에서 대화를 이어 연다.
// 여기는 목록을 다루는 순수 함수만 둔다 (언제 넣고 빼는지는 src/worker.ts)

/** 닫은 세션 하나. 다시 열 때(agent.resume) 필요한 것과 칸에 보일 이름·시각 */
export type Closed = {
  sessionId: string
  agent: string
  /** workspace.list 의 id (agent.resume 이 받는 것) */
  workspaceId: string
  workspaceName: string
  project?: string
  title: string
  /** 닫힌 것을 안 시각 (ms) */
  closedAt: number
}

/** Orca 의 agent.resume 이 받는 에이전트 id (orca-host 타입 정의, host API 1.9) */
export const RESUMABLE: ReadonlySet<string> = new Set([
  'claude', 'codebuddy', 'codex', 'qoder', 'qoder-cn', 'qwen-code', 'gemini', 'antigravity', 'opencode', 'opencode2', 'pi',
  'mimo-code', 'droid', 'grok', 'devin', 'omp', 'prime-agent', 'copilot', 'cursor', 'kimi', 'muse', 'zcode', 'dsh', 'jcode',
  'kiro', 'hermes'
])

/** 닫은 뒤 칸에 두는 시간 (하루) */
export const CLOSED_KEEP_MS = 86_400_000
/** 칸에 두는 최대 개수 */
export const CLOSED_MAX = 10

/** 새로 닫은 세션을 맨 앞에 넣는다. 같은 세션의 옛 항목은 뺀다. CLOSED_MAX 개까지 */
export function addClosed(list: readonly Closed[], entry: Closed): Closed[] {
  return [entry, ...list.filter((c) => c.sessionId !== entry.sessionId)].slice(0, CLOSED_MAX)
}

/** 닫은 지 하루가 지나지 않은 것만 */
export function liveClosed(list: readonly Closed[], now: number): Closed[] {
  return list.filter((c) => now - c.closedAt <= CLOSED_KEEP_MS)
}

const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** 저장해 둔 값을 읽는다. 모양이 틀린 항목과 다시 열 수 없는 에이전트는 버리고, 최근 순·중복 제거·개수 제한을 다시 맞춘다 */
export function parseClosed(v: unknown): Closed[] {
  if (!Array.isArray(v)) return []
  const items: Closed[] = []
  for (const x of v) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    // 다시 열 수 없는 에이전트는 버린다 (칸에는 agent.resume 이 받는 것만 둔다)
    if (!text(o.sessionId) || !text(o.agent) || !RESUMABLE.has(o.agent) || !text(o.workspaceId)) continue
    if (typeof o.closedAt !== 'number' || !Number.isFinite(o.closedAt)) continue
    items.push({
      sessionId: o.sessionId,
      agent: o.agent,
      workspaceId: o.workspaceId,
      workspaceName: typeof o.workspaceName === 'string' ? o.workspaceName : '',
      ...(typeof o.project === 'string' && o.project ? { project: o.project } : {}),
      title: typeof o.title === 'string' ? o.title : '',
      closedAt: o.closedAt
    })
  }
  items.sort((a, b) => b.closedAt - a.closedAt)
  const seen = new Set<string>()
  return items.filter((c) => !seen.has(c.sessionId) && !!seen.add(c.sessionId)).slice(0, CLOSED_MAX)
}
