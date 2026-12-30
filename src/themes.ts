// 테마 (0.28): 패널의 색·장식·완료 때 날리는 조각을 바꾼다. 자료(THEMES)와 순수 함수뿐이라 Node 테스트가 된다.
// 테마를 더하려면 THEMES 에 한 덩어리를 넣고 그림을 assets/themes/ 에 둔다. CSS 는 themeCss 가 그 자료에서 만든다.
// 그림은 움직이는 SVG 여도 된다 (SF 테마 둘: 성운 궤도, 네온 시티): 움직임은 그 파일 안의 CSS 로 그리고, 파일 안에서 '동작 줄이기'를 따른다.
// 세션이 완료될 때 패널 위에 한 번 그리는 효과(네온 빛기둥·유성)는 테마마다 src/effects-*.ts 에 있다
// 상태 색(승인·멈춤·완료·작업 중·확인함)은 어느 테마도 바꾸지 않는다. '기본'은 자료가 없고(지금까지의 모습 그대로), '내 그림'은 backdrop.ts 가 맡는다
import { adviceOf, FITS, OWN_WIDTH, ownCss, ownView, pillCss, tileFits, VEILS, type Backdrop, type Fit, type Veil } from './backdrop'
import type { Art } from './characters'
import { choiceHtml, esc } from './chips'
import { mixHex, rgbOf } from './color'
import { MODE_ROOT, perMode, PLAIN_DAMS, switchHtml, type Dams, type Mode, type Note, type ViewLook } from './custom'
import type { Effect } from './effects'
import { NEBULA_EFFECT } from './effects-nebula'
import { NEON_EFFECT } from './effects-neon'
import { fileSizeText } from './gif'
import { t, type Lang, type Season, type SeasonPlan } from './i18n'
import { categoryOf, type Kind, type Row } from './sessions'

/** 테마 그림이 있는 곳. 패널 문서(panel/index.html)에서 본 상대 경로다: 패널은 플러그인 안의 파일만 읽을 수 있다 */
export const ASSETS = '../assets/themes/'

/** 테마가 정하는 색 (한 모드). 이 열다섯에서 패널의 색 변수를 만든다 (themeVars) */
export type Palette = {
  bg: string; chip: string; chipBorder: string; text: string; muted: string
  bar: string; barText: string; tabOn: string; tabOnText: string; accent: string
  folder: string; folderBack: string; folderLine: string; button: string; buttonText: string
}
const COLOR_NAMES = ['bg', 'chip', 'chipBorder', 'text', 'muted', 'bar', 'barText', 'tabOn', 'tabOnText', 'accent', 'folder', 'folderBack', 'folderLine', 'button', 'buttonText'] as const
/** 색 열다섯을 위 순서대로 적은 한 줄 → Palette */
const colors = (line: string): Palette => Object.fromEntries(line.split(' ').map((hex, i) => [COLOR_NAMES[i], hex])) as Palette

type Names = Record<Lang, string>
const names = (en: string, ko: string, zh: string, ja: string): Names => ({ en, ko, zh, ja })

export type { Season }
type Stars = { clear: number; colors: Record<Mode, readonly [string, string]> }
export type Theme = {
  id: string
  name: Names
  colors: Record<Mode, Palette>
  /** 오른쪽 위 모서리의 장식: 그림(dark 는 어두운 모드용이 따로 있을 때), 크기(px), 모서리에서 띄우는 거리 */
  top: { file: string; dark?: string; w: number; h: number; top?: number; right?: number }
  /** 아래 가장자리의 장식: 그림, 높이(px), 가장자리에서 띄우는 거리. tile 이면 가로로 되풀이하고(center: 가운데부터) 아니면 오른쪽 아래에 한 번.
   *  wide(그림의 가로÷세로)가 있으면 패널의 폭을 꽉 채운다: 높이는 폭을 따라 늘고(h 는 그림 제 크기일 때의 높이, 그 1.5배까지), 넘치는 곳은 그림이 스스로 자른다 */
  bottom: { file: string; dark?: string; h: number; bottom?: number; right?: number; tile?: boolean; center?: boolean; wide?: number }
  /** 세션이 완료되면 하는 것과 그 이름 ("완료되면 ○○ 날리기" 스위치 하나로 켜고 끈다): 날리는 조각의 그림(file), 패널 위에 한 번 그리는 효과(effect: src/effects.ts). 둘 중 하나만 있어도 된다 */
  piece: { name: Names; file?: string; effect?: Effect }
  /** 뒤쪽 층에 까는 반짝이는 별: 아래에서 비워 둘 높이(clear, %)와 두 겹의 색. 장식 그림과 달리 패널의 빈 곳에 깔리고, 목록이 길어져도 숨지 않는다 */
  stars?: Stars
  /** 이 계절의 테마 ('계절 따라 바꾸기'에 든다) */
  season?: Season
  /** 도트 모양: 각진 모서리, 네모난 색 점, 큰 글자의 도트 글꼴, 도트 담이 */
  pixel?: true
}

const SNOWFLAKES = names('snowflakes', '눈송이', '雪花', '雪')

