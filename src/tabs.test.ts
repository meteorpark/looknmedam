// Orca 탭 줄 정보 해석 (순수 함수). 자료는 모두 지어낸 값이다
import { assert, test } from 'orca/testing'
import { parseChatNames, parseFolders, parseLayout, remember, sameFront, sameName, tabName, tabNames, unknownFolders, type Layout, type Seen } from './tabs'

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
  const at = { paneTitle: '', tabPanes: ['term_a'], worktreeId: 'wt0', folder: 'folder-0' }
  assert.deepEqual(layout.get('term_a'), { ...at, tabId: 'tab1', tabTitle: '서버 띄우기', liveTitle: '서버 띄우기', front: false })
  assert.deepEqual(layout.get('term_b'), { ...at, tabId: 'tab2', tabTitle: '문서 정리', liveTitle: '문서 정리', tabPanes: ['term_b'], front: true })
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

/** 탭 하나짜리 배치. panes: [터미널 id, 터미널 제목, 창 제목?][] */
const oneTab = (title: string, panes: [string, string, string?][], worktreePath = '/work/myapp', worktreeId = 'wt'): Layout => {
  const nodes = panes.map(([id, live, paneTitle]) => term(id, live, paneTitle))
  const tree = nodes.reduce((acc, n) => (acc ? split(acc, n) : n), null as unknown)
  const layout = parseLayout({ ok: true, result: { terminals: [], visualLayouts: [{ worktreeId, worktreePath, root: group('t1', tab('t1', title, tree)) }] } })
  assert.ok(layout)
  return layout
}
const none: Seen = new Map()

test('탭 이름: 창 하나는 터미널 제목과 다른 탭 이름을 쓰고, 같으면(앞 기호만 달라도) 창 제목 또는 없음', () => {
  assert.equal(tabName(oneTab('결제 화면 고치기', [['term_a', '✳ 터미널 제목']]), none, 'term_a'), '결제 화면 고치기')
  assert.equal(tabName(oneTab('결제 화면 고치기', [['term_a', '터미널 제목', '창 제목']]), none, 'term_a'), '결제 화면 고치기')
  assert.equal(tabName(oneTab('✳ 터미널 제목', [['term_a', '⠐ 터미널 제목']]), none, 'term_a'), '')
  assert.equal(tabName(oneTab('터미널 제목', [['term_a', '터미널 제목', '창 제목']]), none, 'term_a'), '창 제목')
  assert.equal(tabName(oneTab('', [['term_a', '터미널 제목']]), none, 'term_a'), '')
  assert.equal(tabName(oneTab('아무 이름', [['term_a', 'x']]), none, 'term_없음'), '')
})

test('탭 이름: 폴더 이름 기본값(폴더, 폴더 · 2, Windows 경로)과 Terminal 2 는 자동 이름이라 쓰지 않는다', () => {
  assert.equal(tabName(oneTab('myapp', [['term_a', '터미널 제목']]), none, 'term_a'), '')
  assert.equal(tabName(oneTab('myapp · 2', [['term_a', '터미널 제목']]), none, 'term_a'), '')
  assert.equal(tabName(oneTab('myapp · 12', [['term_a', '터미널 제목']], '/work/myapp/'), none, 'term_a'), '')
  assert.equal(tabName(oneTab('myapp', [['term_a', '터미널 제목']], 'C:\\work\\myapp'), none, 'term_a'), '')
  assert.equal(tabName(oneTab('myapp · 2', [['term_a', '터미널 제목']], 'C:\\work\\myapp\\'), none, 'term_a'), '')
  assert.equal(tabName(oneTab('Terminal 2', [['term_a', '터미널 제목']]), none, 'term_a'), '')
  assert.equal(tabName(oneTab('terminal', [['term_a', '터미널 제목']]), none, 'term_a'), '')
  // 폴더 이름과 비슷하기만 한 것은 사람이 정한 이름이다
  assert.equal(tabName(oneTab('myapp 정리', [['term_a', '터미널 제목']]), none, 'term_a'), 'myapp 정리')
  assert.equal(tabName(oneTab('myapp · 두 번째', [['term_a', '터미널 제목']]), none, 'term_a'), 'myapp · 두 번째')
  assert.equal(tabName(oneTab('myapp', [['term_a', '터미널 제목']], ''), none, 'term_a'), 'myapp')
})

