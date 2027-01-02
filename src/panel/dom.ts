// 패널의 뼈대를 화면에 올리고, 요소를 찾고 고쳐 쓰는 도구. 이 파일을 가져다 쓰는 쪽은 뼈대가 이미 있다고 보아도 된다
import { shellHtml } from '../chips'
import { langOf, t } from '../i18n'
import { osOf } from '../report'
import { dataSelector } from './focus'
import { STYLE } from './style'

/** Orca UI 언어 (en·ko·zh·ja, 그 밖은 영어) */
export const lang = langOf(orca.locale)
export const m = t(lang)
/** macOS 인가 (폴더 줄을 여는 키가 ⌘ 이다. 그 밖은 Ctrl) */
export const mac = osOf(navigator.userAgent) === 'macOS'
document.documentElement.lang = lang

document.head.insertAdjacentHTML('beforeend', `<style>${STYLE}</style>`)
document.body.innerHTML = shellHtml(lang)
export const $ = (id: string) => document.getElementById(id) as HTMLElement
/** data-<name>="<value>" 인 첫 요소 */
export const byData = (name: string, value: string): HTMLElement | null => document.querySelector<HTMLElement>(dataSelector(name, value))
/** 여는 동안 버튼이 막혀 키보드 초점이 빠졌으면 그 줄로 돌려놓는다 */
export function refocusIfLost(name: string, value: string): void {
  if (document.activeElement && document.activeElement !== document.body) return
  byData(name, value)?.focus({ preventScroll: true })
}

// 내용이 그대로면 DOM(Document Object Model)을 다시 만들지 않는다. 다시 만들면 그림·애니메이션이 깜빡인다
const drawn = new WeakMap<Element, string>()
export function setHtml(el: Element, html: string): boolean {
  if (drawn.get(el) === html) return false
  el.innerHTML = html
  drawn.set(el, html)
  return true
}

/** HTML 한 덩어리를 요소 하나로 */
export function fromHtml(html: string): Element {
  const tpl = document.createElement('template')
  tpl.innerHTML = html
  return tpl.content.firstElementChild as Element
}

// 칸 밖에 놓은 파일로 패널이 그 파일을 열어 버리지 않게
const isFileDrag = (ev: DragEvent) => !!ev.dataTransfer?.types?.includes('Files')
document.addEventListener('dragover', (ev) => { if (isFileDrag(ev)) ev.preventDefault() })
document.addEventListener('drop', (ev) => { if (isFileDrag(ev)) ev.preventDefault() })

/** 설정 화면에서 selector 에 맞는 칸에 파일을 끌어다 놓으면 put 을 부른다. 끄는 동안 그 칸에 drag 표시를 단다 */
export function fileDrops(selector: string, put: (box: HTMLElement, file: File | undefined) => void): void {
  const boxOf = (el: EventTarget | null) => (el as HTMLElement | null)?.closest?.<HTMLElement>(selector) ?? null
  const set = $('set')
  set.addEventListener('dragover', (ev) => {
    const box = boxOf(ev.target)
    if (!box) return
    ev.preventDefault()
    box.classList.add('drag')
  })
  set.addEventListener('dragleave', (ev) => {
    const box = boxOf(ev.target)
    if (box && !box.contains(ev.relatedTarget as Node | null)) box.classList.remove('drag')
  })
  set.addEventListener('drop', (ev) => {
    const box = boxOf(ev.target)
    if (!box) return
    ev.preventDefault()
    box.classList.remove('drag')
    put(box, ev.dataTransfer?.files?.[0])
  })
}
