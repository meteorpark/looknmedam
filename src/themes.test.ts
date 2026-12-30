// 테마 (순수 함수와 자료): 목록, CSS 만들기, 대비, 계절, 날리기, 아래 장식, 설정 칸, 기본 테마 그대로
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 orca plugin test 는 Node 에서 돈다
import { createHash } from 'node:crypto'
// @ts-expect-error 위와 같다
import { existsSync, readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import type { Backdrop } from './backdrop'
import { DAM } from './characters'
import { blend, contrast, hexOf, rgbOf, type Rgb } from './color'
import { artOf, CHIP_TEXT, DEFAULT_VIEW, folderArtOf, MODE_ROOT, parseView, pickColor, PLAIN_DAMS, settingsHtml, SIZES, VIEW_BASE, VIEW_COLORS, viewCss, type CustomArt, type Mode, type Prefs, type Size, type View, type ViewLook } from './custom'
import { LIST_LAYOUTS, type ListLayout } from './groups'
import { MESSAGES, t, type Lang } from './i18n'
import { panelFile } from './panel-source'
import { STYLE } from './panel/style'
import { DEFAULT_ORDER, type Kind, type Row } from './sessions'
import {
  ASSETS, bottomDip, BOW_EDGE, decorRoom, DEFAULT_PICK, fallOn, finishedNow, fitFor, flights, kindsOf, lookOf, NO_THEME, OWN_THEME, parsePick, pickTheme, seasonOf, seasonPlan, shownTheme,
  themeCss, themeIds, themeName, themeOf, THEMES, themeSectionHtml, themeVars, themeView, toggleFall, toggleSeason, wideMax, type Palette, type Pick, type Theme
} from './themes'

const LANGS: Lang[] = ['en', 'ko', 'zh', 'ja']
const MODES: Mode[] = ['light', 'dark']
const HEX = /^#[0-9A-F]{6}$/
/** 달 (Date 의 getMonth 값) */
const [JAN, FEB, MAR, APR, MAY, JUN, AUG, SEP, NOV, DEC] = [0, 1, 2, 3, 4, 5, 7, 8, 10, 11]
const pick = (over: Partial<Pick> = {}): Pick => ({ ...DEFAULT_PICK, ...over })
const OWN: Backdrop = { url: 'data:image/webp;base64,AAAA', w: 1600, h: 900, sw: 840, edge: '#CFE0E2', hue: 205, name: '산_풍경.png' }
const theme = (id: string): Theme => themeOf(id) as Theme
const assetUrl = (file: string): URL => new URL(`../assets/themes/${file}`, import.meta.url)
const fileExists = (file: string): boolean => existsSync(assetUrl(file))

// ── 목록 ──────────────────────────────────────────────

test('테마 목록: 버튼은 기본·벚꽃·첫눈·니트·난로·도트·SF 둘(성운 궤도·네온 시티)·내 그림 순서이고, 테마마다 빠진 칸이 없다', () => {
  assert.deepEqual(themeIds(), ['none', 'sakura', 'snow', 'knit', 'hearth', 'dot', 'nebula', 'neon', 'own'])
  assert.equal(new Set(THEMES.map((th) => th.id)).size, THEMES.length)
  for (const th of THEMES) {
    for (const lang of LANGS) {
      assert.ok(th.name[lang].trim(), `${th.id} 이름 ${lang}`)
      assert.ok(th.piece.name[lang].trim(), `${th.id} 조각 이름 ${lang}`)
    }
    for (const mode of MODES) {
      const colors = Object.entries(th.colors[mode])
      assert.equal(colors.length, 15, `${th.id} ${mode}`)
      for (const [name, hex] of colors) assert.match(hex, HEX, `${th.id} ${mode} ${name}`)
    }
    for (const file of [th.top.file, th.top.dark, th.bottom.file, th.bottom.dark, th.piece.file]) if (file) assert.ok(fileExists(file), `${th.id}: ${file} 없음`)
    assert.ok(th.top.w > 0 && th.top.h > 0 && th.bottom.h > 0)
  }
  // 날리는 조각의 이름 (난로의 중국어는 '화성'으로도 읽히는 火星 이 아니라 불꽃 火花)
  assert.deepEqual(THEMES.map((th) => th.piece.name.zh), ['花瓣', '雪花', '雪花', '火花', '星星', '流星', '霓虹灯光'])
  assert.deepEqual(THEMES.map((th) => th.piece.name.ko), ['꽃잎', '눈송이', '눈송이', '불빛', '별', '별똥별', '네온 빛'])
  // 계절 테마는 벚꽃(봄)과 겨울 셋. 도트와 SF 둘은 계절이 없다
  assert.deepEqual(THEMES.filter((th) => th.season).map((th) => [th.id, th.season]), [['sakura', 'spring'], ['snow', 'winter'], ['knit', 'winter'], ['hearth', 'winter']])
})

test('테마 이름은 네 언어 모두 있고, 테마 칸의 글자도 네 언어에 빠짐없이 있다', () => {
  assert.equal(themeName('sakura', 'ko'), '벚꽃')
  assert.equal(themeName('snow', 'ko'), '첫눈')
  assert.equal(themeName(NO_THEME, 'ko'), '기본')
  assert.equal(themeName(OWN_THEME, 'ko'), '내 그림')
  assert.equal(themeName('sakura', 'en'), 'Cherry blossom')
  const keys = ['themeTitle', 'themeHint', 'themeNone', 'themeOwn', 'fallHint', 'seasonLabel', 'ownDrop', 'ownTypes', 'ownFitTitle', 'ownVeilTitle', 'ownLocal', 'ownError', 'ownMoving', 'ownSaving'] as const
  for (const lang of LANGS) {
    const m = MESSAGES[lang]
    for (const k of keys) assert.ok(m[k].trim(), `${lang} ${k}`)
    for (const group of [m.season, m.ownFit, m.ownGuide, m.ownVeil]) for (const [k, v] of Object.entries(group)) assert.ok(v.trim(), `${lang} ${k}`)
    assert.ok(m.fallLabel('X').includes('X') && m.seasonNow('S', 'T').includes('S') && m.seasonNow('S', 'T').includes('T'))
    assert.ok(m.ownInfo(1600, 900, '52KB').includes('1600') && m.ownTooBig('30MB', '20MB').includes('20MB'))
    const a = m.ownAdvice
    for (const text of [a.tileGood, a.tileBad, a.cropped, a.good, a.narrow(360, 840), a.shrunk(520, 840)]) assert.ok(text.trim(), lang)
    assert.ok(a.narrow(360, 840).includes('360') && a.narrow(360, 840).includes('840') && a.shrunk(520, 840).includes('520'))
    // 권장 크기 안내: 위에 맞추기 840px, 꽉 채우기 840×2000px, 무늬 256×256px
    assert.ok(m.ownGuide.top.includes('840') && m.ownGuide.fill.includes('840×2000') && m.ownGuide.tile.includes('256×256'), lang)
  }
  assert.equal(MESSAGES.ko.themeHint, '패널의 색과 모양을 바꿔요. 승인·멈춤·완료 색은 어느 테마에서나 같아요.')
  assert.equal(MESSAGES.ko.fallLabel(theme('sakura').piece.name.ko), '완료되면 꽃잎 날리기')
  assert.equal(MESSAGES.ko.seasonNow(MESSAGES.ko.season.winter, themeName('snow', 'ko')), '지금은 겨울이라 첫눈 테마를 보여 줘요.')
})

// ── 색에서 CSS 만들기 ──────────────────────────────────────────────

/** CSS 에서 그 선택자의 선언들 */
const declarations = (css: string, selector: string): Record<string, string> => {
  const at = css.indexOf(`${selector}{`)
  assert.ok(at >= 0, `${selector} 규칙이 없다`)
  return Object.fromEntries(css.slice(at + selector.length + 1).split('}')[0].split(';').map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1)]))
}
/** 테마가 바꾸지 않는 색: 상태 색과 그 색에서 나온 것들 */
const STATE_VARS = ['--wait', '--wait-fg', '--wait-glow', '--done', '--done-fg', '--work-fg', '--idle', '--stop', '--stop-fg', '--ok-bg', '--pv-bg', '--pv-fg', '--fd-ink']

/** 색 변수 스물둘이 어느 색에서 오는가 (themeVars 의 약속). 이름이면 그 색 그대로, 함수면 그 색에서 만든 값이다 */
const SOURCES: Record<string, keyof Palette | ((p: Palette, mode: Mode) => string)> = {
  '--orca-background': 'bg', '--orca-foreground': 'text', '--orca-muted-foreground': 'muted',
  '--chip': 'chip', '--chip-hover': (p) => hexOf(blend(rgbOf(p.chip), rgbOf(p.accent), 0.05)), '--chip-fg': 'text', '--muted': 'muted', '--chip-border': 'chipBorder',
  '--shadow': (p, mode) => (mode === 'dark' ? '0 2px 8px rgba(0,0,0,.2)' : `0 1px 3px rgba(${rgbOf(p.text).join(',')},0.07)`),
  '--bar': 'bar', '--bar-fg': 'barText', '--tab-on': 'tabOn', '--tab-on-fg': 'tabOnText', '--tab-on-shadow': () => 'none', '--tab-hover': (p) => `rgba(${rgbOf(p.accent).join(',')},0.08)`,
  '--pj-bg': 'button', '--pj-fg': 'buttonText', '--cl-open-bg': 'button', '--cl-open-fg': 'buttonText',
  '--fd': 'folder', '--fd-back': 'folderBack', '--fd-line': 'folderLine'
}

