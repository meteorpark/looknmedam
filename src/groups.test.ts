// 목록 묶기: 내 차례 + 워크스페이스별 묶음, 접힘 기억 (순수 함수)
import { assert, test } from 'orca/testing'
import { DAM } from './characters'
import { chipHtml, listItems } from './chips'
import { settingsHtml, DEFAULT_VIEW } from './custom'
import { anyOpen, capFolds, focusTargets, foldMemory, groupKey, groupRows, latestRead, layoutSectionHtml, listEntries, MAX_FOLDS, parseFolds, parseLayout, patchList, removedKeys, settledWithin, withFolds, withoutFolds, type Folds } from './groups'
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

test('접힘 기억: 저장 값 검사, 다시 누른 것은 새것으로 친다', () => {
  for (const bad of [null, undefined, 'x', 3, [true]]) assert.deepEqual(parseFolds(bad), {})
  assert.deepEqual(parseFolds({ 'w:a': true, 'w:b': 'yes', 'w:c': false }), { 'w:a': true, 'w:c': false })
  assert.deepEqual(Object.keys(withFolds({ 'w:a': true, 'w:b': true }, ['w:a'], false)), ['w:b', 'w:a'])
})

test('접힘 기억 한도: 한도보다 많은 묶음을 모두 펼쳐도 화면에는 다 펼쳐지고, 저장할 때도 지금 있는 묶음은 자르지 않는다', () => {
  const rows = Array.from({ length: MAX_FOLDS + 1 }, (_, i) => row(`k${i}`, `ws${i}`, 'working'))
  const keysAll = rows.map(groupKey)
  const folds = withFolds({ 'w:old': true }, keysAll, true)
  assert.ok(groupRows(rows, folds).groups.every((g) => g.open))
  const saved = capFolds(folds, new Set(keysAll))
  assert.deepEqual(Object.keys(saved), keysAll) // 지금 없는 옛것만 버린다
  assert.ok(groupRows(rows, parseFolds(saved)).groups.every((g) => g.open)) // 다시 읽어도 그대로
  // 지금 없는 것끼리는 오래된 것부터, 한도까지만
  const old = withFolds({}, keysAll, true)
  assert.deepEqual(Object.keys(capFolds(old, new Set(['w:ws0']))), keysAll.filter((k) => k !== 'w:ws1'))
  assert.equal(capFolds({ 'w:a': true }, new Set())['w:a'], true)
})

test('접힘 기억: 지운 워크스페이스는 이벤트의 두 id 로 찾아 지운다', () => {
  assert.deepEqual(removedKeys({ workspaceId: 'x', workspaceListId: 'repo::x' }), ['w:x', 'w:repo::x'])
  assert.deepEqual(removedKeys({ workspaceId: 'x' }), ['w:x'])
  assert.deepEqual(withoutFolds({ 'w:live': true, 'w:x': false }, ['w:x']), { 'w:live': true })
  // 지울 것이 없으면 같은 객체 (저장하지 않게)
  const folds = { 'w:live': true }
  assert.equal(withoutFolds(folds, ['w:x']), folds)
})

test('포커스: 칩과 ✓·× 버튼을 되살리고, 사라졌으면 칩 → 그 묶음 머리 줄 → 가까운 머리 줄 → 켜진 탭', () => {
  const rows = [row('b1', 'b', 'done')]
  const heads = ['w:a', 'w:b', 'w:c', 'w:d']
  const rest = [['fold', 'w:b'], ['fold', 'w:c'], ['fold', 'w:a'], ['fold', 'w:d'], ['filter', 'all']]
  assert.deepEqual(focusTargets({ open: 'b1' }, rows, heads, 'all'), [['open', 'b1'], ...rest])
  assert.deepEqual(focusTargets({ dismiss: 'b1' }, rows, heads, 'all'), [['dismiss', 'b1'], ['open', 'b1'], ...rest])
  assert.deepEqual(focusTargets({ hide: 'b1' }, rows, heads, 'all'), [['hide', 'b1'], ['open', 'b1'], ...rest])
  // 내 차례에만 있던 칩: 묶음이 그려져 있지 않았으면 위쪽 머리 줄부터
  assert.deepEqual(focusTargets({ hide: 'b1' }, rows, ['w:c', 'w:d'], 'all')?.slice(2), [['fold', 'w:b'], ['fold', 'w:c'], ['fold', 'w:d'], ['filter', 'all']])
  // 묶지 않은 목록에는 머리 줄이 없다
  assert.deepEqual(focusTargets({ hide: 'b1' }, rows, [], 'done')?.at(-1), ['filter', 'done'])
  assert.equal(focusTargets({ filter: 'all' }, rows, heads, 'all'), null)
})

