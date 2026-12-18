// Orca 탭 줄 정보 해석 (순수 함수). 자료는 모두 지어낸 값이다
import { assert, test } from 'orca/testing'
import { paneKey, parseLayout, parseNames, sameFront, sameTab, sameTitles, tabName, tabNames, type Layout, type Pane } from './tabs'

/** 터미널 창 하나 */
const term = (handle: string, title: string, paneTitle?: string) => ({
  type: 'terminal', handle, tabId: 'x', leafId: `leaf-${handle}`, title, ...(paneTitle === undefined ? {} : { paneTitle }), connected: true, active: true
})
const split = (first: unknown, second: unknown) => ({ type: 'pane-split', direction: 'horizontal', first, second })
const tab = (tabId: string, title: string, panes: unknown) => ({ tabId, title, activeLeafId: 'l', panes })
const group = (activeTabId: string | undefined, ...tabs: unknown[]) => ({ type: 'group', groupId: `g-${activeTabId}`, ...(activeTabId ? { activeTabId } : {}), tabs })
const reply = (...roots: unknown[]) => ({
  ok: true,
  result: { terminals: [{ handle: 'term_a' }], visualLayouts: roots.map((root, i) => ({ worktreeId: `wt${i}`, worktreePath: `/work/folder-${i}`, root })) }
})

test('배치: 창 하나짜리 탭들. 묶음의 activeTabId 인 탭만 앞', () => {
  const layout = parseLayout(reply(group('tab2', tab('tab1', '서버 띄우기', term('term_a', '서버 띄우기')), tab('tab2', ' 문서 정리 ', term('term_b', '문서 정리')))))
  assert.ok(layout)
  const at = { paneTitle: '', tabPanes: ['term_a'] }
  assert.deepEqual(layout.get('term_a'), { ...at, tabId: 'tab1', tabTitle: '서버 띄우기', liveTitle: '서버 띄우기', leafId: 'leaf-term_a', front: false, sure: true })
  assert.deepEqual(layout.get('term_b'), { ...at, tabId: 'tab2', tabTitle: '문서 정리', liveTitle: '문서 정리', leafId: 'leaf-term_b', tabPanes: ['term_b'], front: true, sure: true })
})

test('배치: 묶음이 하나이고 첫 탭이 아닌 터미널 탭이 앞이면 그 워크스페이스는 터미널 탭이 앞인 것이 확실하다 (sure)', () => {
  // Orca 는 채팅·파일·브라우저 탭이 앞이면 그 묶음의 첫 터미널 탭을 앞이라고 알려 준다 → 첫 탭이 앞이면 확실하지 않다
  const two = (active: string | undefined) => parseLayout(reply(group(active, tab('t1', 'a', term('term_a', 'a')), tab('t2', 'b', term('term_b', 'b')))))
  assert.deepEqual(['term_a', 'term_b'].map((id) => two('t2')?.get(id)?.sure), [true, true])
  assert.deepEqual(['term_a', 'term_b'].map((id) => two('t1')?.get(id)?.sure), [false, false])
  assert.deepEqual(['term_a', 'term_b'].map((id) => two(undefined)?.get(id)?.sure), [false, false])
  assert.deepEqual(['term_a', 'term_b'].map((id) => two('tab-gone')?.get(id)?.sure), [false, false])
  // 터미널 탭이 하나뿐이면 그 탭이 첫 탭이다
  assert.equal(parseLayout(reply(group('t1', tab('t1', 'a', term('term_a', 'a')))))?.get('term_a')?.sure, false)
})