test('테마의 색 변수 스물둘은 저마다 정해진 색에서 온다. 상태 색은 어느 테마도 바꾸지 않는다', () => {
  assert.equal(Object.keys(SOURCES).length, 22)
  for (const th of THEMES)
    for (const mode of MODES) {
      const p = th.colors[mode]
      const vars = themeVars(p, mode)
      assert.deepEqual(Object.keys(vars).sort(), Object.keys(SOURCES).sort(), `${th.id} ${mode}`)
      for (const [name, from] of Object.entries(SOURCES)) assert.equal(vars[name], typeof from === 'function' ? from(p, mode) : p[from], `${th.id} ${mode} ${name}`)
      for (const name of STATE_VARS) assert.ok(!(name in vars), `${th.id} ${name}`)
      // 패널 CSS 에 있는 변수만 덮는다 (오타로 새 변수를 만들지 않았다)
      for (const name of Object.keys(vars)) assert.ok(name.startsWith('--orca-') || STYLE.includes(`${name}:`), `${th.id} ${name}`)
    }
  // 벚꽃의 밝은 모드는 값을 그대로 적어 둔다 (위의 표와 구현이 함께 틀려도 걸리게)
  assert.deepEqual(themeVars(theme('sakura').colors.light, 'light'), {
    '--orca-background': '#FFFBFC', '--orca-foreground': '#422F3C', '--orca-muted-foreground': '#79606F',
    '--chip': '#FBF2F5', '--chip-hover': '#F6EAEE', '--chip-fg': '#422F3C', '--muted': '#79606F', '--chip-border': '#EAD9E1',
    '--shadow': '0 1px 3px rgba(66,47,60,0.07)',
    '--bar': '#F5EAF0', '--bar-fg': '#634B5A', '--tab-on': '#FFFFFF', '--tab-on-fg': '#573C4D', '--tab-on-shadow': 'none', '--tab-hover': 'rgba(148,84,113,0.08)',
    '--pj-bg': '#F6E2EB', '--pj-fg': '#814664', '--cl-open-bg': '#F6E2EB', '--cl-open-fg': '#814664',
    '--fd': '#F3CBD6', '--fd-back': '#D9A2B6', '--fd-line': '#905D73'
  })
})

test('테마 CSS: 색은 <body> 아래에서만 덮고 (<html> 의 Orca 변수는 그대로), 밝게·어둡게 두 벌이다', () => {
  for (const th of THEMES) {
    const css = themeCss(th)
    for (const [mode, root] of [['light', 'html:not(.dark)'], ['dark', 'html.dark']] as const) {
      assert.deepEqual(declarations(css, `${root} body`), themeVars(th.colors[mode], mode), `${th.id} ${mode}`)
      assert.deepEqual(declarations(css, root), { background: th.colors[mode].bg })
    }
    assert.ok(css.includes('body{background:transparent}')) // 뒤쪽 층의 장식이 보이게
    assert.ok(!css.includes('!important'))
    for (const name of STATE_VARS) assert.ok(!css.includes(`${name}:`), `${th.id} ${name}`)
  }
})

test('테마 CSS: 위·아래 장식의 그림과 크기는 자료에서 나온다', () => {
  const knit = themeCss(theme('knit'))
  assert.deepEqual(declarations(knit, '.lt-top'), { 'background-image': `url("${ASSETS}knit-top.webp")`, width: '83px', height: '30px', top: '6px', right: '10px' })
  assert.deepEqual(declarations(knit, '.lt-bot'), { 'background-image': `url("${ASSETS}knit-bottom.webp")`, height: '48px', bottom: '8px', 'background-repeat': 'repeat-x', 'background-position': '50% 100%' })
  const sakura = themeCss(theme('sakura'))
  assert.deepEqual(declarations(sakura, '.lt-top'), { 'background-image': `url("${ASSETS}sakura-top.webp")`, width: '101px', height: '36px' })
  assert.deepEqual(declarations(sakura, '.lt-bot'), { 'background-image': `url("${ASSETS}sakura-bottom.webp")`, height: '64px' })
  assert.ok(!sakura.includes('html.dark .lt-'))
  // 첫눈은 어두운 모드의 그림이 따로 있다
  const snow = themeCss(theme('snow'))
  assert.deepEqual(declarations(snow, 'html.dark .lt-top'), { 'background-image': `url("${ASSETS}snow-top-dark.webp")` })
  assert.deepEqual(declarations(snow, 'html.dark .lt-bot'), { 'background-image': `url("${ASSETS}snow-bottom-dark.webp")` })
  assert.equal(declarations(themeCss(theme('hearth')), '.lt-bot').right, '8px')
})

test('도트 테마만: 도트 글꼴은 큰 글자에 12px 로, 작은 글씨는 보통 글꼴. 모서리는 각지고 색 점은 네모다', () => {
  const css = themeCss(theme('dot'))
  assert.equal([...css.matchAll(/@font-face/g)].length, 2)
  assert.ok(css.includes(`url("${ASSETS}fonts/Galmuri11.woff2")`) && css.includes(`url("${ASSETS}fonts/Galmuri11-Bold.woff2")`))
  assert.ok(fileExists('fonts/Galmuri11.woff2') && fileExists('fonts/Galmuri11-Bold.woff2') && fileExists('fonts/OFL.txt'))
  assert.ok(css.includes('font-display:swap')) // 읽는 동안에도, 못 읽어도 글자가 보인다
  // 굵은 글꼴 파일에는 가나·한자가 없다 → 한글·라틴에만 쓴다
  const bold = css.slice(css.lastIndexOf('@font-face')).split('}')[0]
  assert.ok(bold.includes('font-weight:700') && bold.includes('unicode-range:') && bold.includes('U+AC00-D7A3') && !bold.includes('U+3040'))
  const big = css.slice(css.indexOf('.tab,.name,'))
  const sel = big.slice(0, big.indexOf('{')).split(',')
  const rule = big.slice(big.indexOf('{') + 1).split('}')[0]
  assert.ok(rule.includes('font-family:"Galmuri11",var(--orca-font-sans,') && rule.includes('font-size:12px'))
  for (const s of ['.tab', '.name', '.st', '.sec', '.gn', '.cl-head', '#set h4']) assert.ok(sel.includes(s), s)
  // 둘째 줄, 설명, 미리보기, 알약 같은 작은 글씨는 도트 글꼴을 쓰지 않는다
  for (const s of ['.sub', '.pv', '.cl-sub', '#set p', '#set small', '.gc', 'body', '.mkp', '.mks', '.bt']) assert.ok(!sel.includes(s), s)
  assert.ok(css.includes('body{--r:0px;--r-in:0px}') && css.includes('@supports (corner-shape:notch){body{--r:4px;--r-in:2px}'))
  assert.ok(css.includes('.tab i,.gc i,.ord li i{border-radius:0;'))
  assert.ok(css.includes('image-rendering:pixelated'))
  // 다른 테마는 글꼴을 읽지 않고 모서리도 그대로다
  for (const th of THEMES.filter((x) => !x.pixel)) {
    const other = themeCss(th)
    assert.ok(!other.includes('@font-face') && !other.includes('Galmuri') && !other.includes('--r:') && !other.includes('pixelated'), th.id)
  }
})

// ── 대비 ──────────────────────────────────────────────

/** 테마가 바꾸지 않는 색 (패널 CSS 의 COLORS). 대비를 이 값으로 계산한다 */
const FIXED = {
  light: { waitFg: '#D9480F', doneFg: '#2B8A3E', workFg: '#4263EB', stopFg: '#C92A2A', wait: '#F76707', stop: '#F03E3E', done: '#40C057', idle: '#ADB5BD', pvFg: '#495057', pv: '#F76707', pvShare: 0.08, ok: [0, 0, 0] as Rgb, okShare: 0.05, page: '#FFFFFF' },
  dark: { waitFg: '#FFA94D', doneFg: '#8CE99A', workFg: '#91A7FF', stopFg: '#FFA8A8', wait: '#E8590C', stop: '#E03131', done: '#2F9E44', idle: '#868E96', pvFg: '#CED4DA', pv: '#FFA94D', pvShare: 0.1, ok: [255, 255, 255] as Rgb, okShare: 0.08, page: '#1F2128' }
}
const INK = '#1C1200'
const ratio = (a: string | Rgb, b: string | Rgb): number => contrast(typeof a === 'string' ? rgbOf(a) : a, typeof b === 'string' ? rgbOf(b) : b)
/** 그 테마·모드의 화면에 쓰이는 색 변수. 테마 CSS 에서 읽는다: 대비는 색 자료가 아니라 만들어져 화면에 들어가는 이 값으로 계산한다 */
const shown = (th: Theme, mode: Mode): Record<string, string> => declarations(themeCss(th), `${MODE_ROOT[mode]} body`)
/** 반투명한 색('rgba(r,g,b,a)')을 바탕색 위에 얹은 색 */
const over = (bg: string, rgba: string): Rgb => {
  const [r, g, b, a] = (/^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(rgba) ?? []).slice(1).map(Number)
  assert.ok(a > 0 && a < 1, rgba)
  return blend(rgbOf(bg), [r, g, b], a)
}
const each = (run: (th: Theme, mode: Mode, at: string, v: Record<string, string>) => void): void => {
  for (const th of THEMES) for (const mode of MODES) run(th, mode, `${th.id} ${mode}`, shown(th, mode))
}
const atLeast = (got: number, need: number, what: string): void => assert.ok(got >= need, `${what}: ${got.toFixed(2)} < ${need.toFixed(2)}`)

test('위에서 쓰는 고정 색은 패널 CSS 의 값과 같다', () => {
  for (const [mode, head] of [['light', ':root {'], ['dark', 'html.dark {']] as const) {
    const block = STYLE.slice(STYLE.indexOf(head)).split('}')[0]
    const f = FIXED[mode]
    for (const [name, hex] of [['--wait-fg', f.waitFg], ['--done-fg', f.doneFg], ['--work-fg', f.workFg], ['--stop-fg', f.stopFg], ['--wait', f.wait], ['--stop', f.stop], ['--done', f.done], ['--idle', f.idle], ['--pv-fg', f.pvFg], ['--fd-ink', INK]])
      assert.ok(block.includes(`${name}:${hex};`), `${mode} ${name}`)
  }
})