// ── 저장소 읽기·저장이 겹칠 때 ──────────────────────────────────────────
/** 부를 때마다 멈춰 있고, 시험이 순서를 정해 끝내는 약속들 */
function manual<T>() {
  const calls: { ok: (v: T) => void; fail: () => void }[] = []
  return { calls, call: () => new Promise<T>((ok, no) => calls.push({ ok, fail: () => no(new Error('x')) })) }
}
const tick = () => new Promise((r) => setTimeout(r, 0))
/** 끝나지 않으면 시험이 멈추지 않고 실패하게 한다 */
const ends = (p: Promise<unknown>) => new Promise<void>((ok, no) => {
  const timer = setTimeout(() => no(new Error('끝나지 않음')), 1000)
  p.then(() => ok(), no).finally(() => clearTimeout(timer))
})

test('읽기가 겹치면 마지막에 시작한 것만 쓴다 (먼저 시작한 옛 값이 늦게 와도 버린다)', async () => {
  const io = manual<unknown>()
  const used: unknown[] = []
  const reads = latestRead(io.call, (v) => used.push(v))
  void reads.run()
  void reads.run()
  io.calls[1].ok('new')
  await tick()
  io.calls[0].ok('old')
  await tick()
  assert.deepEqual(used, ['new'])
  // 읽는 사이에 사람이 바꿨으면 그 읽기는 버린다. 실패하면 지금 값을 둔다
  void reads.run()
  reads.drop()
  io.calls[2].ok('stale')
  const failed = reads.run()
  io.calls[3].fail()
  await ends(failed)
  assert.deepEqual(used, ['new'])
})

/** 저장소를 흉내 낸 접힘 기억. 저장은 시험이 끝낸다 */
function memory(saved: Folds = {}) {
  const store = { folds: saved }
  let shown: Folds = {}
  const sent: Folds[] = []
  const save = manual<void>()
  const mem = foldMemory({
    read: async () => store.folds,
    save: async (f) => { sent.push(f); await save.call(); store.folds = { ...store.folds, ...f } },
    use: (f) => { shown = f }
  })
  return { store, sent, saves: save.calls, load: mem.load, fold: (k: string, open: boolean) => mem.fold(shown, [k], open), shown: () => shown }
}

test('접힘 저장: 실패한 변경은 화면에 남고, 다음 저장 때 함께 보낸다', async () => {
  const f = memory({ 'w:z': true })
  await f.load()
  const a = f.fold('w:a', true)
  f.saves[0].fail()
  await a
  await f.load() // 다른 패널이 저장소를 바꿔 다시 읽어도
  assert.deepEqual(f.shown(), { 'w:z': true, 'w:a': true })
  const b = f.fold('w:b', false)
  assert.deepEqual(f.sent[1], { 'w:a': true, 'w:b': false })
  f.saves[1].ok()
  await b
  assert.deepEqual(f.store.folds, { 'w:z': true, 'w:a': true, 'w:b': false })
  assert.deepEqual(f.shown(), f.store.folds)
  // 저장된 것은 더 붙들지 않는다: 저장소에서 지워지면 화면도 따른다
  f.store.folds = { 'w:b': false }
  await f.load()
  assert.deepEqual(f.shown(), { 'w:b': false })
})

test('접힘 저장: 앞 저장이 먼저 끝나도, 아직 저장 중인 변경을 옛 값으로 되돌리지 않는다', async () => {
  const f = memory()
  const a = f.fold('w:a', true)
  const b = f.fold('w:a', false)
  f.saves[0].ok()
  await a
  await f.load()
  assert.deepEqual(f.shown(), { 'w:a': false })
  f.saves[1].fail()
  await b
  await f.load()
  assert.deepEqual(f.shown(), { 'w:a': false })
})

test('접힘 저장: 저장된 묶음은 뒤 저장이 실패해도 더 붙들지 않는다 (다른 패널이 바꾸면 따르고, 다시 보내지 않는다)', async () => {
  const f = memory()
  const a = f.fold('w:a', true)
  const b = f.fold('w:b', false)
  f.saves[0].ok()
  await ends(a)
  f.saves[1].fail()
  await ends(b)
  f.store.folds = { 'w:a': false } // 다른 패널이 A 를 접었다
  await ends(f.load())
  assert.deepEqual(f.shown(), { 'w:a': false, 'w:b': false })
  void f.fold('w:c', true)
  assert.deepEqual(f.sent[2], { 'w:b': false, 'w:c': true })
})

test('접힘 저장: 같은 값으로 돌아왔어도, 더 새 조작은 그 저장이 끝날 때까지 붙든다', async () => {
  const f = memory()
  const a = f.fold('w:a', true)
  void f.fold('w:a', false)
  void f.fold('w:a', true)
  f.saves[0].ok()
  await ends(a)
  f.saves[1].ok()
  await tick()
  await ends(f.load())
  assert.deepEqual(f.shown(), { 'w:a': true })
})

test('id 없는 묶음의 접힘은 저장하지 않고(이름이 들어 있다) 이 패널에서만 기억한다', async () => {
  const f = memory()
  const k = groupKey(row('x', null, 'working', { workspaceName: 'main' }))
  await ends(f.fold(k, true))
  assert.deepEqual(f.sent, [])
  assert.deepEqual(f.shown(), { [k]: true })
  const a = f.fold('w:a', true)
  assert.deepEqual(f.sent, [{ 'w:a': true }])
  f.saves[0].ok()
  await a
  await f.load()
  assert.deepEqual(f.shown(), { 'w:a': true, [k]: true })
  assert.deepEqual(parseFolds({ [k]: true, 'w:a': true }), { 'w:a': true })
})

