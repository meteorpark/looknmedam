// 목록 묶기: 내 차례 + 워크스페이스별 묶음, 접힘 기억 (순수 함수)
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 orca plugin test 는 Node 에서 돈다
import { readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { DAM, type Art } from './characters'
import { chipHtml, listItems } from './chips'
import { settingsHtml, DEFAULT_VIEW } from './custom'
import { anyOpen, capFolds, COUNT_SHAPES, DAM_FOLDER, damFace, faceKind, fitCounts, focusTargets, foldMemory, folderHtml, folderPicture, groupKey, groupRows, latestRead, layoutSectionHtml, listEntries, MAX_FOLDS, nameFits, parseFolds, parseLayout, patchList, removedKeys, retryRead, settledWithin, SHAPE_CLASSES, withFolds, withoutFolds, type CountShape, type Folds } from './groups'
import { MESSAGES, t, type Lang } from './i18n'
import { countByCategory, DEFAULT_ORDER, sortRows, type Kind, type Row } from './sessions'

const NOW = 100 * 60_000
const row = (key: string, workspaceId: string | null, state: Row['state'], extra: Partial<Row> = {}): Row => ({
  key, terminalId: key, workspaceId, workspaceName: workspaceId ?? '', project: 'shop', title: `제목 ${key}`, agent: 'claude', state, since: 0, dismissed: false, ...extra
})
const seen = { dismissed: true }
const stopped = { stopped: true }
const keys = (rows: readonly Row[]) => rows.map((r) => r.key)
const entries = (rows: Row[], o: { filter?: Kind | 'all'; layout?: 'groups' | 'flat'; folds?: Folds; order?: readonly Kind[]; lang?: Lang; folder?: Art } = {}) =>
  listEntries(sortRows(rows, o.order), countByCategory(rows), o.filter ?? 'all', NOW, DAM, o.lang ?? 'ko', o.layout ?? 'groups', o.folds ?? {}, o.order ?? DEFAULT_ORDER, o.folder)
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

test('목록 읽기: 못 읽으면 알리고 정한 시간 뒤 저절로 다시 읽는다, 읽힐 때까지 (새로 고침 버튼이 없다)', async () => {
  // 가짜 시계: 맞춰 둔 다시 읽기를 손으로 울린다
  const timers = new Map<number, { run: () => void; ms: number }>()
  let ids = 0
  const clock = { set: (run: () => void, ms: number) => { timers.set(++ids, { run, ms }); return ids }, clear: (id: unknown) => void timers.delete(id as number) }
  const ring = () => {
    const [id, timer] = [...timers][0]
    timers.delete(id)
    timer.run()
  }
  const io = manual<string>()
  const log: string[] = []
  const { read: load } = retryRead(io.call, (v) => log.push(`use ${v}`), (e) => log.push(`failed ${(e as Error).message}`), 3000, clock)
  // 처음 읽기가 실패한다 → 알리고, 3초 뒤로 다시 읽기를 하나 맞춘다
  const first = load()
  io.calls[0].fail()
  await ends(first)
  assert.deepEqual(log, ['failed x'])
  assert.deepEqual([...timers.values()].map((t) => t.ms), [3000])
  assert.equal(io.calls.length, 1) // 시간이 되기 전에는 다시 읽지 않는다
  // 또 실패해도 계속한다. 기다리는 다시 읽기는 늘 하나다
  ring()
  assert.equal(io.calls.length, 2)
  io.calls[1].fail()
  await tick()
  assert.deepEqual(log, ['failed x', 'failed x'])
  assert.equal(timers.size, 1)
  // 읽히면 쓰고, 더는 다시 읽지 않는다
  ring()
  io.calls[2].ok('list')
  await tick()
  assert.deepEqual(log, ['failed x', 'failed x', 'use list'])
  assert.equal(timers.size, 0)
  assert.equal(io.calls.length, 3)
  // 기다리는 사이 다른 까닭으로 읽으면 (칩을 못 열었을 때 등) 기다리던 것은 버린다: 두 번 읽지 않는다
  const again = load()
  io.calls[3].fail()
  await ends(again)
  assert.equal(timers.size, 1)
  const other = load()
  assert.equal(timers.size, 0)
  io.calls[4].ok('fresh')
  await ends(other)
  assert.equal(timers.size, 0)
  assert.equal(io.calls.length, 5)
  // 겹친 읽기가 둘 다 실패해도 다시 읽기는 하나만 맞춘다
  const [a, b] = [load(), load()]
  io.calls[5].fail()
  io.calls[6].fail()
  await ends(Promise.all([a, b]))
  assert.equal(timers.size, 1)
  // 받은 것을 쓰다가 난 오류도 못 읽은 것으로 알린다 (화면이 조용히 멈추지 않게)
  const bad = retryRead(async () => 'x', () => { throw new Error('draw') }, (e) => log.push(`failed ${(e as Error).message}`), 3000, clock)
  await ends(bad.read())
  assert.equal(log.at(-1), 'failed draw')
})

test('목록 읽기: 목록이 제대로 온 뒤에는 기다리던 다시 읽기를 버리고, 그 전에 시작한 읽기의 실패는 알리지 않는다 (정상 목록 위에 오류가 다시 뜨지 않게)', async () => {
  const timers = new Map<number, { run: () => void; ms: number }>()
  let ids = 0
  const clock = { set: (run: () => void, ms: number) => { timers.set(++ids, { run, ms }); return ids }, clear: (id: unknown) => void timers.delete(id as number) }
  const io = manual<string>()
  const log: string[] = []
  const reads = retryRead(io.call, (v) => log.push(`use ${v}`), (e) => log.push(`failed ${(e as Error).message}`), 3000, clock)
  // 1) 처음 읽기가 실패해 3초 뒤 다시 읽기를 맞춰 두었는데, 그 사이 목록이 다른 길(워커의 sessions.changed 알림)로 와서 그려졌다
  //    → 맞춰 둔 다시 읽기를 버린다. 그 읽기가 또 실패해 방금 그린 목록 위에 오류를 띄울 일이 없다
  const first = reads.read()
  io.calls[0].fail()
  await ends(first)
  assert.deepEqual(log, ['failed x'])
  assert.equal(timers.size, 1)
  reads.applied()
  assert.equal(timers.size, 0)
  assert.equal(io.calls.length, 1)
  // 2) 읽는 중에 목록이 다른 길로 왔다 → 그 읽기가 뒤늦게 실패해도 알리지 않고, 다시 읽기도 맞추지 않는다
  const slow = reads.read()
  reads.applied()
  io.calls[1].fail()
  await ends(slow)
  assert.deepEqual(log, ['failed x'])
  assert.equal(timers.size, 0)
  // 3) 겹친 읽기: 둘째가 성공한 뒤 늦게 온 첫째의 실패는 오류도, 세 번째 읽기도 만들지 않는다
  const [a, b] = [reads.read(), reads.read()]
  io.calls[3].ok('list')
  await ends(b)
  assert.deepEqual(log, ['failed x', 'use list'])
  io.calls[2].fail()
  await ends(a)
  assert.deepEqual(log, ['failed x', 'use list'])
  assert.equal(timers.size, 0)
  assert.equal(io.calls.length, 4)
  // 4) 그 뒤에 시작한 읽기가 실패하면 전처럼 알리고 다시 읽는다
  const later = reads.read()
  io.calls[4].fail()
  await ends(later)
  assert.deepEqual(log, ['failed x', 'use list', 'failed x'])
  assert.deepEqual([...timers.values()].map((t) => t.ms), [3000])
  // 5) 거꾸로: 겹친 읽기에서 둘째가 먼저 실패해 다시 읽기를 맞췄는데 첫째가 늦게 성공했다 → 쓰고, 맞춰 둔 것은 버린다
  const [c, d] = [reads.read(), reads.read()]
  assert.equal(timers.size, 0) // 새로 읽기 시작하면 기다리던 것은 버린다
  io.calls[6].fail()
  await ends(d)
  assert.equal(log.at(-1), 'failed x')
  assert.equal(timers.size, 1)
  io.calls[5].ok('late')
  await ends(c)
  assert.equal(log.at(-1), 'use late')
  assert.equal(timers.size, 0)
  assert.equal(io.calls.length, 7)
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
  // 개수는 상태 글자가 보이는 알약이고, 화면 낭독기에는 앞의 쉼표까지 읽힌다 (", 완료 2")
  assert.match(head, /class="t-done" title="완료 2"><i><\/i><span class="sr">, <\/span><span class="gl">완료 <\/span>2<\/span>/)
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

// ── 폴더 속 담이 (0.24): 머리 줄 왼쪽의 폴더 그림, 상태 알약 ──────────────────────────────────────────
const PANEL = readFileSync(new URL('./panel.ts', import.meta.url), 'utf8')
const STYLE: string = PANEL.slice(PANEL.indexOf('const STYLE = `')).split('`')[1].replace(/\/\*[\s\S]*?\*\//g, '')
/** 패널 STYLE 에서 그 선택자에 걸리는 규칙들의 선언을 이어 붙인 것 (없으면 '') */
const rule = (selector: string): string =>
  [...STYLE.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((x) => x[1].split(',').map((v) => v.trim()).includes(selector)).map((x) => x[2]).join('')
/** 상태마다 다른 표시를 넣은 가짜 폴더 그림: 머리 줄이 어느 상태의 그림을 골랐는지 본다 */
const MARK: Art = { name: 'mark', waiting: '[waiting]', stopped: '[stopped]', done: '[done]', working: '[working]', idle: '[idle]' }
const faceIn = (head: string) => /\[(\w+)\]/.exec(head)?.[1]
const IMG = '<img src="data:image/png;base64,iVBORw0KGgo=" alt="" draggable="false">'

test('폴더 표정: 사용자가 정한 순서에서 가장 앞선 상태를 따른다', () => {
  const rows = [row('a', 'w', 'working'), row('b', 'w', 'done'), row('c', 'w', 'done', seen)]
  assert.equal(faceKind(rows, DEFAULT_ORDER), 'done')
  assert.equal(faceKind(rows, ['idle', 'working', 'done', 'waiting', 'stopped']), 'idle')
  assert.equal(faceKind(rows, ['waiting', 'working', 'stopped', 'idle', 'done']), 'working')
  // 받은 줄의 순서가 아니라 순서 설정을 본다
  assert.equal(faceKind([...rows].reverse(), DEFAULT_ORDER), 'done')
  assert.equal(faceKind([], DEFAULT_ORDER), 'idle')
  // 머리 줄에는 그 상태의 그림이 들어가고, 순서를 바꾸면 표정도 바뀐다
  assert.equal(faceIn(heads(entries(rows, { folder: MARK }))[0]), 'done')
  assert.equal(faceIn(heads(entries(rows, { folder: MARK, order: ['idle', 'working', 'done', 'waiting', 'stopped'] }))[0]), 'idle')
  // 내 차례로 빠진 세션(승인·멈춤)은 묶음의 표정에 들지 않는다
  assert.equal(faceIn(heads(entries([row('x', 'w', 'blocked'), row('y', 'w', 'working')], { folder: MARK }))[0]), 'working')
})

test('폴더 표정: 백그라운드 셸만 도는 세션은 칩처럼 쉬는 표정, 실제로 일하는 세션이 하나라도 있으면 작업 중', () => {
  const shell = row('a', 'w', 'working', { background: 1 })
  assert.equal(faceKind([shell], DEFAULT_ORDER), 'idle')
  assert.equal(faceKind([shell, row('b', 'w', 'working', { background: 2 })], DEFAULT_ORDER), 'idle')
  assert.equal(faceKind([shell, row('b', 'w', 'working')], DEFAULT_ORDER), 'working')
  // 앞선 상태가 따로 있으면 그 상태 (백그라운드 세션은 작업 분류 그대로다)
  assert.equal(faceKind([shell, row('b', 'w', 'done')], DEFAULT_ORDER), 'done')
  assert.equal(faceKind([shell, row('b', 'w', 'done')], ['working', 'done', 'idle', 'waiting', 'stopped']), 'idle')
  // 칩과 같은 그림: 백그라운드 칩도 쉬는 그림을 쓴다
  const mark = { ...DAM, idle: '[idle]', working: '[working]' }
  assert.ok(chipHtml(shell, NOW, mark, 'ko').includes('[idle]'))
  assert.equal(faceIn(heads(entries([shell], { folder: MARK }))[0]), 'idle')
  // 개수 알약은 지금처럼 작업으로 센다
  assert.match(heads(entries([shell], { folder: MARK }))[0], /class="t-working" title="작업 중 1"/)
})

test('폴더 그림: 담이는 얼굴에 맞춰 자르고, 직접 넣은 그림은 자르지 않고 통째로 넣는다', () => {
  for (const s of ['waiting', 'stopped', 'done', 'working', 'idle'] as const) {
    const face = damFace(DAM[s])
    assert.ok(face.includes('viewBox="16 42 66 66"') && !face.includes('viewBox="0 0 128 128"'), s)
    assert.equal(face.length, DAM[s].length) // 그림은 그대로이고 보이는 곳만 바뀐다
    assert.equal(DAM_FOLDER[s], `<span class="fa">${face}</span>`)
    assert.equal(folderPicture(DAM[s]), DAM_FOLDER[s])
  }
  // 직접 넣은 그림: 손대지 않은 <img> 그대로, 따로 표시(own)해서 CSS 가 통째로 보이게 넣는다
  assert.equal(folderPicture(IMG), `<span class="fa own">${IMG}</span>`)
  assert.match(rule('.fa.own img'), /object-fit:contain/)
  assert.ok(!/object-fit:cover|border-radius:50%/.test(rule('.fa.own img')), rule('.fa.own img'))
  // 칩의 동그란 자르기(.art img)는 폴더 그림에 걸리지 않는다
  assert.ok(!folderPicture(IMG).includes('class="art'))
})

test('폴더 틀은 고정이고 사이의 그림만 바뀐다: 뒷판 → 그림 → 앞판, 화면 낭독기에는 읽히지 않는다', () => {
  const [a, b] = [folderHtml(DAM_FOLDER.done), folderHtml(folderPicture(IMG))]
  for (const html of [a, b]) {
    assert.match(html, /^<span class="fo" aria-hidden="true"><svg class="bk"[^>]*>.*<\/svg><span class="fa[^>]*>.*<\/span><svg class="fr"[^>]*>.*<\/svg><\/span>$/)
  }
  // 그림을 빼면 두 폴더가 똑같다
  assert.equal(a.replace(DAM_FOLDER.done, ''), b.replace(folderPicture(IMG), ''))
  // 크기는 캐릭터 크기 설정(--art)을 따르지 않는다 (목록이 다시 길어지지 않게)
  for (const sel of ['.fo', '.fo .bk', '.fo .fa', '.fo .fr', '.gh']) assert.ok(rule(sel) && !rule(sel).includes('--art'), sel)
  assert.match(rule('.fo'), /width:38px; height:34px/)
})

test('머리 줄: 폴더가 접기 화살표를 대신하고, 접힘·이름·보고 있는 곳·풍선 도움말은 그대로', () => {
  const rows = [row('a1', 'a', 'working', { here: true, workspaceName: 'main', project: 'shop' }), row('a2', 'a', 'done', { workspaceName: 'main', project: 'shop' }), row('b1', 'b', 'done')]
  const [open, shut] = heads(entries(rows))
  assert.ok(!open.includes('gc-caret') && !open.includes('▾'))
  assert.match(open, /^<button class="gh here" type="button" data-fold="w:a" aria-expanded="true" title="shop › main"><span class="fo" aria-hidden="true">/)
  assert.match(shut, /^<button class="gh" type="button" data-fold="w:b" aria-expanded="false" title="shop › b"><span class="fo" aria-hidden="true">/)
  // 이름과 개수는 폴더 오른쪽 한 덩어리 안에 있다 (좁으면 그 안에서만 줄을 바꾼다)
  assert.match(open, /<\/span><span class="gx"><span class="gn"><span class="gp">shop<\/span><span class="gs">›<\/span><b class="gw">main<\/b><span class="sr"> \(지금 보고 있는 워크스페이스\)<\/span><\/span><span class="gc">/)
  // 알약은 사용자 순서 (기본: 완료 → 작업)
  assert.deepEqual([...open.matchAll(/class="t-(\w+)" title="([^"]*)"/g)].map((x) => x.slice(1)), [['done', '완료 1'], ['working', '작업 중 1']])
  // 버튼 하나이고, 누르는 곳이 그 안에 또 있지 않다
  assert.equal((open.match(/<button/g) ?? []).length, 1)
  assert.ok(open.endsWith('</span></span></button>'))
})

test('머리 줄 알약: 네 언어 모두 칩과 같은 상태 글자', () => {
  const rows = [row('a1', 'a', 'working'), row('a2', 'a', 'done'), row('a3', 'a', 'done', seen)]
  for (const lang of Object.keys(MESSAGES) as Lang[]) {
    const m = t(lang)
    const [head] = heads(entries(rows, { lang }))
    for (const k of ['done', 'working', 'idle'] as const) assert.ok(head.includes(`<span class="gl">${m.state[k]} </span>1</span>`), `${lang} ${k}`)
  }
})

test('이름이 먼저다: 이름이 다 보이는 가장 넉넉한 모양을 고른다 (글자 알약 → 색 점과 숫자 → 이름 아래 줄 → 프로젝트를 빼고 다시 알약 → 점 → 이름만 여러 줄로)', () => {
  assert.deepEqual([...COUNT_SHAPES], ['pills', 'dots', 'under', 'bare-pills', 'bare-dots', 'bare'])
  // 줄마다 이름이 들어가는 모양들. 어느 모양에서도 한 줄에 안 들어가면 마지막 모양 (이름을 줄바꿈해 끝까지 보인다)
  const from = (shape: CountShape) => COUNT_SHAPES.slice(COUNT_SHAPES.indexOf(shape)) as string[]
  const heads = [
    { id: 'short', ok: from('pills') }, { id: 'mid', ok: from('dots') }, { id: 'long', ok: from('under') },
    { id: 'huge', ok: from('bare-pills') }, { id: 'vast', ok: from('bare-dots') }, { id: 'giant', ok: from('bare') }, { id: 'none', ok: [] as string[] }
  ]
  const shape = new Map<string, string>()
  const log: string[] = []
  fitCounts(heads, (h, s) => { shape.set(h.id, s); log.push(`use ${h.id} ${s}`) }, (h) => { log.push(`fits ${h.id}`); return h.ok.includes(shape.get(h.id) as string) })
  assert.deepEqual(Object.fromEntries(shape), { short: 'pills', mid: 'dots', long: 'under', huge: 'bare-pills', vast: 'bare-dots', giant: 'bare', none: 'bare' })
  // 단계마다 남은 줄을 다 바꾼 다음에 잰다 (바꾸기와 재기가 섞이면 줄마다 화면 배치를 다시 잡는다). 들어간 줄은 다시 건드리지 않는다
  const step = (s: string, ids: string[]) => [...ids.map((id) => `use ${id} ${s}`), ...ids.map((id) => `fits ${id}`)]
  const ids = heads.map((h) => h.id)
  assert.deepEqual(log, COUNT_SHAPES.flatMap((s, i) => step(s, ids.slice(i))))
  // 다 들어가면 한 번만 잰다. 줄이 없으면 아무 일도 하지 않는다
  let reads = 0
  fitCounts([1, 2, 3], () => {}, () => { reads++; return true })
  assert.equal(reads, 3)
  fitCounts([], () => { throw new Error('use') }, () => { throw new Error('fits') })
})

test('프로젝트를 뺀 뒤 자리가 남으면 개수는 이름 옆에 둔다 (317px 패널의 긴 이름: 0.24.0 은 개수를 아래 줄에 남겼다)', () => {
  // 모양마다 머리 줄에 붙는 클래스: dots 색 점과 숫자, under 개수를 이름 아래 줄에, bare 프로젝트를 화면에서 뺌
  assert.deepEqual(SHAPE_CLASSES, {
    pills: [], dots: ['dots'], under: ['dots', 'under'],
    'bare-pills': ['bare'], 'bare-dots': ['bare', 'dots'], bare: ['bare', 'dots', 'under']
  })
  // 프로젝트를 뺀 모양은 셋이고, 개수를 아래로 내리는 것은 그 가운데 마지막뿐이다 (0.24.0 은 프로젝트를 빼면 늘 아래로 내렸다)
  const bare = COUNT_SHAPES.filter((s) => SHAPE_CLASSES[s].includes('bare'))
  assert.deepEqual(bare, ['bare-pills', 'bare-dots', 'bare'])
  assert.deepEqual(bare.filter((s) => SHAPE_CLASSES[s].includes('under')), ['bare'])
  // 프로젝트가 보이는 동안의 순서는 0.24.0 그대로다 (짧은 이름·알약 겹침을 고친 순서)
  assert.deepEqual(COUNT_SHAPES.slice(0, 3), ['pills', 'dots', 'under'])
  // 실제 화면(Chrome)에서 잰 값 (317px 패널, "storefront-web-app › Checkout page redesign", 완료 1): 폴더 오른쪽 덩어리 237px, 이름 글자 151.63px,
  // 프로젝트는 다 줄어도 97.84px (앞쪽 1.2em + 끝 10글자 + ›), 개수는 알약 43.56px · 점 15.17px, 이름과 개수 사이 6px
  const px = { row: 237, name: 151.63, project: 97.84, pills: 43.56, dots: 15.17, gap: 6 }
  /** 그 모양에서 이름 칸에 남는 너비 (패널 CSS 의 배치 그대로) */
  const room = (shape: CountShape) => {
    const cls = SHAPE_CLASSES[shape] as readonly string[]
    const counts = cls.includes('under') ? 0 : (cls.includes('dots') ? px.dots : px.pills) + px.gap
    return px.row - counts - (cls.includes('bare') ? 0 : px.project)
  }
  const fits = (shape: CountShape) => nameFits(px.name, Math.min(px.name, room(shape)))
  // 프로젝트를 둔 채로는 아래 줄로 내려도 12px 모자라고, 프로젝트를 빼면 글자 알약을 옆에 두고도 35px 남는다
  assert.ok(room('under') < px.name - 12 && room('bare-pills') > px.name + 35)
  let picked: CountShape = 'pills'
  fitCounts(['row'], (_, shape) => { picked = shape }, () => fits(picked))
  assert.equal(picked, 'bare-pills')
  assert.ok(!SHAPE_CLASSES[picked as CountShape].includes('under')) // 개수가 이름 옆에 있다
  // 0.24.0 의 순서(프로젝트를 빼면 곧바로 이름만)였다면 자리가 85px 남는데도 개수가 아래 줄로 갔다
  const old: CountShape[] = ['pills', 'dots', 'under', 'bare']
  assert.equal(old.find(fits), 'bare')
  assert.ok(px.row - px.name > 85)
  // 패널은 그 클래스를 그대로 붙인다
  assert.match(PANEL, /for \(const name of \['dots', 'under', 'bare'\] as const\) head\.classList\.toggle\(name, SHAPE_CLASSES\[shape\]\.includes\(name\)\)/)
})

test('이름이 다 보이는지는 소수점까지 잰다: 0.02px 만 좁아도 … 이 붙는다', () => {
  assert.equal(nameFits(46.266, 46.266), true)
  assert.equal(nameFits(46.266, 60), true)
  assert.equal(nameFits(46.266, 46.25), false) // 정수로는 둘 다 46 이라 놓치던 경우
  assert.equal(nameFits(131.297, 124.422), false)
  // 짧은 이름은 칸의 최소 너비(2em) 덕에 글자가 칸보다 좁아도, 알약이 자리를 다 차지하면 이름 줄(.gn) 밖으로 밀려나 알약과 겹친다.
  // 그래서 글자의 오른쪽 끝이 이름 줄의 오른쪽 끝 안에 있는지도 본다 (240px 의 "Project › UI" + 알약 셋: 글자 끝 104.7, 이름 줄 끝 68)
  assert.equal(nameFits(14.2, 25, 104.7, 68), false)
  assert.equal(nameFits(14.2, 25, 104.7, 104.7), true)
  assert.equal(nameFits(14.2, 25, 104.7, 104.69), false) // 소수점까지
  assert.equal(nameFits(14.2, 25, 60, 210), true)
  assert.equal(nameFits(46.266, 46.25, 60, 210), false) // 줄 안에 있어도 글자가 칸보다 넓으면 잘린 것
  // 패널은 글자·칸·이름 줄을 실제로 재어 넘긴다
  assert.match(PANEL, /nameFits\(glyphs\.width, box\.width, glyphs\.right, line\.right\)/)
  // 프로젝트 앞쪽이 먼저 줄어들고, 그동안 워크스페이스 이름은 조금도 줄지 않는다 (0.23 은 1000 배라 0.02px 쯤 줄어 … 이 붙었다)
  assert.match(rule('.gp'), /flex:0 10000000 auto/)
  assert.match(rule('.gw'), /flex:0 1 auto/)
})

test('머리 줄 개수 모양의 CSS: 점으로 줄여도 상태 글자는 화면 낭독기에 남고, 아래 줄로 내려도 줄 높이는 그대로', () => {
  // 점으로 줄일 때: 색 점이 보이고, 상태 글자는 display:none 이 아니라 자리만 없앤다
  assert.ok(rule('.gh.dots .gl') && !rule('.gh.dots .gl').includes('display:none'))
  assert.match(rule('.gh.dots .gl'), /position:absolute/)
  assert.match(rule('.gh.dots .gc i'), /display:block/)
  assert.match(rule('.gc i'), /display:none/)
  // 이름 아래 줄로: 폴더 오른쪽 덩어리 안에서만 줄을 바꾼다 (머리 줄 자체는 줄을 바꾸지 않는다)
  assert.ok(!rule('.gh').includes('flex-wrap') && !rule('.gx').includes('flex-wrap'))
  assert.match(rule('.gh.under .gx'), /flex-wrap:wrap/)
  assert.match(rule('.gh.under .gn'), /flex-basis:100%/)
  // 프로젝트 빼기: 화면에서만 뺀다 (화면 낭독기·풍선 도움말에는 남는다)
  for (const part of ['.gp', '.gt', '.gs']) {
    assert.match(rule(`.gh.bare ${part}`), /position:absolute/, part)
    assert.ok(!rule(`.gh.bare ${part}`).includes('display:none'), part)
  }
  // 이름을 … 로 자르지 않고 줄을 바꾸는 것은 마지막 모양(프로젝트도 빼고 개수도 아래로 내린 것)뿐이다.
  // 프로젝트만 뺀 모양에서 줄을 바꾸면 이름이 늘 들어간 것으로 재져서, 개수 옆에서 이름이 두 줄이 된다
  assert.match(rule('.gh.bare.under .gw'), /white-space:normal/)
  assert.match(rule('.gh.bare.under .gw'), /overflow-wrap:anywhere/)
  assert.equal(rule('.gh.bare .gw'), '')
})

test('접힌 묶음 줄 사이에는 가는 선을 긋는다: 줄마다 테두리가 없어도 항목이 나뉘어 보인다', () => {
  const px = (decls: string, prop: string) => Number(new RegExp(`(?:^|[;\\s])${prop}:(-?\\d+(?:\\.\\d+)?)px`).exec(decls)?.[1])
  // 선은 그 줄의 것이다 (줄을 새로 만들지 않는다: 목록의 줄 수·키보드 순서·줄 높이는 그대로). 앞에 다른 묶음 줄이나 펼친 묶음의 칩이 있을 때만 긋는다
  const line = rule('.gh + .gh::before')
  assert.match(line, /content:''/)
  assert.match(line, /position:absolute/)
  assert.match(rule('.gh'), /position:relative/)
  assert.equal(px(line, 'height'), 1)
  assert.match(line, /background:var\(--chip-border\)/) // 칩의 테두리·들여 쓴 칩의 왼쪽 선과 같은 색
  assert.match(line, /pointer-events:none/) // 줄 사이를 눌러도 아래 줄이 눌리지 않는다
  assert.ok(rule('.kid + .gh::before').startsWith(line))
  // 칸 제목 바로 아래의 첫 줄 위에는 긋지 않는다
  const drawn = [...STYLE.matchAll(/([^{}]+)\{/g)].flatMap((x) => x[1].split(',').map((v) => v.trim())).filter((v) => v.endsWith('.gh::before'))
  assert.deepEqual([...new Set(drawn)].sort(), ['.gh + .gh::before', '.kid + .gh::before'])
  // 폴더는 건너뛰고 이름이 시작하는 곳부터 알약의 오른쪽 끝까지: 왼쪽 여백 + 폴더 너비 + 폴더와 이름 사이
  const [, , right, , left] = /padding:(\d+)px (\d+)px (\d+)px (\d+)px/.exec(rule('.gh'))!.map(Number) // 위 오른쪽 아래 왼쪽
  assert.equal(px(line, 'left'), left + px(rule('.fo'), 'width') + px(rule('.gh'), 'gap'))
  assert.equal(px(line, 'left'), 52)
  assert.equal(px(line, 'right'), right)
  // 줄 사이 틈의 가운데에 놓는다. 접힌 줄끼리는 3px (#list 의 gap 6px 에서 3px 를 뺀다), 펼친 묶음의 칩 다음은 6px
  const gap = px(rule('#list'), 'gap') + px(rule('.gh + .gh'), 'margin-top')
  assert.equal(gap, 3)
  assert.equal(px(line, 'top'), -(gap + 1) / 2)
  assert.equal(px(rule('.kid + .gh::before').slice(line.length), 'top'), -px(rule('#list'), 'gap') / 2)
})

test('직접 넣은 그림은 앞판 위로 보이는 높이 안에 통째로 들어간다 (가로로 긴 그림이 앞판 뒤로 사라지지 않게)', () => {
  const px = (decls: string, prop: string) => Number(new RegExp(`(?:^|[;\\s])${prop}:(\\d+(?:\\.\\d+)?)px`).exec(decls)?.[1])
  // 앞판은 폴더 위에서 20px 아래부터 덮는다. 직접 넣은 그림의 자리는 그 위까지만이고, 그 안에서 자르지 않고 아래에 맞춘다.
  // 앞판보다 1px 위에서 끝난다: 1px 보다 얇은 그림이 화면 픽셀에 맞춰 한 줄 아래에 그려져도 앞판의 윗선에 닿지 않는다
  const frontTop = px(rule('.fo .fr'), 'top')
  assert.equal(frontTop, 20)
  assert.equal(px(rule('.fo .fa.own'), 'height'), frontTop - 1)
  assert.match(rule('.fa.own img'), /object-fit:contain/)
  assert.match(rule('.fa.own img'), /object-position:50% 100%/)
  // 담이 얼굴은 지금처럼 앞판 뒤에 턱이 꽂힌다 (자리 24px)
  assert.equal(px(rule('.fo .fa'), 'height'), 24)
})

test('폴더 움직임: 펼치면 앞판이 열리고 그림이 올라오며, 움직임 줄이기에서는 모양만 바뀐다', () => {
  assert.match(rule('.gh[aria-expanded="true"] .fr'), /transform:/)
  assert.match(rule('.gh[aria-expanded="true"] .fa'), /transform:translateY\(-/)
  assert.match(rule('.fo .fa'), /transition:transform/)
  const reduced = STYLE.slice(STYLE.indexOf('@media (prefers-reduced-motion: reduce)'))
  assert.match(reduced, /\.fo \.fa, \.fo \.fr \{ transition:none; \}/)
  // 모양을 바꾸는 규칙은 움직임 줄이기 안에서 끄지 않는다
  assert.ok(!/aria-expanded/.test(reduced))
})

test('줄 갈아 끼우기: 머리 줄은 내용이 바뀌어도 같은 요소를 고쳐 쓴다 (접고 펼 때 폴더가 움직이고 포커스가 남게)', () => {
  const l = fakeList()
  const patched: string[] = []
  const dom = { ...l.dom, patch: (el: { html: string }, html: string) => {
    if (!el.html.startsWith('head')) return false
    patched.push(`${el.html} → ${html}`)
    el.html = html
    return true
  } }
  let shown = patchList(new Map(), items('a=1', 'head=0', 'z'), dom)
  const [a, head] = l.children
  l.log.length = 0
  shown = patchList(shown, items('a=2', 'head=1', 'kid', 'z'), dom)
  assert.deepEqual(l.children.map((x) => x.html), ['a=2', 'head=1', 'kid', 'z'])
  assert.ok(l.children[1] === head && l.children[0] !== a)
  assert.deepEqual(patched, ['head=0 → head=1'])
  assert.deepEqual(l.log, ['- a=1', '+ a=2', '+ kid']) // 머리 줄은 빼지도 넣지도 않는다
  // 그대로인 줄은 고치지도 않는다
  patched.length = 0
  patchList(shown, items('a=2', 'head=1', 'kid', 'z'), dom)
  assert.deepEqual(patched, [])
})
