// 지금 화면에 보이는 목록의 값: 워커가 준 것에, 워커의 답을 기다리지 않고 먼저 바꾼 것을 얹는다
import type { Closed } from '../closed'
import type { FolderPlaces } from '../folders'
import type { FrequentFolder } from '../frequent'
import { markRows, withChanges, type PinChange, type PinView } from '../pins'
import { CATEGORIES, type Category, type Counts, type Row } from '../sessions'
import { readLocal, writeLocal } from './local'

const FILTER_KEY = 'looknmedam.filter'
const CLOSED_OPEN_KEY = 'looknmedam.closedOpen'
const FREQUENT_OPEN_KEY = 'looknmedam.frequentOpen'
const EMPTY: Counts = { all: 0, waiting: 0, stopped: 0, done: 0, working: 0, idle: 0 }

export const state = {
  rows: [] as Row[],
  /** 책갈피 (꽂은 순서). 못 읽었으면 null, 쓸 수 없는 Orca 면 undefined. 워커가 준 것(serverPins)에 답을 기다리는 변경(pinChanges)을 얹은 것이다 */
  pins: undefined as readonly PinView[] | null | undefined,
  serverPins: undefined as readonly PinView[] | null | undefined,
  counts: EMPTY,
  /** 최근에 닫은 세션 (옛 Orca 라 워커가 보내지 않으면 undefined → 칸을 그리지 않는다) */
  closed: undefined as Closed[] | undefined,
  /** 폴더 줄의 실제 경로 (묶음 key → 자리, #28). 워커가 아는 것만 준다 */
  folders: {} as FolderPlaces,
  /** 업데이트 소식을 띄울 버전 (워커가 정한다). 없으면 줄을 그리지 않는다 */
  update: undefined as string | undefined,
  /** 칸을 펼쳤는지 (기본 펼침). 패널을 다시 열어도 남게 localStorage 에 둔다 */
  closedOpen: readLocal(CLOSED_OPEN_KEY) !== '0',
  /** 자주 연 폴더와 그 칸을 펼쳤는지 (닫은 세션 칸과 같다) */
  frequent: undefined as FrequentFolder[] | undefined,
  frequentOpen: readLocal(FREQUENT_OPEN_KEY) !== '0',
  filter: CATEGORIES.find((c) => c === readLocal(FILTER_KEY)) ?? ('all' as Category)
}

export const pinChanges = new Map<string, PinChange>()
export const usePins = (): void => {
  state.pins = state.serverPins && withChanges(state.serverPins, pinChanges)
  state.rows = markRows(state.rows, state.pins)
}

/** 분류 탭을 누른다. 켜진 탭을 다시 누르면 '전체'로 */
export function pickFilter(id: Category): void {
  state.filter = state.filter === id && id !== 'all' ? 'all' : id
  writeLocal(FILTER_KEY, state.filter)
}
export function toggleClosed(): void {
  state.closedOpen = !state.closedOpen
  writeLocal(CLOSED_OPEN_KEY, state.closedOpen ? '1' : '0')
}
export function toggleFrequent(): void {
  state.frequentOpen = !state.frequentOpen
  writeLocal(FREQUENT_OPEN_KEY, state.frequentOpen ? '1' : '0')
}