export const THEMES: readonly Theme[] = [
  {
    id: 'sakura', name: names('Cherry blossom', '벚꽃', '樱花', '桜'), season: 'spring',
    colors: {
      light: colors('#FFFBFC #FBF2F5 #EAD9E1 #422F3C #79606F #F5EAF0 #634B5A #FFFFFF #573C4D #945471 #F3CBD6 #D9A2B6 #905D73 #F6E2EB #814664'),
      dark: colors('#302633 #403344 #59475B #F9EDF3 #CEB8C8 #392D3C #E3CFDB #594357 #FFF6FA #E8ACC5 #E8BECB #C08CA3 #78516C #594054 #FBDDEB')
    },
    top: { file: 'sakura-top.webp', w: 101, h: 36 },
    bottom: { file: 'sakura-bottom.webp', h: 64 },
    piece: { file: 'sakura-petal.webp', name: names('petals', '꽃잎', '花瓣', '花びら') }
  },
  {
    id: 'snow', name: names('First snow', '첫눈', '初雪', '初雪'), season: 'winter',
    colors: {
      light: colors('#F3F9FF #FFFFFF #D5E5F1 #21374B #506A80 #E2EFF9 #405B72 #FFFFFF #244D6B #347195 #C6E5F7 #92C3DF #537E9C #DDEFFC #225778'),
      dark: colors('#142438 #1D324A #324B65 #E9F5FF #A9C2D9 #203750 #C1D7E9 #34516D #F3FAFF #94CDEB #A8CEE6 #709DBD #446887 #2C4965 #D0EBFC')
    },
    top: { file: 'snow-top.webp', dark: 'snow-top-dark.webp', w: 95, h: 36 },
    bottom: { file: 'snow-bottom.webp', dark: 'snow-bottom-dark.webp', h: 40, tile: true },
    piece: { file: 'snow-petal.webp', name: SNOWFLAKES }
  },
  {
    id: 'knit', name: names('Knit', '니트', '针织', 'ニット'), season: 'winter',
    colors: {
      light: colors('#FBFCF8 #F0F5F0 #D2DFD7 #183C34 #50695F #E4EEE7 #31564B #FFFFFC #21483C #356859 #B7D3C2 #81AB97 #416D5D #EEDFE8 #744360'),
      dark: colors('#102F29 #193D35 #35584D #F8FAEF #B0C9BC #21483F #E0EEE4 #385D50 #FFFFF5 #AED6C1 #BBDACA #7FAA95 #426F60 #533B50 #F8DFEE')
    },
    top: { file: 'knit-top.webp', w: 83, h: 30, top: 6, right: 10 },
    bottom: { file: 'knit-bottom.webp', h: 48, bottom: 8, tile: true, center: true },
    piece: { file: 'knit-petal.webp', name: SNOWFLAKES }
  },
  {
    id: 'hearth', name: names('Fireside', '난로', '壁炉', '暖炉'), season: 'winter',
    colors: {
      light: colors('#FFF9F6 #FFFDFC #EAD6CF #392B2A #755E59 #F6EAE6 #664A46 #FFFFFF #653C40 #874D59 #EABAA3 #C98E78 #8C594E #F3DFDE #733F4B'),
      dark: colors('#281E1D #372927 #58403C #FFF4EA #D1B8AE #43312F #ECD6CB #694849 #FFF8F3 #F0C282 #E1AE86 #B77E61 #845441 #573B3C #FFDDA8')
    },
    top: { file: 'hearth-top.webp', w: 101, h: 36 },
    bottom: { file: 'hearth-bottom.webp', h: 76, right: 8 },
    piece: { file: 'hearth-petal.webp', name: names('sparks', '불빛', '火花', '火の粉') }
  },
  {
    id: 'dot', name: names('Pixel', '도트', '像素', 'ドット'), pixel: true,
    colors: {
      light: colors('#E9F6F0 #F6FCF9 #C2DDD2 #193F38 #48695F #D2EBE0 #34594F #FFFFFF #17483D #287568 #A1D6BE #72B49E #407769 #C7E7DC #205749'),
      dark: colors('#152E2D #203E3B #385B55 #E2F6EC #A7C9BE #102625 #BADAD0 #355C55 #F1FFF9 #87D5C1 #93CCB6 #619F90 #386D63 #315952 #D7FAEE')
    },
    top: { file: 'dot-top.png', w: 90, h: 22, top: 8, right: 8 },
    bottom: { file: 'dot-bottom.png', h: 32, tile: true },
    piece: { file: 'dot-petal.png', name: names('stars', '별', '星星', '星') }
  },
  // ── SF 테마 둘. 장식은 움직이는 SVG 이고, 계절이 없다 ──
  {
    // Antigravity 가 그린 시안: 성운, 고리 행성, 가는 유성 (아래 장식은 위로 옅어지며 패널의 절반쯤까지 올라온다)
    id: 'nebula', name: names('Nebula orbit', '성운 궤도', '星云轨道', '星雲の軌道'),
    colors: {
      light: colors('#F3F2FC #FFFFFF #D6D2F0 #1E1B42 #544F80 #E5E2F8 #3B366B #FFFFFF #29225C #5B4BC4 #F0DFB0 #D1BA7D #7A6633 #E7E3FA #3D2E94'),
      dark: colors('#0D0F24 #171A38 #2E3361 #EEF0FF #ACB2DF #131630 #CCD1F2 #2C3161 #F8F9FF #C7A4FF #EAD59B #BA9F5E #695628 #262A54 #E4E6FF')
    },
    top: { file: 'nebula-top.svg', dark: 'nebula-top-dark.svg', w: 124, h: 44 },
    bottom: { file: 'nebula-bottom.svg', dark: 'nebula-bottom-dark.svg', h: 480, wide: 360 / 480 },
    piece: { name: names('shooting stars', '별똥별', '流星', '流れ星'), effect: NEBULA_EFFECT }
  },
  {
    id: 'neon', name: names('Neon city', '네온 시티', '霓虹城市', 'ネオンシティ'),
    colors: {
      light: colors('#FAF7FF #FFFFFF #DDD3F2 #2B2147 #6F628F #EEE7FB #4A3D6E #FFFFFF #3A2A66 #157F8C #D9B8F5 #B48CE0 #7A4FB0 #EFE0FA #7A2E9C'),
      dark: colors('#15122B #211C40 #3A3266 #F3EEFF #B4AAD8 #1D1838 #D6CCF2 #3A2E6B #FBF7FF #5CE1E6 #D39BFF #A56BE0 #6C3FB0 #3B2A63 #F5C6FF')
    },
    top: { file: 'neon-top.svg', dark: 'neon-top-dark.svg', w: 112, h: 40, top: 5, right: 8 },
    bottom: { file: 'neon-bottom.svg', dark: 'neon-bottom-dark.svg', h: 314, tile: true },
    piece: { name: names('neon lights', '네온 빛', '霓虹灯光', 'ネオンの光'), effect: NEON_EFFECT },
    // 도시가 있는 아래 3분의 1에는 별을 찍지 않는다
    stars: { clear: 34, colors: { light: ['#B79BE8', '#E08CCB'], dark: ['#F3EEFF', '#8FE9EE'] } }
  }
]

