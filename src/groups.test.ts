// 목록 묶기: 내 차례 + 워크스페이스별 묶음, 접힘 기억 (순수 함수)
import { assert, test } from 'orca/testing'
import { DAM } from './characters'
import { chipHtml, listItems } from './chips'
import { settingsHtml, DEFAULT_VIEW } from './custom'
import { anyOpen, goneGroups, groupKey, groupRows, layoutSectionHtml, listEntries, MAX_FOLDS, parseFolds, parseLayout, withFolds, withoutFolds, type Folds } from './groups'
import { MESSAGES, t, type Lang } from './i18n'
import { countByCategory, DEFAULT_ORDER, sortRows, type Kind, type Row } from './sessions'

const NOW = 100 * 60_000
const row = (key: string, workspaceId: string | null, state: Row['state'], extra: Partial<Row> = {}): Row => ({
  key, terminalId: key, workspaceId, workspaceName: workspaceId ?? '', project: 'shop', title: `제목 ${key}`, agent: 'claude', state, since: 0, dismissed: false, ...extra
})
const seen = { dismissed: true }
const stopped = { stopped: true }
const keys = (rows: readonly Row[]) => rows.map((r) => r.key)
const entries = (rows: Row[], o: { filter?: Kind | 'all'; layout?: 'groups' | 'flat'; folds?: Folds; order?: readonly Kind[]; lang?: Lang } = {}) =>
  listEntries(sortRows(rows, o.order), countByCategory(rows), o.filter ?? 'all', NOW, DAM, o.lang ?? 'ko', o.layout ?? 'groups', o.folds ?? {}, o.order ?? DEFAULT_ORDER)
