// 완료되면 날리는 조각 (가짜 화면): 띄우기, 지우기, 날리지 않는 때
import { assert, test } from 'orca/testing'

type Piece = { className: string; innerHTML?: string; style: { cssText: string }; on: Record<string, (ev: { target: unknown }) => void>; append(el: unknown): void; setAttribute(name: string, value: string): void; addEventListener(type: string, run: (ev: { target: unknown }) => void): void; remove(): void }

/** 화면 흉내: <body> 에 붙은 조각들, 맞춰 둔 타이머, '동작 줄이기' 설정. fall.ts 가 쓰는 것만 있다 */
const page = (() => {
  const pieces: Piece[] = []
  const timers: { run(): void; ms: number }[] = []
  const media = { matches: false, heard: [] as (() => void)[], addEventListener: (_type: string, run: () => void) => void media.heard.push(run) }
  const document = {
    hidden: false,
    createElement: (): Piece => {
      const el: Piece = { className: '', style: { cssText: '' }, on: {}, append() {}, setAttribute() {}, addEventListener: (type, run) => void (el.on[type] = run), remove: () => void (pieces.includes(el) && pieces.splice(pieces.indexOf(el), 1)) }
      return el
    },
    body: { append: (el: Piece) => void pieces.push(el) },
    querySelector: (sel: string) => pieces.find((p) => sel.split(',').includes(`.${p.className}`)) ?? null,
    querySelectorAll: (sel: string) => pieces.filter((p) => sel.split(',').includes(`.${p.className}`))
  }
  const fake = { document, window: { innerWidth: 320, innerHeight: 720 }, matchMedia: () => media, setTimeout: (run: () => void, ms: number) => timers.push({ run, ms }) }
  for (const [name, value] of Object.entries(fake)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  return {
    pieces, timers, document,
    /** '동작 줄이기'를 켜거나 끈다 (브라우저처럼 바뀌었다고 알린다) */
    still(on: boolean): void {
      media.matches = on
      for (const run of media.heard) run()
    },
    /** 다음 테스트를 위해 비운다 */
    reset(): void {
      pieces.length = timers.length = 0
      media.matches = document.hidden = false
    }
  }
})()
// 화면 흉내를 놓은 뒤에 읽는다: fall.ts 는 읽힐 때 matchMedia 를 부른다
const { fall } = await import('./fall')
const PIECE = '../assets/themes/sakura-petal.webp'
/** 조각 하나가 다 떨어졌다 (브라우저의 animationend) */
const landed = (piece: Piece, target: unknown = piece): void => piece.on.animationend?.({ target })

test('날리기: 조각 열여섯 개를 띄우고, 다 떨어진 조각부터 지운다', () => {
  page.reset()
  fall(PIECE)
  assert.equal(page.pieces.length, 16)
  for (const p of page.pieces) {
    assert.equal(p.className, 'lt-fall')
    assert.match(p.style.cssText, /^left:\d+px;--x:-\d+px;--y:\d+px;--d:[\d.]+s;--w:[\d.]+s$/)
  }
  const [first, second] = page.pieces
  landed(first, {}) // 안의 그림이 돌기를 마친 것은 떨어진 것이 아니다
  assert.equal(page.pieces.length, 16)
  landed(first)
  assert.deepEqual([page.pieces.length, page.pieces.includes(first), page.pieces.includes(second)], [15, false, true])
  for (const p of [...page.pieces]) landed(p)
  assert.equal(page.pieces.length, 0)
})

test('날리기: 다 떨어졌다는 신호가 오지 않아도, 떨어지는 시간이 지나면 조각을 모두 지운다', () => {
  page.reset()
  fall(PIECE)
  assert.equal(page.pieces.length, 16)
  assert.equal(page.timers.length, 1)
  // 가장 늦게 떨어지는 조각(기다리는 시간 + 걸리는 시간)보다 뒤에 울린다
  const longest = Math.max(...page.pieces.map((p) => Number(/--d:([\d.]+)s/.exec(p.style.cssText)?.[1]) + Number(/--w:([\d.]+)s/.exec(p.style.cssText)?.[1])))
  assert.ok(page.timers[0].ms > longest * 1000 && page.timers[0].ms < longest * 1000 + 2000, `${page.timers[0].ms} / ${longest}`)
  page.timers[0].run()
  assert.equal(page.pieces.length, 0)
})

test('날리기: 앞서 날린 조각의 타이머는 그 뒤에 새로 날린 조각을 지우지 않는다', () => {
  page.reset()
  fall(PIECE)
  for (const p of [...page.pieces]) landed(p)
  fall(PIECE)
  assert.deepEqual([page.pieces.length, page.timers.length], [16, 2])
  page.timers[0].run()
  assert.equal(page.pieces.length, 16)
  page.timers[1].run()
  assert.equal(page.pieces.length, 0)
})

test('날리는 중에 동작 줄이기가 켜지면 날던 조각을 바로 지우고, 다시 꺼도 그 조각이 다시 날지 않는다', () => {
  page.reset()
  fall(PIECE)
  assert.equal(page.pieces.length, 16)
  page.still(true)
  assert.equal(page.pieces.length, 0)
  page.still(false)
  assert.equal(page.pieces.length, 0)
  // 꺼져 있는 동안의 변화(끄기)는 날고 있는 조각을 건드리지 않는다
  fall(PIECE)
  page.still(false)
  assert.equal(page.pieces.length, 16)
})

test('날리지 않는 때: 조각이 없는 테마, 보이지 않는 패널, 동작 줄이기, 아직 날리는 중', () => {
  page.reset()
  fall(undefined)
  page.document.hidden = true
  fall(PIECE)
  page.document.hidden = false
  page.still(true)
  fall(PIECE)
  assert.deepEqual([page.pieces.length, page.timers.length], [0, 0])
  page.still(false)
  fall(PIECE)
  fall(PIECE) // 아직 날리는 중
  assert.deepEqual([page.pieces.length, page.timers.length], [16, 1])
})

// ── 완료 효과 ──────────────────────────────────────────────

const EFFECT = { html: '<div class="fx-x"></div>', css: '', ms: 5000 }
const layers = (): Piece[] => page.pieces.filter((p) => p.className === 'lt-fx')

test('완료 효과: 앞쪽 층 하나를 넣고 다 그릴 시간이 지나면 지운다. 조각이 없는 테마는 효과만 그리고, 그리는 중에는 더 그리지 않는다', () => {
  page.reset()
  fall(PIECE, EFFECT)
  assert.deepEqual([page.pieces.length, layers().map((l) => l.innerHTML)], [17, [EFFECT.html]])
  page.timers.find((t) => t.ms === EFFECT.ms + 500)?.run()
  assert.deepEqual([layers().length, page.pieces.length], [0, 16])
  page.reset()
  fall(undefined, EFFECT)
  fall(undefined, EFFECT) // 아직 그리는 중
  assert.deepEqual([page.pieces.length, layers().length, page.timers.length], [1, 1, 1])
  page.timers[0].run()
  assert.equal(page.pieces.length, 0)
})

test('완료 효과를 그리지 않는 때: 보이지 않는 패널, 동작 줄이기. 그리는 중에 동작 줄이기가 켜지면 바로 지운다', () => {
  page.reset()
  page.document.hidden = true
  fall(undefined, EFFECT)
  page.document.hidden = false
  page.still(true)
  fall(PIECE, EFFECT)
  assert.deepEqual([page.pieces.length, page.timers.length], [0, 0])
  page.still(false)
  fall(PIECE, EFFECT)
  page.still(true)
  assert.equal(page.pieces.length, 0)
})
