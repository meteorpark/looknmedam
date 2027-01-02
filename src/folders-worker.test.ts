// 폴더 줄의 실제 경로 (#28): src/worker.ts 를 가짜 Orca 위에서 돌린다 (경로 읽기, 패널에 내주기, 파일 관리자로 열기)
import { assert, hostError, mockHost, mountWorker, test, type MockHost } from 'orca/testing'
import type { OpenResult } from './folders'
import * as main from './worker'
import { CLI, FILES } from './worker/config'

CLI.run = async () => ({ ok: false, reason: 'none', message: '' })
// 테스트는 Finder·탐색기를 띄우지 않는다: 연 경로를 적어 두기만 한다
let opened: string[] = []
let answer: OpenResult | Promise<OpenResult> = { ok: true }
FILES.open = async (path) => {
  opened.push(path)
  return answer
}
const reset = () => {
  opened = []
  answer = { ok: true }
}

const T0 = Date.now()
const space = (id: string, path: string, more: Record<string, unknown> = {}) => ({
  id, kind: 'worktree', name: `이름-${id}`, path, branch: 'main', hostId: 'local', status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: 1 }, ...more
})
const SHOP = { project: '가게', projectId: 'shop' }
/** 프로젝트 '가게'의 워크스페이스 둘(작업 폴더가 다르다), 프로젝트가 없는 폴더 워크스페이스, 봇, 다른 컴퓨터의 워크스페이스 */
const WS = {
  workspaces: [
    space('w1', '/trees/shop/login-fix', SHOP),
    space('w2', '/trees/shop/search', SHOP),
    space('w3', '/Users/me/notes', { kind: 'folder', hostId: null }),
    space('bot', '/Users/me/.orca/bots/news'),
    space('far', '/home/me/api', { hostId: 'ssh:devbox', project: 'api', projectId: 'api' })
  ],
  truncated: false
}
const PROJECTS = {
  projects: [
    { id: 'shop', name: '가게', kind: 'git', hostId: 'local', path: '/Users/me/code/shop' },
    { id: 'api', name: 'api', kind: 'git', hostId: 'ssh:devbox', path: '/home/me/api' }
  ],
  truncated: false
}
const agent = (terminalId: string, state = 'working') => ({ terminalId, title: `제목 ${terminalId}`, agent: 'claude', state, stateStartedAt: T0 })
type Agents = Record<string, ReturnType<typeof agent>[]>
const ALL: Agents = { w1: [agent('t1')], w2: [agent('t2', 'done')], w3: [agent('t3')], bot: [agent('t4')], far: [agent('t5')] }
function host(agents: Agents = ALL, extra: Record<string, unknown> = {}): MockHost {
  return mockHost({
    results: {
      'workspace.list': WS,
      'project.list': PROJECTS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: agents[p?.workspaceId ?? ''] ?? [] }),
      ...extra
    },
    storage: { locale: 'ko-KR', prefs: { keepDays: 7, notifyWaiting: true, notifyDone: false } }
  })
}
const calls = (h: MockHost, method: string) => h.calls.filter((c) => c.method === method).length

