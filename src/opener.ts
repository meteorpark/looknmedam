// 이 컴퓨터의 파일 관리자(macOS Finder · Windows 탐색기)로 폴더를 연다 (#28, 워커 전용).
// 플러그인 API(Application Programming Interface, host API 1.10)에는 폴더를 여는 메서드가 없다: shell.openExternal 은 http·https·mailto 주소만 받는다.
// 워커는 이미 `orca` 명령을 실행하는 trusted-worker 라(src/cli.ts) 같은 방법으로 OS(Operating System)의 여는 프로그램을 띄운다. 새 권한은 없다.
// 넘기는 것은 Orca 가 알려 준 폴더의 절대 경로 하나뿐이고 셸을 거치지 않는다 (경로 속 글자가 명령으로 읽히지 않는다).
// macOS 는 켜져 있는 Orca 에서, Windows 는 GitHub Actions 에서 탐색기를 실제로 띄워 확인한다 (src/opener-process.test.ts). Linux 는 확인하지 못했다.
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 워커는 Node 에서 돈다
import { spawn } from 'node:child_process'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 워커는 Node 에서 돈다
import { realpath, stat } from 'node:fs/promises'
import { isAbsolutePath, type OpenFailure, type OpenResult } from './folders'

/** 여는 프로그램 하나. anyExit: 0 이 아닌 코드로 끝나도 연 것으로 친다 (Windows 탐색기는 창을 열고도 1 로 끝난다) */
export type OpenCommand = { file: string; args: string[]; options: Record<string, unknown>; anyExit: boolean }

/** macOS 의 open 은 꾸러미(.app 처럼 Finder 가 파일 하나로 다루는 폴더)를 열지 않고 실행한다. 어떤 확장자가 꾸러미인지는 그 Mac 에 깔린 앱이 정하므로,
 *  이름에 확장자가 있는 폴더는 모두 꾸러미일 수 있다고 본다. 점으로 시작하기만 하는 숨김 폴더(.config)는 확장자가 없는 것이다 */
export function maybePackage(path: string): boolean {
  const name = path.replace(/\/+$/, '').split('/').pop() ?? ''
  return /^.+\.[^.]+$/.test(name)
}

/** 탐색기에 넘길 경로 한 덩어리. 탐색기는 / 로 적힌 경로를 열지 못하므로 \ 로 맞추고, 큰따옴표로 감싼다: 빈칸이나 쉼표(탐색기 옵션을 가르는 글자)가 있어도 한 경로로 읽힌다.
 *  끝의 \ 는 뗀다 (닫는 따옴표 앞에 있으면 따옴표가 닫히지 않는다). 드라이브 뿌리(C:\)는 떼면 다른 뜻이 되므로 따옴표 없이 그대로 둔다 */