test('배치: sure 는 워크스페이스(visualLayout)마다 따로이고, 묶음이 둘 이상이면 아니다 (채팅만 있는 묶음은 Orca 가 빼고 알려 준다)', () => {
  const sureOne = group('t2', tab('t1', 'a', term('term_a', 'a')), tab('t2', 'b', term('term_b', 'b')))
  const firstOne = group('t3', tab('t3', 'c', term('term_c', 'c')), tab('t4', 'd', term('term_d', 'd')))
  const each = parseLayout(reply(sureOne, firstOne))
  assert.deepEqual(['term_a', 'term_b', 'term_c', 'term_d'].map((id) => each?.get(id)?.sure), [true, true, false, false])
  const left = group('l2', tab('l1', '왼쪽 1', term('term_l1', '왼쪽 1')), tab('l2', '왼쪽 2', term('term_l2', '왼쪽 2')))
  const right = group('r2', tab('r1', '오른쪽 1', term('term_r1', '오른쪽 1')), tab('r2', '오른쪽 2', term('term_r2', '오른쪽 2')))
  const split2 = parseLayout(reply({ type: 'split', direction: 'horizontal', first: left, second: right }))
  assert.deepEqual(['term_l1', 'term_l2', 'term_r1', 'term_r2'].map((id) => split2?.get(id)?.sure), [false, false, false, false])
})

test('배치: 창의 leafId 를 담고, 없으면 빈 값', () => {
  const noLeaf = { type: 'terminal', handle: 'term_b', tabId: 'x', title: 'b' }
  const layout = parseLayout(reply(group('t1', tab('t1', 'a', term('term_a', 'a')), tab('t2', 'b', noLeaf))))
  assert.equal(layout?.get('term_a')?.leafId, 'leaf-term_a')
  assert.equal(layout?.get('term_b')?.leafId, '')
})

test('배치: 창을 나눈 탭은 창마다 한 자리, 창 개수와 앞/뒤를 함께 쓴다 (중첩 split 포함)', () => {
  const nested = split(term('term_a', '왼쪽', '빌드 창'), split(term('term_b', '오른쪽 위'), term('term_c', '오른쪽 아래')))
  const layout = parseLayout(reply(group('tab9', tab('tab1', '나눈 탭', nested), tab('tab9', '앞 탭', term('term_d', '앞 탭')))))
  assert.ok(layout)
  assert.equal(layout.size, 4)
  for (const id of ['term_a', 'term_b', 'term_c']) {
    assert.deepEqual(layout.get(id)?.tabPanes, ['term_a', 'term_b', 'term_c'], id)
    assert.equal(layout.get(id)?.front, false, id)
    assert.equal(layout.get(id)?.tabTitle, '나눈 탭', id)
  }
  assert.equal(layout.get('term_a')?.paneTitle, '빌드 창')
  assert.equal(layout.get('term_d')?.front, true)
})

test('배치: root 가 묶음 둘을 가진 split 이면 묶음마다 앞 탭이 따로 있다', () => {
  const left = group('l2', tab('l1', '왼쪽 1', term('term_l1', '왼쪽 1')), tab('l2', '왼쪽 2', term('term_l2', '왼쪽 2')))
  const right = group('r1', tab('r1', '오른쪽 1', term('term_r1', '오른쪽 1')), tab('r2', '오른쪽 2', term('term_r2', '오른쪽 2')))
  const layout = parseLayout(reply({ type: 'split', direction: 'horizontal', first: left, second: right }))
  assert.ok(layout)
  assert.deepEqual(
    ['term_l1', 'term_l2', 'term_r1', 'term_r2'].map((id) => layout.get(id)?.front),
    [false, true, true, false]
  )
})

test('배치: activeTabId 가 없는 묶음은 앞/뒤를 모르니 모두 앞으로 둔다', () => {
  const layout = parseLayout(reply(group(undefined, tab('t1', 'a', term('term_a', 'a')), tab('t2', 'b', term('term_b', 'b')))))
  assert.equal(layout?.get('term_a')?.front, true)
  assert.equal(layout?.get('term_b')?.front, true)
})

