// 업데이트 소식 한 줄: 새 버전으로 바뀐 뒤 패널 맨 위에 "0.19.0으로 업데이트됨 · 새로워진 점 ×" 를 띄운다.
// 판단은 워커가 시작할 때 한다 (src/worker.ts). 네트워크는 쓰지 않는다: 지금 버전과 저장해 둔 "본 버전"만 견준다.
import { esc } from './chips'
import { t, type Lang } from './i18n'
import { REPO_URL } from './report'

/** 소식을 마지막으로 닫은(또는 처음 설치한) 버전. 워커가 storage 에 적는다 */
export const SEEN_KEY = 'seenVersion'

/** '0.19.0' 처럼 점으로 나눈 숫자인가 */
export function isVersion(v: unknown): v is string {
  return typeof v === 'string' && /^\d+(\.\d+)*$/.test(v)
}

/** 점으로 나눈 숫자를 앞에서부터 견준다. a 가 높으면 양수, 같으면 0, 낮으면 음수 (빠진 자리는 0) */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d
  }
  return 0
}

/**
 * 워커가 시작할 때 소식을 띄울지 정한다.
 * - seen: storage 의 본 버전 (없거나 이상한 값이면 없는 것으로 본다)
 * - hasLocale: storage 에 패널 언어가 있는가. 0.8.0 부터 패널을 한 번이라도 연 사람에게 있다 → 본 버전이 없으면 업데이트로 본다
 * write: 띄우지 않을 때 storage 에 적을 본 버전 (처음 설치, 되돌림). 적을 것이 없으면 null
 */
export function bootNotice(seen: unknown, hasLocale: boolean, current: string): { show: boolean; write: string | null } {
  if (!isVersion(seen)) return hasLocale ? { show: true, write: null } : { show: false, write: current }
  const d = compareVersions(current, seen)
  if (d > 0) return { show: true, write: null }
  return { show: false, write: d < 0 ? current : null }
}

/** 그 버전의 GitHub 릴리스 페이지 (영어 본문 아래 한국어·中文·日本語 가 접혀 있다) */
export function releaseUrl(version: string): string {
  return `${REPO_URL}/releases/tag/v${version}`
}

const SPARK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>'

/** 맨 위 바 바로 아래의 한 줄 (바 → 업데이트 소식 → 탭). 문구 안의 버전은 굵게, 링크(#updGo)와 ×(#updX) 버튼 */
export function updateHtml(version: string, lang: Lang): string {
  const m = t(lang)
  const v = esc(version)
  const line = esc(m.updated(version)).replace(v, `<b>${v}</b>`)
  const x = esc(m.dismissUpdate)
  return `<div class="upd">${SPARK}<span class="t">${line}</span><button id="updGo" type="button">${esc(m.whatsNew)}</button><button id="updX" type="button" aria-label="${x}" title="${x}">×</button></div>`
}
