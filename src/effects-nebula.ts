// 성운 궤도 테마의 완료 효과: 세션이 완료되면 오로라 광파, 대형 혜성 1줄기와 8줄기 유성우, 지평선 파동 링, 12점 미세 별가루가 패널 전체에 정돈된 리듬으로 한 번 흐른다.
// 움직임은 CSS 와 인라인 SVG 로만 그리며(스크립트·외부 파일 없음), 레이어를 넣은 때부터 5.8초 동안 한 번 재생된다.
import { MODE_ROOT } from './custom'
import type { Effect } from './effects'

/** 색 (보라가 기본, 금빛, 푸른빛) */
type Tone = '' | ' fx-neb-g' | ' fx-neb-b'
type Streak = { x: number; y: number; len: number; th: number; dx: number; dy: number; dur: number; dl: number; tone: Tone; hero?: true }
type Dust = { x: number; y: number; sz: number; dx: number; dy: number; dur: number; dl: number; tone: Tone }

/** 같은 방사각(-38°)으로 정돈되어 흐르는 대형 혜성 1줄기 + 유성우 8줄기 */
const STREAKS: readonly Streak[] = [
  { x: 104, y: 14, len: 62, th: 2.3, dx: -134, dy: 52, dur: 2.2, dl: 0.25, tone: ' fx-neb-g', hero: true },
  { x: 94, y: 2, len: 40, th: 1.5, dx: -112, dy: 44, dur: 1.9, dl: 0.14, tone: '' },
  { x: 102, y: 30, len: 46, th: 1.7, dx: -122, dy: 47, dur: 2.0, dl: 0.52, tone: ' fx-neb-b' },
  { x: 84, y: 46, len: 38, th: 1.4, dx: -106, dy: 41, dur: 2.05, dl: 0.78, tone: ' fx-neb-g' },
  { x: 70, y: 18, len: 30, th: 1.2, dx: -88, dy: 34, dur: 1.9, dl: 1.02, tone: '' },
  { x: 100, y: 58, len: 42, th: 1.5, dx: -114, dy: 44, dur: 2.1, dl: 1.26, tone: ' fx-neb-b' },
  { x: 92, y: 24, len: 36, th: 1.3, dx: -102, dy: 40, dur: 1.95, dl: 1.54, tone: ' fx-neb-g' },
  { x: 78, y: 38, len: 30, th: 1.2, dx: -90, dy: 35, dur: 2.0, dl: 1.86, tone: '' },
  { x: 98, y: 50, len: 34, th: 1.3, dx: -98, dy: 38, dur: 2.05, dl: 2.18, tone: ' fx-neb-b' }
]

/** 정돈된 간격으로 떠올랐다 사라지는 미세 별가루 12점 */
const DUSTS: readonly Dust[] = [
  { x: 18, y: 32, sz: 1.8, dx: -5, dy: -26, dur: 3.3, dl: 0.55, tone: ' fx-neb-g' },
  { x: 76, y: 26, sz: 2.0, dx: -7, dy: -24, dur: 3.4, dl: 0.75, tone: '' },
  { x: 46, y: 42, sz: 1.6, dx: 4, dy: -28, dur: 3.5, dl: 0.9, tone: ' fx-neb-b' },
  { x: 84, y: 50, sz: 2.0, dx: -6, dy: -30, dur: 3.6, dl: 1.1, tone: ' fx-neb-g' },
  { x: 26, y: 56, sz: 1.6, dx: 5, dy: -26, dur: 3.3, dl: 1.25, tone: '' },
  { x: 60, y: 60, sz: 1.8, dx: -5, dy: -32, dur: 3.6, dl: 1.4, tone: ' fx-neb-b' },
  { x: 16, y: 70, sz: 1.8, dx: 6, dy: -28, dur: 3.4, dl: 1.6, tone: ' fx-neb-g' },
  { x: 48, y: 74, sz: 2.0, dx: -5, dy: -34, dur: 3.7, dl: 1.75, tone: '' },
  { x: 78, y: 72, sz: 1.6, dx: -7, dy: -30, dur: 3.4, dl: 1.95, tone: ' fx-neb-b' },
  { x: 34, y: 82, sz: 1.8, dx: 4, dy: -34, dur: 3.5, dl: 2.1, tone: ' fx-neb-g' },
  { x: 66, y: 82, sz: 1.8, dx: -6, dy: -30, dur: 3.4, dl: 2.25, tone: '' },
  { x: 86, y: 38, sz: 1.6, dx: -5, dy: -24, dur: 3.2, dl: 2.4, tone: ' fx-neb-g' }
]

