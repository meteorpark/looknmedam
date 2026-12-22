// orca 명령 실행기를 실제 프로세스로 확인한다 (execFile 을 바꿔 끼지 않는다). 진짜 Orca 대신 가짜 명령을 임시 폴더에 만든다.
// Windows 는 진짜와 같은 차례로 띄운다: cmd → orca.cmd → orca.exe 자리의 node → Orca.exe 자리의 node.
// macOS·Linux 의 진짜 명령은 셸 스크립트가 exec 로 자리를 넘기므로 프로세스가 하나다.
import { assert, test } from 'orca/testing'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 테스트는 Node 에서 돈다
import { execFile } from 'node:child_process'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 테스트는 Node 에서 돈다
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 테스트는 Node 에서 돈다
import { tmpdir } from 'node:os'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 테스트는 Node 에서 돈다
import { join } from 'node:path'
import { createRunner, runOrca, type ExecFileLike } from './cli'

type NodeProcess = {
  platform: string
  execPath: string
  resourcesPath?: string
  env: Record<string, string | undefined>
  kill: (pid: number, signal: number | string) => void
}
const proc = (globalThis as unknown as { process: NodeProcess }).process
const win = proc.platform === 'win32'
const COMMAND: Record<string, string> = { win32: 'orca.cmd', linux: 'orca-ide' }

/** 켜지면 자기 프로세스 번호를 파일 이름으로 남기고, 둘째 인자(ms)만큼 기다렸다가 JSON 을 낸다 */
const ORCA = `import { writeFileSync } from 'node:fs'
writeFileSync(new URL('./pid-' + process.pid, import.meta.url), '')
const args = process.argv.slice(2)
setTimeout(() => console.log(JSON.stringify({ args, text: '탭 이름' })), Number(args[1]))
`
/** 진짜 orca.exe 처럼 다음 프로세스를 띄우고 끝날 때까지 기다린다 */
const LAUNCHER = `import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
writeFileSync(new URL('./pid-' + process.pid, import.meta.url), '')
const orca = fileURLToPath(new URL('./orca.mjs', import.meta.url))
process.exit(spawnSync(process.execPath, [orca, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1)
`

/** 가짜 앱 resources 폴더를 만들고, 끝나면 남은 가짜 프로세스와 함께 치운다 */
async function withApp(name: string, body: (resources: string, pids: () => number[]) => Promise<void>) {
  const root: string = mkdtempSync(join(realpathSync(tmpdir()), 'lnm-cli-'))
  const resources: string = join(root, name)
  const bin: string = join(resources, 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'orca.mjs'), ORCA)
  writeFileSync(join(bin, 'launcher.mjs'), LAUNCHER)
  const script = win
    ? ['@echo off', 'setlocal', 'set "SCRIPT_DIR=%~dp0"', `"${proc.execPath}" "%SCRIPT_DIR%launcher.mjs" %*`, 'exit /b %ERRORLEVEL%', ''].join('\r\n')
    : `#!/bin/sh\nexec '${proc.execPath}' "$(dirname "$0")/orca.mjs" "$@"\n`
  writeFileSync(join(bin, COMMAND[proc.platform] ?? 'orca'), script, { mode: 0o755 })
  const pids = () => (readdirSync(bin) as string[]).filter((f) => f.startsWith('pid-')).map((f) => Number(f.slice(4)))
  try {
    await body(resources, pids)
  } finally {
    for (const pid of pids()) if (alive(pid)) proc.kill(pid, 'SIGKILL')
    await gone(pids())
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    } catch {
      // Windows 는 막 끝난 프로세스의 폴더를 잠시 잡고 있다. 임시 폴더가 남는 것이 테스트의 진짜 실패 이유를 가리면 안 된다
    }
  }
}

function alive(pid: number): boolean {
  try {
    proc.kill(pid, 0)
    return true
  } catch (e) {
    return (e as { code?: unknown }).code !== 'ESRCH'
  }
}

/** 모두 끝나기를 5초까지 기다리고, 그래도 남은 것을 돌려준다 */
async function gone(pids: number[]): Promise<number[]> {
  const until = Date.now() + 5_000
  while (pids.some(alive) && Date.now() < until) await new Promise((next) => setTimeout(next, 50))
  return pids.filter(alive)
}

/** 워커가 쓰는 실행기 그대로: 앱 폴더만 가짜로 알려 준다 */
async function runReal(resources: string, args: string[]) {
  proc.resourcesPath = resources
  try {
    return await runOrca(args)
  } finally {
    delete proc.resourcesPath
  }
}

test('실제 프로세스: 6초 넘게 걸리는 명령을 끊지 않고 JSON 을 받는다', async () => {
  await withApp('resources', async (resources) => {
    const started = Date.now()
    const r = await runReal(resources, ['wait', '6500'])
    assert.deepEqual(r, { ok: true, json: { args: ['wait', '6500'], text: '탭 이름' } })
    assert.ok(Date.now() - started >= 6_400, `${Date.now() - started}ms`)
  })
})

test('실제 프로세스: 공백과 한글이 든 폴더에서도 실행한다', async () => {
  await withApp('룩앤 미담 app (1)', async (resources) => {
    assert.deepEqual(await runReal(resources, ['wait', '0', '--json']), { ok: true, json: { args: ['wait', '0', '--json'], text: '탭 이름' } })
  })
})

test('실제 프로세스: 제한 시간을 넘기면 실패로 끝나고, 띄운 프로세스가 하나도 남지 않는다', async () => {
  await withApp('resources', async (resources, pids) => {
    const spawned: number[] = []
    const recording: ExecFileLike = (...args) => {
      const child = execFile(...args) as { pid?: number }
      if (child.pid) spawned.push(child.pid)
      return child
    }
    const timeoutMs = 4_000
    const run = createRunner({ env: () => ({ platform: proc.platform, resourcesPath: resources, env: proc.env }), exists: (p) => existsSync(p) === true, execFile: recording, timeoutMs })
    const started = Date.now()
    const r = await run(['wait', '60000'])
    const took = Date.now() - started
    assert.equal(r.ok, false)
    assert.match(r.ok ? '' : r.message, /^시간 초과/)
    assert.ok(took >= timeoutMs - 50 && took < timeoutMs + 3_000, `${took}ms`)
    // 끊기 전에 실제로 끝까지 켜졌어야 뜻이 있다 (Windows 는 셸 아래 둘, 그 밖은 exec 로 하나)
    assert.equal(pids().length, win ? 2 : 1)
    const all = [...new Set([...spawned, ...pids()])]
    assert.equal((await gone(all)).length, 0, `남은 프로세스가 있다 (전체 ${all.length}개)`)
  })
})
