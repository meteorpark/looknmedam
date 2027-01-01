// 다시 그린 뒤 초점을 되살릴 요소를 찾는 선택자 (순수 함수). 칩·✓·×·리본은 groups.ts 의 focusTargets 가 맡는다

/** data-<name>="<value>" 인 요소의 선택자. name 은 dataset 의 이름 그대로 (viewColor → data-view-color) */
export const dataSelector = (name: string, value: string): string =>
  `[data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${CSS.escape(value)}"]`

/** 초점을 되살리는 버튼들의 이름 (dataset). 한 요소에 둘이 있으면 앞의 것으로 찾는다 */
const KEPT = ['filter', 'pick', 'up', 'down', 'size', 'fold', 'layout', 'viewColor', 'viewStrength', 'keep', 'toggle', 'count', 'go', 'reopen', 'again', 'theme', 'fall', 'season', 'fit', 'veil', 'own']

/** 초점이 있던 요소를 다시 그린 화면에서 찾는 선택자. 이름도 id 도 없으면 null */
export function focusSelector(el: { id: string; dataset: Record<string, string | undefined> } | null): string | null {
  if (!el) return null
  const name = KEPT.find((n) => el.dataset[n] !== undefined)
  if (name) return dataSelector(name, el.dataset[name] as string)
  return el.id ? `#${CSS.escape(el.id)}` : null
}
