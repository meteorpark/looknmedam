// 내 캐릭터 (순수 함수)
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 orca plugin test 는 Node 에서 돈다
import { readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { DAM } from './characters'
import { chipHtml, esc } from './chips'
import { DAM_FOLDER, folderPicture, latestRead } from './groups'
import { containSize, FOLDER_SLOT, folderArtOf, keepsWhole, PICTURE_SLOTS, readSlots, SLOTS, artOf, coverCrop, DEFAULT_VIEW, orderSectionHtml, parseView, pickColor, settingsHtml, viewCss, VIEW_BASE, VIEW_COLORS, VIEW_KEY, viewSectionHtml, isCharacterKey, isImageDataUrl, keepsGif, keyOf, MAX_IMAGE_CHARS, MAX_SAVE_CHARS, parseCustom, parseSize, SIZE_KEY, SIZE_PX, SIZES, sizeSectionHtml, sizeVars, compactList, charSectionHtml, PICTURE_PX, parsePrefs, PREF_KEYS, prefsSectionHtml, slotJobs, stepKeep, TOGGLE_KEYS } from './custom'
import { panelFile, panelSource } from './panel-source'
import { STYLE as PANEL_STYLE } from './panel/style'
import { t } from './i18n'
import { DEFAULT_ORDER, isDefaultOrder, moveKind, parseOrder, sortRows, type Row } from './sessions'
import { tabsHtml } from './chips'

const PNG = 'data:image/png;base64,iVBORw0KGgo='
const JPG = 'data:image/jpeg;base64,/9j/4AAQ'
const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='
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

test('설정 화면: 여섯 칸(모든 상태 + 다섯 상태), 넣은 칸만 빼기 버튼, 그림이 있으면 담이로 되돌리기', () => {
  const empty = settingsHtml(null, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, null, 'ko')
  assert.equal((empty.match(/data-pick=/g) ?? []).length, 7) // 여섯 칸 + 폴더 속 그림
  assert.equal((empty.match(/class="slot[ "]/g) ?? []).length, 7)
  assert.match(empty, /data-pick="stopped"/)
  assert.ok(!empty.includes('data-clear') && !empty.includes('resetDam'))
  assert.match(empty, /모든 상태/)
  const some = settingsHtml({ waiting: PNG }, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, null, 'en')
  assert.equal((some.match(/data-clear=/g) ?? []).length, 1)
  assert.match(some, /data-clear="waiting"/)
  assert.match(some, /id="resetDam"/)
  assert.match(some, /Back to Dam/)
})

test('캐릭터 크기: 저장 값 검사(모르는 값은 보통), 크기별 CSS 변수', () => {
  assert.equal(SIZE_KEY, 'size')
  for (const ok of ['small', 'normal', 'large', 'xlarge', 'xxlarge', 'xxxlarge'] as const) assert.equal(parseSize(ok), ok)
  for (const bad of [null, undefined, 'huge', 'XLARGE', 'xxxxlarge', 36, 64, {}, ['large']]) assert.equal(parseSize(bad), 'normal')
  assert.deepEqual(SIZE_PX, { small: 22, normal: 28, large: 36, xlarge: 48, xxlarge: 64, xxxlarge: 80 })
  // 보통은 지금까지의 크기 그대로 (그림 28px, 상태 표시 12px·글자 8px)
  assert.deepEqual(sizeVars('normal'), { '--art': '28px', '--badge': '12px', '--badge-font': '8px' })
  // 내 그림의 상태 표시도 같은 비율로 작아지고 커진다
  assert.deepEqual(sizeVars('small'), { '--art': '22px', '--badge': '9px', '--badge-font': '6px' })
  assert.deepEqual(sizeVars('large'), { '--art': '36px', '--badge': '15px', '--badge-font': '10px' })
  assert.deepEqual(sizeVars('xlarge'), { '--art': '48px', '--badge': '21px', '--badge-font': '14px' })
  // 더 큰 두 단계도 같은 비율 (#13)
  assert.deepEqual(sizeVars('xxlarge'), { '--art': '64px', '--badge': '27px', '--badge-font': '18px' })
  assert.deepEqual(sizeVars('xxxlarge'), { '--art': '80px', '--badge': '34px', '--badge-font': '23px' })
})

test('캐릭터 크기: 촘촘한 목록(compact)은 작게에서만 켜진다 (보통 이상은 지금 모양 그대로)', () => {
  assert.deepEqual(SIZES.filter(compactList), ['small'])
  const css = panelSource()
  assert.match(css, /classList\.toggle\('compact', compactList\(size\)\)/)
})

test('캐릭터 크기: 0.22 까지 저장한 값은 이름도 크기도 그대로이고, 작은 단계는 그 앞에, 더 큰 단계는 그 뒤에 붙는다 (#13)', () => {
  // 예전 버전이 저장소·localStorage 에 둔 값 → 같은 이름, 같은 px (업데이트해도 고른 크기가 바뀌지 않는다)
  const before = { normal: 28, large: 36, xlarge: 48 }
  for (const [name, px] of Object.entries(before)) {
    assert.equal(parseSize(name), name)
    assert.equal(SIZE_PX[parseSize(name)], px)
  }
  assert.deepEqual(SIZES.slice(1, 4), Object.keys(before))
  assert.equal(SIZES[0], 'small')
  // 버튼은 작은 것부터 큰 것 순서이고, 같은 크기가 없다
  const px = SIZES.map((s) => SIZE_PX[s])
  assert.deepEqual(px, [...new Set(px)].sort((a, b) => a - b))
  // '아주 크게'(48px)보다 큰 단계가 있다
  assert.deepEqual(px.filter((v) => v > before.xlarge), [64, 80])
})

test('설정 화면 크기 부분: 여섯 단계 중 지금 크기만 눌린 상태로, 내 캐릭터와 순서 사이에', () => {
  const ko = sizeSectionHtml('large', null, 'ko')
  assert.match(ko, /<h4 id="sizeT">캐릭터 크기<\/h4>/)
  assert.equal(ko.split('aria-labelledby="sizeT"').length - 1, 1) // 이름표는 section 에 한 번만
  assert.equal(ko.split('data-size=').length - 1, 6)
  assert.equal(ko.split('aria-pressed="true"').length - 1, 1)
  assert.match(ko, /data-size="small" aria-pressed="false"[^>]*>작게<.*data-size="normal" aria-pressed="false"[^>]*>보통</)
  assert.match(ko, /data-size="large" aria-pressed="true"[^>]*>크게</)
  assert.match(ko, /data-size="xlarge" aria-pressed="false"[^>]*>아주 크게</)
  assert.match(ko, /data-size="xxlarge" aria-pressed="false"[^>]*>훨씬 크게</)
  assert.match(ko, /data-size="xxxlarge" aria-pressed="false"[^>]*>가장 크게</)
  assert.match(sizeSectionHtml('normal', null, 'en'), /data-size="normal" aria-pressed="true"[^>]*>Normal<.*data-size="xlarge" aria-pressed="false"[^>]*>Extra large<.*data-size="xxlarge" aria-pressed="false"[^>]*>Huge<.*data-size="xxxlarge" aria-pressed="false"[^>]*>Largest</)
  // 중국어·일본어는 特大 다음이 超特大 라서 이름만으로도 순서가 보인다
  assert.match(sizeSectionHtml('xlarge', null, 'zh'), /角色大小.*>标准<.*>大<.*data-size="xlarge" aria-pressed="true"[^>]*>特大<.*>超特大<.*>最大</)
  assert.match(sizeSectionHtml('xxxlarge', null, 'ja'), /キャラクターの大きさ.*>標準<.*>大<.*>特大<.*>超特大<.*data-size="xxxlarge" aria-pressed="true"[^>]*>最大</)
  // 네 언어 모두 여섯 이름이 서로 다르다
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) assert.equal(new Set(SIZES.map((s) => t(lang).size[s])).size, 6, lang)
  const all = settingsHtml(null, DEFAULT_ORDER, 'xlarge', DEFAULT_VIEW, null, 'ko')
  assert.ok(all.indexOf('id="charT"') < all.indexOf('id="sizeT"') && all.indexOf('id="sizeT"') < all.indexOf('id="orderT"'))
  assert.match(all, /data-size="xlarge" aria-pressed="true"/)
})

