// 폴더를 파일 관리자로 여는 명령 (#28). 여기서는 아무 프로그램도 띄우지 않는다 (spawn 을 바꿔 낀다). 실제로 띄워 보는 것은 src/opener-process.test.ts
import { assert, test } from 'orca/testing'
import { createOpener, maybePackage, openCommand, type ChildLike, type OpenerDeps } from './opener'

test('여는 명령: macOS 는 open 에 경로 하나. 꾸러미일 수 있는 폴더(이름에 확장자)는 열지 않고 Finder 에서 가리키기만 한다', () => {
  const plain = openCommand('darwin', '/Users/me/my shop, v2')
  assert.deepEqual([plain?.file, plain?.args, plain?.anyExit], ['/usr/bin/open', ['/Users/me/my shop, v2'], false])
  assert.deepEqual(plain?.options, { detached: true, stdio: 'ignore' }) // 셸을 거치지 않는다
  for (const path of ['/Users/me/Evil.app', '/Users/me/Evil.app/', '/work/app.xcodeproj', '/work/site.com', '/work/v1.2']) {
    assert.equal(maybePackage(path), true, path)
    assert.deepEqual(openCommand('darwin', path)?.args, ['-R', path], path)
  }
  // 점으로 시작하기만 하는 숨김 폴더, 위쪽 폴더 이름의 점, 점으로 끝나는 이름은 꾸러미가 아니다
  for (const path of ['/Users/me/.orca/bots/news', '/Users/me/.config', '/work/site.com/shop', '/work/shop.', '/']) {
    assert.equal(maybePackage(path), false, path)
    assert.deepEqual(openCommand('darwin', path)?.args, [path], path)
  }
})

test('여는 명령: Windows 는 탐색기에 큰따옴표로 감싼 경로 하나를 그대로 넘긴다 (빈칸·쉼표·/ 가 있어도 한 경로)', () => {
  const cmd = (path: string, root?: string) => openCommand('win32', path, root)
  const spaced = cmd('C:\\Users\\me\\my shop, v2')
  assert.deepEqual([spaced?.file, spaced?.args, spaced?.anyExit], ['C:\\Windows\\explorer.exe', ['"C:\\Users\\me\\my shop, v2"'], true])
  assert.deepEqual(spaced?.options, { detached: true, stdio: 'ignore', windowsVerbatimArguments: true })
  assert.equal('windowsHide' in (spaced?.options ?? {}), false) // 숨기면 탐색기 창도 숨는다
  assert.deepEqual(cmd('C:/Users/me/shop')?.args, ['"C:\\Users\\me\\shop"']) // 탐색기는 / 로 적힌 경로를 열지 못한다
  assert.deepEqual(cmd('C:\\work\\shop\\')?.args, ['"C:\\work\\shop"']) // 끝의 \ 가 닫는 따옴표를 먹지 않게
  assert.deepEqual(cmd('D:\\')?.args, ['D:\\'])
  assert.deepEqual(cmd('d:/')?.args, ['d:\\'])
  assert.deepEqual(cmd('\\\\wsl.localhost\\Ubuntu\\home\\me\\shop')?.args, ['"\\\\wsl.localhost\\Ubuntu\\home\\me\\shop"'])
  assert.equal(cmd('C:\\work', 'D:\\WINNT\\')?.file, 'D:\\WINNT\\explorer.exe')
  // 큰따옴표가 든 경로(Windows 에는 없다)와 POSIX 경로는 넘기지 않는다
  assert.equal(cmd('C:\\work\\a" /select,"C:\\x'), null)
  assert.equal(cmd('/Users/me/shop'), null)
})

test('여는 명령: Linux 는 xdg-open. 그 플랫폼의 절대 경로가 아니거나 모르는 플랫폼이면 아무것도 실행하지 않는다', () => {
  const linux = openCommand('linux', '/home/me/shop.app')
  assert.deepEqual([linux?.file, linux?.args, linux?.anyExit], ['xdg-open', ['/home/me/shop.app'], false])
  for (const [platform, path] of [['darwin', 'C:\\work'], ['darwin', '-R'], ['darwin', 'shop'], ['darwin', '\\\\server\\x'], ['linux', 'C:\\work'], ['win32', 'work\\shop'], ['freebsd', '/home/me'], ['', '/home/me']]) {
    assert.equal(openCommand(platform, path), null, `${platform} ${path}`)
  }
})

