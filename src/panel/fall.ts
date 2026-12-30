// 완료되면 날리는 조각과 완료 효과 (테마의 '완료되면 ○○ 날리기'). 화면 요소만 다루고 목록·설정 모듈을 부르지 않는다 (가짜 화면으로 테스트한다)
import type { Effect } from '../effects'
import { flights } from '../themes'

const stillMotion = matchMedia('(prefers-reduced-motion: reduce)')
/** 다 떨어졌다는 신호(animationend)가 오지 않을 때 조각을 지우기까지 더 기다리는 시간 */
const LATE_MS = 500
/** 지금 그리고 있는 것: 날리는 조각과 효과의 층 */
const DRAWN = '.lt-fall,.lt-fx'

// 날리는 중에 '동작 줄이기'가 켜지면 날던 조각을 바로 지운다: 패널 CSS 가 조각을 숨겨(display:none) 다 떨어졌다는 신호가 오지 않고,
// 그대로 두면 '동작 줄이기'를 끌 때 처음부터 다시 난다
stillMotion.addEventListener('change', () => {
  if (stillMotion.matches) for (const piece of document.querySelectorAll(DRAWN)) piece.remove()
})

/** 조각을 한 번 날린다 (세션이 방금 완료됐을 때). src: 날릴 조각의 그림 (조각이 없거나 꺼 둔 테마면 없다).
 *  움직임 줄이기, 보이지 않는 패널에서는 날리지 않고, 아직 날리는 중이면 더 날리지 않는다.
 *  조각은 누르는 것을 가로막지 않고(패널 CSS 의 .lt-fall) 다 떨어지면 지운다.
 *  그 신호가 오지 않아도(숨은 패널, 숨긴 조각) 가장 늦은 조각이 떨어질 시간이 지나면 이번에 띄운 조각을 모두 지운다.
 *  effect: 그 테마의 완료 효과 (없거나 꺼 둔 테마면 없다). 조각과 같은 때에만 그리고, 조각이 없는 테마에서는 효과만 그린다 */
export function fall(src: string | undefined, effect?: Effect): void {
  if ((!src && !effect) || document.hidden || stillMotion.matches || document.querySelector(DRAWN)) return
  if (effect) play(effect)
  if (!src) return
  const paths = flights(window.innerWidth, window.innerHeight)
  const pieces = paths.map((f) => {
    const piece = document.createElement('div')
    piece.className = 'lt-fall'
    piece.style.cssText = `left:${f.left}px;--x:${f.x}px;--y:${f.y}px;--d:${f.seconds}s;--w:${f.wait}s`
    const img = document.createElement('img')
    img.src = src
    img.alt = ''
    piece.append(img)
    piece.addEventListener('animationend', (ev) => {
      if (ev.target === piece) piece.remove()
    })
    document.body.append(piece)
    return piece
  })
  setTimeout(() => {
    for (const piece of pieces) piece.remove()
  }, Math.max(...paths.map((f) => f.wait + f.seconds)) * 1000 + LATE_MS)
}

/** 완료 효과를 한 번 그린다: 앞쪽 층(.lt-fx)을 넣고, 다 그릴 시간이 지나면 지운다. 그 안의 움직임은 넣은 때부터 흐른다 (테마의 CSS 와 SVG) */
function play(effect: Effect): void {
  const layer = document.createElement('div')
  layer.className = 'lt-fx'
  layer.setAttribute('aria-hidden', 'true')
  layer.innerHTML = effect.html
  document.body.append(layer)
  setTimeout(() => layer.remove(), effect.ms + LATE_MS)
}
