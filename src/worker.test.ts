// src/worker.ts 의 activate(orca) 를 가짜 Orca 위에서 돌린다.
import { assert, hostError, mockHost, mountWorker, test, type MockHost } from 'orca/testing'
import * as main from './worker'
import { projectOf } from './worker'

test('프로젝트 이름: Orca 가 준 project 만 쓰고, 없으면 비워 둔다', () => {
  assert.equal(projectOf({ project: ' gbike-core-api-server ' }), 'gbike-core-api-server')
  assert.equal(projectOf({ project: null }), '')
  assert.equal(projectOf({}), '')
})

const WS = {
  workspaces: [
    { id: 'w1', kind: 'worktree', name: 'my-app', path: '/x', branch: 'main', hostId: 'local', status: { state: 'working', unread: false, terminalCount: 2, lastActivityAt: 1 } },
    { id: 'w2', kind: 'folder', name: 'idle-folder', path: '/y', branch: null, hostId: 'local', status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: null } }
  ],
  truncated: false
}

/** 문구를 확인하는 테스트는 한국어로 고정 (패널이 알려 준 언어가 저장돼 있는 상태) */
const KO = { locale: 'ko-KR' }

/** 테스트 시작 시각. 완료는 7일이 지나면 목록에서 빠지므로 시각은 지금 기준으로 잡는다 */
const T0 = Date.now()
const agent = (terminalId: string, state: string, title: string, at = T0) => ({
  terminalId, title, agent: 'claude', state, stateStartedAt: at
})

function host(agents: ReturnType<typeof agent>[], extra: Record<string, unknown> = {}) {
  return mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (params: { workspaceId?: string }) => ({ agents: params?.workspaceId === 'w1' ? agents : [] }),
      'terminal.focus': { focused: true },
      ...extra
    },
    settings: { notifyWaiting: true, notifyDone: false },
    storage: KO
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const paramsOf = (h: MockHost, method: string): any[] => h.calls.filter((c) => c.method === method).map((c) => c.params)

// 워커는 상태 표시줄·패널 갱신을 1초씩 모아서 보낸다
const wait = () => new Promise((r) => setTimeout(r, 1100))

test('시작하면 모든 워크스페이스 세션을 모으고 상태 표시줄을 맞춘다 (시작 때는 알림 없음)', async () => {
  const h = host([agent('t1', 'blocked', 'API 수정'), agent('t2', 'working', '테스트')])
  const worker = await mountWorker(main, { host: h })
  const snap = await worker.request('sessions.get')
  assert.equal(snap.rows.length, 2)
  assert.equal(snap.rows[0].key, 't1') // 승인이 맨 위
  assert.equal(snap.rows[0].workspaceName, 'my-app')
  assert.deepEqual(snap.counts, { all: 2, waiting: 1, done: 0, working: 1, idle: 0 })
  // 쉬는 워크스페이스(터미널 0개)는 처음 한 번 훑고, 2분 안의 다시 읽기에서는 건너뛴다
  const idleReads = () => paramsOf(h, 'agents.list').filter((p) => p?.workspaceId === 'w2').length
  assert.equal(idleReads(), 1)
  await worker.request('sessions.refresh')
  assert.equal(idleReads(), 1)
  await wait()
  const bar = paramsOf(h, 'statusBar.update').at(-1)
  assert.equal(bar.text, '승인 대기: API 수정') // 승인 대기가 있으면 그 세션 이름
  assert.equal(bar.tone, 'warning')
  assert.equal(paramsOf(h, 'notifications.show').length, 0)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('승인 대기로 바뀌면 알리고, 완료는 설정이 꺼져 있으면 알리지 않는다', async () => {
  const h = host([agent('t1', 'working', 'API 수정')])
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1', title: 'API 수정', state: 'waiting', receivedAt: T0 + 2000 })
  await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1', title: 'API 수정', state: 'done', receivedAt: T0 + 3000 })
  await wait()
  const shown = paramsOf(h, 'notifications.show')
  assert.equal(shown.length, 1)
  assert.equal(shown[0].title, '승인 필요 — my-app')
  const snap = await worker.request('sessions.get')
  assert.equal(snap.counts.done, 1)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('열면 그 터미널로 가고 완료 표시가 지워지며, 확인 표시는 저장된다', async () => {
  const h = host([agent('t1', 'done', '끝난 작업'), agent('t2', 'done', '또 끝난 작업')])
  const worker = await mountWorker(main, { host: h, })
  await worker.request('sessions.get')
  const opened = await worker.request('session.open', { key: 't1' })
  assert.equal(paramsOf(h, 'terminal.focus').length, 1)
  assert.equal(paramsOf(h, 'terminal.focus')[0].terminalId, 't1')
  assert.equal(typeof opened.opened, 'boolean')
  let snap = await worker.request('sessions.get')
  assert.deepEqual([snap.counts.done, snap.counts.idle], [1, 1])
  await worker.request('sessions.dismissDone')
  snap = await worker.request('sessions.get')
  assert.deepEqual([snap.counts.done, snap.counts.idle], [0, 2])
  assert.deepEqual((h.data().storage.dismissed as string[]).sort(), ['t1', 't2'])
  // 다시 작업하면 확인 표시는 풀린다
  await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1', state: 'working', receivedAt: T0 + 5000 })
  snap = await worker.request('sessions.get')
  assert.equal(snap.counts.working, 1)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('워커가 다시 시작돼도 완료 확인 표시가 남는다', async () => {
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? [agent('t1', 'done', '끝')] : [] })
    },
    storage: { dismissed: ['t1', 'gone'] }
  })
  const worker = await mountWorker(main, { host: h })
  const snap = await worker.request('sessions.get')
  assert.equal(snap.rows[0].dismissed, true)
  assert.deepEqual(h.data().storage.dismissed, ['t1']) // 사라진 세션 표시는 정리
  await worker.deactivate()
})

test('닫힌 터미널은 다시 읽을 때 목록에서 빠진다', async () => {
  let agents = [agent('t1', 'working', 'a'), agent('t2', 'working', 'b')]
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? agents : [] })
    }
  })
  const worker = await mountWorker(main, { host: h })
  assert.equal((await worker.request('sessions.get')).rows.length, 2)
  agents = [agent('t2', 'working', 'b')]
  const snap = await worker.request('sessions.refresh')
  assert.deepEqual(snap.rows.map((r) => r.key), ['t2'])
  await worker.deactivate()
})