test('배치: activeTabId 가 그 묶음에서 읽은 어느 탭과도 맞지 않으면 모두 앞으로 둔다', () => {
  const layout = parseLayout(reply(group('tab-gone', tab('t1', 'a', term('term_a', 'a')), tab('t2', 'b', term('term_b', 'b')))))
  assert.equal(layout?.get('term_a')?.front, true)
  assert.equal(layout?.get('term_b')?.front, true)
  // 다른 묶음의 탭 id 와 맞아도 이 묶음에는 없는 것이다
  const two = parseLayout(reply({ type: 'split', first: group('r1', tab('l1', 'a', term('term_l1', 'a'))), second: group('r1', tab('r1', 'b', term('term_r1', 'b')), tab('r2', 'c', term('term_r2', 'c'))) }))
  assert.deepEqual(['term_l1', 'term_r1', 'term_r2'].map((id) => two?.get(id)?.front), [true, true, false])
})

test('배치: visualLayouts 가 없으면(터미널 0개) 빈 Map', () => {
  const layout = parseLayout({ ok: true, result: { terminals: [] } })
  assert.ok(layout)
  assert.equal(layout.size, 0)
})

test('배치: 터미널은 있는데 visualLayouts 가 없으면(옛 명령이 옵션을 무시함) 읽지 못한 것으로 본다 (null)', () => {
  assert.equal(parseLayout({ ok: true, result: { terminals: [{ handle: 'term_a' }] } }), null)
})

test('배치: 모양이 다르면 null 이거나 그 부분을 무시하고, 예외를 던지지 않는다', () => {
  for (const bad of [null, undefined, 'ok', 42, [], { ok: false, result: { terminals: [] } }, { ok: true }, { ok: true, result: { terminals: {} } }, { ok: true, result: { terminals: [], visualLayouts: {} } }]) {
    assert.equal(parseLayout(bad), null, JSON.stringify(bad))
  }
  // tabs 가 배열이 아닌 묶음, 문자열이 아닌 제목, handle 이 없는 창은 건너뛴다
  const odd = parseLayout(reply({ type: 'group', tabs: {} }, group('t1', tab('t1', 7 as unknown as string, { type: 'terminal', title: 'x' }), tab('t2', 'b', term('term_b', 5 as unknown as string)))))
  assert.ok(odd)
  assert.deepEqual([...odd.keys()], ['term_b'])
  assert.equal(odd.get('term_b')?.liveTitle, '')
})

test('배치: 수십 단으로 깊은 트리는 믿지 않는다 (null)', () => {
  let deep: unknown = term('term_a', 'a')
  for (let i = 0; i < 40; i++) deep = split(deep, term(`term_${i}`, 'x'))
  assert.equal(parseLayout(reply(group('t1', tab('t1', 'a', deep)))), null)
  let groups: unknown = group('t1', tab('t1', 'a', term('term_a', 'a')))
  for (let i = 0; i < 40; i++) groups = { type: 'split', first: groups }
  assert.equal(parseLayout(reply(groups)), null)
})

/** 탭 하나(tab id 't1')짜리 배치. panes: [터미널 id, 창 title, 창 제목?][]. 창의 leafId 는 `leaf-<터미널 id>` */
const oneTab = (title: string, panes: [string, string, string?][]): Layout => {
  const nodes = panes.map(([id, live, paneTitle]) => term(id, live, paneTitle))
  const tree = nodes.reduce((acc, n) => (acc ? split(acc, n) : n), null as unknown)
  const layout = parseLayout({ ok: true, result: { terminals: [], visualLayouts: [{ worktreeId: 'wt', worktreePath: '/work/myapp', root: group('t1', tab('t1', title, tree)) }] } })
  assert.ok(layout)
  return layout
}
/** 에이전트 목록의 터미널 이름: paneKey `t1:leaf-<터미널 id>` → 이름 */
const listed = (...pairs: [string, string][]) => new Map(pairs.map(([id, name]) => [`t1:leaf-${id}`, name]))

test('탭 이름: 창 하나는 창 title 이 터미널 제목이든 탭 이름과 같든 에이전트 목록의 이름 (창 제목이 있어도)', () => {
  const names = listed(['term_a', 'Fix login'])
  // 창이 올라와 있음: 창 title = 터미널 제목
  assert.equal(tabName(oneTab('Fix login', [['term_a', '✳ 터미널 제목']]), names, 'term_a'), 'Fix login')
  // 창이 쉬고 있음: 창 title = 탭 이름 (0.16.0 은 이 뒤 앞의 상태로 돌아오면 이름을 잃었다)
  assert.equal(tabName(oneTab('Fix login', [['term_a', 'Fix login']]), names, 'term_a'), 'Fix login')
  assert.equal(tabName(oneTab('Fix login', [['term_a', 'Fix login', '창 제목']]), names, 'term_a'), 'Fix login')
})

