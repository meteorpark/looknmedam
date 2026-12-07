// 내 캐릭터 (순수 함수)
import { assert, test } from 'orca/testing'
import { DAM } from './characters'
import { chipHtml } from './chips'
import { artOf, coverCrop, orderSectionHtml, settingsHtml, isCharacterKey, isImageDataUrl, keyOf, MAX_IMAGE_CHARS, parseCustom } from './custom'
import { DEFAULT_ORDER, isDefaultOrder, moveKind, parseOrder, sortRows, type Row } from './sessions'
import { tabsHtml } from './chips'

const PNG = 'data:image/png;base64,iVBORw0KGgo='
const JPG = 'data:image/jpeg;base64,/9j/4AAQ'
const row = (state: Row['state']): Row => ({ key: 'k', terminalId: 'k', workspaceId: 'w', workspaceName: 'w', title: 't', agent: 'claude', state, since: 0, dismissed: false })

test('그림 값 검사: png·jpeg·webp·gif base64 data URL 만, 길이 한도 안에서', () => {
  assert.ok(isImageDataUrl(PNG))
  assert.ok(isImageDataUrl(JPG))
  assert.ok(!isImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='))
  assert.ok(!isImageDataUrl('javascript:alert(1)'))
  assert.ok(!isImageDataUrl('data:image/png;base64,AAA" onerror="x'))
  assert.ok(!isImageDataUrl('https://example.com/a.png'))
  assert.ok(!isImageDataUrl(42))
  assert.ok(!isImageDataUrl('data:image/png;base64,' + 'A'.repeat(MAX_IMAGE_CHARS)))
})

test('저장 값 읽기: 모르는 칸·잘못된 그림은 버리고, 남는 게 없으면 담이(null)', () => {
  assert.equal(parseCustom(null), null)
  assert.equal(parseCustom('x'), null)
  assert.equal(parseCustom([PNG]), null)
  assert.equal(parseCustom({ all: 'nope', extra: PNG }), null)
  assert.deepEqual(parseCustom({ all: PNG, done: 'bad', idle: JPG }), { all: PNG, idle: JPG })
})

test('캐릭터 고르기: 상태 그림 → 공통 그림 → 담이', () => {
  assert.equal(artOf(null), DAM)
  const onlyAll = artOf({ all: PNG })
  for (const s of ['waiting', 'done', 'working', 'idle'] as const) assert.ok(onlyAll[s].includes(`<img src="${PNG}"`))
  const mixed = artOf({ done: JPG })
  assert.ok(mixed.done.includes(JPG))
  assert.equal(mixed.waiting, DAM.waiting)
  const both = artOf({ all: PNG, done: JPG })
  assert.ok(both.done.includes(JPG) && both.working.includes(PNG))
})

test('칩: 내 그림이면 <img> 와 상태 표시(badge), 담이 그림이면 badge 없이 SVG (섞여 있어도 칩마다)', () => {
  const mine = chipHtml(row('done'), 0, artOf({ all: PNG }), 'ko')
  assert.match(mine, /class="art badge"><img src="data:image\/png/)
  const dam = chipHtml(row('done'), 0, DAM, 'ko')
  assert.match(dam, /class="art"><svg/)
  const mixed = artOf({ done: JPG })
  assert.match(chipHtml(row('done'), 0, mixed, 'ko'), /class="art badge"><img/)
  assert.match(chipHtml(row('blocked'), 0, mixed, 'ko'), /class="art"><svg/)
})

test('저장 키: 칸마다 따로', () => {
  assert.equal(keyOf('all'), 'character.all')
  assert.ok(isCharacterKey('character.idle'))
  assert.ok(!isCharacterKey('character') && !isCharacterKey('dismissed'))
})

test('설정 칸: 다섯 칸, 넣은 칸만 빼기 버튼, 그림이 있으면 담이로 되돌리기', () => {
  const empty = settingsHtml(null, DEFAULT_ORDER, 'ko')
  assert.equal((empty.match(/data-pick=/g) ?? []).length, 5)
  assert.ok(!empty.includes('data-clear') && !empty.includes('resetDam'))
  assert.match(empty, /모든 상태/)
  const some = settingsHtml({ waiting: PNG }, DEFAULT_ORDER, 'en')
  assert.equal((some.match(/data-clear=/g) ?? []).length, 1)
  assert.match(some, /data-clear="waiting"/)
  assert.match(some, /id="resetDam"/)
  assert.match(some, /Back to Dam/)
})

test('가운데 정사각형 자르기', () => {
  assert.deepEqual(coverCrop(200, 100), { sx: 50, sy: 0, size: 100 })
  assert.deepEqual(coverCrop(100, 300), { sx: 0, sy: 100, size: 100 })
  assert.deepEqual(coverCrop(64, 64), { sx: 0, sy: 0, size: 64 })
})

test('순서: 저장 값 검사, 옮기기, 끝에서는 그대로', () => {
  assert.deepEqual(parseOrder(null), [...DEFAULT_ORDER])
  assert.deepEqual(parseOrder(['done', 'waiting']), [...DEFAULT_ORDER])
  assert.deepEqual(parseOrder(['done', 'done', 'working', 'idle']), [...DEFAULT_ORDER])
  assert.deepEqual(parseOrder(['idle', 'working', 'done', 'waiting']), ['idle', 'working', 'done', 'waiting'])
  assert.deepEqual(moveKind(DEFAULT_ORDER, 'done', -1), ['done', 'waiting', 'working', 'idle'])
  assert.deepEqual(moveKind(DEFAULT_ORDER, 'waiting', -1), [...DEFAULT_ORDER])
  assert.deepEqual(moveKind(DEFAULT_ORDER, 'idle', 1), [...DEFAULT_ORDER])
  assert.ok(isDefaultOrder(DEFAULT_ORDER) && !isDefaultOrder(['done', 'waiting', 'working', 'idle']))
})

test('순서: 탭과 전체 목록이 정한 순서를 따른다', () => {
  const order = parseOrder(['working', 'waiting', 'idle', 'done'])
  const rows = [row('done'), row('blocked'), row('working')].map((r, i) => ({ ...r, key: 'k' + i }))
  assert.deepEqual(sortRows(rows, order).map((r) => r.state), ['working', 'blocked', 'done'])
  assert.deepEqual(sortRows(rows).map((r) => r.state), ['blocked', 'done', 'working'])
  const c = { all: 3, waiting: 1, done: 1, working: 1, idle: 0 }
  const tabs = [...tabsHtml(c, 'all', 'ko', order).matchAll(/data-filter="(\w+)"/g)].map((x) => x[1])
  assert.deepEqual(tabs, ['all', 'working', 'waiting', 'idle', 'done'])
})

test('설정 칸 순서 부분: 맨 위 ↑·맨 아래 ↓ 는 못 누르고, 기본이 아니면 되돌리기', () => {
  const html = orderSectionHtml(DEFAULT_ORDER, 'ko')
  assert.match(html, /data-up="waiting" aria-label="승인 위로" disabled/)
  assert.match(html, /data-down="idle" aria-label="확인함 아래로" disabled/)
  assert.ok(!html.includes('resetOrder'))
  assert.match(orderSectionHtml(['done', 'waiting', 'working', 'idle'], 'en'), /id="resetOrder">Default order/)
  const all = settingsHtml(null, DEFAULT_ORDER, 'ja')
  assert.match(all, /id="setT">設定/)
  assert.match(all, /id="charT"/)
  assert.match(all, /id="orderT">順番/)
})
