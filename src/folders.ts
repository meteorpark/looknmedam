// 폴더 줄의 실제 경로 (#28): 그 폴더가 어느 컴퓨터의 어디에 있는가. 순수 함수 (패널과 워커가 함께 읽는다).
// 경로는 워커가 Orca 에서 읽어(src/worker/folders.ts) 패널에 보내기만 한다: 저장하지 않고, 로그와 의견·문제 보내기에도 넣지 않는다.
// 파일 관리자로 여는 일은 src/opener.ts (워커 전용)
import { groupKey, groupTarget } from './groups'
import type { Row } from './sessions'

/** 폴더 줄 하나의 자리. open: 이 컴퓨터에 있어 파일 관리자로 열 수 있다 (다른 컴퓨터의 것이면 경로만 보인다) */
export type FolderPlace = { path: string; open: boolean }

/** 묶음 key → 자리. 아는 것만 들어 있다 */
export type FolderPlaces = Readonly<Record<string, FolderPlace>>

/** 폴더를 열지 못한 까닭. unknown: 그 폴더의 경로를 모른다 · remote: 다른 컴퓨터의 폴더다 · missing: 그 경로에 폴더가 없다 ·
 *  unsupported: 이 플랫폼에서 여는 방법을 모른다 · failed: 여는 프로그램을 띄우지 못했다 */
export type OpenFailure = 'unknown' | 'remote' | 'missing' | 'unsupported' | 'failed'
export type OpenResult = { ok: true } | { ok: false; reason: OpenFailure }

/** 이 컴퓨터의 것인가. Orca 는 이 컴퓨터를 'local' 로 적고, 적어 둔 것이 없으면 null 이다 (workspace.list 의 hostId).
 *  그 밖(ssh:…, runtime:…)은 다른 컴퓨터라 그 경로를 여기서 열면 없는 폴더이거나 이름만 같은 다른 폴더다 */
export const isLocalHost = (hostId: unknown): boolean => hostId === null || hostId === undefined || hostId === 'local'

/** 절대 경로인가: POSIX(/…), Windows 드라이브(C:\…, C:/…), 네트워크(\\서버\…). 여는 명령에 넘기는 것은 이것뿐이다 (- 로 시작해 옵션으로 읽히는 일이 없다) */
export const isAbsolutePath = (path: string): boolean => /^(\/|[A-Za-z]:[\\/]|\\\\)/.test(path)

/** Orca 목록의 한 줄(워크스페이스·프로젝트)이 있는 자리. 경로가 없으면 없다. 이 컴퓨터의 것이어도 절대 경로가 아니면 열 수 없는 것으로 둔다 */
export function placeFrom(item: { path?: unknown; hostId?: unknown }): FolderPlace | undefined {
  const { path } = item
  if (typeof path !== 'string' || !path.trim()) return undefined
  return { path, open: isLocalHost(item.hostId) && isAbsolutePath(path) }
}

/** 묶음(폴더 줄)의 자리: 프로젝트 폴더는 그 프로젝트의 폴더, 프로젝트가 없는 폴더(워크스페이스·봇)는 그 워크스페이스의 폴더.
 *  이름으로 나눈 묶음이거나(id 를 모르는 옛 Orca) Orca 가 알려 준 적이 없으면 없다 */
export function placeOfGroup(key: string, projects: ReadonlyMap<string, FolderPlace>, workspaces: ReadonlyMap<string, FolderPlace>): FolderPlace | undefined {
  const target = groupTarget(key)
  return target ? (target.kind === 'project' ? projects : workspaces).get(target.id) : undefined
}

/** 목록에 보이는 줄들의 폴더마다 자리. 아는 것만 넣는다 (모르는 폴더 줄은 지금처럼 이름만 보인다). more: 줄이 없어도 보이는 폴더의 묶음 key (자주 연 폴더 칸) */
export function folderPlaces(rows: readonly Row[], projects: ReadonlyMap<string, FolderPlace>, workspaces: ReadonlyMap<string, FolderPlace>, more: readonly string[] = []): Record<string, FolderPlace> {
  const out = new Map<string, FolderPlace>()
  for (const key of [...rows.map(groupKey), ...more]) {
    if (out.has(key)) continue
    const place = placeOfGroup(key, projects, workspaces)
    if (place) out.set(key, place)
  }
  return Object.fromEntries(out)
}
