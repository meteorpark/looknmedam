// orca 명령 후보 경로와 실행기. 실제 명령은 실행하지 않는다 (execFile 을 가짜로 바꿔 낀다)
import { assert, test } from 'orca/testing'
import { cliCandidates, createRunner, type ExecFileLike } from './cli'

const none = () => false
const only = (...paths: string[]) => (p: string) => paths.includes(p)

test('명령 후보: macOS 는 앱 안 bin/orca, 없으면 PATH 의 orca', () => {
  const res = '/Applications/Example.app/Contents/Resources'
  assert.deepEqual(cliCandidates('darwin', res, only(`${res}/bin/orca`)), [`${res}/bin/orca`])
  assert.deepEqual(cliCandidates('darwin', `${res}/`, only(`${res}/bin/orca`)), [`${res}/bin/orca`])
  assert.deepEqual(cliCandidates('darwin', res, none), ['orca'])
  assert.deepEqual(cliCandidates('darwin', undefined, () => true), ['orca'])
})

test('명령 후보: Windows 는 앱 안 orca.cmd, 없으면 PATH 의 orca.cmd. 무엇인지 모르는 orca.exe 는 후보에 없다', () => {
  const res = 'C:\\Program Files\\Example\\resources'
  assert.deepEqual(cliCandidates('win32', res, () => true), [`${res}\\bin\\orca.cmd`])
  assert.deepEqual(cliCandidates('win32', res, only(`${res}\\bin\\orca.exe`)), ['orca.cmd'])
  for (const list of [cliCandidates('win32', res, () => true), cliCandidates('win32', res, none), cliCandidates('win32', undefined, () => true)]) {
    assert.ok(!list.some((c) => c.endsWith('orca.exe')), JSON.stringify(list))
  }
  assert.deepEqual(cliCandidates('win32', res, none), ['orca.cmd'])
  assert.deepEqual(cliCandidates('win32', undefined, none), ['orca.cmd'])
})

test('명령 후보: Linux 는 앱 안 orca-ide → orca 순서, 없으면 PATH 의 orca-ide. 맨 이름 orca(화면 낭독기일 수 있다)는 절대 없다', () => {
  const res = '/opt/Example/resources'
  assert.deepEqual(cliCandidates('linux', res, () => true), [`${res}/bin/orca-ide`, `${res}/bin/orca`])
  assert.deepEqual(cliCandidates('linux', res, only(`${res}/bin/orca`)), [`${res}/bin/orca`])
  for (const list of [cliCandidates('linux', res, none), cliCandidates('linux', undefined, () => true), cliCandidates('linux', res, () => true)]) {
    assert.ok(!list.includes('orca'), JSON.stringify(list))
  }
  assert.deepEqual(cliCandidates('linux', res, none), ['orca-ide'])
})

test('명령 후보: 파일 확인이 예외를 던져도 없는 것으로 본다', () => {
  assert.deepEqual(cliCandidates('darwin', '/x', () => { throw new Error('denied') }), ['orca'])
})

test('명령 후보: 목록에 없는 플랫폼은 후보가 없다 (맨 이름 orca 를 실행하지 않는다)', () => {
  for (const platform of ['freebsd', 'aix', '', 'constructor', 'toString']) {
    assert.deepEqual(cliCandidates(platform, '/x', () => true), [], platform)
    assert.deepEqual(cliCandidates(platform, undefined, none), [], platform)
  }
})

type Call = { file: string; args: string[]; options: Record<string, unknown> }
/** 가짜 execFile: 명령마다 돌려줄 결과를 받는다 (err 또는 stdout, 'hang' = 콜백을 부르지 않는다) */
function fakeExec(answer: (file: string) => { err?: { code?: unknown; killed?: boolean; signal?: unknown }; stdout?: string } | 'hang') {
  const calls: Call[] = []
  const kills: string[] = []
  const execFile: ExecFileLike = (file, args, options, done) => {
    calls.push({ file, args, options })
    const a = answer(file)
    if (a !== 'hang') setTimeout(() => done(a.err ?? null, a.stdout ?? ''), 0)
    // 끝나지 않는 진짜 자식은 Node 를 붙잡아 둔다. 가짜도 그래야 Node 22 가 기다리는 도중에 테스트를 끝내지 않는다
    const alive = a === 'hang' ? setInterval(() => {}, 1_000) : undefined
    return { kill: (sig: string) => { kills.push(sig); clearInterval(alive) } }
  }
  return { execFile, calls, kills }
}
const MAC = '/Applications/Example.app/Contents/Resources'
const runner = (execFile: ExecFileLike, platform = 'darwin', exists: (p: string) => boolean = () => true, timeoutMs?: number) =>
  createRunner({ env: () => ({ platform, resourcesPath: MAC }), exists, execFile, ...(timeoutMs === undefined ? {} : { timeoutMs }) })