/** 기본(테마 없음)과 내 그림. 둘은 THEMES 에 자료가 없다 */
export const NO_THEME = 'none'
export const OWN_THEME = 'own'
/** 설정 화면의 버튼 순서 */
export const themeIds = (): string[] => [NO_THEME, ...THEMES.map((th) => th.id), OWN_THEME]
export const themeOf = (id: string): Theme | undefined => THEMES.find((th) => th.id === id)
const url = (file: string): string => `url("${ASSETS}${file}")`

// ── 고른 테마와 계절 ──────────────────────────────────────────────

export const THEME_KEY = 'theme'
/** 저장하는 값. id: 고른 테마, season: 계절 따라 바꾸기, bySeason: 계절마다 그 계절에 보일 테마(마지막에 고른 그 계절의 테마. 고른 적이 없는 계절은 없다),
 *  fall: 테마마다 '완료되면 날리기'를 껐는지(끈 것만 false 로 남는다), fit·veil: 내 그림을 놓는 방법과 진하기.
 *  bySeason 은 네 계절이 같은 모양이라, 봄·여름·가을에 테마가 늘어도 값의 모양은 그대로다 */
export type Pick = { id: string; season: boolean; bySeason: Partial<Record<Season, string>>; fall: Record<string, boolean>; fit: Fit; veil: Veil }
/** 계절의 순서. 한 해의 첫 달(1월)이 든 겨울부터다 (seasonOf 와 계절 안내의 순서) */
const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const
const seasonal = (season: Season, themes: readonly Theme[] = THEMES): Theme[] => themes.filter((th) => th.season === season)
export const DEFAULT_PICK: Pick = { id: NO_THEME, season: false, bySeason: {}, fall: {}, fit: 'top', veil: 'mid' }

/** 저장소 값 검사. 필드마다 따로 보고 틀린 것만 기본값 */
export function parsePick(v: unknown): Pick {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const fall = o.fall && typeof o.fall === 'object' ? (o.fall as Record<string, unknown>) : {}
  const bySeason = o.bySeason && typeof o.bySeason === 'object' ? (o.bySeason as Record<string, unknown>) : {}
  return {
    id: themeIds().find((id) => id === o.id) ?? DEFAULT_PICK.id,
    season: o.season === true,
    // 그 계절의 테마만 받는다
    bySeason: Object.fromEntries(SEASONS.flatMap((season) => seasonal(season).filter((th) => th.id === bySeason[season]).map((th) => [season, th.id]))),
    fall: Object.fromEntries(THEMES.filter((th) => fall[th.id] === false).map((th) => [th.id, false])),
    fit: FITS.find((f) => f === o.fit) ?? DEFAULT_PICK.fit,
    veil: VEILS.find((x) => x === o.veil) ?? DEFAULT_PICK.veil
  }
}

