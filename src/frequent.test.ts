// 자주 연 폴더 (#34): 세는 규칙(순수 함수)과 워커. 자료는 모두 지어낸 값이다
import { assert, hostError, mockHost, mountWorker, test, type MockHost } from 'orca/testing'
import { frequentSectionHtml, MAX_FREQUENT, parsePrefs, stepFrequent } from './custom'
import { addVisit, foldersOf, frequentFolders, frequentHtml, HALF_LIFE_MS, MAX_VISITS, mergeVisits, parseVisits, SAME_VISIT_MS, type Visit } from './frequent'
import { MESSAGES, t, type Lang } from './i18n'
import { panelSource } from './panel-source'
import * as main from './worker'
import { CLI } from './worker/config'

CLI.run = async () => ({ ok: false, reason: 'none', message: '' })

const LANGS = Object.keys(MESSAGES) as Lang[]
const DAY = 86_400_000
const T0 = 1_800_000_000_000
const visit = (key: string, score: number, at = T0, workspaceId = key.slice(2)): Visit => ({ key, workspaceId, score, at })
const ws = (id: string, more: { name?: string; project?: string; projectId?: string; at?: number | null; path?: string } = {}) => ({
  id, kind: 'worktree', name: more.name ?? `이름-${id}`, project: more.project ?? null, projectId: more.projectId ?? null, path: more.path ?? `/repo/${id}`, branch: 'main', hostId: 'local',
  status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: more.at ?? null }
})
const folders = (...list: ReturnType<typeof ws>[]) => foldersOf(list, () => false)
const names = (list: readonly { name: string }[] | undefined) => list?.map((f) => f.name)

// ── 세는 규칙 ─────────────────────────────────────────────────────

test('폴더를 열 때마다 점수가 오르고, 오래된 것은 준다. 잠깐 사이에 다시 연 것은 한 번으로 친다', () => {
  let list = addVisit([], 'p:a', 'a1', T0)
  assert.deepEqual(list, [{ key: 'p:a', workspaceId: 'a1', score: 1, at: T0 }])
  // 같은 폴더의 다른 워크스페이스로 바로 옮겼다: 세지 않고 마지막 자리만 바꾼다
  list = addVisit(list, 'p:a', 'a2', T0 + SAME_VISIT_MS - 1)
  assert.deepEqual(list, [{ key: 'p:a', workspaceId: 'a2', score: 1, at: T0 }])
  list = addVisit(list, 'p:b', 'b1', T0 + 1)
  assert.deepEqual(list.map((v) => v.key), ['p:b', 'p:a'])
  // 한 번 연 뒤 반감기가 지나 다시 열면 0.5 + 1
  assert.equal(addVisit(list, 'p:a', 'a2', T0 + HALF_LIFE_MS)[0].score, 1.5)
  // 컴퓨터 시각이 크게 뒤로 맞춰졌어도 점수가 부풀지 않는다
  assert.equal(addVisit(list, 'p:a', 'a2', T0 - HALF_LIFE_MS)[0].score, 2)
})

test(`기록은 ${MAX_VISITS}개까지: 마지막으로 연 지 오래된 것부터 버린다 (점수가 낮아도 방금 연 것은 남는다)`, () => {
  let list: Visit[] = Array.from({ length: MAX_VISITS }, (_, i) => visit(`p:${i}`, 9))
  list = addVisit(list, 'p:new', 'n', T0)
  assert.equal(list.length, MAX_VISITS)
  assert.equal(list[0].key, 'p:new')
  assert.ok(!list.some((v) => v.key === `p:${MAX_VISITS - 1}`))
})

test('저장값 읽기: 모양이 틀린 것과 겹친 폴더는 버리고, 뒤늦게 읽힌 기록은 이번 실행에서 센 것과 더한다', () => {
  const good = visit('p:a', 2)
  const bad = [null, 1, {}, { ...good, key: '' }, { ...good, key: 'x', score: 0 }, { ...good, key: 'x', score: Number.NaN }, { ...good, key: 'x', at: '1' }, { ...good, key: 'x', workspaceId: 3 }]
  assert.deepEqual(parseVisits([good, ...bad, { ...good, score: 9 }]), [good])
  for (const v of [undefined, null, {}, 'x']) assert.deepEqual(parseVisits(v), [])
  const merged = mergeVisits([visit('p:a', 1, T0 + HALF_LIFE_MS, 'new')], [visit('p:b', 3), visit('p:a', 2)])
  assert.deepEqual(merged, [visit('p:a', 2, T0 + HALF_LIFE_MS, 'new'), visit('p:b', 3)])
})

