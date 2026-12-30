// 폴더 열기를 실제 프로세스로 확인한다 (spawn 을 바꿔 끼지 않는다).
// 어디서나: 없는 경로와 파일은 실제 파일 시스템으로 확인하고, 아무것도 띄우지 않는다.
// GitHub Actions 에서만: 임시 폴더를 Finder·탐색기로 실제로 연다 (개발하는 컴퓨터에서는 열지 않는다: 테스트를 돌릴 때마다 창이 뜨면 안 된다).
// Windows 는 열린 탐색기 창의 주소까지 확인한다: 빈칸·쉼표·한글이 든 경로가 한 경로로 넘어갔는지는 창을 봐야 안다 (탐색기는 틀린 경로를 받아도 다른 폴더를 열고 1 로 끝난다).
import { assert, test } from 'orca/testing'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 테스트는 Node 에서 돈다
import { execFile } from 'node:child_process'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 테스트는 Node 에서 돈다
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 테스트는 Node 에서 돈다
import { tmpdir } from 'node:os'
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 테스트는 Node 에서 돈다
import { join } from 'node:path'
import { openFolder } from './opener'

type NodeProcess = { platform: string; pid: number; env: Record<string, string | undefined> }
const proc = (globalThis as unknown as { process: NodeProcess }).process
const onCi = proc.env.GITHUB_ACTIONS === 'true'

/** 임시 폴더를 만들어 쓰고 치운다 */
async function withRoot(body: (root: string) => Promise<void>) {
  const root: string = mkdtempSync(join(realpathSync(tmpdir()), 'lnm-open-'))
  try {
    await body(root)
  } finally {
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    } catch {
      // 탐색기가 아직 붙들고 있을 수 있다 (임시 폴더라 남아도 된다)
    }
  }
}

test('실제 파일 시스템: 없는 경로와 파일은 열지 않는다 (아무것도 띄우지 않는다)', async () => {
  await withRoot(async (root) => {
    assert.deepEqual(await openFolder(join(root, 'nope')), { ok: false, reason: 'missing' })
    // 파일을 탐색기에 넘기면 그 파일이 실행된다 → 폴더가 아니면 넘기지 않는다
    const file: string = join(root, 'run-me.cmd')
    writeFileSync(file, 'exit 1\r\n')
    assert.deepEqual(await openFolder(file), { ok: false, reason: 'missing' })
    assert.deepEqual(await openFolder('relative/path'), { ok: false, reason: 'unsupported' })
  })
})

const powershell = (script: string): Promise<string> =>
  new Promise((done) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 20_000, windowsHide: true }, (_err: unknown, stdout: unknown) => done(String(stdout ?? '')))
  })
/** 열려 있는 탐색기 창들의 주소 (file:///C:/… 모양, 한 줄에 하나) */
const WINDOWS = '$w = (New-Object -ComObject Shell.Application).Windows(); foreach ($x in $w) { try { [Console]::Out.WriteLine($x.LocationURL) } catch {} }'
const closing = (token: string) => `$w = (New-Object -ComObject Shell.Application).Windows(); foreach ($x in @($w)) { try { if ($x.LocationURL -like '*${token}*') { $x.Quit() } } catch {} }`
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

if (onCi && proc.platform === 'win32') {
  test('Windows 탐색기: 빈칸·쉼표·한글·환경 변수처럼 보이는 글자(%TEMP%)가 든 폴더가 그 폴더로 열린다 (/ 로 적힌 경로도)', async () => {
    await withRoot(async (root) => {
      for (const [i, slashes] of [false, true].entries()) {
        const token = `lnm28x${proc.pid}x${i}`
        // 쉼표 뒤에 표시를 둔다: 쉼표에서 경로가 잘리거나 %TEMP% 가 다른 경로로 바뀌면 이 폴더가 열리지 않는다
        const dir: string = join(root, `my 폴더, %TEMP% ${token}`)
        mkdirSync(dir)
        try {
          assert.deepEqual(await openFolder(slashes ? dir.replace(/\\/g, '/') : dir), { ok: true })
          let urls = ''
          for (let n = 0; n < 30 && !urls.includes(token); n++) {
            await sleep(1_000)
            urls = await powershell(WINDOWS)
          }
          assert.ok(urls.includes(token), `그 폴더의 탐색기 창이 없다. 열린 창: ${JSON.stringify(urls)}`)
        } finally {
          await powershell(closing(token))
        }
      }
    })
  })
}

if (onCi && proc.platform === 'darwin') {
  test('macOS: 빈칸·쉼표·한글이 든 폴더를 open 으로 열고, 꾸러미일 수 있는 폴더는 가리키기만 한다 (둘 다 0 으로 끝난다)', async () => {
    await withRoot(async (root) => {
      const dir: string = join(root, 'my 폴더, v2')
      mkdirSync(dir)
      assert.deepEqual(await openFolder(dir), { ok: true })
      const pack: string = join(root, 'Not An App.app')
      mkdirSync(pack)
      assert.deepEqual(await openFolder(pack), { ok: true })
    })
  })
}