/** 가짜 프로그램: 띄운 것을 적고, 테스트가 끝남·오류를 흉내 낸다 */
function fake(platform: string, o: { dir?: boolean | Promise<boolean>; throws?: boolean; real?: (path: string) => Promise<string> } = {}) {
  const spawned: { file: string; args: string[]; options: Record<string, unknown> }[] = []
  const heard = new Map<string, (...args: unknown[]) => void>()
  const child: ChildLike & { unrefs: number } = {
    unrefs: 0,
    on: (event, cb) => void heard.set(event, cb),
    unref() {
      child.unrefs++
    }
  }
  const checked: string[] = []
  const deps: OpenerDeps = {
    platform: () => platform,
    systemRoot: () => undefined,
    isDir: async (path) => {
      checked.push(path)
      return o.dir ?? true
    },
    ...(o.real ? { realPath: o.real } : {}),
    spawn: (file, args, options) => {
      if (o.throws) throw new Error('spawn EACCES')
      spawned.push({ file, args, options })
      return child
    },
    checkMs: 40,
    settleMs: 40
  }
  return { open: createOpener(deps), spawned, checked, child, emit: (event: string, ...args: unknown[]) => heard.get(event)?.(...args) }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

test('열기: 폴더인지 먼저 보고, 폴더가 아니거나 없으면 아무것도 띄우지 않는다', async () => {
  const gone = fake('darwin', { dir: false })
  assert.deepEqual(await gone.open('/Users/me/shop'), { ok: false, reason: 'missing' })
  assert.deepEqual([gone.checked, gone.spawned], [['/Users/me/shop'], []])
  // 폴더인지 알아내는 데 너무 오래 걸리면(끊긴 네트워크 폴더) 기다리지 않고 못 찾은 것으로 둔다
  const stuck = fake('win32', { dir: new Promise<boolean>(() => {}) })
  assert.deepEqual(await stuck.open('\\\\gone\\share\\x'), { ok: false, reason: 'missing' })
  assert.deepEqual(stuck.spawned, [])
  // 못 여는 경로·플랫폼이면 폴더인지도 묻지 않는다
  const odd = fake('freebsd')
  assert.deepEqual(await odd.open('/home/me'), { ok: false, reason: 'unsupported' })
  assert.deepEqual(await fake('darwin').open('shop'), { ok: false, reason: 'unsupported' })
  assert.deepEqual([odd.checked, odd.spawned], [[], []])
})

test('열기 (macOS): 이름에 확장자가 없는 링크가 꾸러미를 가리키면 열지 않고 가리키기만 한다. 진짜 경로를 못 읽으면 받은 이름으로 본다', async () => {
  const args = async (path: string, real: (path: string) => Promise<string>, platform = 'darwin') => {
    const f = fake(platform, { real })
    const result = f.open(path)
    for (let i = 0; i < 5 && !f.spawned.length; i++) await tick()
    f.emit('exit', 0)
    await result
    return f.spawned[0]?.args
  }
  assert.deepEqual(await args('/Users/me/tool', async () => '/Applications/Tool.app'), ['-R', '/Users/me/tool'])
  // 진짜 경로도 보통 폴더면 연다 (/tmp → /private/tmp 처럼 위쪽이 링크인 것은 상관없다)
  assert.deepEqual(await args('/tmp/shop', async () => '/private/tmp/shop'), ['/tmp/shop'])
  assert.deepEqual(await args('/Users/me/tool', () => Promise.reject(new Error('EACCES'))), ['/Users/me/tool'])
  assert.deepEqual(await args('/Users/me/tool', () => new Promise<string>(() => {})), ['/Users/me/tool'])
  // 다른 플랫폼에서는 묻지 않는다
  let asked = 0
  const count = async () => { asked++; return '/x.app' }
  assert.deepEqual(await args('/home/me/tool', count, 'linux'), ['/home/me/tool'])
  assert.deepEqual(await args('C:\\work\\tool', count, 'win32'), ['"C:\\work\\tool"'])
  assert.equal(asked, 0)
})

test('열기: 띄운 프로그램이 0 으로 끝나면 연 것이고, 다른 코드나 오류면 실패다. 탐색기는 열고도 1 로 끝나므로 연 것으로 친다', async () => {
  const run = async (platform: string, path: string, event: string, ...args: unknown[]) => {
    const f = fake(platform)
    const result = f.open(path)
    await tick()
    f.emit(event, ...args)
    return [await result, f] as const
  }
  const [ok, mac] = await run('darwin', '/Users/me/shop', 'exit', 0)
  assert.deepEqual(ok, { ok: true })
  assert.deepEqual(mac.spawned, [{ file: '/usr/bin/open', args: ['/Users/me/shop'], options: { detached: true, stdio: 'ignore' } }])
  assert.equal(mac.child.unrefs, 1) // 띄운 프로그램을 붙들지 않는다
  assert.deepEqual((await run('darwin', '/Users/me/shop', 'exit', 1))[0], { ok: false, reason: 'failed' })
  assert.deepEqual((await run('linux', '/home/me/shop', 'exit', null))[0], { ok: false, reason: 'failed' }) // 신호로 끝났다
  assert.deepEqual((await run('darwin', '/Users/me/shop', 'error', new Error('ENOENT')))[0], { ok: false, reason: 'failed' })
  const [win, explorer] = await run('win32', 'C:\\work\\my shop', 'exit', 1)
  assert.deepEqual(win, { ok: true })
  assert.deepEqual(explorer.spawned[0].args, ['"C:\\work\\my shop"'])
  assert.deepEqual((await run('win32', 'C:\\work\\shop', 'error', new Error('ENOENT')))[0], { ok: false, reason: 'failed' })
})

test('열기: 띄운 프로그램이 끝나지 않고 살아 있으면 연 것이다 (창을 맡은 프로세스일 수 있어 끝내지 않는다). 띄우다 예외가 나도 던지지 않는다', async () => {
  const alive = fake('win32')
  const t0 = Date.now()
  assert.deepEqual(await alive.open('C:\\work\\shop'), { ok: true })
  assert.ok(Date.now() - t0 >= 30)
  assert.equal(alive.spawned.length, 1)
  alive.emit('exit', 1) // 나중에 끝나도 아무 일 없다
  assert.deepEqual(await fake('darwin', { throws: true }).open('/Users/me/shop'), { ok: false, reason: 'failed' })
})