test('탭 이름: 에이전트 목록에 없으면 창 제목, 그것도 없으면 빈 값. 없는 터미널도 빈 값', () => {
  assert.equal(tabName(oneTab('Fix login', [['term_a', '터미널 제목', '창 제목']]), new Map(), 'term_a'), '창 제목')
  assert.equal(tabName(oneTab('Fix login', [['term_a', '터미널 제목']]), new Map(), 'term_a'), '')
  assert.equal(tabName(oneTab('Fix login', [['term_a', '터미널 제목']]), listed(['term_b', '다른 탭']), 'term_a'), '')
  assert.equal(tabName(oneTab('Fix login', [['term_a', 'x']]), listed(['term_a', 'Fix login']), 'term_없음'), '')
})

test('탭 이름: 창을 나눈 탭은 창 제목이 먼저, 없으면 자기 창의 목록 이름 (옆 창의 이름은 쓰지 않는다)', () => {
  const layout = oneTab('Deploy check', [['term_a', '왼쪽 제목', '서버 로그'], ['term_b', '오른쪽 제목'], ['term_c', '아래 제목']])
  const names = listed(['term_a', 'Deploy check'], ['term_b', 'Deploy check'])
  assert.deepEqual(['term_a', 'term_b', 'term_c'].map((id) => tabName(layout, names, id)), ['서버 로그', 'Deploy check', ''])
  assert.deepEqual([...tabNames(layout, names)], [['term_a', '서버 로그'], ['term_b', 'Deploy check']])
  assert.equal(tabNames(null, names).size, 0)
})

test('탭 이름: leafId 가 빈 창은 목록에서 찾지 않는다', () => {
  const layout = parseLayout({ ok: true, result: { terminals: [], visualLayouts: [{ worktreeId: 'wt', root: group('t1', tab('t1', 'Fix login', { type: 'terminal', handle: 'term_a', title: 'x' })) }] } })
  assert.ok(layout)
  assert.equal(tabName(layout, new Map([['t1:', 'Fix login'], ['t1:undefined', 'Fix login']]), 'term_a'), '')
})

test('탭 이름 목록: chat·terminal 을 나눠 담고, 빈 이름·paneKey 없음·모르는 종류는 빼며, 같은 paneKey 는 먼저 온 것. 모양이 다르면 null', () => {
  const names = parseNames({
    ok: true,
    result: {
      truncated: false,
      agents: [
        { kind: 'chat', paneKey: 'structured-agent-session-aaa:1', title: ' 회의록 정리 ' },
        { kind: 'chat', paneKey: 'structured-agent-session-bbb:2', title: '  ' },
        { kind: 'chat', paneKey: 'structured-agent-session-ccc:3' },
        { kind: 'terminal', paneKey: 'tab-x:leaf-1', title: 'Deploy check' },
        { kind: 'terminal', paneKey: 'tab-x:leaf-1', title: '나중에 온 이름' },
        { kind: 'terminal', title: 'paneKey 없음' },
        { kind: 'terminal', paneKey: '', title: '빈 paneKey' },
        { kind: 'browser', paneKey: 'tab-y:leaf-2', title: '모르는 종류' },
        null,
        'x'
      ]
    }
  })
  assert.ok(names)
  assert.deepEqual([...names.chat], [['structured-agent-session-aaa:1', '회의록 정리']])
  assert.deepEqual([...names.terminal], [['tab-x:leaf-1', 'Deploy check']])
  for (const bad of [null, { ok: false, result: { agents: [] } }, { ok: true, result: {} }, { ok: true, result: { agents: {} } }]) assert.equal(parseNames(bad), null)
})

