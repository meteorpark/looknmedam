// 폴더 줄의 실제 경로 (#28): 자리 찾기(순수), 머리 줄의 풍선 도움말, 패널 CSS
import { assert, test } from 'orca/testing'
import { DAM } from './characters'
import { folderPlaces, isAbsolutePath, isLocalHost, placeFrom, placeOfGroup, type FolderPlace } from './folders'
import { groupTarget, listEntries, type FolderTips } from './groups'
import { MESSAGES, type Lang } from './i18n'
import { panelSource } from './panel-source'
import { STYLE } from './panel/style'
import { countByCategory, DEFAULT_ORDER, sortRows, type Row } from './sessions'

const row = (key: string, workspaceId: string | null, extra: Partial<Row> = {}): Row => ({
  key, terminalId: key, workspaceId, workspaceName: workspaceId ?? '', project: 'shop', title: key, agent: 'claude', state: 'working', since: 0, dismissed: false, ...extra
})
const heads = (rows: Row[], tips?: FolderTips, lang: Lang = 'ko') =>
  listEntries(sortRows(rows), countByCategory(rows), 'all', 0, DAM, lang, 'groups', {}, DEFAULT_ORDER, undefined, undefined, null, tips)
    .filter((e) => e.key.startsWith('head:')).map((e) => e.html)
/** HTML 속성 값을 읽는다 (esc 가 바꾼 글자를 되돌린다) */
const attr = (html: string, name: string): string | undefined =>
  new RegExp(` ${name}="([^"]*)"`).exec(html.slice(0, html.indexOf('>')))?.[1].replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))

test('자리: 이 컴퓨터의 폴더만 열 수 있다 (hostId 가 local 이거나 없다). 다른 컴퓨터의 것은 경로만 안다', () => {
  assert.deepEqual([null, undefined, 'local'].map(isLocalHost), [true, true, true])
  assert.deepEqual(['ssh:devbox', 'runtime:vm1', '', 'LOCAL', 0].map(isLocalHost), [false, false, false, false, false])
  assert.deepEqual(placeFrom({ path: '/Users/me/shop', hostId: 'local' }), { path: '/Users/me/shop', open: true })
  assert.deepEqual(placeFrom({ path: 'C:\\work\\shop', hostId: null }), { path: 'C:\\work\\shop', open: true })
  assert.deepEqual(placeFrom({ path: '/home/me/shop', hostId: 'ssh:devbox' }), { path: '/home/me/shop', open: false })
  // 경로가 없으면 자리도 없다
  for (const path of [undefined, null, '', '   ', 3]) assert.equal(placeFrom({ path, hostId: 'local' }), undefined)
})

test('자리: 절대 경로만 연다 (옵션처럼 보이는 글자나 상대 경로는 여는 프로그램에 넘기지 않는다)', () => {
  for (const path of ['/a', '/Users/me/my app', 'C:\\work', 'c:/work', '\\\\server\\share\\x']) assert.equal(isAbsolutePath(path), true, path)
  for (const path of ['-R', 'work', './work', '~/work', 'C:work', '']) assert.equal(isAbsolutePath(path), false, path)
  assert.deepEqual(placeFrom({ path: '-R', hostId: 'local' }), { path: '-R', open: false })
})