test('단축키·상태 표시줄: 가장 오래 기다린 승인 세션으로 가고, 없으면 사이드바를 연다', async () => {
  let agents = [agent('t1', 'working', '빌드', 1), agent('t2', 'blocked', '나중 승인', 900), agent('t3', 'waiting', '먼저 승인', 500)]
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? agents : [] }),
      'terminal.focus': { focused: true },
      'commands.run': { ran: true }
    },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  assert.equal(await worker.command('looknmedam.nextWaiting'), '승인 대기로 이동: 먼저 승인')
  assert.equal(paramsOf(h, 'terminal.focus').at(-1).terminalId, 't3')
  await wait()
  const bar = paramsOf(h, 'statusBar.update').at(-1)
  assert.equal(bar.text, '승인 대기: 먼저 승인 외 1')
  assert.equal(bar.icon, 'warning')

  agents = [agent('t1', 'working', '빌드', 1)]
  await worker.request('sessions.refresh')
  await worker.request('panel.alive', { id: 'p1', mountedAt: Date.now() }) // 패널이 떠 있으면 한 번만 뒤집는다 (닫기)
  assert.equal(await worker.command('looknmedam.statusPress'), '승인을 기다리는 세션이 없어요')
  assert.deepEqual(paramsOf(h, 'commands.run').map((p) => p.action), ['sidebar.right.toggle'])
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

/**
 * 오른쪽 사이드바 흉내: sidebar.right.toggle 로 열고 닫히고, 열리면 새 패널이 delays 순서대로 늦게 신호를 보낸다.
 * open 이 처음 상태 (멈춘 패널이 떠 있으면 true)
 */
async function sidebarWorker(open: boolean, delays: number[] = []) {
  const side = { open, toggles: 0 }
  let worker: Awaited<ReturnType<typeof mountWorker>> | null = null
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': { agents: [] },
      'commands.run': () => {
        side.toggles++
        side.open = !side.open
        if (side.open) {
          const mountedAt = Date.now()
          const id = `mount-${side.toggles}`
          // 테스트가 끝난 뒤 도착한 신호는 버린다 (진짜 패널도 실패를 삼킨다)
          setTimeout(() => void worker?.request('panel.alive', { id, mountedAt }).catch(() => {}), delays.shift() ?? 50)
        }
        return { ran: true }
      }
    },
    storage: KO
  })
  worker = await mountWorker(main, { host: h })
  return { side, worker }
}

