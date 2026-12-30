// 봇 폴더: 봇인지 아는 방법, 봇 칸과 폴더 칸, bot 표시 (이름은 모두 지어낸 것)
import { assert, mockHost, mountWorker, test, type MockHost } from 'orca/testing'
import { DAM } from './characters'
import { chipHtml, markHtml } from './chips'
import { FOLD_BUTTONS, focusTargets, groupKey, groupRows, listEntries, movedHeads, withFolds, type Folds } from './groups'
import { MESSAGES, type Lang } from './i18n'
import { parsePins, pinOf, type Pin, type PinView } from './pins'
import { panelSource } from './panel-source'
import { STYLE } from './panel/style'
import { countByCategory, DEFAULT_ORDER, sortRows, type Row } from './sessions'
import * as main from './worker'
import { CLI } from './worker/config'
import { isBotPath } from './worker/core'

CLI.run = async () => ({ ok: false, reason: 'none', message: '' })

const NOW = 100 * 60_000
const row = (key: string, workspaceId: string, state: Row['state'], extra: Partial<Row> = {}): Row => ({
  key, terminalId: key, workspaceId, workspaceName: workspaceId, project: '', title: `제목 ${key}`, agent: 'claude', state, since: 0, dismissed: false, ...extra
})
const bot = { bot: true as const }
const site = { project: '홈페이지', projectId: 'P1' }
const BOTS = [row('m1', '모닝봇', 'done', bot), row('m2', '모닝봇', 'working', bot), row('d1', '배포봇', 'working', bot)]
const PLAIN = [row('s1', 'login', 'done', site), row('s2', 'search', 'working', site), row('n1', 'notes', 'working')]
type Options = { filter?: 'all' | 'done' | 'working'; layout?: 'groups' | 'flat'; folds?: Folds; lang?: Lang; pins?: PinView[] }
const entries = (rows: Row[], o: Options = {}) =>
  listEntries(sortRows(rows), countByCategory(rows), o.filter ?? 'all', NOW, DAM, o.lang ?? 'ko', o.layout ?? 'groups', o.folds ?? {}, DEFAULT_ORDER, undefined, o.pins)
const html = (list: { html: string }[]) => list.map((e) => e.html).join('')
const keysOf = (list: { key: string }[]) => list.map((e) => e.key)
const marks = (text: string) => text.match(/<span class="bt">bot<\/span>/g)?.length ?? 0

test('봇 경로: .orca/bots/ 바로 아래 폴더만 봇이다 (맥·윈도우, 끝의 구분자)', () => {
  for (const path of ['/Users/kim/.orca/bots/morning', '/Users/kim/.orca/bots/morning/', 'C:\\Users\\kim\\.orca\\bots\\morning', 'C:\\Users\\kim\\.orca\\bots\\morning\\', 'C:/Users/kim/.orca/bots\\아침 봇'])
    assert.equal(isBotPath(path), true, path)
  for (const path of ['/Users/kim/.orca/bots-old/morning', '/Users/kim/.orca/bots', '/Users/kim/.orca/bots/', '/Users/kim/.orca/bots/morning/src', 'C:\\Users\\kim\\.orca\\bots\\morning\\src', '/Users/kim/my.orca/bots/morning', '/Users/kim/orca/bots/morning', '/x/.orca/workspaces/bots/morning', '', undefined, null, 3])
    assert.equal(isBotPath(path), false, String(path))
})

test('봇마다 폴더 하나, 이름은 봇 이름. 일반 폴더는 그대로 프로젝트로 모인다', () => {
  const { groups } = groupRows(sortRows([...BOTS, ...PLAIN]), {})
  assert.deepEqual(groups.filter((g) => g.bot).map((g) => [g.key, g.rows.length]), [['w:모닝봇', 2], ['w:배포봇', 1]])
  assert.deepEqual(groups.filter((g) => !g.bot).map((g) => [g.key, g.rows.length]), [['p:P1', 2], ['w:notes', 1]])
})