test('폴더 경로: 프로젝트 폴더는 프로젝트의 폴더, 워크스페이스·봇 폴더는 그 워크스페이스의 폴더이고, 다른 컴퓨터의 것은 열 수 없다고 알린다', async () => {
  reset()
  const h = host()
  const worker = await mountWorker(main, { host: h })
  const snap = await worker.request('sessions.get')
  assert.deepEqual(snap.folders, {
    'p:shop': { path: '/Users/me/code/shop', open: true }, // 워크스페이스 w1·w2 의 작업 폴더가 아니라 프로젝트의 폴더 하나
    'w:w3': { path: '/Users/me/notes', open: true },
    'w:bot': { path: '/Users/me/.orca/bots/news', open: true },
    'p:api': { path: '/home/me/api', open: false }
  })
  // 줄 자체에는 경로를 싣지 않는다
  assert.ok(!JSON.stringify(snap.rows).includes('/Users/me'))
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('자주 연 폴더(#34): 세션이 없는 폴더도 실제 경로를 함께 보내고, 그 경로로 연다. 칸에도 목록에도 없는 폴더의 것은 보내지 않는다', async () => {
  reset()
  const h = host({})
  const worker = await mountWorker(main, { host: h })
  let snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows, [])
  assert.deepEqual(snap.frequent?.map((f) => f.key).sort(), ['p:api', 'p:shop', 'w:w3'])
  assert.deepEqual(snap.folders, {
    'p:shop': { path: '/Users/me/code/shop', open: true },
    'w:w3': { path: '/Users/me/notes', open: true },
    'p:api': { path: '/home/me/api', open: false }
  })
  assert.ok(!JSON.stringify(snap.frequent).includes('/Users/me'))
  assert.deepEqual(await worker.request('folder.open', { key: 'p:shop' }), { ok: true })
  assert.deepEqual(opened, ['/Users/me/code/shop'])
  await worker.request('prefs.set', { key: 'frequentCount', value: 0 })
  snap = await worker.request('sessions.get')
  assert.equal('folders' in snap, false)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('폴더 경로: 프로젝트 목록은 다시 읽을 때마다 묻지 않고, 처음 보는 프로젝트가 생겼을 때 다시 묻는다', async () => {
  reset()
  const agents: Agents = { w1: [agent('t1')] }
  let projects = PROJECTS.projects.slice(0, 1)
  const h = host(agents, { 'project.list': () => ({ projects, truncated: false }) })
  const worker = await mountWorker(main, { host: h })
  // w3 은 세션이 없지만 자주 연 폴더 칸에 보인다
  assert.deepEqual((await worker.request('sessions.get')).folders, { 'p:shop': { path: '/Users/me/code/shop', open: true }, 'w:w3': { path: '/Users/me/notes', open: true } })
  assert.equal(calls(h, 'project.list'), 1)
  await worker.request('sessions.refresh')
  await worker.request('sessions.refresh')
  assert.equal(calls(h, 'project.list'), 1)
  // 프로젝트를 새로 더하고 거기서 세션을 띄웠다 → 그 자리를 알려고 기다리지 않고 읽는다
  projects = PROJECTS.projects
  agents.far = [agent('t5')]
  const snap = await worker.request('sessions.refresh')
  assert.equal(calls(h, 'project.list'), 2)
  assert.deepEqual(snap.folders?.['p:api'], { path: '/home/me/api', open: false })
  await worker.request('sessions.refresh')
  assert.equal(calls(h, 'project.list'), 2)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('폴더 경로: 프로젝트 목록에 없는 프로젝트는 경로 없이 두고, 그것 때문에 매번 다시 묻지 않는다. 목록을 못 읽어도 나머지는 그대로다', async () => {
  reset()
  const some = host({ w1: [agent('t1')], far: [agent('t5')], w3: [agent('t3')] }, { 'project.list': { projects: PROJECTS.projects.slice(0, 1), truncated: false } })
  let worker = await mountWorker(main, { host: some })
  assert.deepEqual(Object.keys((await worker.request('sessions.get')).folders ?? {}).sort(), ['p:shop', 'w:w3'])
  await worker.request('sessions.refresh')
  assert.equal(calls(some, 'project.list'), 1)
  await worker.deactivate()

  const broken = host({ w1: [agent('t1')], w3: [agent('t3')] }, { 'project.list': () => { throw hostError('rate_limited', '요청이 너무 많습니다') } })
  worker = await mountWorker(main, { host: broken })
  const snap = await worker.request('sessions.get')
  assert.equal(snap.rows.length, 2)
  assert.deepEqual(snap.folders, { 'w:w3': { path: '/Users/me/notes', open: true } }) // 프로젝트 폴더 줄은 이름만 보인다
  await worker.request('sessions.refresh')
  assert.equal(calls(broken, 'project.list'), 1) // 실패한 뒤 바로 다시 묻지 않는다
  // 최근 오류에는 오류 종류만 남긴다 (Orca 의 문구에는 경로가 섞일 수 있다)
  const failed = (await worker.request('report.diagnostics')).errors.map((e) => e.replace(/^\S+ /, '')).filter((e) => e.startsWith('project.list'))
  assert.deepEqual(failed, ['project.list 실패: rate_limited'])
  await worker.deactivate()

  // 경로를 하나도 모르면 folders 를 싣지 않는다
  const bare = mockHost({
    results: { 'workspace.list': { workspaces: [{ id: 'w1', kind: 'worktree', name: 'a', branch: 'main' }], truncated: false }, 'agents.list': { agents: [agent('t1')] } }
  })
  worker = await mountWorker(main, { host: bare })
  assert.equal('folders' in (await worker.request('sessions.get')), false)
  await worker.deactivate()
})

test('폴더 열기: 패널이 보낸 key 로 워커가 아는 경로를 연다. 패널이 보낸 경로는 쓰지 않는다', async () => {
  reset()
  const h = host()
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  assert.deepEqual(await worker.request('folder.open', { key: 'p:shop' }), { ok: true })
  assert.deepEqual(await worker.request('folder.open', { key: 'w:bot' }), { ok: true })
  assert.deepEqual(opened, ['/Users/me/code/shop', '/Users/me/.orca/bots/news'])
  // key 말고 경로를 끼워 보내도 그 경로를 열지 않는다
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  assert.deepEqual(await worker.request('folder.open', { key: 'w:w3', path: '/etc' } as any), { ok: true })
  assert.equal(opened.at(-1), '/Users/me/notes')
  // 모르는 key, 경로처럼 생긴 key, 문자열이 아닌 key: 아무것도 열지 않는다
  opened = []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const key of ['p:nope', 'w:nope', 'n:["a","b"]', '/etc', '', 7, null, { path: '/etc' }] as any[]) {
    assert.deepEqual(await worker.request('folder.open', { key }), { ok: false, reason: 'unknown' }, String(key))
  }
  // 다른 컴퓨터의 폴더: 이 컴퓨터에서 같은 경로를 열지 않는다
  assert.deepEqual(await worker.request('folder.open', { key: 'p:api' }), { ok: false, reason: 'remote' })
  assert.deepEqual(opened, [])
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('폴더 열기: 못 열면 까닭을 돌려주고, 제보에 붙는 최근 오류에는 까닭만 남는다 (경로는 남기지 않는다)', async () => {
  reset()
  const h = host()
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  answer = { ok: false, reason: 'missing' }
  assert.deepEqual(await worker.request('folder.open', { key: 'p:shop' }), { ok: false, reason: 'missing' })
  answer = { ok: false, reason: 'failed' }
  assert.deepEqual(await worker.request('folder.open', { key: 'w:w3' }), { ok: false, reason: 'failed' })
  const diag = await worker.request('report.diagnostics')
  assert.deepEqual(diag.errors.map((e) => e.replace(/^\S+ /, '')).filter((e) => e.startsWith('폴더')), ['폴더 열기 실패: missing', '폴더 열기 실패: failed'])
  assert.ok(!JSON.stringify(diag).includes('/Users/me') && !worker.logs.join('\n').includes('/Users/me'))
  await worker.deactivate()
})

test('폴더 열기: 같은 폴더를 겹쳐 청하면 한 번만 연다', async () => {
  reset()
  const h = host()
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  let finish: (result: OpenResult) => void = () => {}
  answer = new Promise((done) => {
    finish = done
  })
  const [a, b] = [worker.request('folder.open', { key: 'p:shop' }), worker.request('folder.open', { key: 'p:shop' })]
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(opened, ['/Users/me/code/shop'])
  finish({ ok: true })
  assert.deepEqual(await Promise.all([a, b]), [{ ok: true }, { ok: true }])
  // 끝난 뒤에는 다시 열 수 있다
  answer = { ok: true }
  await worker.request('folder.open', { key: 'p:shop' })
  assert.equal(opened.length, 2)
  await worker.deactivate()
})