test('멈춘 패널 다시 띄우기: 신호가 끊긴 채 열려 있으면 닫았다 열고, 새 패널 신호가 오면 멈춘다', async () => {
  const { side, worker } = await sidebarWorker(true)
  await worker.command('looknmedam.statusPress')
  assert.equal(side.toggles, 2) // 닫기(신호 없음) → 열기(새 패널 신호)
  assert.ok(side.open)
  await worker.command('looknmedam.statusPress') // 이제 살아 있으니 그냥 닫기
  assert.equal(side.toggles, 3)
  assert.ok(!side.open)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('멈춘 패널 다시 띄우기: 새 패널 신호가 늦게 와 그사이 닫았으면 한 번 더 열어 열린 채 끝난다', async () => {
  // 닫혀 있음 → 열기(패널 신호 2.5초 뒤) → 기다리다 닫기 → 그때 늦은 신호 도착 → 다시 열기
  const { side, worker } = await sidebarWorker(false, [2_500, 50])
  await worker.command('looknmedam.statusPress')
  assert.equal(side.toggles, 3)
  assert.ok(side.open)
  await worker.deactivate()
})

test('팔레트 Reload the panel: 패널이 살아 있어도 닫았다 다시 열고, 겹쳐 눌러도 한 번만 돈다', async () => {
  const { side, worker } = await sidebarWorker(true)
  await worker.request('panel.alive', { id: 'first', mountedAt: Date.now() })
  await Promise.all([worker.command('looknmedam.reloadPanel'), worker.command('looknmedam.reloadPanel')])
  assert.equal(side.toggles, 2)
  assert.ok(side.open)
  await worker.deactivate()
})

test('완료 칩의 ✓: 그 세션만 대기로 옮긴다', async () => {
  const h = host([agent('t1', 'done', 'a'), agent('t2', 'done', 'b')])
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await worker.request('session.dismiss', { key: 't2' })
  const snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => [r.key, r.dismissed]), [['t1', false], ['t2', true]])
  await worker.deactivate()
})

test('답이 끝났는데 백그라운드 셸만 도는 작업 중은 따로 표시하고, 다시 일하면 되돌린다', async () => {
  const OLD = T0 - 5 * 60_000
  const FOOTER = ['✻ Baked for 8m 52s · done 9:59 AM · 1 shell still running', '────', '❯', '────', '  ⏵⏵ auto mode on · 1 shell · ↓ to manage']
  const BUSY = ['✻ Thinking… (esc to interrupt)', '────', '❯', '────', '  ⏵⏵ auto mode on · 1 shell · ↓ to manage']
  let screen = FOOTER
  let agents = [agent('t1', 'working', '페이지 서버', OLD), agent('t2', 'working', '방금 시작', T0)]
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? agents : [] }),
      'terminal.read': () => ({ lines: screen, truncated: false })
    },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await new Promise((r) => setTimeout(r, 100))
  let snap = await worker.request('sessions.get')
  assert.equal(snap.rows.find((r) => r.key === 't1')?.background, 1)
  assert.equal(snap.rows.find((r) => r.key === 't2')?.background, undefined) // 1분이 안 된 작업 중은 읽지 않음
  assert.equal(paramsOf(h, 'terminal.read').length, 1)
  await wait()
  assert.equal(paramsOf(h, 'statusBar.update').at(-1).text, '작업 1 · 백그라운드 1')
  // 같은 작업 중이 이어지면 1분 안에는 다시 읽지 않는다
  await worker.request('sessions.refresh')
  await new Promise((r) => setTimeout(r, 100))
  assert.equal(paramsOf(h, 'terminal.read').length, 1)
  // 새 지시로 상태가 바뀌면(완료→작업 중) 표시를 지운다
  agents = [agent('t1', 'done', '페이지 서버', T0 + 1), agents[1]]
  await worker.request('sessions.refresh')
  agents = [agent('t1', 'working', '페이지 서버', T0 + 2), agents[1]]
  screen = BUSY
  snap = await worker.request('sessions.refresh')
  assert.equal(snap.rows.find((r) => r.key === 't1')?.background, undefined)
  await worker.deactivate()
})

test('이벤트가 계속 오는 세션도 다시 읽기에서 제목·에이전트·채팅 표시를 받는다', async () => {
  const chatAgent = { terminalId: null, title: 'claude', agent: 'claude', state: 'working', stateStartedAt: T0, sessionId: 'sess-x' }
  let emitDuringList: (() => Promise<void>) | null = null
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': async (p: { workspaceId?: string }) => {
        if (p?.workspaceId !== 'w1') return { agents: [] }
        const during = emitDuringList
        emitDuringList = null // 한 번만 (이벤트가 다시 읽기를 부르고 그게 또 이벤트를 부르는 고리를 막음)
        if (during) {
          void during() // 목록을 읽는 사이 상태 이벤트가 온다 (기다리면 가짜 Orca 가 서로 막힌다)
          await new Promise((r) => setTimeout(r, 20))
        }
        return { agents: [chatAgent] }
      },
      'agent.listSessions': {
        sessions: [{ sessionId: 'sess-x', agent: 'claude', title: '훅 경로 오류 해결', workspaceId: 'w1', hostId: 'local', branch: null, createdAt: 1, updatedAt: 2, messageCount: 3, totalTokens: 4, running: true }],
        truncated: false
      }
    },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  // 처음 보는 세션이 이벤트로 먼저 들어옴 (에이전트·채팅 정보 없음)
  await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p-x', state: 'working', receivedAt: T0, sessionId: 'sess-x' })
  emitDuringList = () => worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p-x', state: 'working', receivedAt: T0 + 5, sessionId: 'sess-x' })
  await worker.request('sessions.refresh')
  await new Promise((r) => setTimeout(r, 100))
  const row = (await worker.request('sessions.get')).rows.find((r) => r.key === 's:sess-x')
  assert.equal(row?.agent, 'claude')
  assert.equal(row?.chat, true)
  assert.equal(row?.title, '훅 경로 오류 해결')
  await worker.deactivate()
})

