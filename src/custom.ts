// 내 캐릭터: 사용자가 올린 그림으로 담이를 바꾼다 (순수 함수, DOM 을 쓰지 않아 Node 테스트가 된다).
// 그림은 패널이 128px PNG/JPEG data URL 로 줄여 플러그인 저장소(storage:own)에 칸마다 따로(character.<칸>) 둔다.
// GIF 는 한도 안이면 줄이지 않고 원본 그대로 둔다 (움직임이 남는다, #8). 넘으면 움직이는 WebP 로 줄인다 (gif.ts, #11).
// 저장 한도(MAX_SAVE_CHARS)가 칸 하나에만 걸리고, 칸마다 따로 쓰니 연달아 올려도 서로 덮지 않는다. 밖으로 보내지 않는다.
// 올린 SVG 도 패널에서 PNG 로 바꿔 저장하므로, 화면에는 <img> 로만 그린다 (그림 안의 스크립트가 돌 수 없다).
// 폴더 속 그림(0.24): 워크스페이스 묶음의 폴더에 넣는 그림 한 장. 같은 저장소에 칸 하나(character.folder)를 더 쓴다.
import { DAM, type Art } from './characters'
import { artHtml, choiceHtml, esc, EYE } from './chips'
import { blend, contrast, hexOf, readable, rgbOf, type Rgb } from './color'
import { folderHtml, folderPicture, layoutSectionHtml, type ListLayout } from './groups'
import { t, type Lang } from './i18n'
import { isDefaultOrder, type Kind } from './sessions'

/** 'all' 은 다섯 상태에 함께 쓰는 그림, 나머지는 그 상태에서만 쓰는 그림 */
export const SLOTS = ['all', 'waiting', 'stopped', 'done', 'working', 'idle'] as const
export type Slot = (typeof SLOTS)[number]
/** 폴더 속 그림 칸. 넣으면 모든 폴더가 상태와 상관없이 이 그림을 쓴다. 칩의 캐릭터와는 상관없다.
 *  SLOTS 에 넣지 않고 따로 둔다: 0.23 까지의 여섯 칸과 그 저장 키는 그대로이고, 0.23 으로 되돌리면 이 키만 읽히지 않는다 */
export const FOLDER_SLOT = 'folder'
/** 그림을 넣을 수 있는 모든 칸 (저장·되돌리기·다시 읽기의 대상) */
export const PICTURE_SLOTS = [...SLOTS, FOLDER_SLOT] as const
export type PictureSlot = (typeof PICTURE_SLOTS)[number]
/** 그림 칸에 지금 알릴 말: busy 는 진행 안내, 아니면 오류 */
export type Note = { text: string; busy: boolean }
export type CustomArt = Partial<Record<PictureSlot, string>>
export const keyOf = (s: PictureSlot): string => `character.${s}`
export const isCharacterKey = (key: string): boolean => PICTURE_SLOTS.some((s) => keyOf(s) === key)

/** 일곱 칸을 한꺼번에 읽는다 (칸 이름 → 저장된 값). 읽지 못한 칸은 없는 것으로 친다.
 *  패널은 이 읽기 전체를 latestRead 로 감싼다: 읽기가 겹쳤을 때 늦게 온 옛 응답이 방금 뺀 그림을 되살리지 않게 */
export async function readSlots(get: (key: string) => Promise<unknown>): Promise<Record<PictureSlot, unknown>> {
  const got = {} as Record<PictureSlot, unknown>
  await Promise.all(PICTURE_SLOTS.map(async (s) => {
    got[s] = await get(keyOf(s)).catch(() => null)
  }))
  return got
}

/** 저장된 그림을 읽을 때의 길이 한도 (저장소 값 하나 한도 256KiB 안) */
export const MAX_IMAGE_CHARS = 200_000
/** 새로 저장할 때의 길이 한도. 패널이 Orca 에 보내는 요청 하나는 64KiB 까지라, 저장소 한도보다 먼저 걸린다
 *  (Orca 1.4.320 에서 잰 값: storage.set 의 값 65,429자까지, 넘으면 too_large. #11). 칸 이름과 요청 모양의 몫을 남긴다 */
export const MAX_SAVE_CHARS = 60_000
/** 올린 그림을 줄여 저장하는 한 변 길이(px). '훨씬 크게'(64px)까지는 2배 화면에서도 선명하고,
 *  '가장 크게'(80px)는 2배 화면에서 조금 늘려 그린다 (#13). 안내 문구의 권장 크기와 같다 */
export const PICTURE_PX = 128
/** 줄인 GIF 의 한 변 길이(px). '아주 크게'(48px)를 2배 화면에 그리는 크기이고, 그보다 크면 조금 늘려 그린다. 장면이 많아 멈춘 그림보다 작게 한다 */
export const MOVING_PX = 96
const DATA_URL = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/

export function isImageDataUrl(v: unknown): v is string {
  return typeof v === 'string' && v.length <= MAX_IMAGE_CHARS && DATA_URL.test(v)
}