test('칸 순서: 내 차례 → 책갈피 → 봇 → 폴더. 승인·멈춤인 봇은 내 차례, 꽂은 봇은 책갈피에만 있다', () => {
  const rows = [...BOTS, ...PLAIN, row('w1', '경비봇', 'blocked', bot), row('p1', '메모봇', 'done', { ...bot, sessionId: 'S' })]
  const pins: PinView[] = [{ ...pinOf(rows.at(-1) as Row, 'S'), key: 'p1' }]
  assert.deepEqual(keysOf(entries(rows, { pins })), ['turn', 'chip:w1', 'marks', 'mark:S', 'bots', 'head:w:모닝봇', 'head:w:배포봇', 'groups', 'head:p:P1', 'head:w:notes'])
  const list = entries(rows, { pins })
  assert.match(list.find((e) => e.key === 'bots')!.html, /aria-level="2">봇 <b>2<\/b>/)
  assert.match(list.find((e) => e.key === 'groups')!.html, /aria-level="2">폴더 <b>2<\/b>/)
})

test('봇만·일반만·없음: 줄이 없는 칸은 제목도 없고, 봇이 없으면 봇 글자가 하나도 없다', () => {
  assert.deepEqual(keysOf(entries(BOTS)), ['bots', 'head:w:모닝봇', 'head:w:배포봇'])
  const plain = entries(PLAIN)
  assert.deepEqual(keysOf(plain), ['groups', 'head:p:P1', 'head:w:notes'])
  assert.ok(!/bot|foldBots|봇/.test(html(plain)))
  assert.deepEqual(keysOf(entries([])), ['empty'])
})

test('모두 접기·펼치기: 칸마다 따로이고 자기 폴더의 상태만 따른다. id 는 겹치지 않는다', () => {
  const rows = [...BOTS, ...PLAIN]
  const label = (folds: Folds, id: string) => html(entries(rows, { folds })).match(new RegExp(`id="${id}"[^>]*>([^<]*)<`))?.[1]
  const open = withFolds({}, ['w:모닝봇'], true)
  assert.deepEqual([label(open, 'foldBots'), label(open, 'foldAll')], ['모두 접기', '모두 펼치기'])
  const other = withFolds({}, ['p:P1'], true)
  assert.deepEqual([label(other, 'foldBots'), label(other, 'foldAll')], ['모두 펼치기', '모두 접기'])
  assert.deepEqual({ ...FOLD_BUTTONS }, { foldBots: true, foldAll: false })
  const ids = [...html(entries(rows)).matchAll(/ id="([^"]*)"/g)].map((x) => x[1])
  assert.equal(new Set(ids).size, ids.length)
  // 패널은 누른 버튼의 칸만 접고 편다
  assert.match(panelSource(), /groups\.filter\(\(g\) => g\.bot === bots\)/)
})

test('완료 모두 확인: 화면에 하나뿐이고 폴더 부분의 첫 제목 줄에 있다', () => {
  const where = (rows: Row[]) => entries(rows).filter((e) => e.html.includes('id="dismissAll"')).map((e) => e.key)
  assert.deepEqual(where([...BOTS, ...PLAIN]), ['bots'])
  assert.deepEqual(where(BOTS), ['bots'])
  assert.deepEqual(where(PLAIN), ['groups'])
  // 완료가 일반 폴더에만 있어도 첫 제목 줄이다
  assert.deepEqual(where([row('x', '배포봇', 'working', bot), ...PLAIN]), ['bots'])
})