test('워크스페이스 이름을 바꾸면 다음 다시 읽기에서 칩의 워크스페이스 이름도 바뀐다 (터미널·채팅만 있는 워크스페이스 모두)', async () => {
  const ws = (a: string, b: string) => ({
    workspaces: [
      { id: 'w1', kind: 'worktree', name: a, path: '/x', branch: 'main', hostId: 'local', status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: 1 } },
      // 채팅 창만 있는 워크스페이스 (Orca 는 inactive·터미널 0개로 보낸다)
      { id: 'wc', kind: 'folder', name: b, path: '/c', branch: null, hostId: null, status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: null } }
    ],
    truncated: false
  })
  let list = ws('새 워크스페이스', '채팅 워크스페이스')
  const h = mockHost({
    results: {
      'workspace.list': () => list,
      'agents.list': (p: { workspaceId?: string }) => ({
        agents: p?.workspaceId === 'w1'
          ? [agent('t1', 'working', '작업')]
          : p?.workspaceId === 'wc'
            ? [{ terminalId: null, title: null, agent: 'claude', state: 'working', stateStartedAt: Date.now(), sessionId: 'sess-c' }]
            : []
      }),
      'agent.listSessions': { sessions: [], truncated: false }
    },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  const names = async (name: 'sessions.get' | 'sessions.refresh') =>
    Object.fromEntries((await worker.request(name)).rows.map((r) => [r.key, r.workspaceName]))
  assert.deepEqual(await names('sessions.get'), { t1: '새 워크스페이스', 's:sess-c': '채팅 워크스페이스' })
  list = ws('결제 리팩터링', '운영 채팅')
  // 이벤트가 먼저 와도 (상태만 바뀜) 다시 읽기가 이름을 맞춘다
  await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1', state: 'done', receivedAt: Date.now() })
  assert.deepEqual(await names('sessions.refresh'), { t1: '결제 리팩터링', 's:sess-c': '운영 채팅' })
  await worker.deactivate()
})

test('Orca 탭 제목을 바꾸면 다음 다시 읽기에서 목록 제목도 바뀐다', async () => {
  let agents = [agent('t1', 'working', '예전 제목')]
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? agents : [] })
    },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  assert.equal((await worker.request('sessions.get')).rows[0].title, '예전 제목')
  agents = [agent('t1', 'working', '새 탭 이름')]
  assert.equal((await worker.request('sessions.refresh')).rows[0].title, '새 탭 이름')
  // 탭 제목이 에이전트 이름뿐이면(제목 없음) 아는 제목을 그대로 둔다
  agents = [{ ...agent('t1', 'working', 'claude') }]
  assert.equal((await worker.request('sessions.refresh')).rows[0].title, '새 탭 이름')
  await worker.deactivate()
})

test('누른 동작(열기·✓)은 1초 모으기를 기다리지 않고 패널에 바로 보낸다', async () => {
  const h = host([agent('t1', 'done', 'a'), agent('t2', 'done', 'b')])
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await wait() // 시작 때 목록은 보낸 상태에서
  const before = worker.posts.length
  await worker.request('session.open', { key: 't1' })
  await new Promise((r) => setTimeout(r, 50))
  const last = worker.posts.at(-1)?.payload as { rows: { key: string; dismissed: boolean }[] }
  assert.ok(worker.posts.length > before, '50ms 안에 패널 갱신이 나가야 함')
  assert.equal(last.rows.find((r) => r.key === 't1')?.dismissed, true)
  await worker.deactivate()
})

const WS2 = {
  workspaces: [
    { id: 'w1', kind: 'worktree', name: 'my-app', path: '/x', branch: 'main', hostId: 'local', status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: 1 } },
    { id: 'w3', kind: 'folder', name: '홈페이지', path: '/z', branch: null, hostId: 'local', status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: 1 } }
  ],
  truncated: false
}