test('폴더 이름 지도: worktreeId → 경로의 마지막 마디. 빈 경로는 건너뛰고, 모양이 다르면 null', () => {
  const folders = parseFolders({
    ok: true,
    result: {
      truncated: false,
      worktrees: [
        { worktreeId: 'folder:aaa', path: '/work/myapp' },
        { worktreeId: 'repo-1::/work/other/', path: '/work/other/' },
        { worktreeId: 'folder:win', path: 'C:\\work\\myapp-win\\' },
        { worktreeId: 'folder:empty', path: '' },
        { worktreeId: 'folder:nopath' },
        { path: '/work/no-id' },
        null
      ]
    }
  })
  assert.deepEqual(folders && [...folders], [['folder:aaa', 'myapp'], ['repo-1::/work/other/', 'other'], ['folder:win', 'myapp-win']])
  for (const bad of [null, 'x', { ok: false, result: { worktrees: [] } }, { ok: true, result: {} }, { ok: true, result: { worktrees: {} } }]) assert.equal(parseFolders(bad), null)
})

test('탭 이름: 폴더 워크스페이스(배치에 경로가 없음)는 지도의 폴더 이름으로 거르고, 지도에도 없으면 탭 이름을 쓴다', () => {
  const plain = oneTab('myapp', [['term_a', '터미널 제목']], '', 'folder:aaa')
  const second = oneTab('myapp · 2', [['term_a', '터미널 제목']], '', 'folder:aaa')
  const map = new Map([['folder:aaa', 'myapp']])
  assert.deepEqual(unknownFolders(plain, new Map()), ['folder:aaa'])
  assert.deepEqual(unknownFolders(plain, map), [])
  assert.deepEqual(unknownFolders(oneTab('myapp', [['term_a', 'x']]), new Map()), []) // 경로가 온 워크스페이스는 묻지 않는다
  assert.equal(tabName(plain, none, 'term_a', map), '')
  assert.equal(tabName(second, none, 'term_a', map), '')
  // 지도에도 없거나 빈 값이면(끝내 모름) 탭 이름을 쓴다 (기능이 꺼지지 않게)
  assert.equal(tabName(plain, none, 'term_a'), 'myapp')
  assert.equal(tabName(plain, none, 'term_a', new Map([['folder:aaa', '']])), 'myapp')
  // 배치에서 읽은 폴더 이름이 있으면 그것이 우선
  assert.equal(tabName(oneTab('myapp', [['term_a', 'x']], '/work/other'), none, 'term_a', new Map([['wt', 'myapp']])), 'myapp')
})

test('탭 이름: NFD 로 온 폴더 이름과 NFC 탭 이름은 같다고 본다', () => {
  const nfc = '한글폴더'
  const nfd = nfc.normalize('NFD')
  assert.notEqual(nfc, nfd)
  assert.equal(tabName(oneTab(nfc, [['term_a', '터미널 제목']], `/work/${nfd}`), none, 'term_a'), '')
  assert.equal(tabName(oneTab(`${nfc} · 2`, [['term_a', '터미널 제목']], '', 'folder:k'), none, 'term_a', new Map([['folder:k', nfd]])), '')
  assert.equal(tabName(oneTab(nfd, [['term_a', nfc]]), none, 'term_a'), '')
})

test('탭 이름: 워커가 전에 본 터미널 제목과 같은 탭 이름은 자동 이름 (기억에 없으면 탭 이름)', () => {
  const layout = oneTab('옛 터미널 제목', [['term_a', '새 터미널 제목']])
  assert.equal(tabName(layout, none, 'term_a'), '옛 터미널 제목')
  const seen: Seen = new Map()
  remember(seen, 'term_a', '✳ 옛 터미널 제목')
  assert.equal(tabName(layout, seen, 'term_a'), '')
  // 다른 터미널이 본 제목은 상관없다
  const other: Seen = new Map([['term_b', ['옛 터미널 제목']]])
  assert.equal(tabName(layout, other, 'term_a'), '옛 터미널 제목')
})