test('bot 표시: 섞이는 곳에서는 워크스페이스 이름 바로 앞에, 봇 폴더 안의 칩에는 없다', () => {
  const one = row('x', '모닝봇', 'done', bot)
  assert.match(chipHtml(one, NOW, DAM, 'ko'), /<span class="sub"><span class="bt">bot<\/span><span class="ws">모닝봇<\/span>/)
  assert.equal(marks(chipHtml(one, NOW, DAM, 'ko', '모닝봇')), 0)
  assert.equal(marks(chipHtml(row('y', 'notes', 'done'), NOW, DAM, 'ko')), 0)
  // 내 차례, 한 목록, 다른 분류 탭
  const rows = [...BOTS, ...PLAIN]
  assert.equal(marks(html(entries([row('w1', '경비봇', 'blocked', bot), ...PLAIN]))), 1)
  assert.equal(marks(html(entries(rows, { layout: 'flat' }))), 3)
  assert.equal(marks(html(entries(rows, { filter: 'working' }))), 2)
  assert.equal(marks(html(entries(rows, { folds: withFolds({}, ['w:모닝봇', 'w:배포봇'], true) }))), 0)
  // 책갈피: 줄이 있을 때와 닫혔을 때
  const pin: PinView = { ...pinOf(one, 'S'), key: 'x' }
  assert.match(markHtml(pin, one, NOW, DAM, 'ko', false), /<span class="bt">bot<\/span><span class="mkp">모닝봇<\/span>/)
  assert.match(markHtml({ ...pin, key: undefined, open: 'resume' }, undefined, NOW, DAM, 'ko', false), /<span class="bt">bot<\/span><span class="mkp">모닝봇<\/span>/)
})

test('봇 폴더: 앞판에 bot 그림, 낭독기에는 봇이라는 것이 한 번만 읽힌다', () => {
  const list = entries([...BOTS, ...PLAIN])
  const head = list.find((e) => e.key === 'head:w:모닝봇')!.html
  assert.match(head, /<svg class="fr bot" /)
  assert.match(head, /<span class="gn"><span class="sr">bot <\/span><b class="gw">모닝봇<\/b>/)
  const plain = list.find((e) => e.key === 'head:p:P1')!.html
  assert.match(plain, /<svg class="fr" /)
  assert.ok(!plain.includes('bot'))
  const read = (text: string) => text.replace(/<span class="fo" aria-hidden="true">.*?<\/svg><\/span>/, '').replace(/ (title|class|data-[a-z]+)="[^"]*"/g, '')
  assert.equal(read(head).match(/bot/g)?.length, 1)
  const chip = chipHtml(row('x', '모닝봇', 'done', bot), NOW, DAM, 'ko')
  assert.equal(read(chip).match(/bot/g)?.length, 1)
  assert.ok(!/title="[^"]*bot/.test(chip))
  // 같은 폴더가 뒤늦게 봇으로 밝혀지면 앞판도 바뀐다 (머리 줄은 고쳐 쓴다)
  assert.match(panelSource(), /querySelector\('\.fo > \.fr'\)/)
})

test('네 언어: 칸 제목은 옮기고 bot 표시는 같다', () => {
  assert.deepEqual((['en', 'ko', 'zh', 'ja'] as const).map((l) => MESSAGES[l].botsTitle), ['Bots', '봇', '机器人', 'ボット'])
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) {
    assert.ok(html(entries(BOTS, { lang })).includes(`aria-level="2">${MESSAGES[lang].botsTitle} <b>2</b>`))
    assert.equal(marks(chipHtml(BOTS[0], NOW, DAM, lang)), 1)
  }
})

test('초점: 봇 칩이 사라지면 그 봇의 폴더로, 뒤늦게 봇으로 밝혀져도 폴더 key 가 그대로라 초점이 남는다', () => {
  assert.deepEqual(focusTargets({ open: 'm1' }, BOTS, ['w:모닝봇', 'p:P1'], 'all')?.slice(0, 2), [['open', 'm1'], ['fold', 'w:모닝봇']])
  const before = row('m1', '모닝봇', 'done')
  assert.equal(groupKey(before), groupKey(BOTS[0]))
  assert.deepEqual(movedHeads('w:모닝봇', [before], [BOTS[0]]), [])
})