/** 화면에 나온 칩의 세션 key 들 */
const chips = (list: { html: string }[]) => list.flatMap((e) => [...e.html.matchAll(/data-open="([^"]*)"/g)].map((m) => m[1]))
const heads = (list: { html: string }[]) => list.filter((e) => e.html.includes('data-fold=')).map((e) => e.html)

const MIXED: Row[] = [
  row('a1', 'a', 'blocked'), row('a2', 'a', 'done'), row('a3', 'a', 'working'), row('a4', 'a', 'done', seen),
  row('b1', 'b', 'done', stopped), row('b2', 'b', 'working'), row('c1', 'c', 'waiting'), row('n1', null, 'working'), row('n2', null, 'done', stopped)
]

test('묶기: 승인·멈춤은 내 차례에만, 나머지는 묶음 하나에만 나온다 (중복·누락 없음)', () => {
  const { turn, groups } = groupRows(sortRows(MIXED), {})
  assert.deepEqual(keys(turn).sort(), ['a1', 'b1', 'c1', 'n2'])
  assert.deepEqual([...keys(turn), ...groups.flatMap((g) => keys(g.rows))].sort(), keys(MIXED).sort())
  // 내 차례로 다 빠진 워크스페이스(c)는 묶음을 그리지 않는다
  assert.deepEqual(groups.map((g) => g.rows[0].workspaceId), ['a', 'b', null])
})

test('묶기: 이름이 같아도 workspaceId 가 다르면 다른 묶음', () => {
  const same = { workspaceName: 'main', project: 'shop' }
  const { groups } = groupRows([row('x', 'id1', 'working', same), row('y', 'id2', 'working', same), row('z', 'id1', 'done', same)], {})
  assert.deepEqual(groups.map((g) => keys(g.rows)), [['x', 'z'], ['y']])
  assert.notEqual(groups[0].key, groups[1].key)
})

test('묶기: workspaceId 가 없는 세션은 이름으로 묶고, id 가 있는 묶음과 섞지 않는다', () => {
  const { groups } = groupRows([
    row('x', null, 'working', { workspaceName: 'main' }), row('y', null, 'working', { workspaceName: 'main' }),
    row('z', null, 'working', { workspaceName: '' }), row('w', 'main', 'working')
  ], {})
  assert.deepEqual(groups.map((g) => keys(g.rows)), [['x', 'y'], ['z'], ['w']])
  assert.equal(new Set(groups.map((g) => g.key)).size, 3)
})

test('묶기: 채팅 세션도 같은 워크스페이스 묶음에 들고, 둘째 줄에 채팅 표시와 시간이 남는다', () => {
  const chat = row('s:1', 'a', 'working', { terminalId: null, chat: true })
  const list = entries([row('a1', 'a', 'working'), chat], { folds: { [groupKey(chat)]: true } })
  assert.equal(heads(list).length, 1)
  const kid = list.find((e) => e.html.includes('data-open="s:1"'))?.html ?? ''
  assert.match(kid, /<span class="sub"><span class="rest">채팅 · 1시간 전<\/span><\/span>/)
  assert.ok(!kid.includes('class="ws"') && !kid.includes('class="ph'))
})

test('접힘: 기본은 접고, 보고 있는 워크스페이스만 펼친다. 보고 있는 곳이 바뀌면 기본도 따라간다', () => {
  const at = (id: string) => ['a', 'b'].map((w) => row(w + '1', w, 'working', w === id ? { here: true } : {}))
  assert.deepEqual(groupRows(at('a'), {}).groups.map((g) => [g.open, g.here]), [[true, true], [false, false]])
  assert.deepEqual(groupRows(at('b'), {}).groups.map((g) => g.open), [false, true])
  assert.deepEqual(groupRows(at('-'), {}).groups.map((g) => g.open), [false, false])
  assert.deepEqual(chips(entries(at('b'))), ['b1'])
})

test('접힘: 직접 접거나 펼친 것이 보고 있는 곳의 기본보다 앞선다', () => {
  const rows = [row('a1', 'a', 'working', { here: true }), row('b1', 'b', 'working')]
  const [a, b] = rows.map(groupKey)
  const folds = withFolds(withFolds({}, [a], false), [b], true)
  assert.deepEqual(groupRows(rows, folds).groups.map((g) => g.open), [false, true])
  // 다른 곳을 보다가 돌아와도 직접 접은 것은 그대로
  assert.deepEqual(groupRows(rows.map((r) => ({ ...r, here: r.key === 'b1' })), folds).groups.map((g) => g.open), [false, true])
})

test('모두 접기·펼치기: 하나라도 펼쳐져 있으면 접기, 다 접혔으면 펼치기', () => {
  const rows = [row('a1', 'a', 'working', { here: true }), row('b1', 'b', 'working')]
  const { groups } = groupRows(rows, {})
  assert.equal(anyOpen(groups), true)
  assert.match(entries(rows).map((e) => e.html).join(''), /id="foldAll"[^>]*>모두 접기</)
  const shut = withFolds({}, groups.map((g) => g.key), false)
  assert.equal(anyOpen(groupRows(rows, shut).groups), false)
  assert.match(entries(rows, { folds: shut }).map((e) => e.html).join(''), /id="foldAll"[^>]*>모두 펼치기</)
  assert.deepEqual(chips(entries(rows, { folds: withFolds(shut, groups.map((g) => g.key), true) })), ['a1', 'b1'])
})

test('접힘 기억: 저장 값 검사, 개수 한도(오래된 것부터 버림)', () => {
  for (const bad of [null, undefined, 'x', 3, [true]]) assert.deepEqual(parseFolds(bad), {})
  assert.deepEqual(parseFolds({ 'w:a': true, 'w:b': 'yes', 'w:c': false }), { 'w:a': true, 'w:c': false })
  const many = Array.from({ length: MAX_FOLDS + 5 }, (_, i) => `w:${i}`)
  const capped = withFolds({ 'w:old': true }, many, true)
  assert.equal(Object.keys(capped).length, MAX_FOLDS)
  assert.ok(!('w:old' in capped) && many.slice(-1)[0] in capped)
  // 다시 누른 것은 새것으로 친다
  assert.deepEqual(Object.keys(withFolds({ 'w:a': true, 'w:b': true }, ['w:a'], false)), ['w:b', 'w:a'])
})

test('접힘 기억: 사라진 워크스페이스만 지운다. 세션이 잠시 없는 워크스페이스는 둔다', () => {
  const rows = [row('x', 'event-id', 'working'), row('n', null, 'working', { workspaceName: 'main' })]
  const all = ['w:live', 'w:gone', ...rows.map(groupKey), 'n:["shop","old"]']
  const gone = goneGroups(all, new Set(['live']), rows)
  assert.deepEqual(gone, ['w:gone', 'n:["shop","old"]'])
  assert.deepEqual(withoutFolds({ 'w:live': true, 'w:gone': false }, gone), { 'w:live': true })
  // 지울 것이 없으면 같은 객체 (저장하지 않게)
  const folds = { 'w:live': true }
  assert.equal(withoutFolds(folds, ['w:gone']), folds)
})

test('순서: 사용자가 정한 상태 순서를 내 차례·묶음 안에서 지키고, 묶음끼리는 첫 세션이 앞선 순서', () => {
  const order: Kind[] = ['idle', 'stopped', 'working', 'waiting', 'done']
  const { turn, groups } = groupRows(sortRows(MIXED, order), {})
  assert.deepEqual(keys(turn), ['b1', 'n2', 'a1', 'c1'])
  assert.deepEqual(groups.map((g) => keys(g.rows)), [['a4', 'a3', 'a2'], ['b2'], ['n1']])
  // 머리 줄의 개수도 그 순서
  const head = heads(entries(MIXED, { order }))[0]
  assert.deepEqual([...head.matchAll(/class="t-(\w+)"/g)].map((m) => m[1]), ['idle', 'working', 'done'])
})

test('탭으로 거르면 묶지 않은 지금 목록 그대로', () => {
  const c = countByCategory(MIXED)
  for (const filter of DEFAULT_ORDER) {
    assert.deepEqual(entries(MIXED, { filter }).map((e) => e.html), listItems(sortRows(MIXED), c, filter, NOW, DAM, 'ko'))
  }
})

test("'한 목록'은 지금 출력과 똑같다 (빈 안내 포함)", () => {
  for (const filter of ['all', ...DEFAULT_ORDER] as const) {
    for (const rows of [MIXED, []]) {
      assert.deepEqual(entries(rows, { filter, layout: 'flat' }).map((e) => e.html), listItems(sortRows(rows), countByCategory(rows), filter, NOW, DAM, 'ko'))
    }
  }
  // 묶기에서도 세션이 하나도 없으면 같은 빈 안내
  assert.deepEqual(entries([]).map((e) => e.html), listItems([], countByCategory([]), 'all', NOW, DAM, 'ko'))
})

test('묶은 화면: 내 차례 칩은 지금 모양 그대로, 내 차례·워크스페이스 칸은 있을 때만', () => {
  const list = entries(MIXED)
  const a1 = MIXED[0]
  assert.ok(list.some((e) => e.html === chipHtml(a1, NOW, DAM, 'ko')))
  assert.match(list[0].html, /내 차례 <b>4<\/b>/)
  assert.match(list.map((e) => e.html).join(''), /워크스페이스 <b>3<\/b>/)
  assert.ok(!entries([row('x', 'a', 'working')]).some((e) => e.html.includes('내 차례')))
  assert.ok(!entries([row('x', 'a', 'blocked')]).some((e) => e.html.includes('foldAll')))
  // 줄마다 key 가 달라야 바뀐 줄만 갈아 끼울 수 있다
  assert.equal(new Set(list.map((e) => e.key)).size, list.length)
})

test('머리 줄: 접힘 상태, 내 차례를 뺀 개수, 상태 이름은 화면 낭독기용 글자, 특수문자는 글자로', () => {
  const rows = [
    row('a1', 'a"', 'blocked'), row('a2', 'a"', 'done', { here: true, workspaceName: '<b>x', project: 'p&q' }), row('a3', 'a"', 'done', { workspaceName: '<b>x' })
  ]
  const [head] = heads(entries(rows))
  assert.match(head, /^<button [^>]*type="button"[^>]*data-fold="w:a&#34;"[^>]*aria-expanded="true"/)
  assert.match(head, /class="t-done"[^>]*>.*<span class="sr">, 완료 <\/span>2</)
  assert.ok(!head.includes('t-waiting') && !head.includes('<b>x'))
  assert.match(head, /p&#38;q/)
  assert.match(head, /지금 보고 있는 워크스페이스/)
})

test('목록 모양: 저장 값 검사, 설정 화면, 네 언어', () => {
  for (const bad of [null, undefined, 'x', 1, {}]) assert.equal(parseLayout(bad), 'groups')
  assert.equal(parseLayout('flat'), 'flat')
  assert.match(layoutSectionHtml('flat', 'ko'), /목록 모양.*data-layout="groups" aria-pressed="false">워크스페이스로 묶기<.*data-layout="flat" aria-pressed="true">한 목록</)
  const all = settingsHtml(null, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, null, 'ko', 'flat')
  assert.ok(all.indexOf('id="layoutT"') > all.indexOf('id="viewT"') && all.indexOf('id="layoutT"') < all.indexOf('id="orderT"'))
  for (const lang of Object.keys(MESSAGES) as Lang[]) {
    const m = t(lang)
    for (const s of [m.myTurn, m.groupsTitle, m.foldAll, m.unfoldAll, m.layoutTitle, m.layout.groups, m.layout.flat]) assert.ok(s.trim())
    assert.ok(entries(MIXED, { lang })[0].html.includes(m.myTurn))
  }
})