test('자리: 프로젝트 폴더는 프로젝트의 폴더, 프로젝트가 없는 폴더(워크스페이스·봇)는 워크스페이스의 폴더', () => {
  assert.deepEqual(groupTarget('p:P1'), { kind: 'project', id: 'P1' })
  assert.deepEqual(groupTarget('w:w9'), { kind: 'workspace', id: 'w9' })
  assert.equal(groupTarget('n:["shop","main"]'), null)
  const shop: FolderPlace = { path: '/code/shop', open: true }
  const tree: FolderPlace = { path: '/trees/shop/login-fix', open: true }
  const bot: FolderPlace = { path: '/Users/me/.orca/bots/news', open: true }
  const projects = new Map([['P1', shop]])
  const workspaces = new Map([['w1', tree], ['bot1', bot], ['p:P1', tree]])
  assert.equal(placeOfGroup('p:P1', projects, workspaces), shop)
  assert.equal(placeOfGroup('w:bot1', projects, workspaces), bot)
  assert.equal(placeOfGroup('w:P1', projects, workspaces), undefined) // 프로젝트 id 를 워크스페이스 자리에서 찾지 않는다
  assert.equal(placeOfGroup('n:["shop","main"]', projects, workspaces), undefined)
  const rows = [
    row('a', 'w1', { projectId: 'P1' }), row('b', 'w2', { projectId: 'P1' }), // 워크스페이스가 달라도 프로젝트 폴더 하나
    row('c', 'bot1', { bot: true, project: '' }), row('d', 'w7'), row('e', null), row('f', 'w8', { projectId: 'P9' })
  ]
  // 아는 것만 넣는다: 목록에 없는 워크스페이스(w7), id 가 없는 줄, 모르는 프로젝트(P9)는 빠진다
  assert.deepEqual(folderPlaces(rows, projects, workspaces), { 'p:P1': shop, 'w:bot1': bot })
  assert.deepEqual(folderPlaces([], projects, workspaces), {})
})