/** 올린 GIF 를 줄이지 않고 그대로 저장할 수 있는가: GIF 이고, 한도 안의 GIF data URL 일 때만.
 *  canvas 로 줄이면 첫 장면만 남으므로, 넘는 것은 gif.ts 가 장면마다 줄인다. 정사각형이 아니어도 화면에서 object-fit:cover 로 채운다 */
export function keepsGif(type: string, dataUrl: unknown): dataUrl is string {
  return type === 'image/gif' && isImageDataUrl(dataUrl) && dataUrl.length <= MAX_SAVE_CHARS && dataUrl.startsWith('data:image/gif;')
}

/** 저장소에서 칸마다 읽은 값({칸: 값})을 검사한다. 쓸 그림이 하나도 없으면 null (담이) */
export function parseCustom(v: unknown): CustomArt | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const out: CustomArt = {}
  for (const s of PICTURE_SLOTS) {
    const img = (v as Record<string, unknown>)[s]
    if (isImageDataUrl(img)) out[s] = img
  }
  return Object.keys(out).length ? out : null
}

/** 그림 값은 검사를 거친 data URL 이라 바뀌는 글자가 없지만, 속성에 넣는 값이므로 이스케이프도 한다 */
const img = (src: string) => `<img src="${esc(src)}" alt="" draggable="false">`

/** 칩에 그릴 캐릭터. 상태 그림 → 공통 그림 → 담이 순서로 고른다 (폴더 속 그림은 칩에 쓰지 않는다).
 *  dam: 그림을 넣지 않은 상태에 쓰는 담이. 테마가 담이를 바꾸면 그 담이다 (도트 테마의 도트 담이, themes.ts) */
export function artOf(custom: CustomArt | null, dam: Art = DAM): Art {
  if (!custom) return dam
  const pick = (s: Exclude<Slot, 'all'>) => {
    const src = custom[s] ?? custom.all
    return src ? img(src) : dam[s]
  }
  return { name: 'custom', waiting: pick('waiting'), stopped: pick('stopped'), done: pick('done'), working: pick('working'), idle: pick('idle') }
}

/** 폴더에 넣을 그림 (상태마다, 폴더 틀 없이): 폴더 속 그림이 있으면 상태와 상관없이 그 그림,
 *  없으면 칩과 같은 그림(내 캐릭터의 그 상태 그림 → 공통 그림 → 담이). 담이만 얼굴에 맞춰 자른다 (folderPicture).
 *  face: 테마가 담이를 바꿨을 때 폴더에 넣는 얼굴 그림 (이미 얼굴만 있는 그림이다) */
export function folderArtOf(custom: CustomArt | null, face: Art = DAM): Art {
  const base = artOf(custom, face)
  // 검사를 거치지 않은 값이 넘어와도 그림 data URL 이 아니면 쓰지 않는다
  const own = isImageDataUrl(custom?.folder) ? img(custom.folder) : null
  const pick = (s: Exclude<Slot, 'all'>) => folderPicture(own ?? base[s])
  return { name: 'folder', waiting: pick('waiting'), stopped: pick('stopped'), done: pick('done'), working: pick('working'), idle: pick('idle') }
}

/** 그림을 넣지 않은 곳에 쓰는 담이 한 쌍: 칩의 담이(chip)와 폴더에 넣는 얼굴(face). 도트 테마가 바꾼다 (themes.ts 의 lookOf) */
export type Dams = { chip: Art; face: Art }
export const PLAIN_DAMS: Dams = { chip: DAM, face: DAM }

/** 그 칸의 그림을 자르지 않고 통째로 저장하는가. 폴더 속 그림만 그렇다 (칩의 여섯 칸은 동그랗게 보여서 가운데 정사각형으로 자른다) */
export const keepsWhole = (slot: PictureSlot): boolean => slot === FOLDER_SLOT

/** 그림을 자르지 않고 줄인 크기: 비율을 지켜 긴 쪽이 px 가 되게 한다 (canvas 크기). 크기를 모르면 정사각형 */
export function containSize(w: number, h: number, px: number): { w: number; h: number } {
  const long = Math.max(w, h)
  if (!(long > 0)) return { w: px, h: px }
  return { w: Math.max(1, Math.round((w * px) / long)), h: Math.max(1, Math.round((h * px) / long)) }
}

/** 그림 크기를 정사각형 가운데로 자르는 원본 좌표 (canvas drawImage 용) */
export function coverCrop(w: number, h: number): { sx: number; sy: number; size: number } {
  const size = Math.min(w, h)
  return { sx: Math.round((w - size) / 2), sy: Math.round((h - size) / 2), size }
}

/** 칸마다 가장 나중에 시킨 일을 가린다. 번호는 시킨 차례대로 커진다.
 *  take 는 이 일이 칸을 맡는다는 뜻이고, 더 나중 일이 이미 맡았으면 false. 거절된 파일은 take 하지 않아 하던 일이 이어진다 */