/** 그 달(0 = 1월, Date 의 getMonth)의 계절: 12~2월 겨울, 3~5월 봄, 6~8월 여름, 9~11월 가을 */
export const seasonOf = (month: number): Season => SEASONS[Math.floor(((month + 1) % 12) / 3)]

/** 지금 화면에 보일 테마. '계절 따라 바꾸기'가 켜져 있고 고른 것이 계절 테마면 그 달의 계절 테마다:
 *  그 계절에 고른 테마, 고른 적이 없으면 그 계절의 첫 테마, 아직 테마가 없는 계절(여름·가을)은 기본. 도트와 내 그림은 계절을 따르지 않는다.
 *  내 그림을 골랐는데 그림이 없으면 기본이다 */
export function shownTheme(pick: Pick, month: number, hasOwn = true): string {
  if (pick.id === OWN_THEME) return hasOwn ? OWN_THEME : NO_THEME
  if (!pick.season || !themeOf(pick.id)?.season) return pick.id
  const season = seasonOf(month)
  return pick.bySeason[season] ?? seasonal(season)[0]?.id ?? NO_THEME
}

/** 미리보기 버튼을 눌렀다. 누른 테마가 바로 보여야 한다: 지금 계절과 맞지 않는 테마를 고르면 '계절 따라 바꾸기'를 끈다.
 *  계절 테마를 고르면 그 계절에 보일 테마도 그것으로 바뀐다 */
export function pickTheme(pick: Pick, id: string, month: number): Pick {
  const season = themeOf(id)?.season
  const next = { ...pick, id, bySeason: season ? { ...pick.bySeason, [season]: id } : pick.bySeason }
  return shownTheme(next, month) === id ? next : { ...next, season: false }
}

/** '계절 따라 바꾸기'의 설명(i18n 의 seasonHint)에 쓸 것. 테마 목록에서 만들어, 테마를 더해도 설명의 글자를 고치지 않는다:
 *  테마가 하나인 계절은 그 테마의 이름, 여럿인 계절은 고른 것이 보이므로 null, 테마가 없는 계절은 plain */
export function seasonPlan(lang: Lang, themes: readonly Theme[] = THEMES): SeasonPlan {
  const filled = SEASONS.filter((season) => seasonal(season, themes).length)
  return {
    shown: filled.map((season) => [season, seasonal(season, themes).length > 1 ? null : seasonal(season, themes)[0].name[lang]] as const),
    plain: SEASONS.filter((season) => !filled.includes(season))
  }
}

export const toggleSeason = (pick: Pick): Pick => ({ ...pick, season: !pick.season })
/** 그 테마에서 완료되면 조각을 날리는가 (끄지 않았으면 날린다) */
export const fallOn = (pick: Pick, id: string): boolean => !!themeOf(id) && pick.fall[id] !== false
export const toggleFall = (pick: Pick, id: string): Pick => ({ ...pick, fall: { ...pick.fall, [id]: !fallOn(pick, id) } })
/** 그림을 새로 넣었을 때의 놓는 방법: 작은 정사각형이면 무늬 반복, 아니면 위에 맞추기 */
export const fitFor = (w: number, h: number): Fit => (tileFits(w, h) ? 'tile' : 'top')

// ── 색과 CSS ──────────────────────────────────────────────

const rgba = (hex: string, alpha: number): string => `rgba(${rgbOf(hex).join(',')},${alpha})`

/** 테마의 색에서 패널의 색 변수를 만든다 (패널 CSS 의 COLORS 가운데 테마가 바꾸는 것). 상태 색은 없다 */
export function themeVars(p: Palette, mode: Mode): Record<string, string> {
  return {
    '--orca-background': p.bg, '--orca-foreground': p.text, '--orca-muted-foreground': p.muted,
    '--chip': p.chip, '--chip-hover': mixHex(p.chip, p.accent, 5), '--chip-fg': p.text, '--muted': p.muted, '--chip-border': p.chipBorder,
    '--shadow': mode === 'dark' ? '0 2px 8px rgba(0,0,0,.2)' : `0 1px 3px ${rgba(p.text, 0.07)}`,
    '--bar': p.bar, '--bar-fg': p.barText, '--tab-on': p.tabOn, '--tab-on-fg': p.tabOnText, '--tab-on-shadow': 'none', '--tab-hover': rgba(p.accent, 0.08),
    '--pj-bg': p.button, '--pj-fg': p.buttonText, '--cl-open-bg': p.button, '--cl-open-fg': p.buttonText,
    '--fd': p.folder, '--fd-back': p.folderBack, '--fd-line': p.folderLine
  }
}

/** 테마가 보고 있는 곳의 색에 주는 것 (custom.ts 의 viewCss): 바뀐 칩 색·글자색, 패널 바탕, 강조색과 섞는 양 */
export function themeView(theme: Theme): ViewLook {
  const of = (mode: Mode, mix: number): ViewLook[Mode] => {
    const [p, v] = [theme.colors[mode], themeVars(theme.colors[mode], mode)]
    return { base: { '--chip': v['--chip'], '--chip-hover': v['--chip-hover'], '--chip-fg': v['--chip-fg'], '--muted': v['--muted'], '--pj-fg': v['--pj-fg'] }, bg: p.bg, accent: [p.accent, p.accent], mix }
  }
  return { light: of('light', 10), dark: of('dark', 14) }
}