test('한 워크스페이스를 못 읽어도 그 세션과 완료 확인 표시는 남는다', async () => {
  let failW3 = false
  const h = mockHost({
    results: {
      'workspace.list': WS2,
      'agents.list': (p: { workspaceId?: string }) => {
        if (p?.workspaceId === 'w3') {
          if (failW3) throw hostError('rate_limited', '요청이 너무 많습니다', 500)
          return { agents: [agent('t3', 'done', '홈페이지 작업')] }
        }
        return { agents: [agent('t1', 'working', 'a')] }
      }
    },
    storage: { dismissed: ['t3'] }
  })
  const worker = await mountWorker(main, { host: h })
  assert.equal((await worker.request('sessions.get')).rows.length, 2)
  failW3 = true
  const snap = await worker.request('sessions.refresh')
  assert.deepEqual(snap.rows.map((r) => r.key).sort(), ['t1', 't3'])
  assert.equal(snap.rows.find((r) => r.key === 't3')?.dismissed, true)
  assert.deepEqual(h.data().storage.dismissed, ['t3'])
  await worker.deactivate()
})

test('터미널 id 없이 온 이벤트도 같은 세션 줄로 모이고, 알림은 한 번만', async () => {
  const h = host([agent('t1', 'working', 'API 수정')])
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1', state: 'working', receivedAt: T0 + 1500 })
  await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', title: '⠋ spinner', state: 'waiting', receivedAt: T0 + 2000 })
  const snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => [r.key, r.state, r.title]), [['t1', 'waiting', 'API 수정']])
  await wait()
  assert.equal(paramsOf(h, 'notifications.show').length, 1)
  await worker.deactivate()
})

test('메인 에이전트의 턴이 끝나도 서브에이전트가 돌고 있으면 작업 중으로 둔다 (issue #2)', async () => {
  // Orca 는 메인 에이전트가 멈춰도 백그라운드 서브에이전트가 남아 있으면 줄의 상태(state)를 working 으로 두고,
  // 메인 에이전트만의 상태는 mainAgent 에 따로 싣는다. Orca 화면은 합친 상태를 보여 주므로 목록도 그것을 따른다
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? [agent('t1', 'working', '코드 리뷰')] : [] })
    },
    settings: { notifyWaiting: true, notifyDone: true },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  const pane = { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1' }
  const lead = { state: 'done', outcome: 'success', stateStartedAt: T0 + 60_000 } as const
  // 메인 에이전트는 끝났고(mainAgent.done) 서브에이전트는 아직 돈다(state working)
  await worker.emit('agent.status.changed', { ...pane, state: 'working', receivedAt: T0 + 60_000, mainAgent: lead })
  let snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => [r.key, r.state, r.since]), [['t1', 'working', T0]]) // 상태가 그대로니 시작 시각도 그대로
  // 다시 읽어도 (agents.list 는 합친 상태 working 을 준다) 완료로 돌아가지 않는다
  snap = await worker.request('sessions.refresh')
  assert.deepEqual(snap.rows.map((r) => [r.key, r.state]), [['t1', 'working']])
  await wait()
  assert.equal(paramsOf(h, 'notifications.show').length, 0) // 아직 끝나지 않았으니 완료 알림도 없다
  // 서브에이전트까지 끝나면 그때 완료
  await worker.emit('agent.status.changed', { ...pane, state: 'done', receivedAt: T0 + 300_000, mainAgent: lead })
  snap = await worker.request('sessions.get')
  // 완료 시각은 줄이 완료로 바뀐 때 (메인 에이전트가 먼저 끝난 시각이 아니다)
  assert.deepEqual(snap.rows.map((r) => [r.key, r.state, r.since]), [['t1', 'done', T0 + 300_000]])
  await wait()
  assert.equal(paramsOf(h, 'notifications.show').length, 1)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('서브에이전트가 승인을 기다리면 승인 필요로 보이고, 허용한 뒤에는 늦게 읽힌 목록이 되돌리지 못한다', async () => {
  let agents = [agent('t1', 'working', '코드 리뷰')]
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? agents : [] }),
      'terminal.read': { lines: [], truncated: false }
    },
    settings: { notifyWaiting: true, notifyDone: false },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  const pane = { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1' }
  const lead = { state: 'working', stateStartedAt: T0 } as const // 메인 에이전트는 처음부터 계속 일하는 중
  await worker.emit('agent.status.changed', { ...pane, state: 'blocked', receivedAt: T0 + 50_000, mainAgent: lead })
  let snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => [r.key, r.state, r.since]), [['t1', 'blocked', T0 + 50_000]])
  // 허용: 다시 작업 중. 시작 시각은 메인 에이전트의 옛 시각(T0)으로 되돌아가지 않는다
  await worker.emit('agent.status.changed', { ...pane, state: 'working', receivedAt: T0 + 70_000, mainAgent: lead })
  snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => [r.key, r.state, r.since]), [['t1', 'working', T0 + 70_000]])
  // 목록이 아직 예전 승인 대기를 준다 → 이벤트가 알려 준 더 새 상태를 지킨다
  agents = [agent('t1', 'blocked', '코드 리뷰', T0 + 50_000)]
  snap = await worker.request('sessions.refresh')
  assert.deepEqual(snap.rows.map((r) => [r.key, r.state]), [['t1', 'working']])
  await wait()
  assert.equal(paramsOf(h, 'notifications.show').length, 1) // 승인 필요 알림 한 번
  await worker.deactivate()
})