export function slotJobs(): { next(): number; take(slot: PictureSlot, job: number): boolean; isLast(slot: PictureSlot, job: number): boolean; isOlder(slot: PictureSlot, job: number): boolean } {
  let count = 0
  const last: Partial<Record<PictureSlot, number>> = {}
  const isOlder = (slot: PictureSlot, job: number) => job < (last[slot] ?? 0)
  return {
    next: () => ++count,
    take(slot, job) {
      if (isOlder(slot, job)) return false
      last[slot] = job
      return true
    },
    isLast: (slot, job) => last[slot] === job,
    isOlder
  }
}

/** 칩의 캐릭터 크기. 보통은 예전부터 쓰던 크기 그대로다.
 *  이름은 저장소에 남는 값이라 바꾸지 않는다: 보통·크게·아주 크게는 0.22 까지의 값 그대로이고, 더 큰 두 단계는 뒤에(#13), 작게는 앞에 붙였다 */
export const SIZES = ['small', 'normal', 'large', 'xlarge', 'xxlarge', 'xxxlarge'] as const
export type Size = (typeof SIZES)[number]
export const SIZE_KEY = 'size'
export const SIZE_PX: Record<Size, number> = { small: 22, normal: 28, large: 36, xlarge: 48, xxlarge: 64, xxxlarge: 80 }

/** 저장소 값 검사. 모르는 값은 보통 */
export function parseSize(v: unknown): Size {
  return SIZES.find((s) => s === v) ?? 'normal'
}

/** 목록도 촘촘하게 그리는가 (패널 CSS 의 .compact: 폴더 그림과 칩의 위아래 여백이 준다). 작게만 그렇다:
 *  칩의 높이는 글자 두 줄이 정해서, 캐릭터만 줄이면 목록이 짧아지지 않아 보통과 거의 같아 보인다 */
export const compactList = (size: Size): boolean => size === 'small'

/** 크기에 맞춘 CSS(Cascading Style Sheets) 변수. 내 그림의 상태 표시(badge)도 같은 비율(그림 28px 에 표시 12px·글자 8px)로 맞춘다 */
export function sizeVars(size: Size): Record<'--art' | '--badge' | '--badge-font', string> {
  const px = SIZE_PX[size]
  return { '--art': `${px}px`, '--badge': `${Math.round((px * 12) / 28)}px`, '--badge-font': `${Math.round((px * 8) / 28)}px` }
}

/** 설정 화면의 '캐릭터 크기' 부분: 여섯 단계 중 하나를 고르고 (지금 크기만 눌린 상태), 바로 아래 미리보기 칩으로 그 크기를 본다 (#13).
 *  설정 화면에서는 목록이 숨어 있어, 미리보기가 없으면 목록으로 돌아가야 고른 크기가 보인다.
 *  미리보기는 목록의 칩과 같은 클래스(.chip·.art)로 그려 크기·모양이 같고, 지금 쓰는 캐릭터(작업 중 그림)를 보여 준다.
 *  누르는 곳이 아니라서 data-open·tabindex 가 없고, 화면 낭독기에는 눌린 버튼이 크기를 알리므로 읽히지 않게 한다 */
export function sizeSectionHtml(size: Size, custom: CustomArt | null, lang: Lang, dam: Art = DAM): string {
  const m = t(lang)
  // data-label: 굵은 글씨일 때의 너비를 미리 차지하는 데 쓴다 (패널 CSS 의 .sizes.fit button::after)
  const buttons = SIZES.map((s) => `<button type="button" data-size="${s}" aria-pressed="${s === size}" data-label="${esc(m.size[s])}">${esc(m.size[s])}</button>`).join('')
  const demo =
    `<div class="size-demo" aria-hidden="true"><div class="chip st-working">${artHtml(artOf(custom, dam).working)}` +
    `<span class="body"><span class="line"><span class="name">${esc(m.sizeDemo)}</span></span>` +
    `<span class="sub"><span class="ws">${esc(m.size[size])}</span><span class="rest">&nbsp;· ${SIZE_PX[size]}px</span></span></span>` +
    `<span class="side"><span class="st">${esc(m.state.working)}</span></span></div></div>`
  return (
    `<section aria-labelledby="sizeT"><h4 id="sizeT">${esc(m.sizeTitle)}</h4>` +
    `<div class="sizes fit">${buttons}</div>${demo}</section>`
  )
}

/** 보고 있는 워크스페이스의 강조색 (#7). 칩 배경(섞는 양은 진하기)·눈·굵은 워크스페이스 이름에 쓴다. 상태 색은 그대로 */
export const VIEW_KEY = 'view'
export const VIEW_COLORS = ['cyan', 'blue', 'violet', 'pink', 'orange', 'yellow', 'green', 'gray'] as const
export type ViewColor = (typeof VIEW_COLORS)[number]
export const STRENGTHS = ['soft', 'normal', 'strong'] as const
export type Strength = (typeof STRENGTHS)[number]
/** color: 프리셋 이름, 또는 직접 고른 색 '#rrggbb'(소문자).
 *  picked: 사용자가 색을 직접 골랐다 (견본을 누르거나 직접 고르기 창에서). 기본 색인 청록을 눌러 고른 것과 한 번도 고르지 않은 것을 가른다:
 *  고르지 않았을 때만 패널 테마의 색을 쓴다 (viewCss). 0.27 까지 저장된 값에는 이 표시가 없어, 그때의 청록은 고르지 않은 것으로 본다 */