/** 도트 글꼴 (Galmuri11, SIL OFL 1.1: assets/themes/fonts/OFL.txt). 도트 테마의 CSS 에만 있어, 그 테마를 쓸 때에만 읽는다.
 *  굵은 글꼴 파일에는 한글·라틴만 있다 → 그 글자에만 쓰고(unicode-range), 가나·한자는 보통 굵기 파일로 그린다.
 *  읽지 못하면 뒤에 적은 보통 글꼴로 보인다 (font-display:swap 이라 읽는 동안에도 글자가 보인다) */
const FONT = 'Galmuri11'
const BOLD_RANGE = 'U+20-FF,U+2010-204B,U+20A3-20BD,U+2103-2193,U+2460-2709,U+2753-2793,U+2800-28FF,U+3000-301C,U+3131-3164,U+3200-32A8,U+3303-33DD,U+AC00-D7A3,U+FE10-FE30,U+FF01-FF60,U+FFE0-FFFD'
const face = (file: string, weight: number, more = ''): string =>
  `@font-face{font-family:"${FONT}";src:${url(`fonts/${file}`)} format("woff2");font-weight:${weight};font-display:swap${more}}`
/** 도트 글꼴로 쓰는 큰 글자: 제목·탭·상태·이름. 둘째 줄·설명·미리보기 같은 작은 글씨는 보통 글꼴로 둔다 (작으면 도트 글꼴이 잘 읽히지 않는다) */
const BIG_TEXT = '.tab,.name,.st,.sec,.gn,.mkn,.cl-head,.cl-name,.set-head,#set h4,#set h5,#set .lbl,#set .th,.ord li span'
/** 도트 리본: 도트 담이와 같은 격자(28칸)에 그린 그림을 담이 머리 왼쪽 위에 맞춰 놓는다. 직접 넣은 캐릭터의 리본은 그대로다 */
const DOT_BOW = { file: 'dot-bow.png', w: 11, h: 7, x: 2, y: 5 }
const GRID = 28

function pixelCss(): string {
  const bow = DOT_BOW
  return (
    face('Galmuri11.woff2', 400) + face('Galmuri11-Bold.woff2', 700, `;unicode-range:${BOLD_RANGE}`) +
    `${BIG_TEXT}{font-family:"${FONT}",var(--orca-font-sans,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif);font-size:12px;-webkit-font-smoothing:none}` +
    '.tab,.sec,.st,.cl-head{font-weight:700}' +
    // 모서리: 깎은 모서리를 그릴 수 있으면 4px 를 깎고, 아니면 네모로 둔다 (둥글게 남지 않게)
    'body{--r:0px;--r-in:0px}@supports (corner-shape:notch){body{--r:4px;--r-in:2px}.chip,#tabs,.tab,.ok,.gc>span,.cl-open,.pv,#set .th,#set .opt,.sizes{corner-shape:notch}}' +
    '.chip{border-width:2px}.tab i,.gc i,.ord li i{border-radius:0;width:6px;height:6px}#set .sw,#set .sw::after{border-radius:0}' +
    '.lt-top,.lt-bot,.lt-fall img,.art image,.fa image,.th i span{image-rendering:pixelated}.lt-fall img{width:16px;animation:none}' +
    `.rb:not(.own){--bx:${(bow.x + bow.w / 2) / GRID};--by:${(bow.y + bow.h / 2) / GRID}}.rb:not(.own) svg{display:none}` +
    `.rb:not(.own) i{width:calc(var(--art,28px)*${bow.w}/${GRID});height:calc(var(--art,28px)*${bow.h}/${GRID});background:${url(bow.file)} 0 0/100% 100%;image-rendering:pixelated}`
  )
}

/** 밤하늘의 별: 뒤쪽 층(#lt)의 앞뒤 두 겹에 작은 점을 찍고, 두 겹이 엇갈려 밝아졌다 어두워진다 (반짝임).
 *  자리는 별을 까는 칸 크기의 %라 어떤 크기에서도 고르게 퍼진다. 점은 [가로 %, 세로 %, 크기 px] */
const STARS: readonly (readonly [number, number, number][])[] = [
  [[6, 9, 1.4], [19, 31, 1], [28, 14, 1.2], [37, 52, 1], [44, 6, 1.6], [53, 38, 1.2], [61, 71, 1], [68, 21, 1.4], [77, 47, 1], [84, 12, 1.2], [91, 63, 1.4], [13, 68, 1.2], [96, 33, 1], [48, 84, 1.2], [24, 90, 1]],
  [[10, 44, 1.2], [16, 17, 1], [33, 77, 1.4], [41, 27, 1], [57, 12, 1.2], [64, 55, 1.6], [72, 86, 1], [80, 29, 1.2], [88, 79, 1], [94, 8, 1.4], [3, 58, 1], [50, 62, 1], [29, 41, 1.6]]
]
const starDots = (dots: readonly (readonly [number, number, number])[], color: string): string =>
  dots.map(([x, y, size]) => `radial-gradient(${size}px ${size}px at ${x}% ${y}%,${color} 98%,transparent)`).join(',')