test('크기 미리보기: 버튼 바로 아래에 목록의 칩과 같은 모양으로 지금 캐릭터와 고른 크기를 보여 준다 (#13)', () => {
  const html = sizeSectionHtml('xxlarge', null, 'ko')
  assert.ok(html.indexOf('data-size="xxxlarge"') < html.indexOf('class="size-demo"')) // 버튼 다음: 미리보기 높이가 바뀌어도 버튼은 밀리지 않는다
  const demo = html.slice(html.indexOf('<div class="size-demo"'))
  assert.equal(html.split('class="size-demo"').length - 1, 1)
  // 목록의 칩과 같은 클래스로 그린다: 크기는 패널 CSS 의 .art(--art) 하나가 정하므로 목록과 어긋날 수 없다
  assert.ok(demo.startsWith('<div class="size-demo" aria-hidden="true"><div class="chip st-working"><span class="art">'))
  const artPart = (chip: string) => chip.match(/<span class="art[^"]*">.*?<\/span><span class="body">/)?.[0]
  assert.ok(artPart(demo))
  assert.equal(artPart(demo), artPart(chipHtml(row('working'), 0, DAM, 'ko')))
  // 제목, 고른 크기의 이름과 px, 상태 글자
  assert.match(demo, /<span class="name">미리보기<\/span>/)
  assert.match(demo, /<span class="sub"><span class="ws">훨씬 크게<\/span><span class="rest">&nbsp;· 64px<\/span><\/span>/)
  assert.match(demo, /<span class="side"><span class="st">작업 중<\/span><\/span>/)
  // 고른 크기마다 그 이름과 px, 네 언어 모두
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) {
    assert.ok(t(lang).sizeDemo.length > 0, lang)
    for (const s of SIZES) {
      const each = sizeSectionHtml(s, null, lang)
      assert.ok(each.includes(`<span class="name">${t(lang).sizeDemo}</span>`), `${lang} ${s}`)
      assert.ok(each.includes(`<span class="ws">${t(lang).size[s]}</span><span class="rest">&nbsp;· ${SIZE_PX[s]}px</span>`), `${lang} ${s}`)
    }
  }
})

