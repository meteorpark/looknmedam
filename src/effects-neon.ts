// 네온 시티 테마의 완료 효과: 건물에서 솟는 가는 빛기둥, 떠오르는 빛 알갱이, 은은하게 밝아지는 지평선.
// 움직임마다 9초짜리 한 번의 흐름에서 앞의 절반쯤만 보인다 (기다리는 시간 --dl 만큼 늦게 시작한다)
import { MODE_ROOT } from './custom'
import type { Effect } from './effects'

/** 색 둘 (분홍, 청록). 밝게·어둡게 두 벌 */
type Tone = 1 | 2
/** 빛기둥: 자리(가로 %), 높이(%), 기다리는 시간(초), 색 */
const BEAMS: readonly (readonly [number, number, number, Tone])[] = [
  [9, 62, 0, 1],
  [22, 84, 0.35, 2],
  [37, 70, 0.15, 1],
  [52, 92, 0.6, 2],
  [66, 74, 0.9, 1],
  [80, 88, 0.45, 2],
  [93, 66, 1.15, 1]
]
/** 빛 알갱이: 자리(가로 %, 세로 %), 옆으로 흐르는 거리(px), 기다리는 시간(초), 색 */
const MOTES: readonly (readonly [number, number, number, number, Tone])[] = [
  [14, 82, -14, 0.5, 2],
  [26, 90, 10, 1.1, 1],
  [33, 78, -8, 1.9, 2],
  [45, 86, 16, 0.8, 1],
  [51, 92, -10, 2.3, 2],
  [58, 80, 8, 1.4, 1],
  [69, 88, -16, 0.6, 2],
  [74, 76, 12, 2, 1],
  [86, 90, -6, 1.2, 2],
  [91, 82, 10, 2.5, 1],
  [6, 88, 8, 1.7, 1],
  [40, 94, -12, 2.7, 2]
]

const html =
  '<div class="fx-neon"><div class="fx-glow"></div>' +
  BEAMS.map(([left, height, wait, tone]) => `<i class="fx-beam" style="left:${left}%;--h:${height}%;--dl:${wait}s;--c:var(--c${tone})"></i>`).join('') +
  MOTES.map(([left, top, drift, wait, tone]) => `<u style="left:${left}%;top:${top}%;--x:${drift}px;--dl:${wait}s;--c:var(--c${tone})"></u>`).join('') +
  '</div>'

const css = [
  `${MODE_ROOT.light} .fx-neon{--c1:#D63FB7;--c2:#1FA9B8}`,
  `${MODE_ROOT.dark} .fx-neon{--c1:#FF4FD8;--c2:#5CE1E6}`,
  '.fx-neon{position:absolute;inset:0}',
  '.fx-glow{position:absolute;left:0;right:0;bottom:0;height:46%;background:linear-gradient(transparent,color-mix(in srgb,var(--c1) 34%,transparent));opacity:0;animation:fxGlow 9s ease-in-out 1 both}',
  '@keyframes fxGlow{0%{opacity:0}11%{opacity:.9}36%{opacity:.5}56%,100%{opacity:0}}',
  '.fx-beam{position:absolute;bottom:0;width:26px;margin-left:-13px;height:var(--h);transform-origin:50% 100%;opacity:0;animation:fxBeam 9s var(--dl) cubic-bezier(.2,.7,.2,1) 1 both}',
  '.fx-beam::before{content:"";position:absolute;inset:0;background:linear-gradient(to top,color-mix(in srgb,var(--c) 50%,transparent),transparent 92%);filter:blur(7px)}',
  '.fx-beam::after{content:"";position:absolute;left:50%;bottom:0;width:1.5px;margin-left:-.75px;height:100%;border-radius:1px;background:linear-gradient(to top,var(--c),color-mix(in srgb,var(--c) 40%,transparent) 60%,transparent)}',
  '@keyframes fxBeam{0%{opacity:0;transform:scaleY(0)}2%{opacity:1}13%{opacity:1;transform:scaleY(1)}30%{opacity:.8;transform:scaleY(1)}46%,100%{opacity:0;transform:scaleY(1.03)}}',
  '.fx-neon u{position:absolute;width:3px;height:3px;border-radius:50%;background:var(--c);box-shadow:0 0 7px 1px var(--c);opacity:0;animation:fxMote 9s var(--dl) ease-out 1 both}',
  '@keyframes fxMote{0%{opacity:0;transform:translate(0,0)}5%{opacity:.95}28%{opacity:.7}36%,100%{opacity:0;transform:translate(var(--x),-210px)}}'
].join('')

export const NEON_EFFECT: Effect = { html, css, ms: 6200 }