export type View = { color: ViewColor | string; strength: Strength; picked?: true }
export const DEFAULT_VIEW: View = { color: 'cyan', strength: 'normal' }

/** 테마별 [배경에 섞는 색, 눈·이름 글자색]. 청록은 0.16 까지의 값, 나머지는 Open Color (밝게 7·9번, 어둡게 4·3번).
 *  노랑은 밝은 테마에서 9번 글자도 흐려서 더 어둡게 */
const VIEW_PALETTE: Record<ViewColor, { light: [string, string]; dark: [string, string] }> = {
  cyan: { light: ['#1098AD', '#0C5F6E'], dark: ['#3BC9DB', '#66D9E8'] },
  blue: { light: ['#1C7ED6', '#1864AB'], dark: ['#4DABF7', '#74C0FC'] },
  violet: { light: ['#7048E8', '#5F3DC4'], dark: ['#9775FA', '#B197FC'] },
  pink: { light: ['#D6336C', '#A61E4D'], dark: ['#F783AC', '#FAA2C1'] },
  orange: { light: ['#F76707', '#D9480F'], dark: ['#FFA94D', '#FFC078'] },
  yellow: { light: ['#F59F00', '#A35F00'], dark: ['#FFD43B', '#FFE066'] },
  green: { light: ['#37B24D', '#2B8A3E'], dark: ['#69DB7C', '#8CE99A'] },
  gray: { light: ['#495057', '#212529'], dark: ['#CED4DA', '#DEE2E6'] }
}
/** 칩 배경에 섞는 양 (%). 어두운 테마는 같은 양이면 덜 보여서 조금 더 섞는다 */
const VIEW_MIX: Record<Strength, { light: number; dark: number }> = {
  soft: { light: 12, dark: 14 },
  normal: { light: 20, dark: 24 },
  strong: { light: 32, dark: 36 }
}
const HEX = /^#[0-9a-f]{6}$/i
const isViewColor = (v: unknown): v is ViewColor => VIEW_COLORS.some((c) => c === v)

/** 패널 STYLE 의 칩 배경·글자색 (panel/style.ts 와 같아야 한다. custom.test 가 맞춰 본다).
 *  보고 있는 칩은 이 배경에 색을 섞으므로, 그 위 글자 대비를 여기서 계산한다 */
export const VIEW_BASE = {
  light: { '--chip': '#F1F3F5', '--chip-hover': '#E9ECEF', '--chip-fg': '#212529', '--muted': '#868E96', '--wait-fg': '#D9480F', '--done-fg': '#2B8A3E', '--work-fg': '#4263EB', '--stop-fg': '#C92A2A', '--pj-fg': '#495057', '--pv-fg': '#495057' },
  dark: { '--chip': '#2B2D35', '--chip-hover': '#34363F', '--chip-fg': '#F1F3F5', '--muted': '#ADB5BD', '--wait-fg': '#FFA94D', '--done-fg': '#8CE99A', '--work-fg': '#91A7FF', '--stop-fg': '#FFA8A8', '--pj-fg': '#DEE2E6', '--pv-fg': '#CED4DA' }
} as const
/** Orca 의 밝게·어둡게 */
export type Mode = keyof typeof VIEW_BASE
/** 모드마다의 CSS 뿌리 선택자: Orca 는 어두운 모드에서 <html> 에 dark 를 단다 */
export const MODE_ROOT: Record<Mode, string> = { light: 'html:not(.dark)', dark: 'html.dark' }
/** 두 모드에 같은 모양의 규칙을 만들어 잇는다 (밝게 먼저). root: 그 모드의 뿌리 선택자 */
export const perMode = (rule: (mode: Mode, root: string) => string): string => (Object.keys(MODE_ROOT) as Mode[]).map((mode) => rule(mode, MODE_ROOT[mode])).join('')
/** 보고 있는 칩 안의 글자 변수 */
export const CHIP_TEXT = ['--chip-fg', '--muted', '--wait-fg', '--done-fg', '--work-fg', '--stop-fg', '--pj-fg', '--pv-fg'] as const
const NAME_CONTRAST = 4.5 // WCAG AA (작은 글자)
const MARGIN = 0.05 // 브라우저가 섞은 색을 반올림해도 기준 아래로 내려가지 않게

/** 패널 테마(themes.ts)가 보고 있는 곳의 색에 주는 것, 모드마다.
 *  base: 테마가 바꾼 칩 배경·글자색 (대비를 이 색으로 계산한다). bg: 패널 바탕 (보고 있는 폴더의 이름이 그 위에 놓인다).
 *  accent·mix: 테마의 [섞는 색, 글자색]과 진하기 '보통'의 섞는 양(%). 사용자가 색을 한 번도 고르지 않았을 때만 쓴다 */
export type ViewLook = Record<Mode, { base?: Partial<Record<keyof (typeof VIEW_BASE)[Mode], string>>; bg?: string; accent?: readonly [string, string]; mix?: number }>

