// 목록과 탭 줄을 화면에 놓는다: 바뀐 줄만 갈아 끼우고, 너비에 맞는 글자 모양을 재어 고른다
import { firstFit } from '../chips'
import { anyOpen, fitCounts, FOLD_BUTTONS, groupRows, nameFits, patchList, SHAPE_CLASSES, tipAbove, type Drawn, type Entry } from '../groups'
import { pinnedKeys } from '../pins'
import { sortRows } from '../sessions'
import { $, fromHtml } from './dom'
import { dataSelector } from './focus'
import { foldMem, folds, order } from './look'
import { state } from './state'

/** 묶음 머리 줄은 내용이 바뀌어도 새로 만들지 않고 고쳐 쓴다: 버튼과 폴더 틀은 그대로 두고, 속성(접힘·보고 있는 곳)과 바뀐 조각(폴더 속 그림, 앞판, 이름·알약)만 바꾼다.
 *  같은 버튼이 남아야 접고 펼 때 폴더가 움직이고(CSS transition), 키보드 포커스가 그 자리에 남고, 움직이는 그림이 처음부터 다시 돌지 않는다.
 *  머리 줄이 아니거나 모양이 다르면 false (그때는 새로 만든다) */
function patchHead(el: Element, html: string): boolean {
  if (!el.classList.contains('gh')) return false
  const next = fromHtml(html)
  const parts = (root: Element | null) => [root?.querySelector('.fo > .fa'), root?.querySelector('.fo > .fr'), root?.querySelector('.gx')]
  const [was, now] = [parts(el), parts(next)]
  if (!next?.classList.contains('gh') || [...was, ...now].some((part) => !part)) return false
  for (const a of [...el.attributes]) if (!next.hasAttribute(a.name)) el.removeAttribute(a.name)
  for (const a of [...next.attributes]) if (el.getAttribute(a.name) !== a.value) el.setAttribute(a.name, a.value)
  was.forEach((part, i) => {
    const fresh = now[i] as Element
    if (part && part.outerHTML !== fresh.outerHTML) part.replaceWith(fresh)
  })
  return true
}

/** 지난번에 그린 목록 줄 */
export let listShown: Drawn<Element> = new Map()

/** 목록은 바뀐 줄만 갈아 끼운다 (patchList). 보고 있는 곳이 바뀌거나 묶음을 접을 때마다 모든 칩을 다시 만들면 승인 칩 깜빡임이 처음부터 다시 돌고,
 *  내 그림이 번쩍이고, 누른 칩의 눌림 표시(.opening)가 바로 사라진다 */
export function setList(items: readonly Entry[]): void {
  const list = $('list')
  // 누르는 중인 칩은 다시 그린 뒤에도 눌림 표시를 잇는다 (누르면 그 워크스페이스로 가면서 보고 있는 곳 표시가 붙거나 자리가 바뀐다)
  const opening = list.querySelector<HTMLElement>('.opening')?.dataset.open
  listShown = patchList<Element>(listShown, items, {
    make: fromHtml,
    children: () => [...list.children],
    remove: (el) => el.remove(),
    insertBefore: (el, at) => void list.insertBefore(el, at),
    patch: patchHead
  })
  if (opening !== undefined) list.querySelector(dataSelector('open', opening))?.classList.add('opening')
}

/** 묶음 머리 줄의 상태 개수를 폴더 이름이 다 보이는 가장 넉넉한 모양으로 맞춘다
 *  (fitCounts: 글자 알약 → 색 점과 숫자 → 이름 줄바꿈).
 *  늘 알약부터 다시 재므로 몇 번 불러도 같은 결과이고, 그리는 작업 안에서 재어 깜빡이지 않는다 */
export function fitHeads(): void {
  if (document.body.classList.contains('set-open')) return // 설정 화면에서는 목록이 숨어 있어 너비가 0 으로 재진다 (닫으면 다시 그리며 잰다)
  const text = document.createRange()
  fitCounts(
    [...$('list').querySelectorAll<HTMLElement>('.gh')],
    (head, shape) => {
      for (const name of ['dots', 'wrap'] as const) head.classList.toggle(name, SHAPE_CLASSES[shape].includes(name))
    },
    (head) => {
      const name = head.querySelector('.gw')
      const row = head.querySelector('.gn')
      if (!name || !row) return true
      text.selectNodeContents(name)
      // 글자(glyphs)가 이름 칸(box) 안에 다 있고, 이름 줄(line) 밖으로 밀려나 알약과 겹치지도 않는가
      const [glyphs, box, line] = [text.getBoundingClientRect(), name.getBoundingClientRect(), row.getBoundingClientRect()]
      return nameFits(glyphs.width, box.width, glyphs.right, line.right)
    }
  )
  fitTitles()
}