// ── 보일 폴더 ─────────────────────────────────────────────────────

test('폴더: 프로젝트마다 하나이고, 프로젝트가 없으면 워크스페이스마다 하나. 봇은 빠진다', () => {
  const list = foldersOf([ws('a1', { project: ' 가게 ', projectId: 'P' }), ws('a2', { project: '가게', projectId: 'P' }), ws('memo', { name: '메모' }), ws('bot')], (w) => w.id === 'bot')
  assert.deepEqual(list.map((f) => [f.key, f.name, f.workspaces.map((w) => w.id)]), [['p:P', '가게', ['a1', 'a2']], ['w:memo', '메모', ['memo']]])
})

test('자주 연 순서로 개수만큼 보이고, 모자라면 마지막 활동이 최근인 폴더로 채운다. 쓴 적이 없는 폴더는 넣지 않는다', () => {
  const list = folders(ws('once'), ws('often'), ws('old', { at: T0 - DAY }), ws('fresh', { at: T0 }), ws('never'))
  const visits = [visit('w:once', 1), visit('w:often', 5), visit('w:gone', 9)]
  assert.deepEqual(names(frequentFolders(list, visits, 5, T0)), ['이름-often', '이름-once', '이름-fresh', '이름-old'])
  assert.deepEqual(names(frequentFolders(list, visits, 3, T0)), ['이름-often', '이름-once', '이름-fresh'])
  assert.deepEqual(frequentFolders(list, visits, 0, T0), [])
  // 예전에 자주 연 것보다 요즘 여는 것이 앞선다
  assert.deepEqual(names(frequentFolders(list, [visit('w:often', 5, T0 - 60 * DAY), visit('w:once', 1)], 2, T0)), ['이름-once', '이름-often'])
})

test('누르면 갈 곳: 그 폴더에서 마지막으로 본 워크스페이스, 그것이 없어졌거나 센 것이 없으면 마지막 활동이 최근인 워크스페이스', () => {
  const list = folders(ws('a1', { project: '가게', projectId: 'P', at: 1 }), ws('a2', { project: '가게', projectId: 'P', at: 9 }))
  const go = (visits: Visit[]) => frequentFolders(list, visits, 5, T0).map((f) => [f.name, f.workspaceId, f.workspaceName])
  assert.deepEqual(go([visit('p:P', 1, T0, 'a1')]), [['가게', 'a1', '이름-a1']])
  assert.deepEqual(go([visit('p:P', 1, T0, 'removed')]), [['가게', 'a2', '이름-a2']])
  assert.deepEqual(go([]), [['가게', 'a2', '이름-a2']])
})

test('칸: 줄에는 폴더 이름만 보이고 갈 곳은 도움말에 있다. 이름은 글자로만 들어가고, 보일 것이 없으면 칸도 없다', () => {
  const list = [{ key: 'p:P', name: '<b>가게</b>', workspaceId: 'P::/x"y', workspaceName: '결제 화면' }]
  for (const lang of LANGS) {
    const html = frequentHtml(list, true, lang)
    assert.ok(html.includes(t(lang).frequentTitle) && html.includes('<b>1</b>'), lang)
    assert.ok(!html.includes('<b>가게') && !html.includes('x"y'), lang)
    const shown = html.replace(/<[^>]*>/g, '')
    assert.ok(shown.includes('가게') && !shown.includes('결제 화면') && !shown.includes('›'), lang)
    assert.match(html, /<button class="cl-head" type="button" style="min-height:24px" data-go="[^"]*" data-folder="p:P" title="[^"]*가게[^"]*\n[^"]*결제 화면[^"]*">/)
  }
  const shut = frequentHtml(list, false, 'ko')
  assert.ok(shut.includes('id="frequentToggle"') && shut.includes('aria-expanded="false"') && !shut.includes('data-go'))
  assert.equal(frequentHtml([], true, 'ko'), '')
  assert.equal(frequentHtml(undefined, true, 'ko'), '')
  // 패널: 최근에 닫은 세션 바로 아래에 그린다
  assert.match(panelSource(), /closedHtml\([^\n]*\) \+ frequentHtml\(state\.frequent, state\.frequentOpen, lang, \{ places: state\.folders, mac \}\)\)/)
})