/** 한 모드의 규칙 두 개: 뿌리(--view…)와 보고 있는 칩 안의 글자색 */
function themeRules(theme: Mode, accent: string, fg: string, pct: number, look?: ViewLook[Mode]): { root: string; chip: string } {
  const base = { ...VIEW_BASE[theme], ...look?.base }
  const toward: Rgb = theme === 'dark' ? [255, 255, 255] : [0, 0, 0]
  const plain = [rgbOf(base['--chip']), rgbOf(base['--chip-hover'])]
  const tint = plain.map((p) => blend(p, rgbOf(accent), pct / 100))
  // 이름·눈: 물든 칩(보고 있는 탭)과 물들지 않은 칩(다른 탭 뒤) 모두에서 읽혀야 한다. 테마의 바탕을 알면 그 위(폴더 이름)에서도
  const under = [...tint, ...plain, ...(look?.bg ? [rgbOf(look.bg)] : [])]
  const name = readable(rgbOf(fg), under, under.map(() => NAME_CONTRAST + MARGIN), toward)
  // 상태 글자: 물든 배경에서도 다른 칩에서만큼은 읽히게 (4.5 를 넘는 것은 4.5 까지만)
  const chip = CHIP_TEXT.map((k) => {
    const c = rgbOf(base[k])
    const needs = plain.map((p) => Math.min(NAME_CONTRAST, contrast(c, p)) + MARGIN)
    return `${k}:${hexOf(readable(c, tint, needs, toward))}`
  }).join(';')
  return { root: `--view:${accent};--view-fg:${hexOf(name)};--view-mix:${pct}%`, chip }
}

/** 저장소 값 검사. 필드마다 따로 보고 틀린 것만 기본값 (CSS 에 들어가므로 색은 프리셋 이름이나 #rrggbb 만) */
export function parseView(v: unknown): View {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...DEFAULT_VIEW }
  const o = v as Record<string, unknown>
  const color = isViewColor(o.color) ? o.color : typeof o.color === 'string' && HEX.test(o.color) ? o.color.toLowerCase() : DEFAULT_VIEW.color
  const strength = STRENGTHS.find((x) => x === o.strength) ?? DEFAULT_VIEW.strength
  return { color, strength, ...(o.picked === true ? { picked: true as const } : {}) }
}

/** 견본 줄의 '테마 색' 단추의 값 (색 이름이 아니다. 저장하지 않는다) */
const THEME_SWATCH = 'theme'
/** 사용자가 색을 골랐다 (견본, 직접 고르기 창): 그 색으로 바꾸고 골랐다는 표시를 남긴다. '테마 색'이면 고른 적이 없는 값으로 되돌린다 */
export const pickColor = (view: View, color: unknown): View =>
  parseView(color === THEME_SWATCH ? { strength: view.strength } : { ...view, color, picked: true })
/** 색을 한 번도 고르지 않았는가: 이때만 테마의 색을 쓴다 */
const untouched = (view: View): boolean => !view.picked && view.color === DEFAULT_VIEW.color
/** 견본 줄에서 눌려 있을 단추. look: 지금 테마가 주는 것 (테마에 색이 따로 있고 고른 적이 없으면 '테마 색') */
export const swatchOf = (view: View, look?: ViewLook): string => (look?.light.accent && untouched(view) ? THEME_SWATCH : view.color)

/** 테마별 CSS 규칙. 패널이 본 스타일 뒤에 붙여 --view 변수들과 보고 있는 칩의 글자색을 덮는다 (테마를 바꾸면 CSS 가 바로 따른다).
 *  이름·눈 글자는 고른 색에서 시작해 대비가 모자라면 밝은 테마는 어둡게, 어두운 테마는 밝게 조금씩 옮긴다 (직접 고른 색도 같다).
 *  look: 패널 테마가 바꾼 칩 색과 그 테마의 강조색. 사용자가 색을 골랐으면(청록을 눌러 고른 것도) 그 색이 이기고,
 *  한 번도 고르지 않았을 때만 테마의 색을 쓴다. 어느 쪽이든 글자 대비는 테마의 칩 색에서 계산한다 */
export function viewCss(view: View, look?: ViewLook): string {
  const mix = VIEW_MIX[view.strength]
  const pal = isViewColor(view.color) ? VIEW_PALETTE[view.color] : null
  const own = !pal && HEX.test(view.color) ? view.color : null
  const rules = (mode: Mode) => {
    const themed = untouched(view) ? look?.[mode] : undefined
    const pair = themed?.accent ?? pal?.[mode] ?? (own ? [own, own] : VIEW_PALETTE.cyan[mode])
    // 테마의 섞는 양은 '보통'일 때의 값이다. 다른 진하기는 기본 색에서의 비율대로 옮긴다
    const pct = themed?.accent && themed.mix ? Math.round((themed.mix * mix[mode]) / VIEW_MIX.normal[mode]) : mix[mode]
    return themeRules(mode, pair[0], pair[1], pct, look?.[mode])
  }
  const made = { light: rules('light'), dark: rules('dark') }
  return perMode((mode, root) => `${root}{${made[mode].root}}`) + perMode((mode, root) => `${root} .chip.here:not(.behind){${made[mode].chip}}`)
}