test('대비: 글자와 흐린 글자는 칩·가리킨 칩·바탕 위에서 4.5:1 이상', () => each((_th, _mode, at, v) => {
  // 설정 화면의 줄과 가리킨 탭·폴더 줄은 바탕에 강조색을 8% 얹는다 (--tab-hover)
  const hoverRow = over(v['--orca-background'], v['--tab-hover'])
  for (const [name, fg] of [['글자', v['--chip-fg']], ['흐린 글자', v['--muted']], ['바탕의 글자', v['--orca-foreground']], ['바탕의 흐린 글자', v['--orca-muted-foreground']]] as const)
    for (const [where, bg] of [['칩', v['--chip']], ['가리킨 칩', v['--chip-hover']], ['바탕', v['--orca-background']], ['가리킨 줄', hoverRow]] as const) atLeast(ratio(fg, bg), 4.5, `${at} ${name}/${where}`)
}))

test('대비: 탭 바와 켜진 탭, 맨 위 버튼·닫은 세션·책갈피의 글자, 버튼은 4.5:1 이상', () => each((_th, mode, at, v) => {
  const f = FIXED[mode]
  atLeast(ratio(v['--bar-fg'], v['--bar']), 4.5, `${at} 탭`)
  atLeast(ratio(v['--bar-fg'], over(v['--bar'], v['--tab-hover'])), 4.5, `${at} 가리킨 탭`)
  atLeast(ratio(v['--tab-on-fg'], v['--tab-on']), 4.5, `${at} 켜진 탭`)
  atLeast(ratio(v['--bar-fg'], v['--orca-background']), 4.5, `${at} 바탕 위의 버튼 글자`)
  atLeast(ratio(v['--bar-fg'], v['--chip']), 4.5, `${at} 책갈피 줄의 글자`)
  atLeast(ratio(v['--pj-fg'], v['--pj-bg']), 4.5, `${at} 버튼`)
  atLeast(ratio(v['--cl-open-fg'], v['--cl-open-bg']), 4.5, `${at} 닫은 세션의 다시 열기`)
  // 멈춤 칩의 ✓ 는 버튼 글자색(--pj-fg)을 옅은 받침(--ok-bg) 위에 쓴다
  atLeast(ratio(v['--pj-fg'], blend(rgbOf(v['--chip']), f.ok, f.okShare)), 4.5, `${at} 멈춤 칩의 ✓`)
}))

test('대비: 상태 글자색은 테마의 칩과 바탕 위에서 기본 테마의 칩에서만큼 읽힌다 (4.5 를 넘는 것은 4.5 까지)', () => each((_th, mode, at, v) => {
  const f = FIXED[mode]
  const plain = VIEW_BASE[mode]['--chip']
  for (const [name, fg] of [['승인', f.waitFg], ['완료', f.doneFg], ['작업 중', f.workFg], ['멈춤', f.stopFg]] as const) {
    const need = Math.min(4.5, ratio(fg, plain))
    atLeast(ratio(fg, v['--chip']), need, `${at} ${name}/칩`)
    atLeast(ratio(fg, v['--orca-background']), need, `${at} ${name}/바탕`) // 완료 모두 확인, 내 그림 안내
  }
  atLeast(ratio(f.doneFg, blend(rgbOf(v['--chip']), f.ok, f.okShare)), Math.min(4.5, ratio(f.doneFg, blend(rgbOf(plain), f.ok, f.okShare))), `${at} 완료 칩의 ✓`)
  atLeast(ratio(f.pvFg, blend(rgbOf(v['--chip']), rgbOf(f.pv), f.pvShare)), 4.5, `${at} 승인 미리보기`)
}))

test('대비: 상태 알약의 글자는 기본 테마의 알약에서만큼 읽힌다. 밝은 모드는 알약을 흰 바탕에 물들인 색으로 칠한다', () => each((th, mode, at, v) => {
  const f = FIXED[mode]
  const css = themeCss(th)
  const rule = 'html:not(.dark) .gc>span{background:color-mix(in srgb,var(--pc,var(--idle)) 16%,#fff)}'
  assert.ok(css.includes(rule))
  assert.ok(!css.includes('html.dark .gc>span'))
  // 알약의 바탕: 밝은 모드는 흰색, 어두운 모드는 테마의 바탕에 상태 색을 16% 섞는다
  const under = mode === 'light' ? '#FFFFFF' : v['--orca-background']
  for (const [name, fg, color] of [['승인', f.waitFg, f.wait], ['멈춤', f.stopFg, f.stop], ['완료', f.doneFg, f.done], ['작업 중', f.workFg, f.workFg]] as const)
    atLeast(ratio(fg, blend(rgbOf(under), rgbOf(color), 0.16)), Math.min(4.5, ratio(fg, blend(rgbOf(f.page), rgbOf(color), 0.16))), `${at} ${name} 알약`)
  atLeast(ratio(v['--muted'], blend(rgbOf(under), rgbOf(f.idle), 0.16)), 4.5, `${at} 확인함 알약`)
}))

test('대비: 봇 폴더 앞면의 bot 글자와 이름 앞 bot 표시는 테마의 폴더 색 위에서 4.5:1 이상', () => each((_th, _mode, at, v) => {
  atLeast(ratio(INK, v['--fd']), 4.5, `${at} bot`)
}))

test('책갈피 리본은 어느 테마의 칩 위에서도 구분된다: 리본 색이나 가장자리 선이 칩과 3:1 이상', () => each((th, mode, at, v) => {
  const css = themeCss(th)
  // 밝은 모드에서만 가장자리에 짙은 분홍 선을 긋는다 (벚꽃의 분홍 칩 위에서도 보이게)
  assert.ok(css.includes(`html:not(.dark) .rb svg [fill^="url"]{stroke:${BOW_EDGE};`))
  const fill = Math.min(ratio('#F0709B', v['--chip']), ratio('#E8578A', v['--chip']))
  atLeast(mode === 'light' ? Math.max(fill, ratio(BOW_EDGE, v['--chip'])) : fill, 3, `${at} 리본`)
}))

/** viewCss 결과에서 그 선택자의 변수들 */
const viewVars = (css: string, selector: string): Record<string, string> => declarations(css, selector)

test('보고 있는 곳의 색: 사용자가 색을 고르지 않았으면 테마의 강조색, 골랐으면 그 색이 이긴다', () => {
  const th = theme('sakura')
  const look = themeView(th)
  const untouched = viewCss(DEFAULT_VIEW, look)
  assert.equal(viewVars(untouched, 'html:not(.dark)')['--view'], th.colors.light.accent)
  assert.equal(viewVars(untouched, 'html.dark')['--view'], th.colors.dark.accent)
  // 섞는 양: 보통은 밝게 10%·어둡게 14%, 다른 진하기는 기본 색에서의 비율대로
  const mix = (strength: View['strength']) => ['html:not(.dark)', 'html.dark'].map((root) => viewVars(viewCss({ color: 'cyan', strength }, look), root)['--view-mix'])
  assert.deepEqual(mix('normal'), ['10%', '14%'])
  assert.deepEqual(mix('soft'), ['6%', '8%'])
  assert.deepEqual(mix('strong'), ['16%', '21%'])
  const chosen = viewCss({ color: 'blue', strength: 'normal' }, look)
  assert.equal(viewVars(chosen, 'html:not(.dark)')['--view'], viewVars(viewCss({ color: 'blue', strength: 'normal' }), 'html:not(.dark)')['--view'])
  assert.equal(viewVars(chosen, 'html:not(.dark)')['--view-mix'], '20%')
  assert.equal(viewVars(viewCss({ color: '#ff8800', strength: 'normal' }, look), 'html.dark')['--view'], '#ff8800')
  // 테마를 주지 않으면 지금까지와 같다
  assert.equal(viewCss(DEFAULT_VIEW, undefined), viewCss(DEFAULT_VIEW))
})

test('보고 있는 곳의 색: 청록도 견본을 눌러 골랐으면 그 색이 보인다. 한 번도 고르지 않았을 때만 테마의 색을 쓴다', () => {
  for (const th of THEMES) {
    const look = themeView(th)
    const picked = viewCss(pickColor(DEFAULT_VIEW, 'cyan'), look)
    assert.equal(viewVars(picked, 'html:not(.dark)')['--view'], '#1098AD', th.id)
    assert.equal(viewVars(picked, 'html.dark')['--view'], '#3BC9DB', th.id)
    // 섞는 양도 고른 색의 것이다 (테마의 양이 아니다)
    assert.deepEqual(['html:not(.dark)', 'html.dark'].map((root) => viewVars(picked, root)['--view-mix']), ['20%', '24%'], th.id)
    // 전부터 저장돼 있던 청록에는 골랐다는 표시가 없다 → 고르지 않은 것으로 보고 테마의 색을 쓴다 (진하기만 바꾼 값도 같다)
    for (const stored of [{ color: 'cyan', strength: 'normal' }, { color: 'cyan', strength: 'strong' }])
      assert.equal(viewVars(viewCss(parseView(stored), look), 'html:not(.dark)')['--view'], th.colors.light.accent, th.id)
  }
  // 테마가 없으면 고른 청록과 고르지 않은 청록은 같은 CSS 다 (기본 테마의 화면은 그대로)
  assert.equal(viewCss(pickColor(DEFAULT_VIEW, 'cyan')), viewCss(DEFAULT_VIEW))
  // 내 그림 테마의 색조에서 만든 색도 고른 청록이 이긴다
  assert.equal(viewVars(viewCss(pickColor(DEFAULT_VIEW, 'cyan'), lookOf(OWN_THEME, DEFAULT_PICK, OWN).view), 'html:not(.dark)')['--view'], '#1098AD')
})