test('워크스페이스 변경 이벤트가 몰려도 다시 읽기는 한 번, 저장은 바뀔 때만', async () => {
  const h = host([agent('t1', 'working', 'a')])
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  const before = paramsOf(h, 'workspace.list').length
  for (let i = 0; i < 10; i++) await worker.emit('workspace.changed', { context: null })
  for (let i = 0; i < 5; i++) await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1', state: 'working', receivedAt: T0 + 2000 + i })
  await wait()
  await worker.request('sessions.get')
  assert.equal(paramsOf(h, 'workspace.list').length - before, 1)
  assert.equal(paramsOf(h, 'storage.set').length, 0) // 완료 확인 표시가 바뀐 적 없음
  await worker.deactivate()
})

test('채팅 창만 있는 워크스페이스(터미널 0개)의 에이전트도 목록에 남는다', async () => {
  const ws = {
    workspaces: [
      // 채팅 창만 쓰는 워크스페이스: 터미널은 0개지만 쉬는 중은 아니다
      { id: 'wc', kind: 'worktree', name: 'n2', path: '/c', branch: 'main', hostId: 'local', status: { state: 'done', unread: false, terminalCount: 0, lastActivityAt: 1 } },
      // 실제 Orca 는 채팅 창만 있는 워크스페이스를 inactive·터미널 0개로 보낸다 (빈 워크스페이스와 같다)
      { id: 'wi', kind: 'folder', name: 'quiet', path: '/q', branch: null, hostId: 'local', status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: null } },
      { id: 'we', kind: 'folder', name: 'empty', path: '/e', branch: null, hostId: 'local', status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: null } }
    ],
    truncated: false
  }
  const chatIn = (id: string) => ({ terminalId: null, title: null, agent: 'claude', state: 'working', stateStartedAt: Date.now(), sessionId: `sess-${id}` })
  const h = mockHost({
    results: {
      'workspace.list': ws,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'wc' ? [chatIn('c')] : p?.workspaceId === 'wi' ? [chatIn('i')] : [] }),
      'agent.listSessions': { sessions: [], truncated: false }
    }
  })
  const worker = await mountWorker(main, { host: h })
  const reads = (id: string) => paramsOf(h, 'agents.list').filter((p) => p?.workspaceId === id).length
  // 처음 다시 읽기는 쉬는 워크스페이스까지 모두 훑는다
  let snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => r.key).sort(), ['s:sess-c', 's:sess-i'])
  // 2분 안의 다시 읽기: 줄이 있는 쉬는 워크스페이스(wi)는 계속 읽어 줄을 지키고, 빈 곳(we)은 건너뛴다
  const [wiBefore, weBefore] = [reads('wi'), reads('we')]
  snap = await worker.request('sessions.refresh')
  assert.deepEqual(snap.rows.map((r) => r.key).sort(), ['s:sess-c', 's:sess-i'])
  assert.equal(reads('wi'), wiBefore + 1)
  assert.equal(reads('we'), weBefore)
  await worker.deactivate()
})

test('탭 제목이 "Claude Code" 기본값인 터미널은 세션 기록 제목으로, 기록도 없으면 비워 둔다', async () => {
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({
        agents: p?.workspaceId === 'w1'
          ? [
              { ...agent('t1', 'working', '✳ Claude Code', 1), sessionId: 'sess-1' },
              { ...agent('t2', 'blocked', 'Claude Code', 2), sessionId: 'sess-2' },
              { ...agent('t3', 'working', '⠋ 결제 리팩터링', 3), sessionId: 'sess-3' },
              // Orca 탭 기본 이름. 이 세션은 전체 최근 기록(200개)에서 밀려나 워크스페이스별 기록에만 있다
              { ...agent('t4', 'working', 'Terminal 3', 4), sessionId: 'sess-4' }
            ]
          : []
      }),
      'agent.listSessions': (p: { workspaceId?: string }) => ({
        sessions: [
          { sessionId: 'sess-1', agent: 'claude', title: '결제 버그 수정\n둘째 줄', workspaceId: 'w1', hostId: 'local', branch: null, createdAt: 1, updatedAt: 2, messageCount: 3, totalTokens: 4, running: true },
          { sessionId: 'sess-3', agent: 'claude', title: '기록 제목 (탭 제목이 좋으면 안 씀)', workspaceId: 'w1', hostId: 'local', branch: null, createdAt: 1, updatedAt: 2, messageCount: 3, totalTokens: 4, running: true },
          ...(p?.workspaceId === 'w1'
            ? [{ sessionId: 'sess-4', agent: 'claude', title: '오래된 세션', workspaceId: 'w1', hostId: 'local', branch: null, createdAt: 1, updatedAt: 2, messageCount: 3, totalTokens: 4, running: true }]
            : [])
        ],
        truncated: false
      })
    }
  })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await wait()
  const snap = await worker.request('sessions.get')
  const title = (k: string) => snap.rows.find((r) => r.key === k)?.title
  assert.equal(title('t1'), '결제 버그 수정')
  assert.equal(title('t2'), '') // 패널이 에이전트 이름으로 채운다 (displayTitle)
  assert.equal(title('t3'), '⠋ 결제 리팩터링')
  assert.equal(title('t4'), '오래된 세션')
  await worker.deactivate()
})