test('bot 표시의 대비: 두 테마 모두 4.5:1 이상. 확인함 칩은 흐려지는데(.st-idle) 그때도 같다', () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const lum = (c: number[]) => {
    const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const faded = Number(STYLE.match(/\n\.st-idle \{ opacity:([\d.]+); \}/)![1])
  for (const [head, page] of [[':root {', '#FFFFFF'], ['html.dark {', '#1F2128']]) {
    const block = STYLE.slice(STYLE.indexOf(head)).split('}')[0]
    for (const opacity of [1, faded]) {
      const [bg, fg] = ['--fd', '--fd-ink'].map((k) => lum(rgb(block.match(new RegExp(`${k}:(#[0-9A-Fa-f]{6})`))![1]).map((v, i) => v * opacity + rgb(page)[i] * (1 - opacity))))
      assert.ok((bg + 0.05) / (fg + 0.05) >= 4.5, `${head} ${opacity} ${((bg + 0.05) / (fg + 0.05)).toFixed(2)}`)
    }
  }
})

test('책갈피 저장: 봇이면 표시를 함께 두고, 예전에 저장한 프로젝트 이름(Bots)은 버린다', () => {
  const was: Pin = { sessionId: 'S', agent: 'claude', title: '제목', workspaceId: 'b1', workspaceName: '모닝봇', project: 'Bots' }
  const pin = pinOf(row('x', 'b1', 'done', bot), 'S', was)
  assert.equal(pin.bot, true)
  assert.ok(!('project' in pin))
  assert.deepEqual(parsePins([pin]), [pin])
  assert.ok(!('bot' in pinOf(row('x', 'a', 'done'), 'S')))
  assert.ok(!('bot' in parsePins([{ ...pin, bot: 'yes' }])[0]))
})