test('물든 칩의 글자 대비는 테마의 칩 색으로 계산한다: 이름(눈)은 물든 칩·다른 탭 뒤 칩·바탕에서 4.5:1 이상, 칩 안의 글자는 물들지 않은 칩보다 낮아지지 않는다', () => {
  const views: View[] = [...VIEW_COLORS.map((color) => ({ color })), { color: '#e64980' }, { color: '#ff8800' }, { color: '#0000ff' }, { color: '#ffd43b' }, { color: '#808080' }]
    .flatMap(({ color }) => (['soft', 'normal', 'strong'] as const).map((strength) => ({ color, strength })))
  each((th, mode, at, vars) => {
    const root = MODE_ROOT[mode]
    const base = { ...VIEW_BASE[mode], ...themeView(th)[mode].base }
    // 대비 계산의 바탕이 테마 CSS 의 값과 같다
    for (const k of ['--chip', '--chip-hover', '--chip-fg', '--muted', '--pj-fg'] as const) assert.equal(base[k], vars[k], `${at} ${k}`)
    for (const view of views) {
      const css = viewCss(view, themeView(th))
      const v = viewVars(css, root)
      const pct = Number(v['--view-mix'].replace('%', '')) / 100
      const plain = [rgbOf(base['--chip']), rgbOf(base['--chip-hover'])]
      const tint = plain.map((c) => blend(c, rgbOf(v['--view']), pct))
      const what = `${at} ${view.color} ${view.strength}`
      for (const bg of [...tint, ...plain, rgbOf(vars['--orca-background'])]) atLeast(ratio(v['--view-fg'], bg), 4.5, `${what} 이름`)
      const chip = viewVars(css, `${root} .chip.here:not(.behind)`)
      for (const k of CHIP_TEXT) for (const i of [0, 1]) atLeast(ratio(chip[k], tint[i]), Math.min(4.5, ratio(base[k], plain[i])) - 0.01, `${what} ${k}`)
    }
  })
})

// ── 계절 ──────────────────────────────────────────────

test('계절 판정: 12~2월 겨울, 3~5월 봄, 6~8월 여름, 9~11월 가을 (달의 경계)', () => {
  assert.deepEqual([DEC, JAN, FEB].map(seasonOf), ['winter', 'winter', 'winter'])
  assert.deepEqual([MAR, APR, MAY].map(seasonOf), ['spring', 'spring', 'spring'])
  assert.deepEqual([JUN, 6, AUG].map(seasonOf), ['summer', 'summer', 'summer'])
  assert.deepEqual([SEP, 9, NOV].map(seasonOf), ['autumn', 'autumn', 'autumn'])
})

test('계절 따라 바꾸기: 겨울은 고른 겨울 테마, 봄은 벚꽃, 여름·가을은 기본. 꺼져 있으면 고른 그대로', () => {
  const on = pick({ id: 'sakura', season: true, bySeason: { winter: 'knit' } })
  assert.equal(shownTheme(on, FEB), 'knit')
  assert.equal(shownTheme(on, MAR), 'sakura')
  assert.equal(shownTheme(on, MAY), 'sakura')
  assert.equal(shownTheme(on, JUN), NO_THEME)
  assert.equal(shownTheme(on, NOV), NO_THEME)
  assert.equal(shownTheme(on, DEC), 'knit')
  // 겨울 테마를 고른 적이 없으면 첫눈
  assert.equal(shownTheme(pick({ id: 'sakura', season: true }), JAN), 'snow')
  assert.deepEqual(DEFAULT_PICK.bySeason, {})
  for (const month of [JAN, APR, AUG, NOV]) assert.equal(shownTheme(pick({ id: 'hearth', season: false }), month), 'hearth')
  // 도트·내 그림·기본은 계절을 따르지 않는다 (스위치가 켜진 채 남아 있어도)
  for (const id of ['dot', OWN_THEME, NO_THEME]) for (const month of [JAN, APR, AUG]) assert.equal(shownTheme(pick({ id, season: true }), month), id)
  // 내 그림을 골랐는데 그림이 없으면 기본
  assert.equal(shownTheme(pick({ id: OWN_THEME }), JAN, false), NO_THEME)
})

test('미리보기 버튼을 누르면 그 테마가 바로 보인다: 지금 계절과 맞지 않는 테마를 누르면 계절 따라 바꾸기가 꺼진다', () => {
  const winter = pick({ id: 'snow', season: true, bySeason: { winter: 'snow' } })
  // 겨울에 다른 겨울 테마: 계절은 켜진 채, 겨울 테마가 바뀐다
  const knit = pickTheme(winter, 'knit', JAN)
  assert.deepEqual([knit.id, knit.season, knit.bySeason, shownTheme(knit, JAN)], ['knit', true, { winter: 'knit' }, 'knit'])
  // 겨울에 벚꽃: 계절을 끈다. 고른 겨울 테마는 남고, 봄에 고른 테마로 벚꽃이 적힌다
  const sakura = pickTheme(winter, 'sakura', JAN)
  assert.deepEqual([sakura.id, sakura.season, sakura.bySeason, shownTheme(sakura, JAN)], ['sakura', false, { winter: 'snow', spring: 'sakura' }, 'sakura'])
  // 봄에 벚꽃: 맞는 계절이라 켜진 채다
  assert.equal(pickTheme(winter, 'sakura', APR).season, true)
  // 봄에 겨울 테마, 여름에 어느 계절 테마든: 끈다
  assert.equal(pickTheme(pick({ id: 'sakura', season: true }), 'hearth', APR).season, false)
  assert.equal(pickTheme(pick({ id: 'sakura', season: true }), 'sakura', AUG).season, false)
  // 어느 달에 무엇을 눌러도 누른 것이 보인다
  for (const id of themeIds()) for (const month of [JAN, APR, AUG, NOV]) for (const season of [true, false]) assert.equal(shownTheme(pickTheme(pick({ id: 'knit', season, bySeason: { winter: 'knit' } }), id, month), month), id, `${id} ${month} ${season}`)
  // 계절이 없는 테마를 눌러도 스위치와 겨울 테마는 그대로 남는다
  const dot = pickTheme(winter, 'dot', JAN)
  assert.deepEqual([dot.id, dot.season, dot.bySeason], ['dot', true, { winter: 'snow' }])
})

test('계절마다 고른 테마를 따로 기억한다: 어느 계절이든 그 계절에 고른 테마가 보이고, 고른 적이 없으면 그 계절의 첫 테마다', () => {
  // 지금은 겨울에만 테마가 여럿이지만, 저장하는 모양은 네 계절이 같다 (봄·여름·가을 테마가 늘어도 값의 모양을 바꾸지 않는다)
  let p = pick({ season: true })
  for (const [id, month] of [['hearth', JAN], ['sakura', APR], ['knit', DEC]] as const) p = pickTheme(p, id, month)
  assert.deepEqual(p, { ...DEFAULT_PICK, id: 'knit', season: true, bySeason: { winter: 'knit', spring: 'sakura' } })
  assert.deepEqual([JAN, APR, AUG, NOV].map((month) => shownTheme(p, month)), ['knit', 'sakura', NO_THEME, NO_THEME])
  // 겨울 말고 다른 계절의 자리도 같은 규칙으로 읽는다 (테마가 여럿인 봄을 흉내 낸다: 봄 자리에 다른 테마를 적어 둔 값)
  assert.equal(shownTheme(pick({ id: 'snow', season: true, bySeason: { spring: 'knit' } }), APR), 'knit')
  assert.equal(shownTheme(pick({ id: 'snow', season: true, bySeason: {} }), APR), 'sakura')
  assert.equal(shownTheme(pick({ id: 'sakura', season: true, bySeason: { spring: 'sakura' } }), JAN), 'snow')
})

test('계절 스위치를 켜면 고른 테마가 계절과 다를 때 그 계절의 테마가 보인다', () => {
  const off = pick({ id: 'sakura', bySeason: { winter: 'hearth' } })
  assert.equal(shownTheme(off, DEC), 'sakura')
  const on = toggleSeason(off)
  assert.deepEqual([on.id, on.season, shownTheme(on, DEC)], ['sakura', true, 'hearth'])
  assert.equal(toggleSeason(on).season, false)
})

test('저장 값 검사: 필드마다 따로 보고 틀린 것만 기본값', () => {
  assert.deepEqual(parsePick(null), DEFAULT_PICK)
  assert.deepEqual(parsePick('sakura'), DEFAULT_PICK)
  assert.deepEqual(parsePick({ id: 'knit', season: true, bySeason: { winter: 'hearth', spring: 'sakura' }, fall: { knit: false, snow: true, nope: false }, fit: 'tile', veil: 'low' }),
    { id: 'knit', season: true, bySeason: { winter: 'hearth', spring: 'sakura' }, fall: { knit: false }, fit: 'tile', veil: 'low' })
  assert.deepEqual(parsePick({ id: 'mecha', season: 'yes', bySeason: 'winter', fall: 3, fit: 'stretch', veil: 9 }), DEFAULT_PICK)
  // 계절마다 고른 테마: 그 계절의 테마만 받는다 (다른 계절의 테마, 계절이 없는 테마, 모르는 계절·테마는 버린다)
  assert.deepEqual(parsePick({ bySeason: { winter: 'sakura', spring: 'knit', summer: 'dot', autumn: 'mecha', monsoon: 'snow' } }).bySeason, {})
  assert.deepEqual(parsePick({ bySeason: { winter: 'knit', spring: 7 } }).bySeason, { winter: 'knit' })
  assert.deepEqual(parsePick({ bySeason: ['knit'] }).bySeason, {})
  assert.equal(parsePick({ id: OWN_THEME }).id, OWN_THEME)
  // 그림을 새로 넣을 때의 놓는 방법
  assert.equal(fitFor(256, 256), 'tile')
  assert.equal(fitFor(1600, 900), 'top')
})