/** 색 고르기 칸의 처음 값: 직접 고른 색이면 그 색, 아니면 프리셋의 밝은 테마 색 */
export function pickValue(view: View): string {
  return !isViewColor(view.color) && HEX.test(view.color) ? view.color : VIEW_PALETTE[isViewColor(view.color) ? view.color : 'cyan'].light[0].toLowerCase()
}

/** 설정 화면의 '보고 있는 워크스페이스 색' 부분: 여덟 색 + 직접 고르기, 진하기 세 단계, 미리보기.
 *  look: 지금 테마가 주는 것. 테마에 색이 따로 있으면 맨 앞에 그 색으로 되돌리는 '테마 색' 단추를 둔다 */
export function viewSectionHtml(view: View, lang: Lang, look?: ViewLook): string {
  const m = t(lang)
  const own = !isViewColor(view.color)
  const on = swatchOf(view, look)
  const [l, d] = [look?.light.accent, look?.dark.accent]
  const themed = l && d ? `<button type="button" class="th-view" data-view-color="${THEME_SWATCH}" style="--sw-l:${l[0]};--sw-d:${d[0]}" aria-pressed="${on === THEME_SWATCH}"><i></i>${esc(m.viewTheme)}</button>` : ''
  const swatches = VIEW_COLORS.map((c) => {
    const [l] = VIEW_PALETTE[c].light
    const [d] = VIEW_PALETTE[c].dark
    const name = esc(m.viewColor[c])
    return `<button type="button" class="vsw" data-view-color="${c}" style="--sw-l:${l};--sw-d:${d}" aria-label="${name}" title="${name}" aria-pressed="${c === on}"></button>`
  }).join('')
  const pick = pickValue(view)
  const custom =
    `<label class="vsw-own${own ? ' on' : ''}" title="${esc(m.viewCustom)}">` +
    `<input type="color" id="viewPick" value="${esc(pick)}" aria-label="${esc(m.viewCustom)}"><span>${esc(m.viewCustom)}</span></label>`
  return (
    `<section aria-labelledby="viewT"><h4 id="viewT">${esc(m.viewTitle)}</h4><p>${esc(m.viewHint)}</p>` +
    `<div class="swatches">${themed}${swatches}${custom}</div>` +
    choiceHtml('view-strength', STRENGTHS, view.strength, m.strength, m.strengthTitle) +
    `<div class="view-demo" aria-hidden="true"><span class="eye">${EYE}</span><b>${esc(m.viewDemo)}</b></div>` +
    `</section>`
  )
}

/** 설정 화면의 '내 캐릭터' 부분. 칸마다 지금 보이는 그림, 고르기, 넣은 그림이면 빼기.
 *  여섯 칸 다음에 '폴더 속 그림' 칸: 지금 폴더에 보이는 그림을 폴더에 담아 보여 준다 (넣지 않았으면 내 캐릭터나 담이).
 *  안내·오류 줄과 '담이로 되돌리기'는 일곱 칸이 함께 쓴다 */
export function charSectionHtml(custom: CustomArt | null, lang: Lang, dams: Dams = PLAIN_DAMS): string {
  const m = t(lang)
  const art = artOf(custom, dams.chip)
  const buttons = (s: PictureSlot, label: string, own: boolean) =>
    `<button type="button" data-pick="${s}" aria-label="${esc(`${label}: ${m.choose}`)}">${esc(m.choose)}</button>` +
    (own ? `<button type="button" class="clr" data-clear="${s}" aria-label="${esc(`${label}: ${m.clear}`)}">${esc(m.clear)}</button>` : '')
  const slots = SLOTS.map((s) => {
    const label = s === 'all' ? m.charAll : m.state[s]
    const own = custom?.[s]
    const pic = s === 'all' ? (own ? img(own) : dams.chip.working) : art[s]
    return (
      `<div class="slot${own ? ' own' : ''}" data-slot="${s}">` +
      `<span class="pic">${pic}</span><span class="lbl">${esc(label)}</span>` +
      buttons(s, label, !!own) +
      `</div>`
    )
  }).join('')
  const inFolder = isImageDataUrl(custom?.folder)
  const folder =
    `<div class="slot wide${inFolder ? ' own' : ''}" data-slot="${FOLDER_SLOT}">` +
    folderHtml(folderArtOf(custom, dams.face).working) +
    `<b class="lbl">${esc(m.folderPic)}</b>` +
    `<span class="acts">${buttons(FOLDER_SLOT, m.folderPic, inFolder)}</span>` +
    `<small>${esc(m.folderPicHint)}</small>` +
    `</div>`
  return (
    `<section aria-labelledby="charT"><h4 id="charT">${esc(m.charTitle)}</h4>` +
    `<p>${esc(m.charHint)}</p><p>${esc(m.charSizeHint)}</p><div class="slots">${slots}</div>${folder}` +
    `<div id="charBusy" role="status"></div><div id="charErr" role="alert"></div>` +
    (custom ? `<div class="sec-foot"><button type="button" id="resetDam">${esc(m.resetDam)}</button></div>` : '') +
    `</section>`
  )
}

