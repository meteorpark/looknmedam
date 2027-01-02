// 자주 연 폴더 (#34, 패널 맨 아래 칸). 누르면 그 폴더의 워크스페이스로 간다.
// 플러그인 API(Application Programming Interface, host API 1.10)에는 폴더를 연 횟수가 없다 → 보고 있는 워크스페이스가 바뀔 때마다(workspace.changed) 워커가 스스로 센다.
// 여기는 순수 함수만 둔다. 언제 세고 저장하는지는 src/worker/store.ts
import { esc, sectionHead } from './chips'
import { NO_TIPS, placeAttrs, type FolderTips } from './groups'
import { t, type Lang } from './i18n'

/** 폴더 하나를 연 기록. 이름과 경로는 적지 않는다 (보일 때 Orca 의 지금 목록에서 찾는다) */
export type Visit = {
  /** 폴더 (folderKey) */
  key: string
  /** 그 폴더에서 마지막으로 본 워크스페이스 */
  workspaceId: string
  /** at 시점의 점수: 한 번 열면 1, HALF_LIFE_MS 마다 반으로 준다 → 자주 열수록, 최근일수록 높다 */
  score: number
  at: number
}

/** 점수가 반으로 주는 시간 */
export const HALF_LIFE_MS = 14 * 86_400_000
/** 같은 폴더를 이 안에 다시 열면 한 번으로 친다 (두 폴더를 오가는 일과 플러그인이 다시 시작한 것을 여러 번으로 세지 않게) */
export const SAME_VISIT_MS = 10 * 60_000
/** 기억하는 폴더 수. 넘으면 마지막으로 연 지 오래된 것부터 버린다 */
export const MAX_VISITS = 100

const scoreAt = (v: Visit, now: number): number => v.score * 0.5 ** (Math.max(0, now - v.at) / HALF_LIFE_MS)

/** 폴더를 연 것을 적는다. 방금 연 것이 맨 앞 */
export function addVisit(list: readonly Visit[], key: string, workspaceId: string, now: number): Visit[] {
  const prev = list.find((v) => v.key === key)
  const same = !!prev && Math.abs(now - prev.at) < SAME_VISIT_MS
  const next = same ? { ...prev, workspaceId } : { key, workspaceId, score: (prev ? scoreAt(prev, now) : 0) + 1, at: now }
  return [next, ...list.filter((v) => v !== prev)].slice(0, MAX_VISITS)
}

/** 이번 실행에서 센 것(recent)에 저장해 둔 기록(saved)을 합친다. 시작할 때 저장소를 못 읽어 뒤늦게 읽혔을 때 쓴다 */
export function mergeVisits(recent: readonly Visit[], saved: readonly Visit[]): Visit[] {
  const old = new Map(saved.map((v) => [v.key, v]))
  const merged = recent.map((v) => {
    const prev = old.get(v.key)
    old.delete(v.key)
    return prev ? { ...v, score: v.score + scoreAt(prev, v.at) } : v
  })
  return [...merged, ...old.values()].slice(0, MAX_VISITS)
}

/** 저장해 둔 값을 읽는다. 모양이 틀린 항목과 겹친 폴더는 버린다 */
export function parseVisits(v: unknown): Visit[] {
  if (!Array.isArray(v)) return []
  const text = (x: unknown): x is string => typeof x === 'string' && x.length > 0
  const seen = new Set<string>()
  const out: Visit[] = []
  for (const x of v) {
    const { key, workspaceId, score, at } = (x ?? {}) as Record<string, unknown>
    if (!text(key) || !text(workspaceId) || seen.has(key)) continue
    if (typeof score !== 'number' || !(score > 0) || !Number.isFinite(score) || typeof at !== 'number' || !Number.isFinite(at)) continue
    seen.add(key)
    out.push({ key, workspaceId, score, at })
  }
  return out.slice(0, MAX_VISITS)
}

type Listed = { id: string; name: string; project?: string | null; projectId?: string | null; status?: { lastActivityAt?: number | null } }
/** Orca 에 지금 있는 폴더 하나와 그 안의 워크스페이스들 */
export type Folder = { key: string; name: string; workspaces: { id: string; name: string; at: number }[] }