// ── 완료되면 날리기 ──────────────────────────────────────────────

const row = (key: string, state: Row['state'], over: Partial<Row> = {}): Row => ({ key, terminalId: key, workspaceId: 'w', workspaceName: 'w', title: key, agent: 'claude', state, since: 0, dismissed: false, ...over })

test('날리기 조건: 작업 중이나 승인이던 세션이 완료로 바뀐 그 목록에서만', () => {
  const before = kindsOf([row('a', 'working'), row('b', 'waiting'), row('c', 'done'), row('d', 'done', { dismissed: true })])
  assert.equal(finishedNow(before, [row('a', 'done'), row('b', 'waiting')]), true)
  assert.equal(finishedNow(before, [row('a', 'working'), row('b', 'done')]), true)
  // 여러 개가 한꺼번에 끝나도 답은 하나다
  assert.equal(finishedNow(before, [row('a', 'done'), row('b', 'done')]), true)
  // 처음 받은 목록에 이미 완료인 줄
  assert.equal(finishedNow(undefined, [row('a', 'done')]), false)
  // 그대로인 목록 (다시 그리기, 같은 목록이 또 옴)
  assert.equal(finishedNow(before, [row('a', 'working'), row('b', 'waiting'), row('c', 'done')]), false)
  const after = [row('a', 'done'), row('b', 'waiting'), row('c', 'done')]
  assert.equal(finishedNow(kindsOf(after), after), false)
  // 처음 보는 줄이 완료로 나타남, 확인함으로 내렸던 줄
  assert.equal(finishedNow(before, [row('new', 'done')]), false)
  assert.equal(finishedNow(before, [row('d', 'done')]), false)
  // 완료가 아닌 변화
  assert.equal(finishedNow(before, [row('a', 'waiting'), row('b', 'working')]), false)
  assert.equal(finishedNow(before, [row('a', 'done', { dismissed: true })]), false)
})

test('날리는 조각: 열여섯 개가 패널 안에서 시작해 왼쪽 아래로 내려간다', () => {
  for (const random of [() => 0, () => 0.999, Math.random]) {
    const list = flights(320, 720, random)
    assert.equal(list.length, 16)
    for (const f of list) {
      assert.ok(f.left >= 320 * 0.35 && f.left <= 320, `left ${f.left}`)
      assert.ok(f.x < 0 && f.y > 0 && f.y <= 720)
      assert.ok(f.seconds > 2.5 && f.seconds < 6 && f.wait >= 0 && f.wait <= 1.1)
    }
  }
})

test('날리기는 테마마다 켜고 끈다. 끈 테마는 날릴 조각이 없고, 기본과 내 그림은 날리지 않는다', () => {
  assert.ok(THEMES.every((th) => fallOn(DEFAULT_PICK, th.id)))
  const off = toggleFall(DEFAULT_PICK, 'snow')
  assert.deepEqual(off.fall, { snow: false })
  assert.ok(!fallOn(off, 'snow') && fallOn(off, 'knit'))
  assert.equal(lookOf('snow', off, null).piece, undefined)
  assert.equal(lookOf('knit', off, null).piece, `${ASSETS}knit-petal.webp`)
  assert.equal(lookOf('sakura', DEFAULT_PICK, null).piece, `${ASSETS}sakura-petal.webp`)
  assert.equal(lookOf('dot', DEFAULT_PICK, null).piece, `${ASSETS}dot-petal.png`)
  assert.ok(fallOn(toggleFall(off, 'snow'), 'snow'))
  assert.equal(lookOf(NO_THEME, DEFAULT_PICK, null).piece, undefined)
  assert.equal(lookOf(OWN_THEME, DEFAULT_PICK, OWN).piece, undefined)
  assert.ok(!fallOn(DEFAULT_PICK, NO_THEME) && !fallOn(DEFAULT_PICK, OWN_THEME))
})

// ── SF 테마와 완료 효과 ──────────────────────────────────────────────

/** 완료 효과가 있는 테마 (SF 테마 둘) */
const WITH_EFFECT = THEMES.filter((th) => th.piece.effect)
const svgText = (file: string): string => readFileSync(assetUrl(file), 'utf8')

test('SF 테마 둘(성운 궤도·네온 시티): 장식은 밝게·어둡게 두 벌의 SVG 이고 계절이 없다. 성운 궤도는 폭을 채우고 네온 시티는 가로로 되풀이한다', () => {
  assert.deepEqual(THEMES.slice(-2).map((th) => [th.id, th.name.ko, th.season]), [['nebula', '성운 궤도', undefined], ['neon', '네온 시티', undefined]])
  for (const { id, top, bottom } of WITH_EFFECT) {
    assert.deepEqual([top.file, top.dark, bottom.file, bottom.dark], [`${id}-top.svg`, `${id}-top-dark.svg`, `${id}-bottom.svg`, `${id}-bottom-dark.svg`])
    assert.ok(!themeSectionHtml(pick({ id, season: true }), JAN, null, 'ko').includes('data-season'), id)
  }
  // 폭을 채우는 아래 장식(wide): 높이는 폭을 따라 늘되 1.5배까지, 넘치는 곳은 그림이 스스로 자른다. 미리보기 칸에도 꽉 채운다
  assert.deepEqual(declarations(themeCss(theme('nebula')), '.lt-bot'), { 'background-image': `url("${ASSETS}nebula-bottom.svg")`, width: '100%', height: 'auto', 'aspect-ratio': '0.75', 'max-height': `${wideMax(480)}px`, 'background-size': '100% 100%' })
  assert.match(svgText('nebula-bottom.svg'), /^<svg [^>]*preserveAspectRatio="xMaxYMax slice"/)
  assert.match(themeSectionHtml(pick({ id: 'nebula' }), JAN, null, 'ko'), /data-theme="nebula"[^>]*><i><span class="fill" style="[^"]*height:44px"/)
  assert.ok(STYLE.includes('.th i span.fill { background-size:100% 100%; }'))
  assert.deepEqual(declarations(themeCss(theme('neon')), '.lt-bot'), { 'background-image': `url("${ASSETS}neon-bottom.svg")`, height: '314px', 'background-repeat': 'repeat-x' })
  // 숨긴 아래 장식은 그리지 않는다 (움직이는 그림이 보이지 않는 채로 돌지 않게)
  assert.ok(STYLE.includes('#lt.full .lt-bot { visibility:hidden; transition:transform .4s, opacity .3s, visibility 0s .3s; }'))
})

test('네온 시티의 밤하늘: 뒤쪽 층의 두 겹에 별을 찍고 엇갈려 반짝인다. 색은 밝게·어둡게 두 벌이고 동작 줄이기에서는 멈춘다. 다른 테마에는 없다', () => {
  assert.deepEqual(THEMES.filter((th) => th.stars).map((th) => th.id), ['neon'])
  const css = themeCss(theme('neon'))
  assert.deepEqual(declarations(css, 'html:not(.dark) #lt'), { '--lt-star': '#B79BE8', '--lt-star2': '#E08CCB' })
  assert.deepEqual(declarations(css, 'html.dark #lt'), { '--lt-star': '#F3EEFF', '--lt-star2': '#8FE9EE' })
  // 도시가 있는 아래 3분의 1은 비워 둔다
  assert.ok(css.includes('#lt::before,#lt::after{content:"";position:absolute;inset:0 0 34% 0}'))
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){#lt::before,#lt::after{animation:none}}'))
  for (const th of THEMES.filter((x) => !x.stars)) assert.ok(!themeCss(th).includes('#lt::'), th.id)
})