/** 설정 화면의 '순서' 부분. 한 줄에 분류 하나, ↑↓ 로 옮긴다 (맨 위의 ↑, 맨 아래의 ↓ 는 못 누름) */
export function orderSectionHtml(order: readonly Kind[], lang: Lang): string {
  const m = t(lang)
  const items = order.map((k, i) => {
    const label = m.tab[k]
    return (
      `<li class="t-${k}"><i></i><span>${esc(label)}</span>` +
      `<button type="button" data-up="${k}" aria-label="${esc(m.moveUp(label))}"${i === 0 ? ' disabled' : ''}>↑</button>` +
      `<button type="button" data-down="${k}" aria-label="${esc(m.moveDown(label))}"${i === order.length - 1 ? ' disabled' : ''}>↓</button></li>`
    )
  }).join('')
  return (
    `<section aria-labelledby="orderT"><h4 id="orderT">${esc(m.orderTitle)}</h4><p>${esc(m.orderHint)}</p>` +
    `<ol class="ord">${items}</ol>` +
    (isDefaultOrder(order) ? '' : `<div class="sec-foot"><button type="button" id="resetOrder">${esc(m.resetOrder)}</button></div>`) +
    `</section>`
  )
}

/** 패널 설정 화면의 '확인함'·'보관'·'알림' 값. 워커가 플러그인 저장소(PREFS_KEY)에 갖고, 패널은 prefs.get·prefs.set 요청으로 읽고 바꾼다.
 *  0.19.x 까지는 Orca 설정(contributes.settings)에 있었다 → 워커가 시작할 때 저장소에 없으면 한 번 옮긴다.
 *  frequentCount = 자주 연 폴더 칸에 보일 개수, 0 이면 칸을 숨긴다 (src/frequent.ts)
 *  seenByViewing = 패널을 누르지 않고 Orca 에서 직접 본 완료·멈춤도 확인함으로 내린다 (src/seen.ts) */
export type Prefs = { keepDays: number; notifyWaiting: boolean; notifyDone: boolean; seenByViewing: boolean; frequentCount: number }
export const PREF_KEYS = ['keepDays', 'notifyWaiting', 'notifyDone', 'seenByViewing', 'frequentCount'] as const
export type PrefKey = (typeof PREF_KEYS)[number]
/** 켜고 끄는 값 (설정 화면의 스위치). 화면에 나오는 순서 */
export const TOGGLE_KEYS = ['seenByViewing', 'notifyWaiting', 'notifyDone'] as const
export type ToggleKey = (typeof TOGGLE_KEYS)[number]
export const PREFS_KEY = 'prefs'
export const DEFAULT_KEEP_DAYS = 7
export const DEFAULT_FREQUENT = 5
export const MAX_FREQUENT = 20

/** 저장값(예전 Orca 설정 값 포함) 검사:
 *  보관은 유한한 숫자일 때 0 이상 정수(아니면 7일), 승인 알림은 false 일 때만 끔, 완료 알림은 true 일 때만 켬,
 *  자주 연 폴더는 0~20 의 정수(숫자가 아니면 5개. 0.28.0 까지 저장한 값에는 없다),
 *  Orca 에서 본 완료 확인은 false 일 때만 끔 (0.24.0 까지 저장한 값에는 없다 → 켬) */
export function parsePrefs(v: unknown): Prefs {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const keep = o.keepDays
  const frequent = o.frequentCount
  return {
    keepDays: typeof keep === 'number' && Number.isFinite(keep) ? Math.max(0, Math.floor(keep)) : DEFAULT_KEEP_DAYS,
    notifyWaiting: o.notifyWaiting !== false,
    notifyDone: o.notifyDone === true,
    seenByViewing: o.seenByViewing !== false,
    frequentCount: typeof frequent === 'number' && Number.isFinite(frequent) ? stepFrequent(frequent, 0) : DEFAULT_FREQUENT
  }
}

/** 보관 기간을 하루 늘리거나 줄인다. 0 아래로는 내려가지 않고, 위쪽 한도는 두지 않는다 */
export function stepKeep(days: number, delta: 1 | -1): number {
  return Math.max(0, Math.floor(days) + delta)
}

/** 자주 연 폴더의 개수를 늘리거나 줄인다 (0~MAX_FREQUENT) */
export const stepFrequent = (count: number, delta: number): number => Math.min(MAX_FREQUENT, Math.max(0, Math.floor(count) + delta))

/** 설정 화면의 스위치 한 줄: 줄 전체가 스위치(role="switch") 버튼이다. 이름(줄 제목)과 설명(힌트)을 화면 낭독기가 따로 읽는다.
 *  data: 누름을 알아보는 속성 (data-…="…"), id: 제목·설명 id 의 앞 글자 */