// ── 워커 ──────────────────────────────────────────
const T0 = Date.now()
const space = (id: string, name: string, path: string, more: Record<string, unknown> = {}) => ({
  id, kind: 'folder', name, branch: null, hostId: 'local', path, status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: 1 }, ...more
})
const inBots = { project: 'Bots', projectId: 'B' }
const LIST = [
  space('b1', '모닝봇', '/Users/kim/.orca/bots/morning', inBots), space('b2', '배포봇', 'C:\\Users\\kim\\.orca\\bots\\deploy\\', inBots),
  space('w1', 'login', '/Users/kim/dev/site', site), space('w2', '옛 봇', '/Users/kim/.orca/bots-old/x', inBots), space('w3', '경로 없음', '', inBots)
]
const run = (terminalId: string, sessionId?: string) => ({ terminalId, title: `제목 ${terminalId}`, agent: 'claude', state: 'done', stateStartedAt: T0, ...(sessionId ? { sessionId } : {}) })
function botHost(list: { workspaces: unknown[]; truncated: boolean }, agents: Record<string, unknown[]>, storage: Record<string, unknown> = {}): MockHost {
  return mockHost({
    results: {
      'workspace.list': () => list, 'agents.list': (p: { workspaceId?: string }) => ({ agents: agents[p?.workspaceId ?? ''] ?? [] }),
      'terminal.list': { terminals: [], truncated: false }, 'terminal.focus': { focused: true }, 'agent.listSessions': { sessions: [], truncated: false }
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    storage: { locale: 'ko-KR', prefs: { keepDays: 7, notifyWaiting: true, notifyDone: false }, ...storage } as any
  })
}
const status = (id: string, terminalId: string) => ({ workspaceId: id, workspaceListId: id, paneKey: `p-${terminalId}`, terminalId, title: '새 일', state: 'working' as const, receivedAt: Date.now() })

test('워커: 봇 줄에만 표시를 싣고 프로젝트(Bots)는 싣지 않는다. 경로는 줄에 싣지 않고, 폴더 줄에 띄울 자리(folders)로만 보낸다', async () => {
  const h = botHost({ workspaces: LIST, truncated: false }, { b1: [run('t1')], b2: [run('t2')], w1: [run('t3')], w2: [run('t4')], w3: [run('t5')] })
  const worker = await mountWorker(main, { host: h })
  const snap = await worker.request('sessions.get')
  const by = (key: string) => snap.rows.find((r) => r.key === key)!
  for (const [key, name] of [['t1', '모닝봇'], ['t2', '배포봇']]) {
    assert.equal(by(key).bot, true)
    assert.deepEqual([by(key).workspaceName, by(key).project], [name, ''])
    assert.ok(!('projectId' in by(key)))
  }
  for (const key of ['t3', 't4', 't5']) assert.ok(!('bot' in by(key)), key)
  assert.deepEqual([by('t3').projectId, by('t4').projectId, by('t5').project], ['P1', 'B', 'Bots'])
  // 경로는 폴더 줄에 커서를 대면 띄울 자리(#28)에만 있다: 묶음마다 하나, 그 밖(줄·개수)에는 없다
  const { folders, ...rest } = snap
  assert.ok(!/\.orca|"path"/.test(JSON.stringify(rest)))
  assert.deepEqual(folders, { 'w:b1': { path: '/Users/kim/.orca/bots/morning', open: true }, 'w:b2': { path: 'C:\\Users\\kim\\.orca\\bots\\deploy\\', open: true } })
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('워커: 이벤트로 먼저 온 줄, 이름 바꾸기, 잘린 목록에서도 표시와 폴더가 그대로다', async () => {
  const list = { workspaces: LIST as unknown[], truncated: false }
  const agents: Record<string, unknown[]> = { b1: [], new: [] }
  const h = botHost(list, agents)
  const worker = await mountWorker(main, { host: h })
  await worker.request('sessions.get')
  const get = async (key: string, how: 'sessions.get' | 'sessions.refresh' = 'sessions.refresh') => (await worker.request(how)).rows.find((r) => r.key === key)!
  // 아는 봇: 목록을 다시 읽기 전에 이벤트만으로 붙는다
  await worker.emit('agent.status.changed', status('b1', 't1'))
  const first = await get('t1', 'sessions.get')
  assert.equal(first.bot, true)
  assert.equal(groupKey(first), 'w:b1')
  // 모르는 워크스페이스: 다음에 읽을 때 붙고, 폴더 key 는 그대로다
  await worker.emit('agent.status.changed', status('new', 't9'))
  const early = await get('t9', 'sessions.get')
  assert.ok(!('bot' in early))
  agents.b1 = [run('t1')]
  agents.new = [run('t9')]
  list.workspaces = [space('b1', '아침봇', '/Users/kim/.orca/bots/morning', inBots), space('new', '새봇', '/Users/kim/.orca/bots/new', inBots)]
  const renamed = await get('t1')
  assert.deepEqual([renamed.bot, renamed.workspaceName, groupKey(renamed)], [true, '아침봇', 'w:b1'])
  const late = await get('t9')
  assert.deepEqual([late.bot, groupKey(late)], [true, groupKey(early)])
  // 잘려 와서 목록에 없다: 앞에서 알던 표시를 잇는다 (목록으로도 이벤트로도)
  list.workspaces = []
  list.truncated = true
  assert.deepEqual([(await get('t1')).bot, (await get('t1')).project], [true, ''])
  await worker.emit('agent.status.changed', status('b1', 't1'))
  assert.equal((await get('t1', 'sessions.get')).bot, true)
  // 목록이 다른 경로를 주면 그것을 따른다
  list.workspaces = [space('b1', '아침봇', '/Users/kim/dev/morning')]
  list.truncated = false
  assert.ok(!('bot' in (await get('t1'))))
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('워커: 탭이 닫힌 봇 책갈피에도 표시가 있고, 예전에 저장한 Bots 는 보내지 않는다', async () => {
  const pin = (sessionId: string, workspaceId: string) => ({ sessionId, agent: 'claude', title: '제목', workspaceId, workspaceName: '이름', project: 'Bots' })
  const h = botHost({ workspaces: LIST, truncated: false }, { b1: [run('t1', 'A')] }, { pins: [pin('A', 'b1'), pin('B', 'b2'), pin('C', 'w3')] })
  const worker = await mountWorker(main, { host: h })
  const { pins } = await worker.request('sessions.get')
  assert.deepEqual(pins?.map((p) => [p.sessionId, p.bot, p.project, p.workspaceName]), [['A', true, undefined, '모닝봇'], ['B', true, undefined, '배포봇'], ['C', undefined, 'Bots', '경로 없음']])
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})