test('크기 미리보기: 내 그림을 넣었으면 그 그림과 상태 표시로 그리고, 누르는 곳이 아니다 (#13)', () => {
  // 작업 중 그림 → 공통 그림 → 담이 순서 (목록의 작업 중 칩과 같다)
  const mine = sizeSectionHtml('xxxlarge', { all: PNG, working: JPG }, 'en')
  assert.match(mine, /class="size-demo" aria-hidden="true"><div class="chip st-working"><span class="art badge"><img src="data:image\/jpeg/)
  assert.match(sizeSectionHtml('normal', { all: PNG }, 'en'), /class="chip st-working"><span class="art badge"><img src="data:image\/png/)
  assert.match(sizeSectionHtml('normal', { done: PNG }, 'en'), /class="chip st-working"><span class="art"><svg/)
  // 설정 화면 전체에서도 내 그림으로
  assert.match(settingsHtml({ all: PNG }, DEFAULT_ORDER, 'large', DEFAULT_VIEW, null, 'ko'), /class="size-demo"[^>]*><div class="chip st-working"><span class="art badge"><img src="data:image\/png/)
  // 칩처럼 보이지만 누르는 곳이 아니다: 여는 표시·포커스·버튼이 없고 화면 낭독기에도 읽히지 않는다 (크기는 눌린 버튼이 알린다)
  const demo = mine.slice(mine.indexOf('<div class="size-demo"'))
  for (const no of ['data-open', 'data-size', 'tabindex', 'role=', '<button', 'title=']) assert.ok(!demo.includes(no), no)
  assert.ok(demo.startsWith('<div class="size-demo" aria-hidden="true">'))
})

test('크기 미리보기·버튼 줄의 CSS: 목록과 같은 --art 로 커지고, 미리보기는 누름에 반응하지 않고, 버튼은 좁으면 다음 줄로 넘어간다 (#13)', () => {
  const css = panelSource()
  // 목록의 칩과 미리보기 칩의 캐릭터 크기는 같은 변수 하나
  assert.match(css, /\n\.art \{[^}]*width:var\(--art, 28px\); height:var\(--art, 28px\);/)
  // 작은 캐릭터도 두 줄 글자의 가운데에 온다 (보통 이상은 지금처럼 위에서 2px)
  assert.match(css, /\n\.art \{[^}]*margin-top:max\(2px, \(32px - var\(--art, 28px\)\) \/ 2\);/)
  assert.match(css, /\.size-demo \{[^}]*pointer-events:none;[^}]*\}/)
  // 상태 글자는 숨 쉬지 않는다: 뒤에 오는 .st-working .st (클래스 둘)보다 우선순위가 높아야 한다 (클래스 셋)
  assert.match(css, /\.size-demo \.chip \.st \{ animation:none; \}/)
  assert.match(css, /\n\.st-working \.st \{[^}]*animation:breathe/)
  // 여섯 버튼: 글자 길이만큼씩 나누고, 한 줄에 안 들어가면 다음 줄로 (패널이 옆으로 넘치지 않는다)
  assert.match(css, /\.sizes\.fit \{ flex-wrap:wrap; \}/)
  assert.match(css, /#set \.sizes\.fit button \{ flex:1 1 auto; \}/)
  assert.match(sizeSectionHtml('normal', null, 'en'), /<div class="sizes fit"><button type="button" data-size="small"/)
  // 고른 버튼만 굵은 글씨라, 모든 버튼이 보통·굵은 글씨 너비를 미리 차지한다 (고를 때마다 버튼이 밀리지 않게).
  // 그 너비는 버튼의 data-label 로 재므로 보이는 이름과 같아야 한다
  assert.match(css, /#set \.sizes\.fit button::before, #set \.sizes\.fit button::after \{ content:attr\(data-label\); display:block; height:0; overflow:hidden; visibility:hidden; \}/)
  assert.match(css, /#set \.sizes\.fit button::before \{ font-weight:400; \} #set \.sizes\.fit button::after \{ font-weight:600; \}/)
  assert.match(css, /#set \.sizes button\[aria-pressed="true"\] \{[^}]*font-weight:600;/)
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) {
    const html = sizeSectionHtml('large', null, lang)
    for (const s of SIZES) assert.ok(html.includes(`data-size="${s}" aria-pressed="${s === 'large'}" data-label="${t(lang).size[s]}">${t(lang).size[s]}</button>`), `${lang} ${s}`)
  }
})

// ── 보고 있는 워크스페이스 색 (#7) ─────────────────────────────────────────
test('보고 있는 워크스페이스 색: 저장 값 검사 (틀린 필드만 기본값, 색은 프리셋 이름 또는 #rrggbb 소문자)', () => {
  assert.equal(VIEW_KEY, 'view')
  assert.deepEqual([...VIEW_COLORS], ['cyan', 'blue', 'violet', 'pink', 'orange', 'yellow', 'green', 'gray'])
  assert.deepEqual(DEFAULT_VIEW, { color: 'cyan', strength: 'normal' })
  for (const bad of [null, undefined, 'red', 36, {}, ['blue']]) assert.deepEqual(parseView(bad), DEFAULT_VIEW)
  assert.deepEqual(parseView({ color: 'violet', strength: 'strong' }), { color: 'violet', strength: 'strong' })
  assert.deepEqual(parseView({ color: '#FF8800' }), { color: '#ff8800', strength: 'normal' })
  // CSS 에 그대로 들어가면 안 되는 값은 기본 색으로
  for (const color of ['#12345', 'x;}body{', '#GGGGGG', 'red', '#ff8800;', ' #ff8800', 7]) assert.equal(parseView({ color, strength: 'soft' }).color, 'cyan')
  assert.deepEqual(parseView({ color: 'blue', strength: 'huge' }), { color: 'blue', strength: 'normal' })
})

test('보고 있는 워크스페이스 색: 견본을 눌러 고르면 골랐다는 표시(picked)가 남는다. 전부터 저장된 값은 표시 없이 그대로 읽힌다', () => {
  assert.deepEqual(pickColor(DEFAULT_VIEW, 'cyan'), { color: 'cyan', strength: 'normal', picked: true })
  assert.deepEqual(pickColor({ color: 'blue', strength: 'strong' }, '#FF8800'), { color: '#ff8800', strength: 'strong', picked: true })
  assert.deepEqual(pickColor({ color: 'blue', strength: 'soft', picked: true }, 'x;}body{'), { color: 'cyan', strength: 'soft', picked: true })
  // 저장소에서 읽을 때: 표시는 true 일 때만 남는다. 0.27 까지의 값에는 없다
  assert.deepEqual(parseView({ color: 'cyan', strength: 'normal', picked: true }), { color: 'cyan', strength: 'normal', picked: true })
  assert.deepEqual(parseView({ color: 'cyan', strength: 'strong' }), { color: 'cyan', strength: 'strong' })
  for (const picked of [false, 'true', 1, null, {}]) assert.deepEqual(parseView({ color: 'blue', strength: 'normal', picked }), { color: 'blue', strength: 'normal' })
  // 진하기만 바꿀 때는 표시가 그대로다 (패널은 지금 값에 진하기만 덮어 parseView 에 넘긴다)
  assert.deepEqual(parseView({ ...pickColor(DEFAULT_VIEW, 'cyan'), strength: 'soft' }), { color: 'cyan', strength: 'soft', picked: true })
  assert.deepEqual(parseView({ ...DEFAULT_VIEW, strength: 'soft' }), { color: 'cyan', strength: 'soft' })
  // 패널: 견본을 누를 때와 직접 고르기 창에서 고를 때 모두 이 함수로 만든다
  assert.match(panelFile('settings.ts'), /saveView\(pickColor\(view, colored\.dataset\.viewColor\)\)/)
  assert.equal([...panelFile('look.ts').matchAll(/pickColor\(view, el\.value\)/g)].length, 2)
  // 설정 화면의 견본은 표시와 상관없이 같은 색이 눌려 보인다
  assert.equal(viewSectionHtml(pickColor(DEFAULT_VIEW, 'cyan'), 'ko'), viewSectionHtml(DEFAULT_VIEW, 'ko'))
})

test('보고 있는 워크스페이스 색: 밝은·어두운 테마 규칙 (청록·보통은 지금 밝은 값, 어두운 기본은 24%)', () => {
  const css = viewCss(DEFAULT_VIEW)
  assert.ok(css.includes('html:not(.dark){--view:#1098AD;--view-fg:#0C5F6E;--view-mix:20%}'), css)
  assert.ok(css.includes('html.dark{--view:#3BC9DB;--view-fg:#66D9E8;--view-mix:24%}'), css)
  const mix = (strength: 'soft' | 'normal' | 'strong') => [...viewCss({ color: 'cyan', strength }).matchAll(/--view-mix:(\d+)%/g)].map((x) => x[1])
  assert.deepEqual(mix('soft'), ['12', '14'])
  assert.deepEqual(mix('normal'), ['20', '24'])
  assert.deepEqual(mix('strong'), ['32', '36'])
  // 직접 고른 색: 배경에는 그 색 그대로, 글자는 밝은 테마에서 더 어둡게·어두운 테마에서 더 밝게 옮긴 색 코드 (대비는 아래 테스트)
  const own = viewCss({ color: '#ff0000', strength: 'normal' })
  const lf = /html:not\(\.dark\)\{--view:#ff0000;--view-fg:(#[0-9A-F]{6});--view-mix:20%\}/.exec(own)?.[1]
  const df = /html\.dark\{--view:#ff0000;--view-fg:(#[0-9A-F]{6});--view-mix:24%\}/.exec(own)?.[1]
  assert.ok(lf && df, own)
  assert.ok(parseInt(lf.slice(1, 3), 16) < 0xff && parseInt(df.slice(3, 5), 16) > 0, `${lf} ${df}`)
  // 여덟 색 모두 두 테마의 값이 색 코드
  for (const color of VIEW_COLORS) {
    const vals = [...viewCss({ color, strength: 'normal' }).matchAll(/--view(?:-fg)?:([^;]+);/g)].map((x) => x[1])
    assert.equal(vals.length, 4, color)
    for (const v of vals) assert.match(v, /^#[0-9A-Fa-f]{6}$/, `${color} ${v}`)
  }
})

// 패널 CSS(panel/style.ts STYLE)의 실제 값으로 WCAG 대비를 따로 계산한다. CSS color-mix(in srgb) 처럼 0~255 값을 그대로 섞는다
const PANEL = panelSource()
const themeVars = (head: string): Record<string, string> => {
  const block = PANEL.slice(PANEL.indexOf(head)).split('}')[0]
  return Object.fromEntries([...block.matchAll(/(--[a-z-]+):(#[0-9A-Fa-f]{6})/g)].map((x) => [x[1], x[2].toUpperCase()]))
}
const BASE = { light: themeVars(':root {'), dark: themeVars('html.dark {') }
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mixed = (a: string, b: string, pct: number) => rgbOf(a).map((v, i) => Math.round(v + (rgbOf(b)[i] - v) * pct / 100))
const lum = (c: number[]) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
/** viewCss 결과에서 테마별 변수: 뿌리 규칙(--view…)과 보고 있는 칩 규칙(상태 글자) */
const ruleVars = (css: string, selector: string): Record<string, string> => {
  const at = css.indexOf(selector + '{')
  if (at < 0) return {}
  const body = css.slice(at + selector.length + 1).split('}')[0]
  return Object.fromEntries(body.split(';').map((d) => d.split(':')).filter((d) => d.length === 2).map(([k, v]) => [k.trim(), v.trim()]))
}
const CHIP_TEXT = ['--chip-fg', '--muted', '--wait-fg', '--done-fg', '--work-fg', '--stop-fg', '--pj-fg', '--pv-fg']

test('대비 계산에 쓰는 칩 배경·글자색은 패널 STYLE 과 같다', () => {
  for (const theme of ['light', 'dark'] as const)
    for (const [k, v] of Object.entries(VIEW_BASE[theme])) assert.equal(BASE[theme][k], v, `${theme} ${k}`)
})

test('보고 있는 칩 글자 대비: 여덟 색·진하기 세 단계·두 테마에서 이름(눈)은 물든 칩과 다른 탭 뒤 칩 모두 4.5:1 이상, 상태 글자는 다른 칩보다 낮아지지 않는다 (4.5 넘는 것은 4.5 까지)', () => {
  assert.ok(BASE.light['--chip'] && BASE.dark['--chip'] && BASE.dark['--chip-hover'], 'panel.ts 에서 테마 값을 못 읽음')
  const views = [...VIEW_COLORS.map((color) => ({ color })), { color: '#e64980' }, { color: '#ff8800' }, { color: '#0000ff' }, { color: '#00aa00' }, { color: '#ffd43b' }, { color: '#808080' }]
  for (const { color } of views)
    for (const strength of ['soft', 'normal', 'strong'] as const)
      for (const [theme, root, chip] of [['light', 'html:not(.dark)', 'html:not(.dark) .chip.here:not(.behind)'], ['dark', 'html.dark', 'html.dark .chip.here:not(.behind)']] as const) {
        const css = viewCss({ color, strength })
        const v = ruleVars(css, root)
        const base = BASE[theme]
        const pct = Number(v['--view-mix'].replace('%', ''))
        const plain = [rgbOf(base['--chip']), rgbOf(base['--chip-hover'])]
        const tint = [mixed(base['--chip'], v['--view'], pct), mixed(base['--chip-hover'], v['--view'], pct)]
        const at = `${color} ${strength} ${theme}`
        assert.match(v['--view-fg'], /^#[0-9A-Fa-f]{6}$/, at)
        for (const bg of [...tint, ...plain]) assert.ok(ratio(rgbOf(v['--view-fg']), bg) >= 4.5, `${at} 이름 ${v['--view-fg']} ${ratio(rgbOf(v['--view-fg']), bg).toFixed(2)}`)
        const own = ruleVars(css, chip)
        for (const k of CHIP_TEXT) {
          const now = own[k] ?? base[k]
          assert.ok(now, `${at} ${k} 없음`)
          for (let i = 0; i < 2; i++) {
            const need = Math.min(4.5, ratio(rgbOf(base[k]), plain[i])) - 0.01
            assert.ok(ratio(rgbOf(now), tint[i]) >= need, `${at} ${k} ${now} ${ratio(rgbOf(now), tint[i]).toFixed(2)} < ${need.toFixed(2)}`)
          }
        }
      }
})

test('설정 화면 색 부분: 고른 색·진하기만 눌림, 직접 고른 색은 색 고르기 칸에, 크기와 순서 사이에', () => {
  const ko = viewSectionHtml({ color: 'violet', strength: 'strong' }, 'ko')
  assert.match(ko, /<h4 id="viewT">보고 있는 워크스페이스 색<\/h4>/)
  assert.equal(ko.split('aria-labelledby="viewT"').length - 1, 1)
  assert.equal(ko.split('aria-pressed="true"').length - 1, 2) // 색 하나 + 진하기 하나
  assert.match(ko, /data-view-color="violet"[^>]*aria-pressed="true"/)
  assert.match(ko, /data-view-color="cyan"[^>]*aria-pressed="false"/)
  assert.match(ko, /data-view-strength="strong"[^>]*aria-pressed="true">진하게</)
  assert.match(ko, /data-view-strength="soft"[^>]*aria-pressed="false">옅게</)
  assert.ok(ko.includes('aria-label="보라"') && ko.includes('aria-label="청록"'))
  assert.match(ko, /<input type="color" id="viewPick"/)
  // 직접 고른 색이면 프리셋은 하나도 눌리지 않고, 색 고르기 칸이 그 색
  const own = viewSectionHtml({ color: '#ff8800', strength: 'normal' }, 'en')
  assert.ok(!/data-view-color="[a-z]+"[^>]*aria-pressed="true"/.test(own))
  assert.match(own, /<input type="color" id="viewPick" value="#ff8800"/)
  assert.match(own, /class="vsw-own on"/)
  // 네 언어 모두 제목과 색 이름
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) {
    const html = viewSectionHtml(DEFAULT_VIEW, lang)
    assert.ok(html.includes(t(lang).viewTitle) && t(lang).viewTitle.length > 0, lang)
    for (const c of VIEW_COLORS) assert.ok(t(lang).viewColor[c].length > 0 && html.includes(`aria-label="${t(lang).viewColor[c]}"`), `${lang} ${c}`)
  }
  const all = settingsHtml(null, DEFAULT_ORDER, 'normal', { color: 'blue', strength: 'soft' }, null, 'ko')
  assert.ok(all.indexOf('id="sizeT"') < all.indexOf('id="viewT"') && all.indexOf('id="viewT"') < all.indexOf('id="orderT"'))
  assert.match(all, /data-view-color="blue"[^>]*aria-pressed="true"/)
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

test('설정 화면 순서 부분: 맨 위 ↑·맨 아래 ↓ 는 못 누르고, 기본이 아니면 되돌리기', () => {
  const html = orderSectionHtml(DEFAULT_ORDER, 'ko')
  assert.match(html, /data-up="waiting" aria-label="승인 위로" disabled/)
  assert.match(html, /data-down="idle" aria-label="확인함 아래로" disabled/)
  assert.ok(!html.includes('resetOrder'))
  assert.match(html, /<li class="t-stopped"><i><\/i><span>멈춤<\/span>/)
  assert.match(orderSectionHtml(['done', 'waiting', 'stopped', 'working', 'idle'], 'en'), /id="resetOrder">Default order/)
  const all = settingsHtml(null, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, null, 'ja')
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

const PREFS = { keepDays: 7, notifyWaiting: true, notifyDone: false, seenByViewing: true, frequentCount: 5 }
/** 그 속성을 가진 여는 태그 하나 */
const tag = (html: string, attr: string) => html.match(new RegExp(`<[^>]*${attr}[^>]*>`))?.[0] ?? ''

test('설정 값 읽기: 워커와 같은 규칙 (보관은 0 이상 정수, 승인 알림과 Orca 에서 본 완료 확인은 끈 때만 꺼짐, 완료 알림은 켠 때만 켜짐)', () => {
  assert.deepEqual(parsePrefs(null), PREFS)
  assert.deepEqual(parsePrefs({}), PREFS)
  assert.deepEqual(parsePrefs({ keepDays: 3.9, notifyWaiting: false, notifyDone: true }), { keepDays: 3, notifyWaiting: false, notifyDone: true, seenByViewing: true, frequentCount: 5 })
  assert.equal(parsePrefs({ keepDays: -5 }).keepDays, 0)
  assert.equal(parsePrefs({ keepDays: '9' }).keepDays, 7)
  assert.equal(parsePrefs({ keepDays: Number.NaN }).keepDays, 7)
  assert.equal(parsePrefs({ notifyWaiting: 'no' }).notifyWaiting, true)
  assert.equal(parsePrefs({ notifyDone: 1 }).notifyDone, false)
  // 0.24.0 까지 저장한 값에는 없다 → 켜진 것으로 읽는다
  assert.equal(parsePrefs({ keepDays: 2, notifyWaiting: true, notifyDone: false }).seenByViewing, true)
  assert.equal(parsePrefs({ seenByViewing: false }).seenByViewing, false)
  assert.equal(parsePrefs({ seenByViewing: 'no' }).seenByViewing, true)
})

test('보관 기간 한 칸 옮기기: 0 아래로 내려가지 않는다', () => {
  assert.equal(stepKeep(7, 1), 8)
  assert.equal(stepKeep(7, -1), 6)
  assert.equal(stepKeep(0, -1), 0)
})

test('보관·알림 부분: 지금 값, 0일이면 줄이기를 못 누르고, 알림은 switch 로 켜짐·꺼짐을 알린다', () => {
  const html = prefsSectionHtml(PREFS, 'ko')
  assert.ok(html.includes('<output id="keepVal">7</output>'))
  assert.ok(!tag(html, 'data-keep="-1"').includes('disabled'))
  assert.ok(tag(html, 'data-keep="-1"').includes(`aria-label="${t('ko').keepLess}"`))
  assert.ok(tag(html, 'data-keep="1"').includes(`aria-label="${t('ko').keepMore}"`))
  assert.ok(tag(html, 'data-toggle="notifyWaiting"').includes('role="switch"'))
  assert.ok(tag(html, 'data-toggle="notifyWaiting"').includes('aria-checked="true"'))
  assert.ok(tag(html, 'data-toggle="notifyDone"').includes('aria-checked="false"'))
  assert.ok(tag(html, 'data-toggle="seenByViewing"').includes('role="switch"'))
  assert.ok(tag(html, 'data-toggle="seenByViewing"').includes('aria-checked="true"'))
  assert.ok(tag(prefsSectionHtml({ ...PREFS, seenByViewing: false }, 'ko'), 'data-toggle="seenByViewing"').includes('aria-checked="false"'))
  const zero = prefsSectionHtml({ ...PREFS, keepDays: 0 }, 'ko')
  assert.ok(tag(zero, 'data-keep="-1"').includes('disabled'))
  assert.ok(!tag(zero, 'data-keep="1"').includes('disabled'))
  // 네 언어 모두 제목·줄 이름이 들어간다
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) {
    const m = t(lang)
    const h = prefsSectionHtml(PREFS, lang)
    for (const s of [m.keepTitle, m.keepLabel, m.keepHint, m.keepUnit(7), m.notifyTitle, m.notifyWaitingLabel, m.notifyWaitingHint, m.notifyDoneLabel, m.notifyDoneHint, m.seenTitle, m.seenByViewingLabel, m.seenByViewingHint]) assert.ok(h.includes(s), `${lang}: ${s}`)
  }
  assert.equal(t('en').keepUnit(1), 'day')
  assert.equal(t('en').keepUnit(7), 'days')
  assert.ok(prefsSectionHtml({ ...PREFS, keepDays: 1 }, 'en').includes('<span id="keepUnit">day</span>'))
})

test('보관·알림 부분: 화면 낭독기가 −/+ 에서 지금 값을, 스위치에서 이름과 설명을 따로 읽는다', () => {
  const html = prefsSectionHtml(PREFS, 'ko')
  // −/+ 는 값과 단위를 설명으로 읽는다 (누를 때마다 다시 그려 포커스가 돌아오므로 바뀐 값이 들린다)
  for (const d of ['-1', '1']) assert.ok(tag(html, `data-keep="${d}"`).includes('aria-describedby="keepVal keepUnit"'), d)
  assert.ok(html.includes('<span id="keepUnit">일</span>'))
  // 숫자 묶음의 이름은 줄 제목
  assert.ok(tag(html, 'class="num"').includes('role="group"') && tag(html, 'class="num"').includes('aria-labelledby="keepL"'))
  assert.ok(html.includes(`<b id="keepL">${t('ko').keepLabel}</b>`))
  // 스위치 이름은 줄 제목만, 힌트는 설명
  for (const key of TOGGLE_KEYS) {
    const sw = tag(html, `data-toggle="${key}"`)
    assert.ok(sw.includes(`aria-labelledby="${key}L"`) && sw.includes(`aria-describedby="${key}H"`), key)
    assert.ok(html.includes(`<b id="${key}L">${t('ko')[`${key}Label`]}</b>`) && html.includes(`<small id="${key}H">${t('ko')[`${key}Hint`]}</small>`), key)
  }
  // 연결한 id 는 한 번씩만 나온다
  for (const id of ['keepVal', 'keepUnit', 'keepL', 'notifyWaitingL', 'notifyWaitingH', 'notifyDoneL', 'notifyDoneH', 'seenByViewingL', 'seenByViewingH']) assert.equal(html.split(`id="${id}"`).length - 1, 1, id)
})

test('Orca 설정 → Plugins 에는 설정 칸이 없다: contributes.settings 를 두지 않고, settings:own 은 예전 값을 옮기는 데만 남긴다', () => {
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))
  assert.equal(manifest.contributes.settings, undefined)
  assert.ok(manifest.capabilities.some((c: { kind: string }) => c.kind === 'settings:own'))
  // 기본값은 0.19.x 까지 선언해 두었던 값과 같다 (옮길 값이 없을 때)
  assert.deepEqual(parsePrefs({}), { keepDays: 7, notifyWaiting: true, notifyDone: false, seenByViewing: true, frequentCount: 5 })
})

test('설정 화면: ← 가 제목 앞에 오고, 내 캐릭터 → 크기 → 순서 → 확인함 → 보관 → 알림 순서. 설정을 못 읽으면 확인함·보관·알림을 그리지 않는다', () => {
  const html = settingsHtml(null, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, PREFS, 'ko')
  const at = (s: string) => html.indexOf(s)
  assert.ok(at('id="setClose"') >= 0 && at('id="setClose"') < at('id="setT"'))
  assert.ok(tag(html, 'id="setClose"').includes(`aria-label="${t('ko').back}"`))
  const order = ['id="charT"', 'id="sizeT"', 'id="orderT"', 'id="frequentT"', 'id="seenT"', 'id="keepT"', 'id="notifyT"'].map(at)
  assert.ok(order.every((v, i) => v >= 0 && (i === 0 || order[i - 1] < v)), String(order))
  const none = settingsHtml(null, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, null, 'ko')
  assert.ok(!none.includes('data-keep') && !none.includes('data-toggle') && !none.includes('id="keepT"') && !none.includes('id="seenT"') && !none.includes('data-count'))
  assert.ok(none.includes('id="orderT"'))
})

test('설정 화면의 스위치: 켜고 끄는 값은 셋이고, 패널은 그 셋을 모두 저장한다 (Orca 에서 본 완료 확인 포함)', () => {
  assert.deepEqual([...TOGGLE_KEYS], ['seenByViewing', 'notifyWaiting', 'notifyDone'])
  assert.ok(TOGGLE_KEYS.every((k) => (PREF_KEYS as readonly string[]).includes(k)))
  const src = panelSource()
  assert.match(src, /const key = TOGGLE_KEYS\.find\(\(k\) => k === toggle\.dataset\.toggle\)/)
  assert.match(src, /if \(!prefs \|\| !key\) return true\n\s+void savePref\(key, !prefs\[key\]\)/)
})

test('keepsGif: 한도 안의 GIF data URL 만 줄이지 않고 그대로 둔다 (#8)', () => {
  const gif = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='
  assert.equal(keepsGif('image/gif', gif), true)
  assert.equal(keepsGif('image/png', gif), false) // GIF 가 아닌 파일
  assert.equal(keepsGif('image/gif', 'data:image/png;base64,iVBORw0KGgo='), false) // 확장자만 GIF
  assert.equal(keepsGif('image/gif', 'data:image/gif;base64,' + 'A'.repeat(MAX_SAVE_CHARS)), false) // 한도를 넘음 → 움직이는 WebP 로 줄인다 (gif.ts)
  assert.equal(keepsGif('image/gif', null), false)
  // 그대로 둔 GIF 는 다시 읽을 때도 그림으로 받아들인다
  assert.ok(parseCustom({ all: gif }))
})

test('작업 중 글자는 숨 쉬듯 움직이고, 움직임 줄이기에서는 멈춘다 (#8)', () => {
  const css = panelSource()
  assert.match(css, /\.st-working \.st \{[^}]*animation:breathe/)
  assert.match(css, /@keyframes breathe/)
  assert.match(css, /prefers-reduced-motion: reduce\) \{ [^}]*\.st-working \.st \{ animation:none/)
})

/** 패널 STYLE 의 규칙들: [쉼표로 나눈 선택자들, 선언들]. 주석은 빼고 읽는다 (@media 안의 규칙도 낱개로 나온다) */
const styleRules = (): [string[], string][] => {
  const css: string = PANEL_STYLE.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((x): [string[], string] => [x[1].split(',').map((s) => s.trim()), x[2]])
}
/** 그 선택자 하나만 쓴 규칙의 선언들 (속성 → 값). 없으면 빈 객체 */
const styleRule = (selector: string): Record<string, string> => {
  const body = styleRules().find(([sel]) => sel.length === 1 && sel[0] === selector)?.[1] ?? ''
  return Object.fromEntries(body.split(';').map((d) => d.split(':').map((x) => x.trim())).filter((d) => d.length === 2))
}

test('멈춤 칩의 ✓ 는 완료 색(초록)으로 칠하지 않는다: 완료 칩만 초록이고, 멈춤 칩은 평소에도 마우스를 올려도 무채색 (#14)', () => {
  // ✓ 를 가리키는 규칙은 이 다섯뿐이다. 뒤에서 덮어쓰는 규칙이 생기면 아래 확인이 헛돌므로 목록을 고정한다
  const okSelectors = styleRules().flatMap(([sel]) => sel).filter((s) => /\.ok(?![\w-])/.test(s)).sort()
  assert.deepEqual(okSelectors, ['.ok', '.ok:focus-visible', '.ok:hover', '.st-stopped .ok', '.st-stopped .ok:hover'])
  // 완료 칩의 ✓ (기본 규칙)은 그대로 완료 색
  assert.equal(styleRule('.ok').color, 'var(--done-fg)')
  assert.equal(styleRule('.ok:hover').background, 'var(--done)')
  // 멈춤 칩의 ✓: 글자색도, 올렸을 때의 배경·글자색도 따로 정한다 (하나라도 빠지면 기본 규칙의 초록이 비친다). 상태 색은 쓰지 않는다
  const varNames = (v: string | undefined) => [...(v ?? '').matchAll(/--[a-z-]+/g)].map((x) => x[0])
  const hover = styleRule('.st-stopped .ok:hover')
  const [fg, hoverBg, hoverFg] = [varNames(styleRule('.st-stopped .ok').color), varNames(hover.background), varNames(hover.color)]
  for (const v of [...fg, ...hoverBg, ...hoverFg]) assert.ok(!/^--(done|stop|wait|work)/.test(v), `멈춤 칩 ✓ 에 상태 색: ${v}`)
  // 글자색은 보고 있는 칩(물든 배경)에서도 대비가 맞춰지는 칩 글자 변수 하나
  assert.equal(fg.length, 1, `멈춤 칩 ✓ 의 글자색: '${fg}'`)
  const ink = fg[0]
  assert.ok(CHIP_TEXT.includes(ink), ink)
  // 마우스를 올리면 두 색을 뒤집는다: 배경이 그 글자색, 글자가 칩의 실제 배경 (보고 있는 칩은 물든 배경 --chip-here, 아니면 --chip).
  // 글자를 --chip 으로만 두면, 보고 있는 칩에서는 글자색 변수가 물든 배경에 맞춰 옮겨져 있어 서로 대비가 안 날 수 있다
  assert.deepEqual(hoverBg, fg)
  assert.deepEqual(hoverFg, ['--chip-here', '--chip'])
  // 흐려서 꺼진 버튼처럼 보이지 않게 3:1 이상. 평소(글자가 그 색, 바탕이 칩)와 올렸을 때(바탕이 그 색, 글자가 칩 배경)는 같은 두 색을 뒤집은 것이라 한 번에 본다.
  // 평소의 옅은 동그라미(--ok-bg)는 계산에 넣지 않은 어림값이다
  for (const [theme, root, chip] of [['light', 'html:not(.dark)', 'html:not(.dark) .chip.here:not(.behind)'], ['dark', 'html.dark', 'html.dark .chip.here:not(.behind)']] as const) {
    const base = BASE[theme]
    for (const bg of ['--chip', '--chip-hover']) assert.ok(ratio(rgbOf(base[ink]), rgbOf(base[bg])) >= 3, `${theme} ${ink} / ${bg}`)
    // 보고 있는 칩: 물든 배경과, 그 배경에 맞춰 옮겨진 글자색으로 잰다. 아주 밝거나 어두운 색을 직접 골라 글자색이 반대쪽 끝으로 넘어가도 지켜져야 한다
    for (const color of [...VIEW_COLORS, '#ffffff', '#000000', '#ffffcc']) {
      const css = viewCss({ color, strength: 'strong' })
      const v = ruleVars(css, root)
      const pct = Number(v['--view-mix'].replace('%', ''))
      const own = ruleVars(css, chip)[ink] ?? base[ink]
      for (const bg of ['--chip', '--chip-hover']) {
        const r = ratio(rgbOf(own), mixed(base[bg], v['--view'], pct))
        assert.ok(r >= 3, `${theme} 보고 있는 칩 ${color}: ${own} / ${bg} ${r.toFixed(2)}`)
      }
    }
  }
  // 그 규칙이 걸리는 칩은 멈춤뿐이다: 멈춤 칩은 st-stopped 안에 ✓ 버튼(class="ok")이 있고, 완료 칩은 st-stopped 가 아니다
  const finished = (stopped: boolean): Row => ({ key: 't1', terminalId: 't1', workspaceId: 'w1', workspaceName: 'ws', title: 'x', agent: 'claude', state: 'done', since: 0, dismissed: false, ...(stopped ? { stopped: true } : {}) })
  const ok = '<button class="ok" data-dismiss="t1"'
  const [stopped, viewed, done] = [chipHtml(finished(true), 0, DAM, 'ko'), chipHtml({ ...finished(true), here: true }, 0, DAM, 'ko'), chipHtml(finished(false), 0, DAM, 'ko')]
  assert.ok(stopped.includes('class="chip st-stopped"') && stopped.includes(ok), stopped)
  assert.ok(viewed.includes('class="chip st-stopped here"') && viewed.includes(ok), viewed)
  assert.ok(done.includes('class="chip st-done"') && done.includes(ok), done)
})

test('좁은 패널에서 캐릭터가 커도 제목 자리를 남긴다: 자리가 없으면 상태 글자가 아래 줄로 내려간다', () => {
  assert.ok(styleRules().some(([sel, body]) => sel.includes('.chip') && body.includes('flex-wrap:wrap')))
  assert.equal(styleRule('.body').flex, '1 1 48px')
  assert.equal(styleRule('.side')['margin-left'], 'auto')
})

test('칸마다 나중에 고른 그림만 남기고, 거절된 파일은 하던 일을 멈추게 하지 않는다 (#11)', () => {
  const jobs = slotJobs()
  const first = jobs.next()
  assert.ok(jobs.take('all', first))
  jobs.next() // 거절된 파일: 번호만 받고 칸을 맡지 않는다
  assert.ok(jobs.isLast('all', first))
  assert.ok(jobs.take('done', jobs.next())) // 다른 칸의 일
  assert.ok(jobs.isLast('all', first))
  const slow = jobs.next()
  const quick = jobs.next()
  assert.ok(jobs.take('all', quick)) // 나중에 골랐지만 먼저 읽혔다
  assert.equal(jobs.isLast('all', first), false)
  assert.equal(jobs.take('all', slow), false)
  assert.ok(jobs.isOlder('all', slow))
  assert.ok(jobs.isLast('all', quick))
})

// ── 폴더 속 그림 (0.24): 워크스페이스 폴더에 넣는 그림 ──────────────────────────────────────────
const STATES = ['waiting', 'stopped', 'done', 'working', 'idle'] as const
const inFolder = (src: string) => folderPicture(`<img src="${src}" alt="" draggable="false">`)

test('폴더 속 그림 없음: 내 캐릭터를 상태별로 그대로 쓰고, 그것도 없으면 담이 얼굴', () => {
  assert.deepEqual(folderArtOf(null), { ...DAM_FOLDER, name: 'folder' })
  const all = folderArtOf({ all: PNG })
  for (const s of STATES) assert.equal(all[s], inFolder(PNG), s)
  // 상태 그림 → 공통 그림 → 담이 순서도 칩과 같다
  const mixed = folderArtOf({ all: PNG, done: JPG })
  assert.equal(mixed.done, inFolder(JPG))
  assert.equal(mixed.working, inFolder(PNG))
  const one = folderArtOf({ done: JPG })
  assert.equal(one.done, inFolder(JPG))
  assert.equal(one.idle, DAM_FOLDER.idle)
})

test('폴더 속 그림 있음: 모든 폴더가 상태와 상관없이 그 그림을 쓰고, 칩의 캐릭터는 바뀌지 않는다', () => {
  const art = folderArtOf({ all: PNG, done: JPG, folder: GIF })
  for (const s of STATES) assert.equal(art[s], inFolder(GIF), s)
  // 폴더 그림만 넣었어도 폴더는 그 그림이고, 칩은 담이 그대로 (badge 없는 SVG)
  const only = parseCustom({ folder: PNG })
  assert.deepEqual(only, { folder: PNG })
  for (const s of STATES) {
    assert.equal(folderArtOf(only)[s], inFolder(PNG), s)
    assert.equal(artOf(only)[s], DAM[s], s)
  }
  assert.ok(chipHtml(row('working'), 0, artOf(only), 'ko').includes('<span class="art"><svg'))
})

test('폴더 속 그림을 빼면 기본(내 캐릭터, 없으면 담이)으로 돌아간다', () => {
  const stored: Record<string, unknown> = { all: PNG, folder: JPG }
  assert.equal(folderArtOf(parseCustom(stored)).done, inFolder(JPG))
  stored.folder = null // 패널이 저장소에서 지운 칸은 null 로 읽힌다
  assert.equal(folderArtOf(parseCustom(stored)).done, inFolder(PNG))
  stored.all = null
  assert.equal(parseCustom(stored), null)
  assert.deepEqual(folderArtOf(parseCustom(stored)), { ...DAM_FOLDER, name: 'folder' })
})

test('담이로 되돌리기는 폴더 속 그림도 지운다: 지우는 칸에 들어 있고, 폴더 그림만 있어도 버튼이 보인다', () => {
  assert.equal(FOLDER_SLOT, 'folder')
  assert.deepEqual([...PICTURE_SLOTS], [...SLOTS, 'folder'])
  assert.ok(PICTURE_SLOTS.map(keyOf).includes('character.folder'))
  const html = settingsHtml({ folder: PNG }, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, null, 'ko')
  assert.match(html, /id="resetDam"/)
  assert.equal((html.match(/data-clear=/g) ?? []).length, 1)
  assert.match(html, /data-clear="folder" aria-label="폴더 속 그림: 빼기"/)
  // 패널의 되돌리기가 그 칸들을 다 지운다
  assert.match(PANEL, /async function resetDam\(\)[\s\S]*?for \(const s of PICTURE_SLOTS\)[\s\S]*?PICTURE_SLOTS\.map\(\(s\) => orca\.storage\.delete\(keyOf\(s\)\)/)
})

test('폴더 속 그림의 잘못된 저장값은 버린다: 그림 data URL 이 아니면 기본 그림으로', () => {
  for (const bad of ['nope', 42, {}, 'javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,AAA" onerror="x', 'data:image/png;base64,' + 'A'.repeat(MAX_IMAGE_CHARS)]) {
    assert.equal(parseCustom({ folder: bad }), null, String(bad).slice(0, 40))
    assert.deepEqual(parseCustom({ all: PNG, folder: bad }), { all: PNG })
  }
  // 검사를 거치지 않은 값이 들어와도 HTML 에 그대로 넣지 않는다
  const sneaky = folderArtOf({ folder: 'x" onerror="alert(1)' })
  assert.deepEqual(sneaky, { ...DAM_FOLDER, name: 'folder' })
  const html = settingsHtml({ all: PNG, folder: '"><script>x</script>' }, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, null, 'ko')
  assert.ok(!html.includes('<script>') && !html.includes('data-clear="folder"'))
})

test('기존 그림 저장값은 그대로다: 칸 이름·저장 키·읽는 규칙이 0.23 과 같고, 새 칸은 키 하나만 더한다', () => {
  assert.deepEqual([...SLOTS], ['all', 'waiting', 'stopped', 'done', 'working', 'idle'])
  assert.deepEqual(SLOTS.map(keyOf), ['character.all', 'character.waiting', 'character.stopped', 'character.done', 'character.working', 'character.idle'])
  assert.equal(keyOf(FOLDER_SLOT), 'character.folder')
  // 0.23 은 모르는 키라 건드리지 않고, 이 버전은 그 키가 바뀌면 다시 읽는다
  assert.ok(isCharacterKey('character.folder'))
  assert.ok(!isCharacterKey('character.folders') && !isCharacterKey('folder'))
  // 0.23 에서 저장한 값을 읽은 결과와 그 그림들
  const old = { all: PNG, waiting: null, stopped: null, done: JPG, working: null, idle: null }
  assert.deepEqual(parseCustom(old), { all: PNG, done: JPG })
  assert.deepEqual(parseCustom({ ...old, folder: null }), { all: PNG, done: JPG })
  const art = artOf(parseCustom(old))
  assert.ok(art.done.includes(JPG) && art.idle.includes(PNG) && art.name === 'custom')
  // 폴더 그림이 더해져도 칩의 그림은 그대로
  assert.deepEqual(artOf(parseCustom({ ...old, folder: GIF })), art)
})

test('폴더 속 그림은 자르지 않는다: 그 칸만 통째로 줄이고, 여섯 칸은 지금처럼 가운데 정사각형으로 자른다', () => {
  assert.equal(keepsWhole('folder'), true)
  for (const s of SLOTS) assert.equal(keepsWhole(s), false, s)
  // 긴 쪽이 한 변(px)이 되게 비율을 지켜 줄인다
  assert.deepEqual(containSize(200, 100, 128), { w: 128, h: 64 })
  assert.deepEqual(containSize(100, 300, 128), { w: 43, h: 128 })
  assert.deepEqual(containSize(64, 64, 128), { w: 128, h: 128 })
  assert.deepEqual(containSize(1000, 2, 128), { w: 128, h: 1 }) // 아주 길쭉해도 0 이 되지 않는다
  assert.deepEqual(containSize(0, 0, 128), { w: 128, h: 128 }) // 크기를 모르는 그림
  // 패널이 그 칸에만 통째로 넣는 쪽을 쓴다
  assert.match(PANEL, /keepsWhole\(slot\)/)
})

test('설정 화면의 폴더 속 그림 칸: 내 캐릭터 여섯 칸 다음에, 폴더에 담긴 미리보기와 고르기·빼기', () => {
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) {
    const m = t(lang)
    assert.ok(m.folderPic.trim() && m.folderPicHint.trim(), lang)
    const html = charSectionHtml(null, lang)
    const at = (v: string) => html.indexOf(v)
    assert.ok(at('data-slot="idle"') < at('data-slot="folder"') && at('data-slot="folder"') < at('id="charBusy"'), lang)
    const slot = html.slice(at('<div class="slot wide" data-slot="folder">'), at('id="charBusy"'))
    // 비어 있을 때의 미리보기: 지금 폴더에 보이는 그림 (담이 얼굴)을 폴더에 담아서
    assert.ok(slot.includes(`<span class="fo" aria-hidden="true">`) && slot.includes(DAM_FOLDER.working), lang)
    assert.ok(slot.includes(`<b class="lbl">${esc(m.folderPic)}</b>`) && slot.includes(`<small>${esc(m.folderPicHint)}</small>`), lang)
    assert.ok(slot.includes(`data-pick="folder" aria-label="${esc(`${m.folderPic}: ${m.choose}`)}"`), lang)
    assert.ok(!slot.includes('data-clear'), lang)
    assert.equal(html.split('<p>').length - 1, 2, lang) // 안내 문단은 그대로 두 줄
  }
  // 내 캐릭터만 넣었으면 미리보기는 그 그림 (폴더에 실제로 보이는 것), 폴더 그림을 넣으면 그 그림과 빼기 버튼
  const mine = charSectionHtml({ all: PNG }, 'ko')
  assert.ok(mine.slice(mine.indexOf('data-slot="folder"')).includes(inFolder(PNG)))
  assert.ok(!mine.includes('class="slot wide own"'))
  const own = charSectionHtml({ all: PNG, folder: JPG }, 'ko')
  const slot = own.slice(own.indexOf('<div class="slot wide own" data-slot="folder">'))
  assert.ok(slot.includes(inFolder(JPG)) && !slot.includes(inFolder(PNG)))
  assert.match(slot, /data-clear="folder"/)
})

test('폴더 속 그림 칸도 같은 일 순서를 쓴다: 나중에 고른 그림만 남는다', () => {
  const jobs = slotJobs()
  const slow = jobs.next()
  const quick = jobs.next()
  assert.ok(jobs.take('folder', quick))
  assert.equal(jobs.take('folder', slow), false)
  assert.ok(jobs.isLast('folder', quick) && !jobs.isLast('all', quick))
})

test('그림 읽기: 일곱 칸을 한꺼번에 읽고, 읽지 못한 칸은 없는 것으로 친다', async () => {
  const asked: string[] = []
  const got = await readSlots(async (key) => {
    asked.push(key)
    if (key === 'character.done') throw new Error('x')
    return key === 'character.folder' ? PNG : key === 'character.all' ? GIF : null
  })
  assert.deepEqual(asked.sort(), PICTURE_SLOTS.map(keyOf).sort())
  assert.deepEqual(got, { all: GIF, waiting: null, stopped: null, done: null, working: null, idle: null, folder: PNG })
  assert.deepEqual(parseCustom(got), { all: GIF, folder: PNG })
})

test('그림 읽기가 겹치면 마지막에 시작한 것만 쓴다: 늦게 온 옛 응답이 방금 뺀 폴더 그림을 되살리지 않는다', async () => {
  const store: Record<string, unknown> = { 'character.all': GIF, 'character.folder': PNG }
  // 첫 읽기의 폴더 칸 응답만 늦게 온다 (값은 읽은 때의 것)
  let late: (() => void) | undefined
  const get = (key: string): Promise<unknown> => {
    const value = store[key] ?? null
    if (key !== 'character.folder' || late) return Promise.resolve(value)
    return new Promise((ok) => { late = () => ok(value) })
  }
  const shown: (string | undefined)[] = []
  const reads = latestRead(() => readSlots(get), (v) => shown.push(parseCustom(v)?.folder))
  const first = reads.run() // 다른 칸이 바뀌어 시작한 읽기
  delete store['character.folder'] // 그 사이 폴더 속 그림을 뺐다
  await reads.run() // 빼기 알림으로 시작한 읽기가 먼저 끝난다
  assert.deepEqual(shown, [undefined])
  late?.() // 옛 응답이 이제야 온다
  await first
  await new Promise((ok) => setTimeout(ok, 0))
  assert.deepEqual(shown, [undefined]) // 되살아나지 않는다
  // 패널은 일곱 칸 읽기 전체를 이 안전장치로 감싼다 (읽는 대로 바로 쓰지 않는다)
  assert.match(PANEL, /const customReads = latestRead\(\(\) => readSlots\(\(key\) => orca\.storage\.get\(key\)\), useCustom\)/)
  assert.match(PANEL, /const loadCustom = \(\): Promise<void> => customReads\.run\(\)/)
  assert.ok(!/useCustom\(got\)/.test(PANEL))
})