test('칸: 경로를 아는 폴더는 목록의 폴더 줄처럼 도움말에 실제 경로와 여는 법을 더한다. 줄에는 경로가 보이지 않는다 (#28)', () => {
  const list = [{ key: 'p:P', name: '가게', workspaceId: 'a1', workspaceName: '결제 화면' }]
  const html = (open: boolean, mac = true) => frequentHtml(list, true, 'ko', { places: { 'p:P': { path: '/코드/"가게"', open } }, mac })
  const m = t('ko')
  const title = (s: string) => /data-folder="p:P" title="([^"]*)"/.exec(s)?.[1].split('\n')
  const path = '/코드/&#34;가게&#34;'
  assert.deepEqual(title(html(true)), ['가게', path, m.frequentTip('결제 화면'), m.folderOpenHint('⌘')])
  assert.ok(html(true).includes(' data-place="open" aria-keyshortcuts="Meta+Enter"'))
  assert.equal(title(html(true, false))?.[3], m.folderOpenHint('Ctrl'))
  // 다른 컴퓨터의 폴더: 경로만 보이고 열 수 없다
  assert.deepEqual(title(html(false)), ['가게', path, m.frequentTip('결제 화면'), m.folderElsewhere])
  assert.ok(html(false).includes(' data-place="far"') && !html(false).includes('aria-keyshortcuts'))
  assert.ok(!html(true).replace(/<[^>]*>/g, '').includes('/코드'))
})

// ── 설정 ──────────────────────────────────────────────────────────

test(`설정: 기본 5개, 0~${MAX_FREQUENT} 의 정수. 끝에서는 그쪽 버튼을 못 누른다`, () => {
  const read = (frequentCount: unknown) => parsePrefs({ frequentCount }).frequentCount
  assert.deepEqual([undefined, '3', Number.NaN, 0, 3.9, -2, 999].map(read), [5, 5, 5, 0, 3, 0, MAX_FREQUENT])
  assert.deepEqual([stepFrequent(5, 1), stepFrequent(0, -1), stepFrequent(MAX_FREQUENT, 1)], [6, 0, MAX_FREQUENT])
  const disabled = (n: number) => [...frequentSectionHtml(n, 'ko').matchAll(/data-count="(-?1)"[^>]* disabled/g)].map((x) => x[1])
  assert.deepEqual([disabled(0), disabled(5), disabled(MAX_FREQUENT)], [['-1'], [], ['1']])
  for (const lang of LANGS) {
    const [m, html] = [t(lang), frequentSectionHtml(5, lang)]
    for (const s of [m.frequentTitle, m.frequentLabel, m.frequentHint, m.frequentLess, m.frequentMore, '<output id="countVal">5</output>']) assert.ok(html.includes(s), `${lang} ${s}`)
  }
})

// ── 워커 ──────────────────────────────────────────────────────────

const LIST = [
  ws('a1', { project: '가게', projectId: 'P' }), ws('a2', { project: '가게', projectId: 'P' }), ws('memo', { name: '메모' }),
  ws('bot', { name: '비서', path: '/Users/me/.orca/bots/helper', at: T0 }), ws('used', { name: '쓰던 것', at: T0 })
]
function host(storage: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): MockHost {
  return mockHost({
    results: { 'workspace.list': { workspaces: LIST, truncated: false }, 'agents.list': { agents: [] }, 'workspace.open': { opened: true }, ...extra },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    storage: { locale: 'ko-KR', prefs: { keepDays: 7, notifyWaiting: true, notifyDone: false }, ...storage } as any
  })
}
const look = (workspaceId?: string, displayName = '', terminals: { id: string }[] = []) => ({ context: { ...(workspaceId ? { workspaceId } : {}), branch: 'main', displayName, terminals } })
const stored = (h: MockHost) => ((h.data().storage.visits ?? []) as Visit[]).map((v) => [v.key, v.workspaceId, v.score])