test('탭 이름: 창을 나눈 탭은 창 제목이 먼저, 없으면 자동이 아닌 탭 이름', () => {
  // 이름을 안 바꿈: 탭 이름 = 활성 창의 터미널 제목 → 두 창 모두 없음
  const plain = oneTab('왼쪽 제목', [['term_a', '왼쪽 제목'], ['term_b', '오른쪽 제목']])
  assert.deepEqual([tabName(plain, none, 'term_a'), tabName(plain, none, 'term_b')], ['', ''])
  // 폴더 이름 기본값 → 두 창 모두 없음
  const folder = oneTab('myapp', [['term_a', '왼쪽 제목'], ['term_b', '오른쪽 제목']])
  assert.deepEqual([tabName(folder, none, 'term_a'), tabName(folder, none, 'term_b')], ['', ''])
  // 손으로 바꿈 → 두 창 모두 탭 이름
  const renamed = oneTab('결제 작업', [['term_a', '왼쪽 제목'], ['term_b', '오른쪽 제목']])
  assert.deepEqual([tabName(renamed, none, 'term_a'), tabName(renamed, none, 'term_b')], ['결제 작업', '결제 작업'])
  // 창 제목이 있는 창은 창 제목
  const titled = oneTab('결제 작업', [['term_a', '왼쪽 제목', '서버 로그'], ['term_b', '오른쪽 제목']])
  assert.deepEqual([tabName(titled, none, 'term_a'), tabName(titled, none, 'term_b')], ['서버 로그', '결제 작업'])
  const titledPlain = oneTab('왼쪽 제목', [['term_a', '왼쪽 제목', '서버 로그'], ['term_b', '오른쪽 제목']])
  assert.deepEqual([tabName(titledPlain, none, 'term_a'), tabName(titledPlain, none, 'term_b')], ['서버 로그', ''])
  assert.deepEqual([...tabNames(titledPlain, none)], [['term_a', '서버 로그']])
  assert.equal(tabNames(null, none).size, 0)
})

test('기억한 터미널 제목: 앞 기호를 떼고, 같은 값은 한 번만, 8개가 넘으면 오래된 것부터 버린다', () => {
  const seen: Seen = new Map()
  remember(seen, 'term_a', '✳ 작업 하나')
  remember(seen, 'term_a', '⠐ 작업 하나')
  remember(seen, 'term_a', '  ')
  remember(seen, 'term_a', null)
  remember(seen, 'term_a', undefined)
  assert.deepEqual(seen.get('term_a'), ['작업 하나'])
  for (let i = 1; i <= 9; i++) remember(seen, 'term_a', `제목 ${i}`)
  assert.deepEqual(seen.get('term_a'), ['제목 2', '제목 3', '제목 4', '제목 5', '제목 6', '제목 7', '제목 8', '제목 9'])
  // 이미 있는 값은 최근으로 옮겨질 뿐 늘지 않는다
  remember(seen, 'term_a', '제목 3')
  assert.deepEqual(seen.get('term_a'), ['제목 2', '제목 4', '제목 5', '제목 6', '제목 7', '제목 8', '제목 9', '제목 3'])
  remember(seen, '', '제목')
  assert.ok(!seen.has(''))
})

test('채팅 이름: kind 가 chat 이고 이름이 있는 것만, 모양이 다르면 null', () => {
  const names = parseChatNames({
    ok: true,
    result: {
      agents: [
        { kind: 'chat', paneKey: 'structured-agent-session-aaa:1', title: ' 회의록 정리 ' },
        { kind: 'chat', paneKey: 'structured-agent-session-bbb:2', title: '  ' },
        { kind: 'chat', paneKey: 'structured-agent-session-ccc:3' },
        { kind: 'terminal', paneKey: 'tab-x:leaf', title: '터미널 탭' },
        null,
        'x'
      ]
    }
  })
  assert.deepEqual(names && [...names], [['structured-agent-session-aaa:1', '회의록 정리']])
  for (const bad of [null, { ok: false, result: { agents: [] } }, { ok: true, result: {} }, { ok: true, result: { agents: {} } }]) assert.equal(parseChatNames(bad), null)
})

test('같은 앞/뒤인가: 앞 탭이 바뀌면 다르고, 이름만 바뀐 것은 같다. 이름은 스피너 기호만 바뀐 것을 같다고 본다', () => {
  const make = (active: string, title: string) => parseLayout(reply(group(active, tab('t1', title, term('term_a', title)), tab('t2', 'b', term('term_b', 'b')))))
  assert.ok(sameFront(make('t1', '작업'), make('t1', '작업')))
  assert.ok(sameFront(make('t1', '작업'), make('t1', '다른 작업')))
  assert.ok(!sameFront(make('t1', '작업'), make('t2', '작업')))
  assert.ok(!sameFront(make('t1', '작업'), parseLayout({ ok: true, result: { terminals: [] } })))
  assert.ok(sameFront(null, null))
  assert.ok(!sameFront(null, make('t1', '작업')))
  assert.ok(sameName('✳ 작업', '⠐ 작업'))
  assert.ok(sameName(undefined, ''))
  assert.ok(!sameName('작업', '다른 작업'))
  assert.ok(!sameName(undefined, '작업'))
})
