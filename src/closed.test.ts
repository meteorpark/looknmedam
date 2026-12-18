// 최근에 닫은 세션 목록 (순수 함수). 자료는 모두 지어낸 값이다
import { assert, test } from 'orca/testing'
import { addClosed, CLOSED_KEEP_MS, CLOSED_MAX, liveClosed, parseClosed, RESUMABLE, type Closed } from './closed'

const T0 = 1_800_000_000_000
const item = (sessionId: string, closedAt = T0, extra: Partial<Closed> = {}): Closed => ({
  sessionId, agent: 'claude', workspaceId: 'w1', workspaceName: '홈페이지', title: `작업 ${sessionId}`, closedAt, ...extra
})

test('닫힌 목록: 새로 닫은 것이 맨 앞, 같은 세션은 새 것 하나로 바뀐다', () => {
  let list: Closed[] = []
  list = addClosed(list, item('a', T0))
  list = addClosed(list, item('b', T0 + 1))
  assert.deepEqual(list.map((c) => c.sessionId), ['b', 'a'])
  list = addClosed(list, item('a', T0 + 2, { title: '이름 바뀐 작업' }))
  assert.deepEqual(list.map((c) => c.sessionId), ['a', 'b'])
  assert.equal(list[0].title, '이름 바뀐 작업')
  assert.equal(list[0].closedAt, T0 + 2)
})

test(`닫힌 목록: ${CLOSED_MAX}개까지만 두고 오래된 것부터 버린다`, () => {
  let list: Closed[] = []
  for (let i = 0; i < CLOSED_MAX + 3; i++) list = addClosed(list, item(`s${i}`, T0 + i))
  assert.equal(list.length, CLOSED_MAX)
  assert.equal(list[0].sessionId, `s${CLOSED_MAX + 2}`)
  assert.equal(list.at(-1)?.sessionId, 's3')
})

test('닫힌 목록: 닫은 지 하루가 지난 것은 뺀다 (하루 째까지는 둔다)', () => {
  const list = [item('new', T0), item('edge', T0 - CLOSED_KEEP_MS), item('old', T0 - CLOSED_KEEP_MS - 1)]
  assert.deepEqual(liveClosed(list, T0).map((c) => c.sessionId), ['new', 'edge'])
  assert.equal(CLOSED_KEEP_MS, 86_400_000)
})

test('닫힌 목록 저장값: 모양이 틀린 항목은 버리고, 최근 순·개수 제한·중복 제거를 다시 맞춘다', () => {
  assert.deepEqual(parseClosed(null), [])
  assert.deepEqual(parseClosed({ a: 1 }), [])
  const good = item('a', T0, { project: '웹' })
  const parsed = parseClosed([
    item('b', T0 + 5),
    good,
    { ...item('c'), sessionId: '' },
    { ...item('d'), closedAt: 'x' },
    { ...item('e'), agent: 3 },
    { ...item('f'), workspaceId: null },
    { ...item('g'), agent: 'aider' }, // agent.resume 이 받지 않는 에이전트
    item('b', T0 - 5), // 같은 세션의 옛 항목
    'junk'
  ])
  assert.deepEqual(parsed.map((c) => c.sessionId), ['b', 'a'])
  assert.equal(parsed[0].closedAt, T0 + 5)
  assert.deepEqual(parsed[1], good)
  // 저장값에 없던 칸은 만들지 않는다 (project 는 있을 때만)
  assert.equal('project' in parseClosed([item('z')])[0], false)
})

test('다시 열 수 있는 에이전트: Orca 의 agent.resume 이 받는 것만', () => {
  assert.ok(RESUMABLE.has('claude'))
  assert.ok(RESUMABLE.has('codex'))
  assert.ok(!RESUMABLE.has('aider'))
  assert.ok(!RESUMABLE.has(''))
})