function explorerArg(path: string): string {
  const p = path.replace(/\//g, '\\')
  return /^[A-Za-z]:\\+$/.test(p) ? p.slice(0, 3) : `"${p.replace(/\\+$/, '')}"`
}

/** 그 플랫폼에서 폴더를 여는 명령. 모르는 플랫폼이거나 그 플랫폼의 절대 경로가 아니면 null (아무것도 실행하지 않는다).
 *  - macOS: /usr/bin/open. 꾸러미일 수 있는 폴더는 실행될 수 있으므로 열지 않고 Finder 에서 가리키기만 한다 (-R).
 *    real 은 링크를 다 따라간 진짜 경로: 이름에 확장자가 없는 링크가 꾸러미를 가리킬 수 있으므로 진짜 이름으로도 본다
 *  - Windows: 탐색기. 인자를 Node 가 다시 감싸지 않게 그대로 넘긴다 (windowsVerbatimArguments)
 *  - Linux: xdg-open (배포판마다 있는 곳이 달라 PATH 에서 찾는다) */
export function openCommand(platform: string, path: string, systemRoot = 'C:\\Windows', real = path): OpenCommand | null {
  if (!isAbsolutePath(path)) return null
  const options = { detached: true, stdio: 'ignore' }
  if (platform === 'darwin') return path.startsWith('/') ? { file: '/usr/bin/open', args: maybePackage(path) || maybePackage(real) ? ['-R', path] : [path], options, anyExit: false } : null
  if (platform === 'linux') return path.startsWith('/') ? { file: 'xdg-open', args: [path], options, anyExit: false } : null
  if (platform !== 'win32' || path.startsWith('/') || path.includes('"')) return null
  return { file: `${systemRoot.replace(/[\\/]+$/, '')}\\explorer.exe`, args: [explorerArg(path)], options: { ...options, windowsVerbatimArguments: true }, anyExit: true }
}

/** 띄운 프로그램에서 보는 것 (node:child_process 의 ChildProcess 와 같은 모양. 테스트가 바꿔 낀다) */
export type ChildLike = { on(event: string, heard: (...args: unknown[]) => void): unknown; unref?(): void }
export type OpenerDeps = {
  platform: () => string | undefined
  systemRoot: () => string | undefined
  /** 그 경로가 폴더인가 (없거나 파일이면 false) */
  isDir: (path: string) => Promise<boolean>
  /** 링크를 다 따라간 진짜 경로. macOS 에서 꾸러미인지 볼 때만 묻는다. 없거나 못 읽으면 받은 경로의 이름만 본다 */
  realPath?: (path: string) => Promise<string>
  spawn: (file: string, args: string[], options: Record<string, unknown>) => ChildLike
  /** 폴더인지 확인하는 데 기다리는 상한 (끊긴 네트워크 폴더는 답이 오래 걸린다) */
  checkMs?: number
  /** 띄운 프로그램이 이만큼 지나도 끝나지 않으면 연 것으로 친다 */
  settleMs?: number
}

const CHECK_MS = 3_000
const SETTLE_MS = 1_500

/** 약속을 ms 까지만 기다린다. 늦거나 실패하면 fallback */
const within = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
  new Promise((done) => {
    const timer = setTimeout(() => done(fallback), ms)
    p.then((v) => v, () => fallback).then((v) => {
      clearTimeout(timer)
      done(v)
    })
  })

/** 폴더 여는 일을 만든다. 절대 예외를 던지지 않는다.
 *  폴더가 맞는지 먼저 본다: 탐색기는 파일을 넘기면 그 파일을 실행하므로, 폴더가 아닌 것은 넘기지 않는다.
 *  띄운 프로그램은 기다리지 않는다 (detached · unref): 탐색기를 창마다 다른 프로세스로 쓰는 설정이면 그 프로세스가 창을 닫을 때까지 살아 있다.
 *  그래서 오류 없이 끝났거나(anyExit 가 아니면 코드 0) settleMs 동안 살아 있으면 연 것이고, 끝내지도 않는다 */
export function createOpener(deps: OpenerDeps): (path: string) => Promise<OpenResult> {
  const fail = (reason: OpenFailure): OpenResult => ({ ok: false, reason })
  return async (path) => {
    try {
      const platform = deps.platform() ?? ''
      const root = deps.systemRoot() || undefined
      const wait = deps.checkMs ?? CHECK_MS
      if (!openCommand(platform, path, root)) return fail('unsupported')
      if (!(await within(deps.isDir(path), wait, false))) return fail('missing')
      const real = platform === 'darwin' && deps.realPath ? await within(deps.realPath(path), wait, path) : path
      const cmd = openCommand(platform, path, root, real)
      if (!cmd) return fail('unsupported')
      return await new Promise<OpenResult>((done) => {
        const finish = (result: OpenResult) => {
          clearTimeout(alive)
          done(result)
        }
        const alive = setTimeout(() => finish({ ok: true }), deps.settleMs ?? SETTLE_MS)
        try {
          const child = deps.spawn(cmd.file, cmd.args, cmd.options)
          child.on('error', () => finish(fail('failed')))
          child.on('exit', (code) => finish(cmd.anyExit || code === 0 ? { ok: true } : fail('failed')))
          child.unref?.()
        } catch {
          finish(fail('failed'))
        }
      })
    } catch {
      return fail('failed')
    }
  }
}

type Proc = { platform?: string; env?: Record<string, string | undefined> }
/** 플러그인 타입에는 Node 가 없어 process 를 globalThis 에서 꺼낸다 */
const proc = (): Proc => (globalThis as { process?: Proc }).process ?? {}

/** 폴더를 이 컴퓨터의 파일 관리자로 연다 (실제 process·파일·spawn) */
export const openFolder = createOpener({
  platform: () => proc().platform,
  systemRoot: () => proc().env?.SystemRoot,
  isDir: async (path) => (await (stat as (p: string) => Promise<{ isDirectory(): boolean }>)(path)).isDirectory(),
  realPath: (path) => (realpath as (p: string) => Promise<string>)(path),
  spawn: spawn as OpenerDeps['spawn']
})