/** 제목 줄이 한 줄에 들어가게 '완료 모두 확인'의 글자를 고른다: 긴 글자 → 짧은 글자 → 그림만 */
function fitTitles(): void {
  for (const row of $('list').querySelectorAll<HTMLElement>('.sec:has(#dismissAll)')) {
    const last = row.lastElementChild as HTMLElement
    const room = row.clientWidth - parseFloat(getComputedStyle(row).paddingRight)
    for (const level of ['full', 'short', 'icon']) {
      for (const name of ['short', 'icon']) row.classList.toggle(name, name === level)
      if (last.offsetLeft + last.offsetWidth <= room + 1) break // 정수로 반올림된 값이라 1px 까지는 같은 것으로 본다
    }
  }
}

/** 떠 있는 설명을 보이는 영역에서 잘리지 않는 쪽에 둔다 (tipAbove). 자리가 있으면 늘 아래쪽이다.
 *  '완료 모두 확인'의 설명, 그리고 키보드 초점이 있는 폴더 줄·자주 연 폴더의 실제 경로 (#28. 다시 그리면 머리 줄의 class 가 처음으로 돌아가므로 그릴 때마다 다시 고른다) */
export function placeTip(): void {
  const up = (el: HTMLElement, row: DOMRect) =>
    el.classList.toggle('up', tipAbove(row.top, row.bottom, parseFloat(getComputedStyle(el, '::after').height), document.documentElement.clientHeight))
  const b = document.getElementById('dismissAll')
  if (b?.matches(':hover, :focus-visible')) up(b, (b.parentElement as HTMLElement).getBoundingClientRect())
  const head = document.activeElement
  if (head instanceof HTMLElement && head.matches('[data-place]:focus-visible')) up(head, head.getBoundingClientRect())
}
for (const type of ['mouseover', 'focusin', 'scroll', 'resize']) window.addEventListener(type, placeTip, { capture: true, passive: true })

// 패널 너비가 바뀌면 다시 잰다 (높이만 바뀐 것은 목록을 그릴 때 이미 쟀다). 탭 줄처럼 관찰 알림 밖(다음 프레임)에서 클래스를 바꾼다
let listWidth = -1
new ResizeObserver(([entry]) => {
  if (entry.contentRect.width === listWidth) return
  listWidth = entry.contentRect.width
  requestAnimationFrame(fitHeads)
}).observe($('list'))

/** 탭 여백 단계: 넉넉함 → 좁힘 → 좁히고 색 점 숨김 */
const TAB_LEVELS = [[], ['tight'], ['tight', 'nodot']] as const
/** 탭이 한 줄에 들어가는 가장 넉넉한 단계를 고른다 (첫 탭과 끝 탭의 높이가 같으면 한 줄). 늘 처음부터 재므로 몇 번 불러도 같은 결과 */
export function fitTabs(): void {
  const bar = $('tabs')
  const first = bar.firstElementChild as HTMLElement | null
  const last = bar.lastElementChild as HTMLElement | null
  if (!first || !last) return
  const use = (level: readonly string[]) => {
    bar.classList.toggle('tight', level.includes('tight'))
    bar.classList.toggle('nodot', level.includes('nodot'))
  }
  use(firstFit<readonly string[]>(TAB_LEVELS, (level) => {
    use(level)
    return first.offsetTop === last.offsetTop
  }))
}

// 패널 너비·글꼴이 바뀌면 다시 잰다. 클래스는 관찰 알림 밖(다음 프레임)에서 바꾼다 (안에서 바꾸면 "ResizeObserver loop" 오류)
new ResizeObserver(() => requestAnimationFrame(fitTabs)).observe($('tabs'))

/** 초점이 있던 버튼이 사라질 때 초점을 옮겨 둘 곳: 켜진 분류 탭, 없으면 첫 탭 */
export const focusTab = (): void => ($('tabs').querySelector<HTMLElement>('[data-filter].on') ?? $('tabs').querySelector<HTMLElement>('[data-filter]'))?.focus()

/** 묶음 머리 줄과 모두 접기·펼치기의 누름. 처리했으면 true */
export function foldClick(t: HTMLElement): boolean {
  const head = t.closest<HTMLElement>('[data-fold]')
  if (head) {
    void foldMem.fold(folds, [head.dataset.fold as string], head.getAttribute('aria-expanded') !== 'true')
    return true
  }
  if (!Object.hasOwn(FOLD_BUTTONS, t.id)) return false
  const bots = FOLD_BUTTONS[t.id as keyof typeof FOLD_BUTTONS]
  const groups = groupRows(sortRows(state.rows, order), folds, pinnedKeys(state.pins)).groups.filter((g) => g.bot === bots)
  void foldMem.fold(folds, groups.map((g) => g.key), !anyOpen(groups))
  return true
}
