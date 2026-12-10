// 내 캐릭터 (순수 함수)
import { assert, test } from 'orca/testing'
import { DAM } from './characters'
import { chipHtml } from './chips'
import { artOf, coverCrop, orderSectionHtml, settingsHtml, isCharacterKey, isImageDataUrl, keyOf, MAX_IMAGE_CHARS, parseCustom, parseSize, SIZE_KEY, SIZE_PX, sizeSectionHtml, sizeVars, charSectionHtml, PICTURE_PX } from './custom'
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
  for (const s of ['waiting', 'stopped', 'done', 'working', 'idle'] as const) assert.ok(onlyAll[s].includes(`<img src="${PNG}"`))
  const mixed = artOf({ done: JPG })
  assert.ok(mixed.done.includes(JPG))
  assert.equal(mixed.waiting, DAM.waiting)
  // 멈춤 칸: 넣은 그림 → 공통 그림 → 담이의 멈춤 그림
  assert.ok(DAM.stopped && mixed.stopped === DAM.stopped)
  assert.ok(artOf({ stopped: JPG }).stopped.includes(JPG))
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
  // 멈춤 칩도 내 그림이면 상태 표시(badge)를 단다
  assert.match(chipHtml({ ...row('done'), stopped: true }, 0, artOf({ all: PNG }), 'ko'), /class="chip st-stopped"[^>]*><span class="art badge"><img src="data:image\/png/)
})

test('저장 키: 칸마다 따로', () => {
  assert.equal(keyOf('all'), 'character.all')
  assert.ok(isCharacterKey('character.idle') && isCharacterKey('character.stopped'))
  assert.ok(!isCharacterKey('character') && !isCharacterKey('dismissed'))
})

test('설정 칸: 여섯 칸(모든 상태 + 다섯 상태), 넣은 칸만 빼기 버튼, 그림이 있으면 담이로 되돌리기', () => {
  const empty = settingsHtml(null, DEFAULT_ORDER, 'normal', 'ko')
  assert.equal((empty.match(/data-pick=/g) ?? []).length, 6)
  assert.match(empty, /data-pick="stopped"/)
  assert.ok(!empty.includes('data-clear') && !empty.includes('resetDam'))
  assert.match(empty, /모든 상태/)
  const some = settingsHtml({ waiting: PNG }, DEFAULT_ORDER, 'normal', 'en')
  assert.equal((some.match(/data-clear=/g) ?? []).length, 1)
  assert.match(some, /data-clear="waiting"/)
  assert.match(some, /id="resetDam"/)
  assert.match(some, /Back to Dam/)
})

test('캐릭터 크기: 저장 값 검사(모르는 값은 보통), 크기별 CSS 변수', () => {
  assert.equal(SIZE_KEY, 'size')
  for (const ok of ['normal', 'large', 'xlarge'] as const) assert.equal(parseSize(ok), ok)
  for (const bad of [null, undefined, 'huge', 36, {}, ['large']]) assert.equal(parseSize(bad), 'normal')
  assert.deepEqual(SIZE_PX, { normal: 28, large: 36, xlarge: 48 })
  // 보통은 지금까지의 크기 그대로 (그림 28px, 상태 표시 12px·글자 8px)
  assert.deepEqual(sizeVars('normal'), { '--art': '28px', '--badge': '12px', '--badge-font': '8px' })
  // 내 그림의 상태 표시도 같은 비율로 커진다
  assert.deepEqual(sizeVars('large'), { '--art': '36px', '--badge': '15px', '--badge-font': '10px' })
  assert.deepEqual(sizeVars('xlarge'), { '--art': '48px', '--badge': '21px', '--badge-font': '14px' })
})

test('설정 칸 크기 부분: 세 단계 중 지금 크기만 눌린 상태로, 내 캐릭터와 순서 사이에', () => {
  const ko = sizeSectionHtml('large', 'ko')
  assert.match(ko, /<h4 id="sizeT">캐릭터 크기<\/h4>/)
  assert.equal(ko.split('aria-labelledby="sizeT"').length - 1, 1) // 이름표는 section 에 한 번만
  assert.match(ko, /data-size="normal" aria-pressed="false">보통</)
  assert.match(ko, /data-size="large" aria-pressed="true">크게</)
  assert.match(ko, /data-size="xlarge" aria-pressed="false">아주 크게</)
  assert.match(sizeSectionHtml('normal', 'en'), /data-size="normal" aria-pressed="true">Normal<.*data-size="xlarge" aria-pressed="false">Extra large</)
  assert.match(sizeSectionHtml('xlarge', 'zh'), /角色大小.*data-size="xlarge" aria-pressed="true">特大</)
  assert.match(sizeSectionHtml('normal', 'ja'), /キャラクターの大きさ.*>標準<.*>大<.*>特大</)
  const all = settingsHtml(null, DEFAULT_ORDER, 'xlarge', 'ko')
  assert.ok(all.indexOf('id="charT"') < all.indexOf('id="sizeT"') && all.indexOf('id="sizeT"') < all.indexOf('id="orderT"'))
  assert.match(all, /data-size="xlarge" aria-pressed="true"/)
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
  assert.deepEqual(parseOrder(['idle', 'working', 'stopped', 'done', 'waiting']), ['idle', 'working', 'stopped', 'done', 'waiting'])
  assert.deepEqual(moveKind(DEFAULT_ORDER, 'done', -1), ['waiting', 'done', 'stopped', 'working', 'idle'])
  assert.deepEqual(moveKind(DEFAULT_ORDER, 'waiting', -1), [...DEFAULT_ORDER])
  assert.deepEqual(moveKind(DEFAULT_ORDER, 'idle', 1), [...DEFAULT_ORDER])
  assert.ok(isDefaultOrder(DEFAULT_ORDER) && !isDefaultOrder(['done', 'waiting', 'stopped', 'working', 'idle']))
})