function starsCss(stars: Stars): string {
  return (
    perMode((mode, root) => `${root} #lt{--lt-star:${stars.colors[mode][0]};--lt-star2:${stars.colors[mode][1]}}`) +
    `#lt::before,#lt::after{content:"";position:absolute;inset:0 0 ${stars.clear}% 0}` +
    `#lt::before{background:${starDots(STARS[0], 'var(--lt-star)')};animation:ltStar 3.6s ease-in-out infinite alternate}` +
    `#lt::after{background:${starDots(STARS[1], 'var(--lt-star2)')};animation:ltStar 5.2s ease-in-out -2s infinite alternate}` +
    '@keyframes ltStar{from{opacity:.2}to{opacity:1}}@media (prefers-reduced-motion:reduce){#lt::before,#lt::after{animation:none}}'
  )
}

/** 리본의 테두리 색. 밝은 테마의 옅은 칩(벚꽃의 분홍 칩) 위에서도 분홍 리본이 구분되게 리본 가장자리에 긋는다 */
export const BOW_EDGE = '#B8295F'

/** 한 테마의 CSS. 패널이 본 스타일 뒤의 <style> 에 넣는다.
 *  색 변수는 <body> 에 둔다: <html> 의 --orca-* 는 Orca 가 넣고 바꾸는 값이라 건드리지 않고, 그 아래에서만 덮는다.
 *  장식은 화면에 고정된 뒤쪽 층(#lt, 틀은 패널 CSS)이라 <body> 의 바탕을 비워 보이게 한다 */
export function themeCss(theme: Theme): string {
  let css = CSS_MADE.get(theme)
  if (css === undefined) CSS_MADE.set(theme, (css = makeCss(theme)))
  return css
}
/** 만들어 둔 테마 CSS. 패널은 그릴 때마다 지금 테마의 CSS 를 묻는다 (lookOf) → 같은 글자를 다시 잇지 않는다 */
const CSS_MADE = new WeakMap<Theme, string>()
function makeCss(theme: Theme): string {
  const vars = (mode: Mode) => Object.entries(themeVars(theme.colors[mode], mode)).map(([k, v]) => `${k}:${v}`).join(';')
  const [top, bot] = [theme.top, theme.bottom]
  const px = (name: string, v: number | undefined) => (v ? `;${name}:${v}px` : '')
  return (
    perMode((mode, root) => `${root}{background:${theme.colors[mode].bg}}${root} body{${vars(mode)}}`) +
    'body{background:transparent}' +
    `.lt-top{background-image:${url(top.file)};width:${top.w}px;height:${top.h}px${px('top', top.top)}${px('right', top.right)}}` +
    (top.dark ? `${MODE_ROOT.dark} .lt-top{background-image:${url(top.dark)}}` : '') +
    `.lt-bot{background-image:${url(bot.file)};height:${bot.h}px${px('bottom', bot.bottom)}${px('right', bot.right)}${bot.tile ? ';background-repeat:repeat-x' : ''}${bot.center ? ';background-position:50% 100%' : ''}${bot.wide ? `;width:100%;height:auto;aspect-ratio:${bot.wide};max-height:${wideMax(bot.h)}px;background-size:100% 100%` : ''}}` +
    (bot.dark ? `${MODE_ROOT.dark} .lt-bot{background-image:${url(bot.dark)}}` : '') +
    `${MODE_ROOT.light} .rb svg [fill^="url"]{stroke:${BOW_EDGE};stroke-width:1.2px}` +
    // 밝은 모드에서는 테마의 바탕이 흰색보다 짙어 상태 글자가 기본 테마에서보다 흐려진다 → 알약을 흰 바탕에 물들인 색으로
    `${MODE_ROOT.light} ${pillCss('#fff')}` +
    (theme.pixel ? pixelCss() : '') +
    (theme.stars ? starsCss(theme.stars) : '') +
    (theme.piece.effect?.css ?? '')
  )
}

/** 폭을 채우는 아래 장식의 가장 큰 높이: 그림 제 크기일 때 높이의 1.5배 */
export const wideMax = (h: number): number => Math.round(h * 1.5)

/** 아래 장식이 차지하는 높이(px): 목록이 이 안으로 내려오면 장식을 숨긴다 */
export const decorRoom = (theme: Theme): number => theme.bottom.h + (theme.bottom.bottom ?? 0) + 8

/** 아래 장식을 얼마나 내릴지. 목록의 끝(end, 문서 위에서부터의 px)이 화면 높이(view)에서 장식의 자리(room)를 침범한 만큼 내리고,
 *  반 넘게 가렸으면 아예 숨긴다 (hidden). 목록이 화면보다 길면 늘 숨는다 */
export function bottomDip(end: number, view: number, room: number): { dip: number; hidden: boolean } {
  const dip = Math.max(0, Math.round(room - (view - end)))
  return { dip, hidden: dip > room * 0.5 }
}

