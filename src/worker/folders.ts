// 폴더 줄의 실제 경로 (#28): Orca 가 알려 준 워크스페이스·프로젝트의 자리를 기억해 패널에 내주고, 패널이 청하면 그 폴더를 파일 관리자로 연다.
// 규칙은 src/folders.ts(자리)와 src/opener.ts(여는 명령). 경로는 여기 기억에만 있다: 저장하지 않고, 로그에도 남기지 않는다
import { folderPlaces, placeFrom, placeOfGroup, type FolderPlace, type OpenResult } from '../folders'
import type { Row } from '../sessions'
import { FILES } from './config'
import { errorCode, type Core, type Workspace } from './core'

/** 프로젝트 목록을 다시 읽는 간격. 프로젝트의 자리는 거의 바뀌지 않는다. 처음 보는 프로젝트가 생기면 기다리지 않고 읽는다 */
const PROJECTS_MS = 120_000
/** 못 읽었을 때 다시 읽어 보기까지 */
const PROJECTS_RETRY_MS = 20_000

export type Folders = ReturnType<typeof createFolders>

export function createFolders(core: Core) {
  const { orca, rows, minor, logError } = core
  /** 워크스페이스 id → 자리, 프로젝트 id → 자리 */
  const workspaces = new Map<string, FolderPlace>()
  const projects = new Map<string, FolderPlace>()
  let projectsAt = -Infinity
  /** 지난번 읽기에서도 자리를 알 수 없던 프로젝트 (그것 때문에 다시 읽기를 앞당기지 않는다) */
  let unknown = new Set<string>()

  /** 방금 읽은 워크스페이스 목록의 자리를 기억한다. 목록이 잘려 왔으면 거기 빠진 워크스페이스의 것은 그대로 둔다 */
  const learnWorkspaces = (list: readonly Workspace[]): void => {
    if (core.listedAll) workspaces.clear()
    for (const w of list) {
      const place = placeFrom(w)
      if (place) workspaces.set(w.id, place)
      else workspaces.delete(w.id)
    }
  }

  /** 프로젝트 폴더의 자리를 읽는다 (project.list 는 host API 1.7 부터. 그 전에는 프로젝트 폴더 줄에 경로가 없다).
   *  PROJECTS_MS 에 한 번, 또는 목록의 줄에 처음 보는 프로젝트가 있을 때. 못 읽으면 알던 것을 그대로 쓴다 */
  const readProjects = async (): Promise<void> => {
    if (minor() < 7) return
    const wanted = new Set([...rows.values()].map((r) => r.projectId).filter((id): id is string => !!id && !projects.has(id)))
    const fresh = [...wanted].some((id) => !unknown.has(id))
    if (!fresh && Date.now() - projectsAt < PROJECTS_MS) return
    projectsAt = Date.now()
    try {
      const res = await orca.host.call('project.list')
      // 목록이 잘려 왔으면 거기 빠진 프로젝트의 것은 그대로 둔다
      if (!res.truncated) projects.clear()
      for (const p of res.projects ?? []) {
        const place = placeFrom(p)
        if (place) projects.set(p.id, place)
        else projects.delete(p.id)
      }
    } catch (e) {
      logError(`project.list 실패: ${errorCode(e) ?? 'error'}`) // 오류 종류만: 문구에는 경로가 섞일 수 있다
      projectsAt = Date.now() - PROJECTS_MS + PROJECTS_RETRY_MS
    }
    unknown = new Set([...wanted].filter((id) => !projects.has(id)))
  }

  /** 목록에 보이는 줄들의 폴더와 자주 연 폴더(more)마다 자리 (묶음 key → 자리) */
  const places = (list: readonly Row[], more: readonly string[]): Record<string, FolderPlace> => folderPlaces(list, projects, workspaces, more)

  /** 그 폴더 줄의 폴더를 이 컴퓨터의 파일 관리자로 연다. 경로는 패널이 보낸 것이 아니라 Orca 가 알려 준 것만 쓴다 */
  const open = async (key: unknown): Promise<OpenResult> => {
    const place = typeof key === 'string' ? placeOfGroup(key, projects, workspaces) : undefined
    const result: OpenResult = !place ? { ok: false, reason: 'unknown' } : !place.open ? { ok: false, reason: 'remote' } : await FILES.open(place.path)
    // 경로는 적지 않는다 (제보에 붙는 최근 오류에 들어간다). 다른 컴퓨터의 폴더는 패널이 청하지 않는다
    if (!result.ok) logError(`폴더 열기 실패: ${result.reason}`)
    return result
  }

  return { learnWorkspaces, readProjects, places, open }
}