test('순서: 탭과 전체 목록이 정한 순서를 따른다', () => {
  const order = parseOrder(['working', 'waiting', 'idle', 'done'])
  const rows = [row('done'), row('blocked'), row('working')].map((r, i) => ({ ...r, key: 'k' + i }))
  assert.deepEqual(sortRows(rows, order).map((r) => r.state), ['working', 'blocked', 'done'])
  assert.deepEqual(sortRows(rows).map((r) => r.state), ['blocked', 'done', 'working'])
  const c = { all: 3, waiting: 1, stopped: 0, done: 1, working: 1, idle: 0 }
  const tabs = [...tabsHtml(c, 'all', 'ko', order).matchAll(/data-filter="(\w+)"/g)].map((x) => x[1])
  assert.deepEqual(tabs, ['all', 'working', 'waiting', 'stopped', 'idle', 'done']) // 예전에 저장한 네 분류 순서에는 멈춤을 승인 뒤에 끼운다
})

test('설정 칸 순서 부분: 맨 위 ↑·맨 아래 ↓ 는 못 누르고, 기본이 아니면 되돌리기', () => {
  const html = orderSectionHtml(DEFAULT_ORDER, 'ko')
  assert.match(html, /data-up="waiting" aria-label="승인 위로" disabled/)
  assert.match(html, /data-down="idle" aria-label="확인함 아래로" disabled/)
  assert.ok(!html.includes('resetOrder'))
  assert.match(html, /<li class="t-stopped"><i><\/i><span>멈춤<\/span>/)
  assert.match(orderSectionHtml(['done', 'waiting', 'stopped', 'working', 'idle'], 'en'), /id="resetOrder">Default order/)
  const all = settingsHtml(null, DEFAULT_ORDER, 'normal', 'ja')
  assert.match(all, /id="setT">設定/)
  assert.match(all, /id="charT"/)
  assert.match(all, /id="orderT">順番/)
})

test('내 캐릭터 안내: 네 언어 모두 어떤 그림이 좋은지(정사각형, 저장 크기와 같은 128×128px 이상) 알려 준다', () => {
  assert.equal(PICTURE_PX, 128)
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) {
    const html = charSectionHtml(null, lang)
    assert.ok(html.includes(PICTURE_PX + '×' + PICTURE_PX), lang)
    assert.equal(html.split('<p>').length - 1, 2, lang) // 설명 한 줄 + 그림 크기 안내 한 줄
  }
})


test('순서: 예전에 저장한 네 분류 순서는 그대로 두고, 멈춤을 승인 바로 뒤에 끼운다', () => {
  assert.deepEqual([...DEFAULT_ORDER], ['waiting', 'stopped', 'done', 'working', 'idle'])
  assert.deepEqual(parseOrder(['idle', 'working', 'done', 'waiting']), ['idle', 'working', 'done', 'waiting', 'stopped'])
  assert.deepEqual(parseOrder(['working', 'waiting', 'idle', 'done']), ['working', 'waiting', 'stopped', 'idle', 'done'])
  // 다섯 분류로 저장한 순서는 그대로
  assert.deepEqual(parseOrder(['stopped', 'idle', 'working', 'done', 'waiting']), ['stopped', 'idle', 'working', 'done', 'waiting'])
  // 겹치거나 모르는 분류가 있거나, 예전 네 분류가 아닌 네 개면 기본 순서
  assert.deepEqual(parseOrder(['waiting', 'waiting', 'done', 'working', 'idle']), [...DEFAULT_ORDER])
  assert.deepEqual(parseOrder(['waiting', 'stopped', 'done', 'working', 'x']), [...DEFAULT_ORDER])
  assert.deepEqual(parseOrder(['stopped', 'done', 'working', 'idle']), [...DEFAULT_ORDER])
})