test('첫 화면: 목록 모양 읽기를 기다리되, 늦거나 실패해도 상한 안에 그린다', async () => {
  const io = manual<void>()
  let drawn = 0
  void settledWithin(io.call(), 10_000).then(() => drawn++)
  await tick()
  assert.equal(drawn, 0) // 읽기 전에는 그리지 않는다
  io.calls[0].ok()
  await tick()
  assert.equal(drawn, 1)
  const failed = io.call()
  io.calls[1].fail()
  await ends(settledWithin(failed, 10_000))
  await ends(settledWithin(new Promise(() => {}), 5))
})

test('첫 화면: 기다리는 사이 다시 읽기 시작하면, 무효가 된 읽기가 아니라 유효한 읽기가 끝날 때 그린다', async () => {
  for (const first of ['ok', 'fail'] as const) {
    const io = manual<unknown>()
    const log: unknown[] = []
    const reads = latestRead(io.call, (v) => log.push(v))
    void settledWithin(reads.run(), 10_000).then(() => log.push('draw'))
    void reads.run()
    io.calls[0][first]('old')
    await tick()
    assert.deepEqual(log, [])
    io.calls[1].ok('flat')
    await tick()
    assert.deepEqual(log, ['flat', 'draw'])
  }
  // 유효한 읽기가 먼저 끝나면 옛 읽기를 기다리지 않는다. 유효한 읽기가 실패해도, 사람이 직접 골라도 끝난다
  for (const end of [(c: ReturnType<typeof manual<unknown>>['calls']) => c[1].ok('flat'), (c: ReturnType<typeof manual<unknown>>['calls']) => c[1].fail()]) {
    const io = manual<unknown>()
    const reads = latestRead(io.call, () => {})
    const wait = reads.run()
    void reads.run()
    end(io.calls)
    await ends(wait)
  }
  const reads = latestRead(() => new Promise(() => {}), () => {})
  const wait = reads.run()
  reads.drop()
  await ends(wait)
})

/** 요소 대신 { html } 을 쓰는 가짜 목록. 넣고 뺀 일을 적는다 */
function fakeList() {
  type El = { html: string }
  const children: El[] = []
  const log: string[] = []
  const take = (el: El) => { const i = children.indexOf(el); if (i >= 0) children.splice(i, 1) }
  return {
    children, log,
    dom: {
      make: (html: string): El => ({ html }),
      children: () => [...children],
      remove: (el: El) => { log.push(`- ${el.html}`); take(el) },
      insertBefore: (el: El, at: El | null) => {
        log.push(`+ ${el.html}`)
        take(el)
        children.splice(at ? children.indexOf(at) : children.length, 0, el)
      }
    }
  }
}
const items = (...list: string[]) => list.map((x) => ({ key: x.split('=')[0], html: x }))

test('줄 갈아 끼우기: 줄 수가 바뀌어도 그대로인 줄은 같은 요소로 남고 건드리지 않는다', () => {
  const l = fakeList()
  let shown = patchList(new Map(), items('a', 'head=0', 'z'), l.dom)
  const [a, , z] = l.children
  l.log.length = 0
  shown = patchList(shown, items('a', 'head=1', 'kid', 'z'), l.dom) // 묶음을 펼침
  assert.deepEqual(l.children.map((x) => x.html), ['a', 'head=1', 'kid', 'z'])
  assert.ok(l.children[0] === a && l.children[3] === z)
  assert.deepEqual(l.log, ['- head=0', '+ head=1', '+ kid'])
  l.log.length = 0
  shown = patchList(shown, items('a', 'head=1', 'kid', 'z'), l.dom)
  assert.deepEqual(l.log, []) // 같은 목록이면 아무 일도 하지 않는다
  patchList(shown, [], l.dom)
  assert.equal(l.children.length, 0)
})

test('줄 갈아 끼우기: 순서가 바뀌면 요소를 다시 만들지 않고 옮긴다. 처음부터 있던 다른 요소(불러오는 중)는 치운다', () => {
  const l = fakeList()
  l.children.push({ html: 'loading' })
  const shown = patchList(new Map(), items('a', 'b', 'c', 'd'), l.dom)
  assert.deepEqual(l.children.map((x) => x.html), ['a', 'b', 'c', 'd'])
  const [a, b, c, d] = l.children
  patchList(shown, items('d', 'b', 'a', 'c'), l.dom)
  assert.ok([d, b, a, c].every((el, i) => l.children[i] === el))
  // 맨 앞 승인이 풀려 아래로 가면(내용이 바뀜) 뒤에 있던 승인 줄은 건드리지 않는다
  const m = fakeList()
  const was = patchList(new Map(), items('w1=wait', 'w2=wait', 'x'), m.dom)
  m.log.length = 0
  patchList(was, items('w2=wait', 'w1=work', 'x'), m.dom)
  assert.deepEqual(m.log, ['- w1=wait', '+ w1=work'])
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