test('같은 앞/뒤인가: 앞 탭이 바뀌면 다르고, 이름만 바뀐 것은 같다', () => {
  const make = (active: string, title: string) => parseLayout(reply(group(active, tab('t1', title, term('term_a', title)), tab('t2', 'b', term('term_b', 'b')))))
  assert.ok(sameFront(make('t1', '작업'), make('t1', '작업')))
  assert.ok(sameFront(make('t1', '작업'), make('t1', '다른 작업')))
  assert.ok(!sameFront(make('t1', '작업'), make('t2', '작업')))
  // 앞 탭은 그대로인데 탭 순서가 바뀌어 첫 탭이 됐다 → 터미널 탭이 앞인 것이 확실하지 않게 됐다
  const order = (first: string) => parseLayout(reply(group('t2', ...(first === 't1' ? [tab('t1', 'a', term('term_a', 'a')), tab('t2', 'b', term('term_b', 'b'))] : [tab('t2', 'b', term('term_b', 'b')), tab('t1', 'a', term('term_a', 'a'))]))))
  assert.ok(!sameFront(order('t1'), order('t2')))
  assert.ok(!sameFront(make('t1', '작업'), parseLayout({ ok: true, result: { terminals: [] } })))
  assert.ok(sameFront(null, null))
  assert.ok(!sameFront(null, make('t1', '작업')))
})

test('같은 제목인가: 스피너 기호만 다른 것은 같고, 탭 title·창 title·창 제목·자리 가운데 하나라도 다르면 다르다', () => {
  const p: Pane = { tabId: 't1', tabTitle: '✳ Fix login', paneTitle: '', liveTitle: '✳ 터미널 제목', leafId: 'l1', tabPanes: ['term_a'], front: true, sure: false }
  assert.ok(sameTitles(p, { ...p, tabTitle: '⠐ Fix login', liveTitle: '⠂ 터미널 제목' }))
  assert.ok(sameTitles(p, { ...p, front: false })) // 앞/뒤는 sameFront 가 본다
  for (const diff of [{ tabTitle: 'Deploy check' }, { liveTitle: '다른 제목' }, { paneTitle: '창 제목' }, { tabId: 't2' }, { leafId: 'l2' }]) {
    assert.ok(!sameTitles(p, { ...p, ...diff }), JSON.stringify(diff))
  }
  assert.ok(sameTitles(undefined, undefined))
  assert.ok(!sameTitles(undefined, p))
})

test('같은 탭인가: 창 title 만 다르면 같고, 탭 title·창 제목·자리 가운데 하나라도 다르면 다르다', () => {
  const p: Pane = { tabId: 't1', tabTitle: '✳ Fix login', paneTitle: '', liveTitle: '터미널 제목', leafId: 'l1', tabPanes: ['term_a'], front: true, sure: false }
  assert.ok(sameTab(p, { ...p, liveTitle: '전혀 다른 제목' }))
  assert.ok(sameTab(p, { ...p, tabTitle: '⠐ Fix login' }))
  for (const diff of [{ tabTitle: 'Deploy check' }, { paneTitle: '창 제목' }, { tabId: 't2' }, { leafId: 'l2' }]) {
    assert.ok(!sameTab(p, { ...p, ...diff }), JSON.stringify(diff))
  }
  assert.ok(sameTab(undefined, undefined))
  assert.ok(!sameTab(p, undefined))
  // sameTitles 는 창 title 도 본다
  assert.ok(!sameTitles(p, { ...p, liveTitle: '전혀 다른 제목' }))
})

test('paneKey: tabId 와 leafId 가 다 있으면 tabId:leafId, 아니면 빈 값', () => {
  const p: Pane = { tabId: 't1', tabTitle: '', paneTitle: '', liveTitle: '', leafId: 'l1', tabPanes: [], front: true, sure: false }
  assert.equal(paneKey(p), 't1:l1')
  assert.equal(paneKey({ ...p, leafId: '' }), '')
  assert.equal(paneKey({ ...p, tabId: '' }), '')
  assert.equal(paneKey(undefined), '')
})
