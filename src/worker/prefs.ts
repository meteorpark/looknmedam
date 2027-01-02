// 보관·알림 설정과 접힘 기억: 이 워커만 쓰는 저장값을 온 차례대로 하나씩 바꾼다
import { parsePrefs, PREF_KEYS, PREFS_KEY, type PrefKey, type Prefs as PrefValues } from '../custom'
import { capFolds, FOLDS_KEY, groupKey, parseFolds, type Folds } from '../groups'
import type { Core } from './core'
import type { List } from './list'
import { inTurn } from './time'

export type Prefs = ReturnType<typeof createPrefs>

export function createPrefs(core: Core, { publish }: List, later: { boot(): Promise<void>; seenCheck(): void }) {
  const { orca, rows, usePrefs } = core
  const { seenCheck } = later
  /** prefs.set 의 차례. 읽기(prefs.get)와 설정 다시 읽기도 이것을 기다려, 저장 중에 연 패널이 옛 값을 받지 않게 한다 */
  const turns = inTurn()
  /** 저장해 둔 설정을 읽는다. 저장소를 못 읽으면 실패한다 (prefsRead 는 거짓으로 남는다).
   *  저장소에 없으면 0.19.x 까지 Orca 설정(contributes.settings)에 있던 값을 한 번 옮겨 적는다. 그 설정을 못 읽으면 기본값으로 두고 적지 않는다 (다음 시작 때 다시 옮긴다) */
  const readPrefs = async (): Promise<void> => {
    const saved = await orca.storage.get(PREFS_KEY)
    core.prefsRead = true
    if (saved !== undefined && saved !== null) return usePrefs(parsePrefs(saved))
    const old = await orca.settings.get().then(parsePrefs, () => null)
    if (!old) return
    usePrefs(old)
    await orca.storage.set(PREFS_KEY, old).catch(() => {})
  }
  /** 시작할 때 못 읽은 설정을 다시 읽는다 (prefs.set 과 같은 차례로). 읽히면 그 값으로 목록과 Orca 에서 본 완료 판단을 맞춘다. 또 못 읽으면 실패한다 */
  const rereadPrefs = (): Promise<void> =>
    turns.run(async () => {
      if (core.prefsRead) return
      await readPrefs()
      if (core.ready) publish(0)
      seenCheck()
    })

  /** 설정 하나를 바꾼다. 차례로 처리해, 앞의 저장이 끝나기 전에 온 요청이 앞의 값을 되돌리지 않게 한다.
   *  저장에 실패하면 값을 바꾸지 않고 실패를 돌려준다 (패널이 저장된 값으로 되돌린다).
   *  저장해 둔 값을 아직 못 읽었으면 먼저 읽는다. 못 읽으면 저장하지 않는다 (기본값에 이 값만 바꾼 것으로 저장해 둔 값을 덮지 않게) */
  const savePref = (key: string, value: unknown): Promise<PrefValues> =>
    turns.run(async () => {
      await later.boot()
      if (!core.prefsRead) await readPrefs()
      const k = key as PrefKey
      const ok = !PREF_KEYS.includes(k)
        ? false
        : k === 'keepDays' || k === 'frequentCount'
          ? typeof value === 'number' && Number.isFinite(value)
          : typeof value === 'boolean'
      if (!ok) throw new Error(`invalid setting: ${String(key)}`)
      const next = parsePrefs({ ...core.prefs, [k]: value })
      await orca.storage.set(PREFS_KEY, next)
      usePrefs(next)
      if (core.ready) publish(0) // 첫 sync 전에는 목록이 비어 있다. 그 sync 가 끝나면 새 보관 기간으로 내보낸다
      seenCheck() // Orca 에서 본 완료 확인을 켜고 끈 것을 바로 따른다
      return next
    })

  // 직접 접거나 펼친 묶음의 기억 (storage 'folds'). 이 워커만 쓰고, 저장과 정리를 온 차례대로 하나씩 한다 (서로 덮지 않게).
  // 기억은 지웠다고 확인된 워크스페이스(workspace.removed)의 것만 지운다. 목록에 없는 것은 근거가 못 된다 (SSH 가 끊긴 호스트의 것도 빠진다).
  // 플러그인이 꺼진 사이 지운 것은 남지만, 한도(capFolds)가 오래된 것부터 버린다
  const foldTurns = inTurn()
  const changeFolds = (change: (folds: Folds) => Folds): Promise<void> =>
    foldTurns.run(async () => {
      const folds = parseFolds(await orca.storage.get(FOLDS_KEY)) // 못 읽으면 여기서 실패한다 (빈 값으로 덮지 않게)
      const next = change(folds)
      if (next === folds) return
      // 첫 sync 전에는 지금 있는 묶음을 몰라 자르지 않는다
      await orca.storage.set(FOLDS_KEY, core.ready ? capFolds(next, new Set([...rows.values()].map(groupKey))) : next)
    })

  /** 진행 중인 저장을 기다린 뒤의 설정. 저장해 둔 값을 아직 못 읽었으면 다시 읽어 보고, 또 못 읽으면 실패한다 */
  const getPrefs = async (): Promise<PrefValues> => {
    await turns.idle()
    if (!core.prefsRead) await rereadPrefs()
    return core.prefs
  }
  return { readPrefs, rereadPrefs, getPrefs, savePref, changeFolds }
}