/** 목록의 폴더 줄(groups.ts 의 groupKey)과 같은 기준: 프로젝트마다 하나, 프로젝트가 없으면 워크스페이스마다 하나 */
const folderKey = (w: Listed): string => (w.projectId ? `p:${w.projectId}` : `w:${w.id}`)

/** 워크스페이스 목록을 폴더로 묶는다. 봇의 폴더는 뺀다 (목록 위쪽의 봇 칸에 따로 있고, 사람이 일하러 여는 폴더가 아니다) */
export function foldersOf(workspaces: readonly Listed[], isBot: (w: Listed) => boolean): Folder[] {
  const out = new Map<string, Folder>()
  for (const w of workspaces) {
    if (isBot(w)) continue
    const key = folderKey(w)
    const folder = out.get(key) ?? { key, name: w.project?.trim() || w.name, workspaces: [] }
    folder.workspaces.push({ id: w.id, name: w.name, at: w.status?.lastActivityAt ?? 0 })
    out.set(key, folder)
  }
  return [...out.values()]
}

/** 칸의 한 줄. key 는 폴더(folderKey): 실제 경로를 찾고 여는 데 쓴다. 줄에는 폴더 이름만 보이고, 누르면 갈 워크스페이스의 이름은 (잘린 폴더 이름과 함께) 풍선 도움말에 둔다 */
export type FrequentFolder = { key: string; name: string; workspaceId: string; workspaceName: string }

/** 보일 폴더 count 개: 센 것이 있는 폴더를 점수 순으로, 모자라면 Orca 가 알려 준 마지막 활동이 최근인 폴더로 채운다 (설치한 첫날에도 비지 않게).
 *  한 번도 쓴 적이 없는 폴더는 넣지 않는다. 지금 Orca 에 없는 폴더도 보이지 않는다 (기록은 남아, 끊긴 SSH 가 다시 이어지면 돌아온다) */
export function frequentFolders(folders: readonly Folder[], visits: readonly Visit[], count: number, now: number): FrequentFolder[] {
  const byKey = new Map(visits.map((v) => [v.key, v]))
  return folders
    .map((f) => {
      const visit = byKey.get(f.key)
      const latest = f.workspaces.reduce((a, b) => (b.at > a.at ? b : a))
      return { key: f.key, name: f.name, score: visit ? scoreAt(visit, now) : 0, at: latest.at, go: f.workspaces.find((w) => w.id === visit?.workspaceId) ?? latest }
    })
    .filter((x) => x.score > 0 || x.at > 0)
    .sort((a, b) => b.score - a.score || b.at - a.at)
    .slice(0, count)
    .map(({ key, name, go }) => ({ key, name, workspaceId: go.id, workspaceName: go.name }))
}

const ICON_FOLDER = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'

/** '최근에 닫은 세션' 아래의 '자주 연 폴더' 칸. 보일 폴더가 없으면 '' (설정에서 0개로 두었거나 아직 연 것이 없다). 모양은 닫은 세션 칸의 것을 그대로 쓴다.
 *  tips: 실제 경로 (#28). 목록의 폴더 줄처럼 도움말에 보이고, 이 컴퓨터의 폴더면 ⌘/Ctrl+클릭으로 연다 */
export function frequentHtml(list: readonly FrequentFolder[] | undefined, open: boolean, lang: Lang, tips: FolderTips = NO_TIPS): string {
  if (!list?.length) return ''
  const m = t(lang)
  const rows = list.map((f) =>
    `<button class="cl-head" type="button" style="min-height:24px" data-go="${esc(f.workspaceId)}" data-folder="${esc(f.key)}"${placeAttrs(f.key, f.name, lang, tips, m.frequentTip(f.workspaceName))}>${ICON_FOLDER}<span class="cl-name">${esc(f.name)}</span></button>`
  ).join('')
  return `<div class="cl-sec">${sectionHead('frequent', m.frequentTitle, list.length, open)}${open ? `<div id="frequentList" class="cl-list">${rows}</div>` : ''}</div>`
}