const streakHtml = STREAKS.map((s) =>
  `<span class="fx-neb-sw${s.tone}${s.hero ? ' fx-neb-hero' : ''}" style="--dx:${s.dx}%;--dy:${s.dy}%;--du:${s.dur}s;--dl:${s.dl}s"><i class="fx-neb-s" style="left:${s.x}%;top:${s.y}%;width:${s.len}%;height:${s.th}px"></i></span>`
).join('')

const dustHtml = DUSTS.map((d) =>
  `<u class="fx-neb-d${d.tone}" style="left:${d.x}%;top:${d.y}%;width:${d.sz}px;height:${d.sz}px;--dx:${d.dx}px;--dy:${d.dy}px;--du:${d.dur}s;--dl:${d.dl}s"></u>`
).join('')

const html =
  `<div class="fx-neb">` +
  `<div class="fx-neb-curtain"></div>` +
  `<div class="fx-neb-hor"></div>` +
  `<div class="fx-neb-ring"></div>` +
  streakHtml +
  dustHtml +
  `</div>`

const css = [
  `${MODE_ROOT.dark} .fx-neb{--nv:#C4A6FF;--ng:#FCE59A;--nb:#9ED0FF;--nc1:rgba(167,139,250,.32);--nc2:rgba(125,211,252,.16);--nh:rgba(186,158,255,.42);--nh2:rgba(252,229,154,.18);--nr:rgba(210,194,255,.46);--ns-h:#FFFFFF;--ns-m:rgba(196,166,255,.72);--ns-t:rgba(139,92,246,.16);--ns-g:rgba(216,196,255,.9)}`,
  `${MODE_ROOT.light} .fx-neb{--nv:#5B4BC4;--ng:#B58A24;--nb:#3D66C4;--nc1:rgba(91,75,196,.18);--nc2:rgba(181,138,36,.10);--nh:rgba(91,75,196,.24);--nh2:rgba(181,138,36,.12);--nr:rgba(91,75,196,.36);--ns-h:#34258C;--ns-m:rgba(91,75,196,.52);--ns-t:rgba(91,75,196,.12);--ns-g:rgba(91,75,196,.55)}`,
  `${MODE_ROOT.dark} .fx-neb-g{--ns-m:rgba(252,229,154,.78);--ns-t:rgba(245,198,92,.2);--ns-g:rgba(254,240,190,.94);--nd:var(--ng)}`,
  `${MODE_ROOT.dark} .fx-neb-b{--ns-m:rgba(158,208,255,.74);--ns-t:rgba(96,165,250,.18);--ns-g:rgba(190,230,255,.92);--nd:var(--nb)}`,
  `${MODE_ROOT.light} .fx-neb-g{--ns-h:#9E7214;--ns-m:rgba(181,138,36,.56);--ns-t:rgba(181,138,36,.14);--ns-g:rgba(181,138,36,.58);--nd:var(--ng)}`,
  `${MODE_ROOT.light} .fx-neb-b{--ns-h:#2B50A8;--ns-m:rgba(61,102,196,.52);--ns-t:rgba(61,102,196,.12);--ns-g:rgba(61,102,196,.54);--nd:var(--nb)}`,
  '.fx-neb{position:absolute;inset:0;overflow:hidden}',
  '.fx-neb-curtain{position:absolute;left:-20%;right:-20%;top:-34%;height:44%;background:radial-gradient(ellipse 68% 52% at 58% 50%,var(--nc1),var(--nc2) 48%,transparent 74%);filter:blur(14px);opacity:0;animation:fxNebCurtain 3.8s cubic-bezier(.22,.61,.36,1) 0s 1 both}',
  '.fx-neb-hor{position:absolute;left:-12%;right:-12%;bottom:-6%;height:40%;background:radial-gradient(ellipse 82% 64% at 56% 96%,var(--nh),var(--nh2) 44%,transparent 74%);opacity:0;animation:fxNebHor 4.4s ease-out .15s 1 both}',
  '.fx-neb-ring{position:absolute;left:74%;top:85%;width:125%;aspect-ratio:1;border-radius:50%;border:1.2px solid var(--nr);box-shadow:0 0 14px 1px var(--nh);transform:translate(-50%,-50%) scale(.1);opacity:0;animation:fxNebRing 3.4s cubic-bezier(.16,.78,.32,1) .38s 1 both}',
  '.fx-neb-sw{position:absolute;inset:0;opacity:0;animation:fxNebStreak var(--du) cubic-bezier(.16,.84,.44,1) var(--dl) 1 both}',
  '.fx-neb-s{position:absolute;border-radius:999px;transform-origin:left center;transform:rotate(-38deg);background:linear-gradient(90deg,var(--ns-h) 0%,var(--ns-m) 28%,var(--ns-t) 68%,transparent 100%);box-shadow:0 0 8px 1px var(--ns-t)}',
  '.fx-neb-s::before{content:"";position:absolute;left:-1.8px;top:50%;width:3.8px;height:3.8px;border-radius:50%;transform:translateY(-50%);background:var(--ns-h);box-shadow:0 0 8px 2px var(--ns-g)}',
  '.fx-neb-hero .fx-neb-s{box-shadow:0 0 14px 2.5px var(--ns-m)}',
  '.fx-neb-hero .fx-neb-s::before{width:5.2px;height:5.2px;left:-2.6px;box-shadow:0 0 14px 4px var(--ns-g),0 0 24px 6px var(--ns-m)}',
  '.fx-neb-hero .fx-neb-s::after{content:"";position:absolute;left:-9px;top:50%;width:18px;height:1px;transform:translateY(-50%) rotate(38deg);background:linear-gradient(90deg,transparent,var(--ns-h),transparent)}',
  '.fx-neb-d{position:absolute;border-radius:50%;background:var(--nd,var(--nv));box-shadow:0 0 5px 1px var(--nd,var(--nv));opacity:0;animation:fxNebDust var(--du) ease-in-out var(--dl) 1 both}',
  '@keyframes fxNebCurtain{0%{opacity:0;transform:translateY(0)}16%{opacity:1}66%{opacity:.58;transform:translateY(210%)}100%{opacity:0;transform:translateY(270%)}}',
  '@keyframes fxNebHor{0%{opacity:0}26%{opacity:1}64%{opacity:.55}100%{opacity:0}}',
  '@keyframes fxNebRing{0%{opacity:0;transform:translate(-50%,-50%) scale(.1)}16%{opacity:.78}68%{opacity:.28}100%{opacity:0;transform:translate(-50%,-50%) scale(1.4)}}',
  '@keyframes fxNebStreak{0%{opacity:0;transform:translate(0,0)}10%{opacity:1}72%{opacity:.85}100%{opacity:0;transform:translate(var(--dx),var(--dy))}}',
  '@keyframes fxNebDust{0%{opacity:0;transform:translate(0,0) scale(.5)}24%{opacity:.88;transform:translate(calc(var(--dx) * .3),calc(var(--dy) * .3)) scale(1.15)}72%{opacity:.5}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.7)}}'
].join('')

export const NEBULA_EFFECT: Effect = { html, css, ms: 5800 }