// ── 지금 화면의 모습 ──────────────────────────────────────────────

const states = ['waiting', 'stopped', 'done', 'working', 'idle'] as const
/** 도트 그림 다섯 장(상태마다)을 SVG 로 감싼 캐릭터: <img> 가 아니라서 내 캐릭터로 치지 않고(상태 표시·동그라미 없음), 담이처럼 칩과 폴더에 놓인다 */
const pixelArt = (kind: 'dam' | 'face', size: number): Art => ({
  name: `dot-${kind}`,
  ...(Object.fromEntries(states.map((s) => [s, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><image href="${ASSETS}dot-${kind}-${s}.png" width="${size}" height="${size}"/></svg>`])) as Record<Kind, string>)
})
const PIXEL_DAMS: Dams = { chip: pixelArt('dam', GRID), face: pixelArt('face', 16) }

/** 화면에 보이는 모습 하나: 넣을 CSS, 보고 있는 곳의 색에 줄 것, 뒤쪽 층에 넣을 장식, 담이, 아래 장식의 자리, 날릴 조각 */
export type Look = { id: string; css: string; view?: ViewLook; layer: string; dams: Dams; room: number; piece?: string; effect?: Effect }
const PLAIN: Look = { id: NO_THEME, css: '', layer: '', dams: PLAIN_DAMS, room: 0 }

/** 그 테마의 모습. 기본은 아무것도 넣지 않는다 (0.27 까지의 화면 그대로). own: 넣어 둔 내 그림 */
export function lookOf(id: string, pick: Pick, own: Backdrop | null): Look {
  if (id === OWN_THEME && own) return { ...PLAIN, id, css: ownCss(own, pick.fit, pick.veil), view: ownView(own), layer: '<div class="lt-own"></div><div class="lt-veil"></div>' }
  const theme = themeOf(id)
  if (!theme) return PLAIN
  const on = fallOn(pick, id)
  return {
    id, css: themeCss(theme), view: themeView(theme), layer: '<div class="lt-bot"></div><div class="lt-top"></div>',
    dams: theme.pixel ? PIXEL_DAMS : PLAIN_DAMS, room: decorRoom(theme), piece: on && theme.piece.file ? `${ASSETS}${theme.piece.file}` : undefined,
    // 효과는 있는 테마에서만 싣는다 (없는 테마의 모습은 0.28 과 같은 모양이다)
    ...(on && theme.piece.effect ? { effect: theme.piece.effect } : {})
  }
}

// ── 완료되면 날리기 ──────────────────────────────────────────────

/** 목록의 줄마다 지금 분류 (다음 목록과 견주려고 둔다) */
export const kindsOf = (rows: readonly Row[]): Map<string, Kind> => new Map(rows.map((r) => [r.key, categoryOf(r)]))

/** 방금 완료로 바뀐 세션이 있는가: 앞 목록에서 작업 중·승인이던 같은 줄이 이번 목록에서 완료다.
 *  처음 받은 목록(before 없음)의 완료, 그대로인 목록(다시 그리기, 같은 목록이 또 옴), 확인함·멈춤에서 완료가 된 줄은 아니다.
 *  몇 개가 한꺼번에 끝나도 답은 하나다 (한 번만 날린다) */
export function finishedNow(before: ReadonlyMap<string, Kind> | undefined, rows: readonly Row[]): boolean {
  if (!before) return false
  return rows.some((r) => categoryOf(r) === 'done' && ['working', 'waiting'].includes(before.get(r.key) ?? ''))
}

/** 날리는 조각 하나의 길: 시작하는 곳(left, px), 옆으로·아래로 가는 거리(x·y, px), 걸리는 시간과 기다리는 시간(초) */
export type Flight = { left: number; x: number; y: number; seconds: number; wait: number }
/** 조각 열여섯 개가 오른쪽 위에서 왼쪽 아래로 흩어져 내려간다 (패널 크기에 맞춘다). random 은 0 이상 1 미만 */
export function flights(width: number, height: number, random: () => number = Math.random, count = 16): Flight[] {
  return Array.from({ length: count }, () => ({
    left: Math.round(width * (0.35 + random() * 0.65)),
    x: -Math.round(40 + random() * width * 0.45),
    y: Math.round(height * (0.75 + random() * 0.25)),
    seconds: Math.round((2.6 + random() * 1.6 + height / 900) * 100) / 100,
    wait: Math.round(random() * 110) / 100
  }))
}

// ── 설정 화면의 테마 칸 ──────────────────────────────────────────────

/** 테마 이름 (기본·내 그림은 화면 글자에, 나머지는 테마 자료에 있다) */
export function themeName(id: string, lang: Lang): string {
  const m = t(lang)
  return id === OWN_THEME ? m.themeOwn : (themeOf(id)?.name[lang] ?? m.themeNone)
}

/** 미리보기 버튼 하나: 테마의 바탕색 위에 아래 장식. 기본은 회색 줄 셋, 내 그림은 넣은 그림(없으면 +) */
function previewHtml(id: string, own: boolean): string {
  const theme = themeOf(id)
  if (!theme) return id === OWN_THEME ? (own ? '<i class="own"></i>' : '<i><em>+</em></i>') : '<i><u></u><u></u><u></u></i>'
  const b = theme.bottom
  // 폭을 채우는 장식(wide)은 미리보기 칸에도 꽉 채운다 (칸의 높이 44px). 나머지는 높이의 절반쯤으로 줄여 아래에 놓는다
  return `<i><span${b.tile ? ' class="rep"' : b.wide ? ' class="fill"' : ''} style="--im-l:${esc(url(b.file))};--im-d:${esc(url(b.dark ?? b.file))};height:${b.wide ? 44 : Math.round(Math.max(26, b.h * 0.47))}px${b.right ? `;right:${b.right}px` : ''}"></span></i>`
}

/** 내 그림 칸: 넣은 그림과 고르기·빼기(폴더 속 그림 칸과 같은 모양), 놓는 방법과 권장 크기, 크기가 맞지 않을 때의 안내, 진하기.
 *  note: 지금 알릴 말 (busy 는 진행 안내, 아니면 오류) */
function ownBoxHtml(pick: Pick, own: Backdrop | null, lang: Lang, note: Note | null): string {
  const m = t(lang)
  const advice = own && adviceOf(own, pick.fit)
  const said = advice && (advice.kind === 'narrow' || advice.kind === 'shrunk' ? m.ownAdvice[advice.kind](advice.n as number, OWN_WIDTH) : m.ownAdvice[advice.kind])
  return (
    `<div class="ownbox"><div class="slot wide${own ? ' own' : ''}" data-backdrop>` +
    `<span class="thumb${own ? ' own' : ''}"></span><b class="lbl">${esc(own ? own.name || m.themeOwn : m.ownDrop)}</b>` +
    `<span class="acts"><button type="button" data-own="pick" aria-label="${esc(`${m.themeOwn}: ${m.choose}`)}">${esc(m.choose)}</button>` +
    (own ? `<button type="button" class="clr" data-own="clear" aria-label="${esc(`${m.themeOwn}: ${m.clear}`)}">${esc(m.clear)}</button>` : '') +
    `</span><small>${esc(own ? m.ownInfo(own.w, own.h, fileSizeText(Math.round(own.url.length * 0.75))) : m.ownTypes)}</small></div>` +
    (note ? (note.busy ? `<p role="status">${esc(note.text)}</p>` : `<p class="bad" role="alert">${esc(note.text)}</p>`) : '') +
    `<h5>${esc(m.ownFitTitle)}</h5>${choiceHtml('fit', FITS, pick.fit, m.ownFit, m.ownFitTitle)}<p>${esc(m.ownGuide[pick.fit])}</p>` +
    (advice ? `<p class="${advice.good ? 'good' : 'warn'}">${esc(said as string)}</p>` : '') +
    `<h5>${esc(m.ownVeilTitle)}</h5>${choiceHtml('veil', VEILS, pick.veil, m.ownVeil, m.ownVeilTitle)}<p>${esc(m.ownLocal)}</p></div>`
  )
}

/** 설정 화면 맨 위의 '테마' 칸: 미리보기 버튼 일곱(세 칸 격자), 계절 때문에 고른 것과 보이는 것이 다를 때의 한 줄,
 *  보이는 테마의 '완료되면 날리기' 스위치, 계절 테마를 골랐을 때의 '계절 따라 바꾸기' 스위치, 내 그림을 골랐을 때의 그림 칸 */
export function themeSectionHtml(pick: Pick, month: number, own: Backdrop | null, lang: Lang, note: Note | null = null): string {
  const m = t(lang)
  const shown = shownTheme(pick, month, !!own)
  const buttons = themeIds().map((id) => {
    const p = themeOf(id)?.colors
    return `<button type="button" class="th" data-theme="${id}" aria-pressed="${id === pick.id}"${p ? ` style="--sw-l:${p.light.bg};--sw-d:${p.dark.bg}"` : ''}>${previewHtml(id, !!own)}${esc(themeName(id, lang))}</button>`
  }).join('')
  const inSeason = !!themeOf(pick.id)?.season
  const piece = themeOf(shown)?.piece.name[lang]
  return (
    `<section aria-labelledby="themeT"><h4 id="themeT">${esc(m.themeTitle)}</h4><p>${esc(m.themeHint)}</p><div class="th-row">${buttons}</div>` +
    (inSeason && shown !== pick.id ? `<p class="th-now">${esc(m.seasonNow(m.season[seasonOf(month)], themeName(shown, lang)))}</p>` : '') +
    (piece ? switchHtml(`data-fall="${shown}"`, 'fall', fallOn(pick, shown), m.fallLabel(piece), m.fallHint) : '') +
    (inSeason ? switchHtml('data-season=""', 'season', pick.season, m.seasonLabel, m.seasonHint(seasonPlan(lang))) : '') +
    (pick.id === OWN_THEME ? ownBoxHtml(pick, own, lang, note) : '') +
    `</section>`
  )
}