test('머리 줄: 자리를 아는 폴더는 풍선 도움말이 실제 경로와 여는 법이고, 줄에 보이는 것은 그대로 이름 하나다', () => {
  const rows = [row('a', 'w1', { projectId: 'P1' }), row('b', 'w2', { project: '', workspaceName: 'notes' }), row('c', 'w3', { project: '', workspaceName: 'far' }), row('d', 'w4', { project: '', workspaceName: 'plain' })]
  const places = { 'p:P1': { path: '/code/my "shop" & <co>', open: true }, 'w:w2': { path: 'C:\\work\\notes', open: true }, 'w:w3': { path: '/home/me/far', open: false } }
  const plain = heads(rows)
  const [shop, notes, far, none] = heads(rows, { places, mac: true })
  // 경로는 속성에만 있다: 보이는 글자(이름·개수)는 자리를 모를 때와 같다
  const inside = (html: string) => html.slice(html.indexOf('>'))
  assert.deepEqual([shop, notes, far, none].map(inside), plain.map(inside))
  for (const h of [shop, notes, far]) assert.ok(!['/code/', 'C:\\work', '/home/me'].some((path) => inside(h).includes(path)))
  assert.equal(attr(shop, 'title'), '/code/my "shop" & <co>\n⌘+클릭(또는 ⌘+Enter)하면 이 폴더가 열려요')
  assert.equal(attr(shop, 'data-place'), 'open')
  assert.equal(attr(shop, 'aria-keyshortcuts'), 'Meta+Enter')
  assert.equal(attr(notes, 'title'), 'C:\\work\\notes\n⌘+클릭(또는 ⌘+Enter)하면 이 폴더가 열려요')
  // 다른 컴퓨터의 폴더: 경로는 보이고, 여는 법 대신 열 수 없는 까닭. 여는 표시와 단축키는 없다
  assert.equal(attr(far, 'title'), '/home/me/far\n다른 컴퓨터에 있는 폴더라 여기서는 열 수 없어요')
  assert.equal(attr(far, 'data-place'), 'far')
  assert.equal(attr(far, 'aria-keyshortcuts'), undefined)
  // 자리를 모르면 0.28 까지와 같은 줄
  assert.equal(none, plain[3])
  assert.equal(attr(none, 'title'), 'plain')
  assert.equal(attr(none, 'data-place'), undefined)
  // 접고 펴는 버튼 하나 그대로다 (누르는 곳이 줄 안에 또 생기지 않는다)
  for (const h of [shop, notes, far]) assert.equal((h.match(/<button/g) ?? []).length, 1)
  assert.match(shop, /^<button class="gh" type="button" data-fold="p:P1" aria-expanded="false" title="/)
})

test('머리 줄: 여는 키는 macOS 는 ⌘, 그 밖은 Ctrl 이고, 네 언어 모두 그 키를 적는다', () => {
  const rows = [row('a', 'w1', { projectId: 'P1' })]
  const places = { 'p:P1': { path: 'C:\\work\\shop', open: true } }
  const [win] = heads(rows, { places, mac: false })
  assert.equal(attr(win, 'title'), 'C:\\work\\shop\nCtrl+클릭(또는 Ctrl+Enter)하면 이 폴더가 열려요')
  assert.equal(attr(win, 'aria-keyshortcuts'), 'Control+Enter')
  for (const lang of Object.keys(MESSAGES) as Lang[]) {
    const m = MESSAGES[lang]
    assert.ok(m.folderOpenHint('Ctrl').includes('Ctrl+') && m.folderOpenHint('⌘').includes('⌘+') && m.folderOpenHint('Ctrl').includes('Enter'), lang)
    for (const text of [m.folderElsewhere, m.folderMissing, m.folderOpenFailed]) assert.ok(text.trim(), lang)
    const [head] = heads(rows, { places, mac: false }, lang)
    assert.equal(attr(head, 'title'), `C:\\work\\shop\n${m.folderOpenHint('Ctrl')}`)
  }
  // 한국어 말고는 한글이 섞여 있지 않다 (옮기지 않은 글이 없다)
  for (const lang of ['en', 'zh', 'ja'] as const) assert.ok(!/[가-힣]/.test(MESSAGES[lang].folderOpenHint('Ctrl') + MESSAGES[lang].folderElsewhere + MESSAGES[lang].folderMissing + MESSAGES[lang].folderOpenFailed), lang)
})

test('패널 CSS: 키보드 초점이 온 폴더 줄과 자주 연 폴더의 줄은 풍선 도움말과 같은 글을 줄 아래에 띄우고, 누르는 것을 막지 않는다', () => {
  const rule = (selector: string) => new RegExp(`(?:^|\\n|} )${selector.replace(/[.[\]:()]/g, '\\$&')} \\{([^}]*)\\}`).exec(STYLE)?.[1] ?? ''
  const tip = rule('.gh[data-place]:focus-visible::after, .cl-head[data-place]:focus-visible::after')
  assert.match(tip, /content:attr\(title\)/)
  assert.match(tip, /white-space:pre-wrap/) // 경로와 여는 법 사이의 줄바꿈이 남는다
  assert.match(tip, /overflow-wrap:anywhere/) // 빈칸이 없는 긴 경로도 줄 너비에서 줄을 바꾼다
  assert.match(tip, /max-width:100%/)
  assert.match(tip, /pointer-events:none/)
  assert.match(rule('.gh.up[data-place]:focus-visible::after, .cl-head.up[data-place]:focus-visible::after'), /top:auto; bottom:calc\(100% \+ 4px\)/)
  // 커서로는 띄우지 않는다 (기본 풍선 도움말과 겹친다): 자리가 있는 줄의 설명 규칙은 초점일 때 것뿐이다
  assert.ok(!/\.(gh|cl-head)[^{}]*:hover::after/.test(STYLE))
})

test('패널: 여는 것은 ⌘/Ctrl 을 누른 채 한 클릭과 Enter 한 번뿐이다. 키보드의 Space 가 만든 click 은 전처럼 접고, 되풀이되는 Enter 는 다시 열지 않는다', () => {
  const src: string = panelSource()
  // 폴더 열기를 접기보다 먼저 보고, 열 수 있는 줄(data-place="open")에서만 연다
  assert.ok(src.includes('if (charClick(t) || folderClick(ev) || foldClick(t)) return'))
  assert.ok(src.includes(`closest?.<HTMLElement>('[data-place="open"]')`))
  assert.ok(src.includes('if (!ev.metaKey && !ev.ctrlKey) return false'))
  assert.ok(src.includes("if (ev.type === 'click' && ev.detail === 0) return false"))
  assert.ok(src.includes('if (!(ev as KeyboardEvent).repeat) void openFolder((head.dataset.fold ?? head.dataset.folder) as string)'))
  // ⌘/Ctrl+Enter 는 버튼의 click(접기)으로 이어지지 않게 막는다
  assert.match(src, /if \(ev\.key === 'Enter' && folderClick\(ev\)\) \{\s*ev\.preventDefault\(\)/)
  // 패널은 묶음 key 만 보낸다 (경로를 보내지 않는다)
  assert.ok(src.includes("orca.plugin.request('folder.open', { key })"))
})