test('채팅 창 에이전트는 세션 기록의 제목으로, 승인 대기 터미널은 마지막 줄 미리보기를 붙인다', async () => {
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({
        agents: p?.workspaceId === 'w1'
          ? [
              { terminalId: null, title: 'claude', agent: 'claude', state: 'working', stateStartedAt: 1, sessionId: 'sess-1' },
              { ...agent('t9', 'blocked', '배포 승인', 5), sessionId: 'sess-9' }
            ]
          : []
      }),
      'agent.listSessions': {
        sessions: [
          { sessionId: 'sess-1', agent: 'claude', title: '룩앤미 플러그인 작업\n두 번째 줄은 제목에 안 들어감', workspaceId: 'w1', hostId: 'local', branch: null, createdAt: 1, updatedAt: 2, messageCount: 3, totalTokens: 4, running: true },
          { sessionId: 'sess-9', agent: 'claude', title: '기록 제목 (터미널 줄에는 쓰지 않음)', workspaceId: 'w1', hostId: 'local', branch: null, createdAt: 1, updatedAt: 2, messageCount: 3, totalTokens: 4, running: true }
        ],
        truncated: false
      },
      'terminal.read': { lines: ['│ Do you want to proceed? │', '│ ❯ 1. Yes │', '╰───╯'], truncated: false }
    }
  })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await wait()
  const snap = await worker.request('sessions.get')
  // 실제 Orca 는 undefined 값이 든 응답을 거절한다 (가짜 Orca 는 통과시키므로 여기서 막는다)
  for (const r of snap.rows) assert.ok(!(Object.values(r) as unknown[]).includes(undefined), `undefined 필드: ${r.key}`)
  const chat = snap.rows.find((r) => r.key === 's:sess-1')
  assert.equal(chat?.chat, true)
  assert.equal(chat?.title, '룩앤미 플러그인 작업')
  assert.deepEqual(snap.rows.find((r) => r.key === 't9')?.preview, ['Do you want to proceed?'])
  assert.equal(snap.rows.find((r) => r.key === 't9')?.title, '배포 승인')
  assert.equal(paramsOf(h, 'terminal.read').length, 1) // 같은 승인 대기는 한 번만 읽는다
  await worker.request('sessions.refresh')
  assert.equal(paramsOf(h, 'terminal.read').length, 1)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('미리보기: 한도에 걸리면 기다렸다 다시 읽고, 질문이 안 보이면 한 번 더 읽는다', async () => {
  let reads = 0
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? [agent('t1', 'blocked', '승인', 5)] : [] }),
      'terminal.read': () => {
        reads += 1
        if (reads === 1) throw hostError('rate_limited', '요청이 너무 많습니다', 100)
        if (reads === 2) return { lines: ['⏺ 도구 실행 중'], truncated: false } // 승인 창이 아직 안 그려짐
        return { lines: ['git push origin main', 'Do you want to proceed?', '❯ 1. Yes'], truncated: false }
      }
    }
  })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  for (let i = 0; i < 4 && reads < 3; i++) await wait()
  await wait()
  const snap = await worker.request('sessions.get')
  assert.equal(reads, 3)
  assert.deepEqual(snap.rows[0].preview, ['git push origin main', 'Do you want to proceed?'])
  await worker.request('sessions.refresh')
  await wait()
  assert.equal(reads, 3) // 질문을 찾았으면 더 읽지 않는다
  await worker.deactivate()
})