export const switchHtml = (data: string, id: string, on: boolean, label: string, hint: string): string =>
  `<button type="button" role="switch" class="opt" ${data} aria-checked="${on}" aria-labelledby="${id}L" aria-describedby="${id}H">` +
  `<span class="tx"><b id="${id}L">${esc(label)}</b><small id="${id}H">${esc(hint)}</small></span><span class="sw" aria-hidden="true"></span></button>`

/** 설정 화면의 '확인함'·'보관'·'알림' 부분. 스위치 줄은 줄 전체가 스위치(role="switch") 버튼이다.
 *  화면 낭독기용 연결: −/+ 는 지금 값(keepVal·keepUnit)을 설명으로 읽어, 누를 때마다 바뀐 값이 들린다.
 *  스위치는 이름(줄 제목)과 설명(힌트)을 따로 읽는다 */
export function prefsSectionHtml(prefs: Prefs, lang: Lang): string {
  const m = t(lang)
  const n = prefs.keepDays
  const toggle = (key: ToggleKey, label: string, hint: string) => switchHtml(`data-toggle="${key}"`, key, prefs[key], label, hint)
  return (
    `<section aria-labelledby="seenT"><h4 id="seenT">${esc(m.seenTitle)}</h4>` +
    toggle('seenByViewing', m.seenByViewingLabel, m.seenByViewingHint) +
    `</section>` +
    `<section aria-labelledby="keepT"><h4 id="keepT">${esc(m.keepTitle)}</h4>` +
    `<div class="opt"><span class="tx"><b id="keepL">${esc(m.keepLabel)}</b><small>${esc(m.keepHint)}</small></span>` +
    `<span class="num" role="group" aria-labelledby="keepL"><button type="button" data-keep="-1" aria-label="${esc(m.keepLess)}" aria-describedby="keepVal keepUnit"${n <= 0 ? ' disabled' : ''}>−</button>` +
    `<output id="keepVal">${n}</output>` +
    `<button type="button" data-keep="1" aria-label="${esc(m.keepMore)}" aria-describedby="keepVal keepUnit">+</button><span id="keepUnit">${esc(m.keepUnit(n))}</span></span></div></section>` +
    `<section aria-labelledby="notifyT"><h4 id="notifyT">${esc(m.notifyTitle)}</h4>` +
    toggle('notifyWaiting', m.notifyWaitingLabel, m.notifyWaitingHint) +
    toggle('notifyDone', m.notifyDoneLabel, m.notifyDoneHint) +
    `</section>`
  )
}

/** 설정 화면의 '자주 연 폴더' 부분: 보일 개수. −/+ 는 보관 기간과 같은 모양이다 */
export function frequentSectionHtml(n: number, lang: Lang): string {
  const m = t(lang)
  const step = (delta: 1 | -1, label: string, end: boolean) =>
    `<button type="button" data-count="${delta}" aria-label="${esc(label)}" aria-describedby="countVal"${end ? ' disabled' : ''}>${delta < 0 ? '−' : '+'}</button>`
  return (
    `<section aria-labelledby="frequentT"><h4 id="frequentT">${esc(m.frequentTitle)}</h4>` +
    `<div class="opt"><span class="tx"><b id="countL">${esc(m.frequentLabel)}</b><small>${esc(m.frequentHint)}</small></span>` +
    `<span class="num" role="group" aria-labelledby="countL">${step(-1, m.frequentLess, n <= 0)}<output id="countVal">${n}</output>${step(1, m.frequentMore, n >= MAX_FREQUENT)}</span></div></section>`
  )
}

/** ⚙ 를 누르면 패널 전체가 되는 설정 화면: ← (목록으로)·제목 + 테마 + 내 캐릭터(폴더 속 그림 포함) + 캐릭터 크기(미리보기) + 보고 있는 워크스페이스 색 + 목록 모양 + 순서 + 자주 연 폴더 + 확인함 + 보관 + 알림.
 *  prefs 가 null 이면(워커에서 한 번도 못 읽음) 자주 연 폴더·확인함·보관·알림은 그리지 않는다.
 *  themed: 맨 위의 테마 칸(themes.ts 의 themeSectionHtml), 지금 테마의 담이, 지금 테마가 보고 있는 곳의 색에 주는 것 */
export function settingsHtml(
  custom: CustomArt | null, order: readonly Kind[], size: Size, view: View, prefs: Prefs | null, lang: Lang, layout: ListLayout = 'groups',
  themed: { section: string; dams: Dams; view?: ViewLook } = { section: '', dams: PLAIN_DAMS }
): string {
  const m = t(lang)
  return (
    `<div class="set-head"><button type="button" id="setClose" aria-label="${esc(m.back)}" title="${esc(m.back)}">←</button><b id="setT">${esc(m.settings)}</b></div>` +
    themed.section +
    charSectionHtml(custom, lang, themed.dams) +
    sizeSectionHtml(size, custom, lang, themed.dams.chip) +
    viewSectionHtml(view, lang, themed.view) +
    layoutSectionHtml(layout, lang) +
    orderSectionHtml(order, lang) +
    (prefs ? frequentSectionHtml(prefs.frequentCount, lang) + prefsSectionHtml(prefs, lang) : '')
  )
}