test('SF 테마의 그림과 완료 효과: 스크립트·밖의 주소·그림 파일을 부르지 않고, 늘 움직이는 그림은 동작 줄이기를 따른다', () => {
  for (const { top, bottom } of WITH_EFFECT)
    for (const file of [top.file, top.dark, bottom.file, bottom.dark]) {
      const svg = svgText(file as string)
      // 패널은 네트워크 요청을 하지 않는다: 밖의 주소(네임스페이스 말고), 스크립트, 글꼴, 다른 파일을 부르는 것이 없다
      assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" ') && !/<script|<foreignObject|@import|@font-face|href="(?!#)|url\((?!#)/.test(svg), file)
      assert.deepEqual(svg.match(/https?:[^"' )]+/g), ['http://www.w3.org/2000/svg'], file)
      // <animate> 는 동작 줄이기를 따르지 않는다 → 파일 안의 CSS 로만 움직인다
      assert.ok(!svg.includes('<animate') && (!svg.includes('animation:') || svg.includes('@media (prefers-reduced-motion:reduce){*{animation:none!important}}')), file)
    }
  for (const { id, piece } of WITH_EFFECT) {
    const fx = piece.effect as NonNullable<Theme['piece']['effect']>
    assert.ok(fx.html.trim() && fx.ms >= 3000 && fx.ms <= 8000, id)
    assert.ok(!/<script|<img|<foreignObject|\son\w+=|url\((?!#)|https?:|@import|!important|infinite/.test(fx.html + fx.css), id)
    // CSS 는 효과의 요소만 가리키고 상태 색 변수를 건드리지 않는다
    const selectors = fx.css.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').split('}').map((rule) => rule.split('{')[0].trim()).filter(Boolean)
    for (const sel of selectors) for (const one of sel.split(',')) assert.match(one.trim(), /^(\.fx-|html(\.dark|:not\(\.dark\)) \.fx-)/, `${id}: ${one}`)
    for (const name of STATE_VARS) assert.ok(!fx.css.includes(`${name}:`), `${id} ${name}`)
  }
})

test('완료 효과: 성운 궤도는 유성, 네온 시티는 빛기둥. 조각 없이 효과만 그리고, 날리기 스위치로 끈다. 나머지 테마에는 없다', () => {
  assert.deepEqual(WITH_EFFECT.map((th) => th.id), ['nebula', 'neon'])
  for (const { id, piece } of WITH_EFFECT) {
    const on = lookOf(id, DEFAULT_PICK, null)
    assert.deepEqual([on.piece, on.effect], [undefined, piece.effect], id)
    assert.ok(piece.effect && on.css.endsWith(piece.effect.css), id)
    assert.ok(!('effect' in lookOf(id, toggleFall(DEFAULT_PICK, id), null)), id)
  }
  for (const th of THEMES.filter((x) => !x.piece.effect)) assert.ok(!('effect' in lookOf(th.id, DEFAULT_PICK, null)), th.id)
  assert.ok(themeSectionHtml(pick({ id: 'nebula' }), JAN, null, 'ko').includes('완료되면 별똥별 날리기'))
  // 패널: 앞쪽 층은 누르는 것을 가로막지 않고, 설정 화면과 동작 줄이기에서는 그리지 않는다
  assert.ok(STYLE.includes('.lt-fx { position:fixed; inset:0; z-index:9; overflow:hidden; pointer-events:none; }'))
  assert.ok(STYLE.includes('body.set-open .lt-fx { display:none; }') && STYLE.includes('@media (prefers-reduced-motion: reduce) { .lt-fall, .lt-fx { display:none; }'))
  assert.match(panelFile('../panel.ts'), /fall\(look\.piece, look\.effect\)/)
})

// ── 아래 장식 ──────────────────────────────────────────────

test('아래 장식: 목록이 장식의 자리로 내려오면 그만큼 내리고, 반 넘게 가리면 숨긴다', () => {
  // 화면 720px, 장식 자리 72px: 목록이 648px 에서 끝나면 딱 닿는다
  assert.deepEqual(bottomDip(300, 720, 72), { dip: 0, hidden: false })
  assert.deepEqual(bottomDip(648, 720, 72), { dip: 0, hidden: false })
  assert.deepEqual(bottomDip(668, 720, 72), { dip: 20, hidden: false })
  assert.deepEqual(bottomDip(684, 720, 72), { dip: 36, hidden: false })
  assert.deepEqual(bottomDip(685, 720, 72), { dip: 37, hidden: true })
  // 목록이 화면보다 길면(스크롤) 늘 숨는다
  assert.equal(bottomDip(2400, 720, 72).hidden, true)
  // 자리는 장식의 높이와 띄운 거리에서 나온다
  assert.equal(decorRoom(theme('sakura')), 72)
  assert.equal(decorRoom(theme('knit')), 64)
  for (const th of THEMES) assert.ok(decorRoom(th) > th.bottom.h)
})

test('글꼴을 읽은 뒤에는 탭·머리 줄에 이어 아래 장식의 자리도 다시 잰다 (탭이 한 줄 늘거나 줄면 목록의 끝이 움직인다)', () => {
  assert.match(panelFile('decor.ts'), /addEventListener\('loadingdone', \(\) => \{\n  fitTabs\(\)\n  fitHeads\(\)\n  placeDecor\(\)\n\}\)/)
})

// ── 화면의 모습과 담이 ──────────────────────────────────────────────

test('기본 테마는 아무것도 넣지 않는다: CSS·뒤쪽 층·조각이 없고 담이도 그대로다', () => {
  const plain = lookOf(NO_THEME, DEFAULT_PICK, null)
  assert.deepEqual(plain, { id: NO_THEME, css: '', layer: '', dams: PLAIN_DAMS, room: 0 })
  assert.equal(plain.view, undefined)
  // 모르는 테마와 그림 없는 내 그림도 기본이다
  assert.deepEqual(lookOf('mecha', DEFAULT_PICK, null), plain)
  assert.deepEqual(lookOf(OWN_THEME, DEFAULT_PICK, null), plain)
})

test('테마의 모습: 장식 층 둘과 아래 장식의 자리. 내 그림은 그림 층과 가림막', () => {
  const sakura = lookOf('sakura', DEFAULT_PICK, null)
  assert.equal(sakura.css, themeCss(theme('sakura')))
  assert.equal(sakura.layer, '<div class="lt-bot"></div><div class="lt-top"></div>')
  assert.equal(sakura.room, 72)
  assert.equal(sakura.dams, PLAIN_DAMS)
  const own = lookOf(OWN_THEME, pick({ id: OWN_THEME, fit: 'fill', veil: 'low' }), OWN)
  assert.equal(own.layer, '<div class="lt-own"></div><div class="lt-veil"></div>')
  assert.ok(own.css.includes('background-size:cover') && own.css.includes('opacity:0.25'))
  assert.equal(own.room, 0)
  assert.ok(own.view?.light.accent)
})

test('도트 담이: 상태마다 도트 그림이고, 직접 넣은 캐릭터 그림은 그대로 쓴다', () => {
  const { dams } = lookOf('dot', DEFAULT_PICK, null)
  for (const s of DEFAULT_ORDER) {
    assert.ok(dams.chip[s].includes(`href="${ASSETS}dot-dam-${s}.png"`) && dams.chip[s].startsWith('<svg '), s)
    assert.ok(dams.face[s].includes(`href="${ASSETS}dot-face-${s}.png"`), s)
    assert.ok(fileExists(`dot-dam-${s}.png`) && fileExists(`dot-face-${s}.png`), s)
  }
  assert.ok(fileExists('dot-bow.png'))
  // <img> 가 아니라서 내 캐릭터로 치지 않는다 (상태 표시를 달지 않고 동그랗게 자르지 않는다)
  assert.ok(!dams.chip.working.startsWith('<img'))
  assert.equal(artOf(null, dams.chip), dams.chip)
  const PNG = 'data:image/png;base64,iVBORw0KGgo='
  const mixed = artOf({ done: PNG }, dams.chip)
  assert.ok(mixed.done.startsWith('<img src="data:image/png'))
  assert.equal(mixed.working, dams.chip.working)
  assert.ok(artOf({ all: PNG }, dams.chip).idle.startsWith('<img'))
  // 폴더에는 도트 얼굴을, 폴더 속 그림을 넣었으면 그 그림을
  assert.ok(folderArtOf(null, dams.face).working.includes('dot-face-working.png'))
  assert.ok(folderArtOf({ folder: PNG }, dams.face).working.includes('<img'))
  // 다른 테마의 담이는 지금까지와 같다
  assert.equal(lookOf('snow', DEFAULT_PICK, null).dams.chip, DAM)
})

test('도트 리본: 도트 담이와 같은 격자(28칸)에 맞춰 놓는다. 직접 넣은 캐릭터의 리본은 그대로다', () => {
  const css = themeCss(theme('dot'))
  assert.ok(css.includes('.rb:not(.own) svg{display:none}'))
  assert.ok(css.includes(`.rb:not(.own) i{width:calc(var(--art,28px)*11/28);height:calc(var(--art,28px)*7/28);background:url("${ASSETS}dot-bow.png") 0 0/100% 100%;image-rendering:pixelated}`))
  // 가운데 자리: 왼쪽에서 2칸·위에서 5칸에 놓은 11×7 그림의 가운데
  assert.ok(css.includes(`.rb:not(.own){--bx:${(2 + 5.5) / 28};--by:${(5 + 3.5) / 28}}`))
  assert.ok(!css.includes('.rb.own'))
})

// ── 설정 화면의 테마 칸 ──────────────────────────────────────────────

const pressed = (html: string): string[] => [...html.matchAll(/data-theme="([a-z]+)" aria-pressed="true"/g)].map((x) => x[1])

test('설정의 테마 칸: 설명 한 줄과 미리보기 버튼 아홉 개, 고른 것만 눌림', () => {
  const html = themeSectionHtml(pick({ id: 'knit' }), JAN, null, 'ko')
  assert.ok(html.startsWith('<section aria-labelledby="themeT"><h4 id="themeT">테마</h4><p>패널의 색과 모양을 바꿔요. 승인·멈춤·완료 색은 어느 테마에서나 같아요.</p><div class="th-row">'))
  assert.deepEqual([...html.matchAll(/data-theme="([a-z]+)"/g)].map((x) => x[1]), themeIds())
  assert.deepEqual([...html.matchAll(/<\/i>([^<]+)<\/button>/g)].map((x) => x[1]), ['기본', '벚꽃', '첫눈', '니트', '난로', '도트', '성운 궤도', '네온 시티', '내 그림'])
  assert.deepEqual(pressed(html), ['knit'])
  // 미리보기: 테마의 바탕색(밝게·어둡게) 위에 아래 장식
  assert.ok(html.includes(`data-theme="knit" aria-pressed="true" style="--sw-l:${theme('knit').colors.light.bg};--sw-d:${theme('knit').colors.dark.bg}"`))
  assert.ok(html.includes(`--im-l:url(&#34;${ASSETS}snow-bottom.webp&#34;);--im-d:url(&#34;${ASSETS}snow-bottom-dark.webp&#34;)`))
  assert.ok(html.includes('data-theme="none" aria-pressed="false"><i><u></u><u></u><u></u></i>'))
  for (const lang of LANGS) assert.ok(themeSectionHtml(DEFAULT_PICK, JAN, null, lang).includes(`>${t(lang).themeTitle}</h4>`), lang)
})

test('테마 칸의 스위치: 날리기는 보이는 테마의 조각 이름으로, 계절 따라 바꾸기는 계절 테마를 골랐을 때만', () => {
  const sw = (html: string, data: string) => new RegExp(`role="switch" class="opt" ${data} aria-checked="(true|false)"`).exec(html)?.[1]
  const sakura = themeSectionHtml(pick({ id: 'sakura' }), APR, null, 'ko')
  assert.ok(sakura.includes('완료되면 꽃잎 날리기'))
  assert.equal(sw(sakura, 'data-fall="sakura"'), 'true')
  assert.equal(sw(sakura, 'data-season=""'), 'false')
  const quiet = themeSectionHtml(toggleFall(pick({ id: 'hearth', season: true, bySeason: { winter: 'hearth' } }), 'hearth'), JAN, null, 'ko')
  assert.ok(quiet.includes('완료되면 불빛 날리기'))
  assert.equal(sw(quiet, 'data-fall="hearth"'), 'false')
  assert.equal(sw(quiet, 'data-season=""'), 'true')
  assert.ok(themeSectionHtml(pick({ id: 'snow' }), JAN, null, 'ko').includes('완료되면 눈송이 날리기'))
  // 도트: 별 날리기만 있고 계절 스위치는 없다
  const dot = themeSectionHtml(pick({ id: 'dot', season: true }), JAN, null, 'ko')
  assert.ok(dot.includes('완료되면 별 날리기') && !dot.includes('data-season'))
  // 기본과 내 그림: 스위치가 없다
  for (const id of [NO_THEME, OWN_THEME]) assert.ok(!themeSectionHtml(pick({ id }), JAN, OWN, 'ko').includes('role="switch"'), id)
})

test('계절 따라 바꾸기의 설명은 테마 목록에서 만든다: 테마가 하나인 계절은 그 이름, 여럿이면 고른 테마, 없는 계절은 기본', () => {
  // 지금 목록(겨울 셋, 봄 하나)에서는 0.28 에 적어 두었던 문장 그대로다
  const now = {
    en: 'Shows your winter theme in winter and Cherry blossom in spring. Summer and autumn show Default until their themes arrive.',
    ko: '겨울에는 고른 겨울 테마, 봄에는 벚꽃으로 바뀌어요. 여름·가을은 테마가 나올 때까지 기본으로 보여요.',
    zh: '冬天显示你选的冬季主题，春天显示樱花。夏天和秋天在主题推出之前显示默认。',
    ja: '冬は選んだ冬のテーマ、春は桜に変わります。夏と秋はテーマが追加されるまで標準で表示します。'
  }
  assert.deepEqual(seasonPlan('ko'), { shown: [['winter', null], ['spring', '벚꽃']], plain: ['summer', 'autumn'] })
  for (const lang of LANGS) {
    assert.equal(MESSAGES[lang].seasonHint(seasonPlan(lang)), now[lang], lang)
    assert.ok(themeSectionHtml(pick({ id: 'snow' }), JAN, null, lang).includes(`<small id="seasonH">${now[lang]}</small>`), lang)
  }
  // 여름 테마를 하나, 봄 테마를 하나 더 넣은 목록: 글자를 고치지 않아도 문장이 따라온다
  const more: Theme[] = [
    ...THEMES,
    { ...theme('sakura'), id: 'tulip', name: { en: 'Tulip', ko: '튤립', zh: '郁金香', ja: 'チューリップ' } },
    { ...theme('dot'), id: 'sea', season: 'summer', name: { en: 'Sea', ko: '바다', zh: '大海', ja: '海' } }
  ]
  assert.deepEqual(seasonPlan('ko', more), { shown: [['winter', null], ['spring', null], ['summer', '바다']], plain: ['autumn'] })
  const said = (lang: Lang, themes: readonly Theme[]) => MESSAGES[lang].seasonHint(seasonPlan(lang, themes))
  assert.equal(said('ko', more), '겨울에는 고른 겨울 테마, 봄에는 고른 봄 테마, 여름에는 바다로 바뀌어요. 가을은 테마가 나올 때까지 기본으로 보여요.')
  assert.equal(said('en', more), 'Shows your winter theme in winter, your spring theme in spring and Sea in summer. Autumn shows Default until its theme arrives.')
  assert.equal(said('zh', more), '冬天显示你选的冬季主题，春天显示你选的春季主题，夏天显示大海。秋天在主题推出之前显示默认。')
  assert.equal(said('ja', more), '冬は選んだ冬のテーマ、春は選んだ春のテーマ、夏は海に変わります。秋はテーマが追加されるまで標準で表示します。')
  // 네 계절 모두 테마가 있으면 '기본으로 보인다'는 문장이 없다
  const all: Theme[] = [...more, { ...theme('dot'), id: 'maple', season: 'autumn', name: { en: 'Maple', ko: '단풍', zh: '红叶', ja: '紅葉' } }]
  assert.equal(said('ko', all), '겨울에는 고른 겨울 테마, 봄에는 고른 봄 테마, 여름에는 바다, 가을에는 단풍으로 바뀌어요.')
  assert.equal(said('en', all), 'Shows your winter theme in winter, your spring theme in spring, Sea in summer and Maple in autumn.')
  assert.equal(said('zh', all), '冬天显示你选的冬季主题，春天显示你选的春季主题，夏天显示大海，秋天显示红叶。')
  assert.equal(said('ja', all), '冬は選んだ冬のテーマ、春は選んだ春のテーマ、夏は海、秋は紅葉に変わります。')
  // 테마가 없는 계절이 셋일 때의 나열
  const few = THEMES.filter((th) => th.season !== 'spring')
  assert.equal(said('en', few), 'Shows your winter theme in winter. Spring, summer and autumn show Default until their themes arrive.')
  assert.equal(said('ko', few), '겨울에는 고른 겨울 테마로 바뀌어요. 봄·여름·가을은 테마가 나올 때까지 기본으로 보여요.')
  assert.equal(said('zh', few), '冬天显示你选的冬季主题。春天、夏天和秋天在主题推出之前显示默认。')
  assert.equal(said('ja', few), '冬は選んだ冬のテーマに変わります。春と夏と秋はテーマが追加されるまで標準で表示します。')
})

test('계절 때문에 고른 것과 보이는 것이 다르면 한 줄로 알린다. 날리기 스위치는 보이는 테마의 것이다', () => {
  const chosen = pick({ id: 'sakura', season: true, bySeason: { winter: 'snow' } })
  const winter = themeSectionHtml(chosen, JAN, null, 'ko')
  assert.ok(winter.includes('<p class="th-now">지금은 겨울이라 첫눈 테마를 보여 줘요.</p>'))
  assert.deepEqual(pressed(winter), ['sakura']) // 눌림은 고른 테마
  assert.ok(winter.includes('data-fall="snow"') && winter.includes('완료되면 눈송이 날리기'))
  const summer = themeSectionHtml(chosen, AUG, null, 'ko')
  assert.ok(summer.includes('지금은 여름이라 기본 테마를 보여 줘요.'))
  assert.ok(!summer.includes('data-fall') && summer.includes('data-season'))
  // 고른 것이 그대로 보일 때와 계절을 껐을 때는 알리지 않는다
  assert.ok(!themeSectionHtml(chosen, APR, null, 'ko').includes('th-now'))
  assert.ok(!themeSectionHtml({ ...chosen, season: false }, JAN, null, 'ko').includes('th-now'))
  assert.ok(themeSectionHtml(chosen, JAN, null, 'en').includes('It is winter now, so the First snow theme is shown.'))
})

test('내 그림 칸: 내 그림을 골랐을 때만 보이고, 놓는 방법마다 권장 크기와 맞지 않을 때의 안내가 나온다', () => {
  assert.ok(!themeSectionHtml(pick({ id: 'sakura' }), JAN, OWN, 'ko').includes('ownbox'))
  const empty = themeSectionHtml(pick({ id: OWN_THEME }), JAN, null, 'ko')
  assert.ok(empty.includes('그림을 여기에 놓으세요') && empty.includes('PNG, JPG, WebP'))
  assert.ok(empty.includes('data-own="pick"') && !empty.includes('data-own="clear"')) // 넣은 그림이 있어야 빼기가 나온다
  assert.ok(empty.includes('<i><em>+</em></i>'))
  assert.ok(!empty.includes('class="warn"') && !empty.includes('class="good"'))
  const top = themeSectionHtml(pick({ id: OWN_THEME }), JAN, OWN, 'ko')
  assert.ok(top.includes('산_풍경.png') && top.includes('1600×900px'))
  assert.ok(top.includes('data-own="clear"') && top.includes('>빼기</button>'))
  assert.ok(top.includes('data-fit="top" aria-pressed="true"') && top.includes('data-veil="mid" aria-pressed="true"'))
  assert.ok(top.includes('가로 840px 이상') && top.includes('<p class="good">이 그림은 크기가 충분해요.</p>'))
  assert.ok(top.includes('<i class="own"></i>'))
  const fill = themeSectionHtml(pick({ id: OWN_THEME, fit: 'fill' }), JAN, OWN, 'ko')
  assert.ok(fill.includes('840×2000px') && fill.includes('<p class="warn">패널이 길면 양옆이 많이 잘려요. 위에 맞추기를 권해요.</p>'))
  const tile = themeSectionHtml(pick({ id: OWN_THEME, fit: 'tile', veil: 'high' }), JAN, OWN, 'ko')
  assert.ok(tile.includes('256×256px') && tile.includes('<p class="warn">무늬에는 작은 정사각형 그림이 어울려요.'))
  assert.ok(tile.includes('data-veil="high" aria-pressed="true"'))
  const small = themeSectionHtml(pick({ id: OWN_THEME }), JAN, { ...OWN, w: 360, h: 240, sw: 360 }, 'ko')
  assert.ok(small.includes('<p class="warn">가로가 360px라 흐릴 수 있어요. 840px 이상이면 선명해요.</p>'))
  const shrunk = themeSectionHtml(pick({ id: OWN_THEME }), JAN, { ...OWN, sw: 520 }, 'ko')
  assert.ok(shrunk.includes('<p class="warn">그림이 복잡해서 가로 520px로 줄여 저장했어요.'))
})

test('내 그림 칸: 그림 자체는 HTML 에 넣지 않고, 파일 이름과 알릴 말은 글자로만 넣는다', () => {
  const html = themeSectionHtml(pick({ id: OWN_THEME }), JAN, { ...OWN, name: '<img src=x onerror=alert(1)>.png' }, 'ko', { text: '<b>오류</b>', busy: false })
  assert.ok(!html.includes('data:image'))
  assert.ok(!html.includes('<img') && html.includes('&#60;img src=x onerror=alert(1)&#62;.png'))
  assert.ok(html.includes('<p class="bad" role="alert">&#60;b&#62;오류&#60;/b&#62;</p>') && !html.includes('role="status"'))
  const busy = themeSectionHtml(pick({ id: OWN_THEME }), JAN, null, 'ko', { text: '줄이는 중', busy: true })
  assert.ok(busy.includes('<p role="status">줄이는 중</p>') && !busy.includes('role="alert"'))
  // 알릴 말이 없으면 그 줄도 없다
  const calm = themeSectionHtml(pick({ id: OWN_THEME }), JAN, OWN, 'ko')
  assert.ok(!calm.includes('role="status"') && !calm.includes('role="alert"'))
})

// ── 기본 테마 그대로 ──────────────────────────────────────────────

test('패널 CSS: 0.27 의 글자는 한 자도 바뀌지 않았고, 그 뒤에 테마의 틀만 덧붙었다', () => {
  // 0.27.0(bef2894)의 STYLE: 32,826자
  const BASE_LENGTH = 32826
  assert.equal(createHash('sha256').update(STYLE.slice(0, BASE_LENGTH)).digest('hex'), '80fbad77bccfc3b87673d4026fd8d086fe0c4ce082f9e4e5bc0b8aa2827fd327')
  const added = STYLE.slice(BASE_LENGTH).replace(/\/\*[^]*?\*\//g, '')
  assert.ok(added.includes('#lt {') && added.includes('.th-row {'))
  // 덧붙인 규칙은 새 요소만 가리킨다 (기본 테마의 화면에는 없는 것들)
  const selectors = added.replace(/@media[^{]*\{|@keyframes[^{]*\{[^]*?\}\s*\}/g, '').split('}').map((rule) => rule.split('{')[0].trim()).filter(Boolean)
  const NEW = /#lt|\.lt-|\.th\b|\.th-|\.ownbox|\.thumb|^html$/
  for (const sel of selectors) for (const one of sel.split(',')) assert.match(one.trim(), NEW, one)
})

/** 설정 화면의 여러 모습 (테마 칸 없이): 언어 넷 × 캐릭터 크기 여섯 × 목록 모양 둘 × (넣은 그림, 순서, 보고 있는 곳 색, 보관·알림) 셋 */
function settingsCases(): (readonly [CustomArt | null, readonly Kind[], Size, View, Prefs | null, Lang, ListLayout])[] {
  const PNG = 'data:image/png;base64,iVBORw0KGgo='
  const looks: (readonly [CustomArt | null, readonly Kind[], View, Prefs | null])[] = [
    [null, DEFAULT_ORDER, DEFAULT_VIEW, null],
    [{ all: PNG }, [...DEFAULT_ORDER].reverse(), { color: 'pink', strength: 'strong' }, { keepDays: 7, notifyWaiting: true, notifyDone: false, seenByViewing: true }],
    [{ waiting: PNG, done: PNG, folder: PNG }, DEFAULT_ORDER, { color: '#ff8800', strength: 'soft' }, { keepDays: 0, notifyWaiting: false, notifyDone: true, seenByViewing: false }]
  ]
  return LANGS.flatMap((lang) => SIZES.flatMap((size) => LIST_LAYOUTS.flatMap((layout) => looks.map(([custom, order, view, prefs]) => [custom, order, size, view, prefs, lang, layout] as const))))
}

test('설정 화면: 테마 칸을 뺀 나머지는 0.27 의 HTML 과 한 자도 다르지 않다', () => {
  // 0.27.0(bef2894)의 settingsHtml 을 아래 144가지로 불러 이은 것(2,525,250자)의 해시. 다른 칸의 HTML 을 바꾸면 여기서 걸린다
  const BASE = '460d0aeab65fc37a01fce2e2f50cc9608b34be4bca9eb6e8faf1a057e81eaf7d'
  const cases = settingsCases()
  assert.equal(cases.length, 144)
  const digest = (html: (args: (typeof cases)[number]) => string): string => cases.reduce((hash, args) => hash.update(html(args)), createHash('sha256')).digest('hex')
  // 테마를 넘기지 않을 때, 그리고 패널이 기본 테마에서 넘기는 것(빈 테마 칸, 지금까지의 담이)일 때
  assert.equal(digest((args) => settingsHtml(...args)), BASE)
  assert.equal(digest((args) => settingsHtml(...args, { section: '', dams: lookOf(NO_THEME, DEFAULT_PICK, null).dams })), BASE)
})

test('테마 색으로 되돌리기: 테마에 보고 있는 곳의 색이 있을 때만 견본 줄 맨 앞에 테마 색 단추가 있고, 고른 적이 없으면 그것이 눌려 있다', () => {
  const html = (view: View, look: ViewLook | undefined, lang: Lang = 'ko') => settingsHtml(null, DEFAULT_ORDER, 'normal', view, null, lang, 'groups', { section: '', dams: PLAIN_DAMS, view: look })
  const button = /<button type="button" class="th-view"[^>]*>.*?<\/button>/
  const on = (h: string) => [...h.matchAll(/data-view-color="(\w+)"[^>]*aria-pressed="true"/g)].map((x) => x[1])
  const old = html(DEFAULT_VIEW, undefined)
  for (const th of THEMES) {
    const look = themeView(th)
    const fresh = html(DEFAULT_VIEW, look)
    assert.deepEqual(on(fresh), ['theme'], th.id)
    // 견본 줄의 맨 앞이고, 색은 그 테마의 강조색이다. 이름은 글자로 있다
    assert.ok(fresh.includes(`<div class="swatches"><button type="button" class="th-view" data-view-color="theme" style="--sw-l:${th.colors.light.accent};--sw-d:${th.colors.dark.accent}" aria-pressed="true"><i></i>테마 색</button><button type="button" class="vsw" data-view-color="cyan"`), th.id)
    // 이 단추와 청록의 눌림 말고는 테마가 없을 때와 한 자도 다르지 않다
    assert.equal(fresh.replace(button, '').replace(/(data-view-color="cyan"[^>]*aria-pressed=)"false"/, '$1"true"'), old, th.id)
    // 색을 골랐으면(청록도, 직접 고른 색도, 0.27 에서 저장한 다른 색도) 테마 색은 눌려 있지 않다
    const picked = html(pickColor(DEFAULT_VIEW, 'cyan'), look)
    assert.deepEqual(on(picked), ['cyan'], th.id)
    assert.equal(picked.replace(button, ''), old, th.id)
    assert.deepEqual(on(html(parseView({ color: 'pink', strength: 'normal' }), look)), ['pink'])
    assert.deepEqual(on(html(pickColor(DEFAULT_VIEW, '#ff8800'), look)), [])
    // 테마 색을 누르면 고른 적이 없는 값으로 돌아가 테마의 색이 보인다. 진하기는 남는다
    const back = pickColor(pickColor({ color: 'pink', strength: 'strong' }, 'cyan'), 'theme')
    assert.deepEqual(back, { color: 'cyan', strength: 'strong' })
    assert.equal(viewVars(viewCss(back, look), 'html:not(.dark)')['--view'], th.colors.light.accent, th.id)
  }
  // 기본 테마와 색조가 없는(흑백) 내 그림에는 없다. 색조가 있는 내 그림에는 있다
  assert.ok(!old.includes('th-view'))
  assert.equal(html(DEFAULT_VIEW, lookOf(NO_THEME, DEFAULT_PICK, null).view), old)
  assert.equal(html(DEFAULT_VIEW, lookOf(OWN_THEME, DEFAULT_PICK, { ...OWN, hue: null }).view), old)
  assert.deepEqual(on(html(DEFAULT_VIEW, lookOf(OWN_THEME, DEFAULT_PICK, { ...OWN, hue: 205 }).view)), ['theme'])
  // 네 언어의 이름
  assert.deepEqual(LANGS.map((lang) => /<i><\/i>([^<]+)<\/button>/.exec(html(DEFAULT_VIEW, themeView(theme('snow')), lang))?.[1]), ['Theme color', '테마 색', '主题色', 'テーマの色'])
  // 패널: 지금 테마의 색을 넘기고, 다시 그리지 않고 눌림만 바꿀 때도 같은 규칙을 쓴다
  assert.match(panelFile('settings.ts'), /\{ section, dams: look\.dams, view: look\.view \}/)
  assert.match(panelFile('look.ts'), /const on = swatchOf\(view, look\.view\)\n[^\n]*String\(b\.dataset\.viewColor === on\)/)
})

test('설정 화면: 테마 칸은 제목 줄 바로 다음에 들어가고, 다른 칸은 그대로다', () => {
  const args = [null, DEFAULT_ORDER, 'normal', DEFAULT_VIEW, null, 'ko', 'groups'] as const
  const before = settingsHtml(...args)
  const section = themeSectionHtml(DEFAULT_PICK, JAN, null, 'ko')
  const after = settingsHtml(...args, { section, dams: PLAIN_DAMS })
  const head = before.slice(0, before.indexOf('</div>') + 6)
  assert.ok(head.endsWith('</b></div>'))
  assert.equal(after, head + section + before.slice(head.length))
  // 도트 테마: 내 캐릭터 칸과 크기 미리보기의 담이도 도트 담이다
  const dot = settingsHtml(...args, { section: '', dams: lookOf('dot', DEFAULT_PICK, null).dams })
  assert.ok(dot.includes('dot-dam-working.png') && dot.includes('dot-face-working.png') && !dot.includes('viewBox="0 0 128 128"'))
})