test('× 로 지운 완료는 목록에서 빠지고 다시 일하면 돌아오며, 보관 기간이 지난 완료는 빠진다', async () => {
  const DAY = 86_400_000
  let agents = [agent('t1', 'done', '방금 끝남', Date.now()), agent('t2', 'done', '8일 전 끝남', Date.now() - 8 * DAY), agent('t3', 'waiting', '오래된 승인', Date.now() - 30 * DAY)]
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? agents : [] })
    },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  let snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => r.key).sort(), ['t1', 't3']) // 7일 지난 완료(t2)는 빠짐, 승인 대기는 남음
  await worker.request('session.hide', { key: 't1' })
  snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => r.key), ['t3'])
  assert.equal(snap.counts.all, 1)
  assert.ok((h.data().storage.hidden as Record<string, number>).t1 > 0)
  // 승인 대기는 지울 수 없다
  await worker.request('session.hide', { key: 't3' })
  assert.equal((await worker.request('sessions.get')).rows.length, 1)
  // 다시 일하면 다시 보인다
  agents = [agent('t1', 'working', '다시 일함', Date.now()), agents[1], agents[2]]
  snap = await worker.request('sessions.refresh')
  assert.deepEqual(snap.rows.map((r) => r.key).sort(), ['t1', 't3'])
  await worker.deactivate()
})

test('× 로 지운 완료는 워커가 다시 시작돼도 숨겨진 채로 남는다', async () => {
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? [agent('t1', 'done', '끝', T0 - 60_000), agent('t2', 'done', '다른 것', T0)] : [] })
    },
    storage: { ...KO, hidden: { t1: T0 - 60_000 } }
  })
  const worker = await mountWorker(main, { host: h })
  const snap = await worker.request('sessions.get')
  assert.deepEqual(snap.rows.map((r) => r.key), ['t2'])
  assert.ok('t1' in (h.data().storage.hidden as Record<string, number>))
  await worker.deactivate()
})

test('보관 기간: 음수는 0 처럼 계속 보관, 소수는 내림', async () => {
  const DAY = 86_400_000
  const run = async (keepDays: number, ageDays: number) => {
    const h = mockHost({
      results: {
        'workspace.list': WS,
        'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? [agent('t1', 'done', 'x', T0 - ageDays * DAY)] : [] })
      },
      settings: { keepDays }
    })
    const worker = await mountWorker(main, { host: h })
    const n = (await worker.request('sessions.get')).rows.length
    await worker.deactivate()
    return n
  }
  assert.equal(await run(-3, 100), 1)
  assert.equal(await run(1.9, 1.5), 0) // 1.9 → 1일
})

test('보관 기간 0 이면 오래된 완료도 남는다', async () => {
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? [agent('t1', 'done', '오래됨', 1)] : [] })
    },
    settings: { keepDays: 0 }
  })
  const worker = await mountWorker(main, { host: h })
  assert.equal((await worker.request('sessions.get')).rows.length, 1)
  await worker.deactivate()
})

test('언어: 패널이 알려 준 언어로 상태 표시줄·알림·명령 문구를 바꾸고 저장한다', async () => {
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? [agent('t1', 'waiting', 'Deploy', 5)] : [] }),
      'terminal.focus': { focused: true },
      'terminal.read': { lines: [], truncated: false }
    },
    storage: KO
  })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await worker.request('panel.locale', { locale: 'ja-JP' })
  await wait()
  assert.equal(paramsOf(h, 'statusBar.update').at(-1).text, '承認待ち: Deploy')
  assert.equal(h.data().storage.locale, 'ja-JP')
  assert.equal(await worker.command('looknmedam.nextWaiting'), '移動しました: Deploy')
  await worker.request('panel.locale', { locale: 'en-US' })
  await worker.emit('agent.status.changed', { workspaceId: 'w1', workspaceListId: 'w1', paneKey: 'p2', terminalId: 't2', title: 'Push', state: 'blocked', receivedAt: Date.now() })
  await wait()
  assert.equal(paramsOf(h, 'notifications.show').at(-1).title, 'Needs approval — my-app')
  await worker.deactivate()
})

test('언어: 재시작 직후 패널이 알려 준 언어가 저장된 옛 언어보다 앞선다', async () => {
  const h = mockHost({
    results: {
      'workspace.list': WS,
      'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'w1' ? [agent('t1', 'waiting', 'Deploy', 5)] : [] }),
      'terminal.read': { lines: [], truncated: false }
    },
    storage: { locale: 'ko-KR' }
  })
  const worker = await mountWorker(main, { host: h })
  // 첫 목록을 받기 전에 패널이 먼저 언어를 알려 준다
  await worker.request('panel.locale', { locale: 'en-US' })
  await worker.request('sessions.get')
  await wait()
  assert.equal(paramsOf(h, 'statusBar.update').at(-1).text, 'Approval: Deploy')
  assert.equal(h.data().storage.locale, 'en-US')
  await worker.deactivate()
})