test('워커: 보고 있는 워크스페이스가 바뀌면 그 폴더를 세어 저장한다. 봇은 세지도 보이지도 않는다', async () => {
  const h = host()
  const worker = await mountWorker(main, { host: h })
  assert.deepEqual(names((await worker.request('sessions.get')).frequent), ['쓰던 것']) // 센 것이 없으면 마지막 활동으로 채운다
  for (const id of ['a1', 'bot', 'memo', 'a2']) await worker.emit('workspace.changed', look(id))
  assert.deepEqual(stored(h), [['p:P', 'a2', 1], ['w:memo', 'memo', 1]])
  const snap = await worker.request('sessions.get')
  assert.deepEqual([...(names(snap.frequent) ?? [])].sort(), ['가게', '메모', '쓰던 것'].sort())
  assert.equal(snap.frequent?.find((f) => f.name === '가게')?.workspaceId, 'a2')
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('워커: 첫 목록을 읽기 전에 온 화면도 목록을 읽은 뒤에 센다. 다시 시작하면 저장해 둔 기록을 잇는다', async () => {
  let release = () => {}
  const gate = new Promise<void>((ok) => { release = ok })
  const h = host({ visits: [visit('w:memo', 3, Date.now())] }, { 'workspace.list': async () => (await gate, { workspaces: LIST, truncated: false }) })
  const worker = await mountWorker(main, { host: h })
  const first = worker.request('sessions.get')
  await worker.emit('workspace.changed', look('a1'))
  assert.deepEqual(stored(h), [['w:memo', 'memo', 3]])
  release()
  assert.deepEqual(names((await first).frequent), ['메모', '가게', '쓰던 것'])
  assert.deepEqual(stored(h), [['p:P', 'a1', 1], ['w:memo', 'memo', 3]])
  await worker.deactivate()
})

test('워커: 이벤트의 id 가 목록의 것과 다르거나 없으면 그 화면의 터미널로, 그것도 없으면 하나뿐인 이름으로 찾는다', async () => {
  const agents = [{ terminalId: 't1', title: '작업', agent: 'claude', state: 'working', stateStartedAt: T0 }]
  const h = host({}, { 'agents.list': (p: { workspaceId?: string }) => ({ agents: p?.workspaceId === 'a1' ? agents : [] }) })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await worker.emit('workspace.changed', look('inner-id', '모르는 이름', [{ id: 't1' }]))
  assert.deepEqual(stored(h), [['p:P', 'a1', 1]])
  await worker.emit('workspace.changed', look(undefined, '메모'))
  assert.deepEqual(stored(h)[0], ['w:memo', 'memo', 1])
  await worker.emit('workspace.changed', look('other', '모르는 이름'))
  await worker.emit('workspace.changed', { context: null })
  assert.equal(stored(h).length, 2)
  await worker.deactivate()
})

test('워커: 저장소를 못 읽은 동안 센 것으로 저장해 둔 기록을 덮지 않고, 읽히면 합친다', async () => {
  let broken = true
  const h: MockHost = host({ visits: [visit('w:memo', 3, Date.now())] }, {
    'storage.get': (p: { key: string }) => {
      if (broken && p.key === 'visits') throw hostError('internal', 'disk')
      return { value: h.data().storage[p.key] ?? null }
    }
  })
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  await worker.emit('workspace.changed', look('a1'))
  assert.deepEqual(stored(h), [['w:memo', 'memo', 3]])
  broken = false
  await worker.request('sessions.refresh')
  assert.deepEqual(stored(h), [['p:P', 'a1', 1], ['w:memo', 'memo', 3]])
  await worker.deactivate()
})

test('워커: 설정에서 개수를 바꾸면 바로 따르고, 0 이면 비운다', async () => {
  const h = host({ visits: [visit('w:memo', 3, Date.now()), visit('p:P', 2, Date.now(), 'a1')] })
  const worker = await mountWorker(main, { host: h })
  const shown = async () => names((await worker.request('sessions.get')).frequent)
  assert.deepEqual(await shown(), ['메모', '가게', '쓰던 것'])
  assert.equal((await worker.request('prefs.set', { key: 'frequentCount', value: 1 })).frequentCount, 1)
  assert.deepEqual(await shown(), ['메모'])
  await worker.request('prefs.set', { key: 'frequentCount', value: 0 })
  assert.deepEqual(await shown(), [])
  await assert.rejects(worker.request('prefs.set', { key: 'frequentCount', value: true }))
  await worker.deactivate()
})

test('워커: 줄을 누르면 그 워크스페이스를 열고, 못 열면 실패를 돌려준다', async () => {
  const h = host({}, { 'workspace.open': (p: { workspaceId: string }) => { if (p.workspaceId !== 'memo') throw hostError('invalid_params', '없음'); return { opened: true } } })
  const worker = await mountWorker(main, { host: h })
  assert.deepEqual(await worker.request('frequent.open', { workspaceId: 'memo' }), { ok: true })
  assert.deepEqual(await worker.request('frequent.open', { workspaceId: 'gone' }), { ok: false })
  assert.deepEqual(h.calls.filter((c) => c.method === 'workspace.open').map((c) => c.params), [{ workspaceId: 'memo' }, { workspaceId: 'gone' }])
  await worker.deactivate()
})