test('실행기: 못 찾으면 none, 실행 실패·JSON 아님은 error, 성공이면 JSON. 시간 초과는 SIGKILL 로 끝내게 한다', async () => {
  const missing = fakeExec(() => ({ err: { code: 'ENOENT' } }))
  assert.deepEqual(await runner(missing.execFile)(['x']), { ok: false, reason: 'none', message: '명령을 찾지 못함' })
  const failed = fakeExec(() => ({ err: { code: 1 } }))
  assert.deepEqual(await runner(failed.execFile)(['x']), { ok: false, reason: 'error', message: '실패 (1)' })
  const big = fakeExec(() => ({ err: { code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER', killed: true, signal: 'SIGTERM' } }))
  assert.deepEqual(await runner(big.execFile)(['x']), { ok: false, reason: 'error', message: '출력이 너무 큼' })
  const text = fakeExec(() => ({ stdout: 'not json' }))
  assert.deepEqual(await runner(text.execFile)(['x']), { ok: false, reason: 'error', message: 'JSON 이 아닌 응답' })
  const good = fakeExec(() => ({ stdout: '{"ok":true}' }))
  assert.deepEqual(await runner(good.execFile)(['terminal', 'list']), { ok: true, json: { ok: true } })
  assert.equal(good.calls[0].file, `${MAC}/bin/orca`)
  assert.deepEqual(good.calls[0].args, ['terminal', 'list'])
  assert.equal(good.calls[0].options.killSignal, 'SIGKILL')
  assert.equal(good.calls[0].options.cwd, MAC)
  assert.ok(!('shell' in good.calls[0].options))
  // 목록에 없는 플랫폼은 실행 자체를 하지 않는다
  const other = fakeExec(() => ({ stdout: '{}' }))
  assert.equal((await runner(other.execFile, 'freebsd')(['x'])).ok, false)
  assert.equal(other.calls.length, 0)
})

test('실행기: 첫 후보가 실패하고 둘째가 되면 다음부터 둘째를 먼저 쓴다', async () => {
  const res = '/opt/Example/resources'
  const fake = fakeExec((file) => (file.endsWith('orca-ide') ? { err: { code: 1 } } : { stdout: '{"n":1}' }))
  const run = createRunner({ env: () => ({ platform: 'linux', resourcesPath: res }), exists: () => true, execFile: fake.execFile })
  assert.deepEqual(await run(['a']), { ok: true, json: { n: 1 } })
  assert.deepEqual(fake.calls.map((c) => c.file), [`${res}/bin/orca-ide`, `${res}/bin/orca`])
  await run(['b'])
  assert.equal(fake.calls[2].file, `${res}/bin/orca`)
  assert.equal(fake.calls.length, 3)
})

test('실행기: Windows 는 명령 경로를 따옴표로 감싼 한 줄을 셸로 실행하고, 종료 코드 9009 는 못 찾음', async () => {
  const res = 'C:\\Program Files\\Example\\resources'
  const fake = fakeExec(() => ({ stdout: '{}' }))
  const run = createRunner({ env: () => ({ platform: 'win32', resourcesPath: res }), exists: () => true, execFile: fake.execFile })
  await run(['terminal', 'list', '--json'])
  assert.equal(fake.calls[0].file, `"${res}\\bin\\orca.cmd" terminal list --json`)
  assert.deepEqual(fake.calls[0].args, [])
  assert.equal(fake.calls[0].options.shell, true)
  assert.equal(fake.calls[0].options.cwd, res)
  const gone = fakeExec(() => ({ err: { code: 9009 } }))
  const run2 = createRunner({ env: () => ({ platform: 'win32', resourcesPath: res }), exists: () => true, execFile: gone.execFile })
  assert.deepEqual(await run2(['x']), { ok: false, reason: 'none', message: '명령을 찾지 못함' })
  // macOS 에서 9009 는 그냥 실패다
  assert.deepEqual(await runner(fakeExec(() => ({ err: { code: 9009 } })).execFile)(['x']), { ok: false, reason: 'error', message: '실패 (9009)' })
})

test('실행기: 자식이 끝나지 않아도 상한 시간(시간 초과 + 1초)이 지나면 실패로 끝내고 SIGKILL 을 보낸다', async () => {
  const fake = fakeExec(() => 'hang')
  const started = Date.now()
  const r = await runner(fake.execFile, 'darwin', () => true, 50)(['x'])
  assert.deepEqual(r, { ok: false, reason: 'error', message: '시간 초과 (끝나지 않음)' })
  assert.ok(Date.now() - started >= 1_000, `${Date.now() - started}ms`)
  assert.deepEqual(fake.kills, ['SIGKILL'])
  // execFile 이 예외를 던져도 실패로 돌려준다
  const throwing: ExecFileLike = () => {
    throw Object.assign(new Error('x'), { code: 'EACCES' })
  }
  assert.deepEqual(await runner(throwing)(['x']), { ok: false, reason: 'error', message: '실행하지 못함 (EACCES)' })
})

test('실행기: 기본 시간 제한은 Orca 가 목록 하나에 스스로 쓰는 상한(저장소 5초 + 터미널 3초)보다 길다', async () => {
  // 같거나 짧으면 Orca 가 곧 답할 명령을 우리가 먼저 끝내 "시간 초과 또는 중단 (SIGKILL)" 이 남는다 (0.20.1 까지는 5초)
  const mac = fakeExec(() => ({ stdout: '{}' }))
  await runner(mac.execFile)(['terminal', 'list'])
  assert.ok(Number(mac.calls[0].options.timeout) > 8_000, String(mac.calls[0].options.timeout))
  // Windows 는 셸만 끝내는 execFile 의 timeout 대신 우리 타이머로 끊는다 → 걸어 둔 타이머 시간을 본다
  const real = globalThis.setTimeout
  const delays: number[] = []
  const win = fakeExec(() => 'hang')
  globalThis.setTimeout = ((run: () => void, ms: number) => {
    delays.push(ms)
    return real(run, 0)
  }) as unknown as typeof setTimeout
  try {
    await runner(win.execFile, 'win32')(['terminal', 'list'])
  } finally {
    globalThis.setTimeout = real
  }
  assert.ok(!('timeout' in win.calls[0].options))
  assert.equal(delays.length, 2)
  assert.ok(Math.min(...delays) > 8_000, JSON.stringify(delays))
})

test('실행기: Windows 는 시간 초과 때 taskkill 로 셸 아래 프로세스까지 끝내고, 그게 안 되면 셸이라도 끝낸다', async () => {
  for (const works of [true, false]) {
    const calls: Call[] = []
    const kills: string[] = []
    let end: () => void = () => {}
    const execFile: ExecFileLike = (file, args, options, done) => {
      calls.push({ file, args, options })
      if (calls.length === 1) {
        // taskkill 로 끝난 셸은 신호가 아니라 종료 코드 1 로 끝난다
        end = () => done({ code: 1, killed: false }, '')
        return { pid: 42, kill: (sig: string) => { kills.push(sig); end() } }
      }
      setTimeout(() => {
        if (works) end()
        done(works ? null : { code: 128 }, '')
      }, 0)
      return {}
    }
    const run = createRunner({ env: () => ({ platform: 'win32', resourcesPath: 'C:\\Example', env: { SystemRoot: 'D:\\Win' } }), exists: () => true, execFile, timeoutMs: 20 })
    assert.deepEqual(await run(['x']), { ok: false, reason: 'error', message: '시간 초과 또는 중단 (SIGKILL)' })
    assert.equal(calls.length, 2)
    assert.equal(calls[1].file, 'D:\\Win\\System32\\taskkill.exe')
    assert.deepEqual(calls[1].args, ['/pid', '42', '/t', '/f'])
    assert.deepEqual(kills, works ? [] : ['SIGKILL'])
  }
})
