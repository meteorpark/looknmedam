// 패널 칩 HTML·상태 표시줄 문구·화면 글자 (순수 함수)
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 orca plugin test 는 Node 에서 돈다
import { readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { DAM } from './characters'
import { ago, chipHtml, closedHtml, esc, firstFit, listHtml, listItems, shellHtml, splitProject, tabsHtml } from './chips'
import type { Closed } from './closed'
import { langOf, MESSAGES, t, type Lang } from './i18n'
import { backgroundShells, countByCategory, displayTitle, expired, hasQuestion, oldestWaiting, previewLines, statusLine, waitScreen, type Row } from './sessions'
import * as sessions from './sessions'

const row = (key: string, state: Row['state'], title: string, since = 0, dismissed = false): Row => ({
  key, terminalId: key, workspaceId: 'w1', workspaceName: '홈페이지', title, agent: 'claude', state, since, dismissed
})
const NOW = 10 * 60_000
const BLOB = DAM
const chip = (r: Row, lang: Lang = 'ko') => chipHtml(r, NOW, BLOB, lang)
/** 칩 둘째 줄을 화면에 보이는 글자로 */
const subText = (html: string) => {
  const start = html.indexOf('<span class="sub">')
  let depth = 0
  let end = start
  for (const m of html.slice(start).matchAll(/<(\/?)span\b[^>]*>/g)) {
    depth += m[1] ? -1 : 1
    if (!depth) { end = start + (m.index ?? 0) + m[0].length; break }
  }
  return html.slice(start, end).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')
}

test('칩 둘째 줄: 프로젝트 › 워크스페이스. 이름이 같거나 프로젝트를 모르면 워크스페이스만', () => {
  const r = row('t1', 'done', '정리')
  assert.equal(subText(chip({ ...r, project: 'gbike-gcoo', workspaceName: '운영' })), 'gbike-gcoo›운영 · 10분 전')
  assert.equal(subText(chip({ ...r, project: '03_Obsidian', workspaceName: '03_Obsidian' })), '03_Obsidian · 10분 전')
  assert.equal(subText(chip({ ...r, project: '' })), '홈페이지 · 10분 전')
  // 긴 프로젝트 이름은 끝 10글자를 따로 두어, 좁아지면 앞쪽만 … 로 줄어든다
  const long = chip({ ...r, project: 'gbike-lambda-payment-webhook-router', workspaceName: 'main' })
  assert.match(long, /<span class="ph">gbike-lambda-payment-webh<\/span><span class="pt">ook-router<\/span>/)
  assert.deepEqual(splitProject('gbike-gcoo'), ['gbike-gcoo', ''])
  // 칩에 마우스를 올리면 전체 이름
  assert.match(long, /title="정리\ngbike-lambda-payment-webhook-router › main · /)
  // 프로젝트 이름의 HTML 특수문자
  assert.match(chip({ ...r, project: '<b>x</b>' }), /&#60;b&#62;x/)
})

test('칩: 상태별 클래스·글자·버튼 (완료는 ✓와 ×, 확인함은 ×만, 나머지는 없음)', () => {
  const waiting = chip(row('t1', 'blocked', 'API 수정'))
  assert.match(waiting, /class="chip st-waiting"/)
  assert.match(waiting, /승인 필요/)
  assert.equal(subText(waiting), '홈페이지 · 10분 전')
  assert.ok(!waiting.includes('data-dismiss') && !waiting.includes('data-hide'))
  assert.match(waiting, /<svg/)
  const done = chip(row('t2', 'done', '리뷰'))
  assert.match(done, /st-done/)
  assert.match(done, /data-dismiss="t2"/)
  assert.match(done, /data-hide="t2"/)
  const seen = chip(row('t3', 'done', 'x', 0, true))
  assert.match(seen, /st-idle/)
  assert.match(seen, /확인함/)
  assert.ok(!seen.includes('data-dismiss') && seen.includes('data-hide="t3"'))
})

test('칩: 제목·키의 HTML 특수문자는 그대로 글자로 나온다', () => {
  const html = chip(row('a"b', 'working', '<img src=x onerror=alert(1)>'))
  assert.ok(!html.includes('<img'))
  assert.ok(html.includes('data-open="a&#34;b"'))
  assert.equal(esc(`<&>"'`), '&#60;&#38;&#62;&#34;&#39;')
})

test('탭·목록: 개수, 걸러 보기, 빈 안내', () => {
  const rows = [row('t1', 'waiting', 'a'), row('t2', 'working', 'b')]
  const c = countByCategory(rows)
  assert.match(tabsHtml(c, 'waiting', 'ko'), /class="tab t-waiting on"[^>]*><i><\/i>승인 <b>1<\/b>/)
  assert.match(tabsHtml(c, 'all', 'ko'), /t-done on|t-done zero/)
  const onlyWaiting = listHtml(rows, c, 'waiting', NOW, BLOB, 'ko')
  assert.ok(onlyWaiting.includes('data-open="t1"') && !onlyWaiting.includes('data-open="t2"'))
  assert.match(listHtml(rows, c, 'done', NOW, BLOB, 'ko'), /해당 세션 없음/)
  assert.match(listHtml([], countByCategory([]), 'all', NOW, BLOB, 'ko'), /열린 에이전트 세션 없음/)
})

test('몇 분 전 / 상태 표시줄 문구', () => {
  assert.equal(ago(NOW - 5_000, NOW, 'ko'), '방금')
  assert.equal(ago(NOW - 3 * 3600_000, NOW, 'ko'), '3시간 전')
  const rows = [row('t1', 'working', '빌드', 1), row('t2', 'blocked', '아주아주 긴 승인 대기 세션 제목입니다', 5), row('t3', 'waiting', '먼저 기다림', 2)]
  assert.equal(oldestWaiting(rows)?.key, 't3')
  assert.equal(statusLine(rows, countByCategory(rows), 'ko'), '승인 대기: 먼저 기다림 외 1')
  const calm = [row('t1', 'working', '빌드'), row('t2', 'done', '끝')]
  assert.equal(statusLine(calm, countByCategory(calm), 'ko'), '완료 1 · 작업 1')
  const seenOnly = [row('t1', 'done', '끝', 0, true)]
  assert.equal(statusLine(seenOnly, countByCategory(seenOnly), 'ko'), '확인함 1')
})

test('언어: Orca locale 을 따르고, 모르는 언어는 영어', () => {
  assert.equal(langOf('ko-KR'), 'ko')
  assert.equal(langOf('ja'), 'ja')
  assert.equal(langOf('zh-Hans-CN'), 'zh')
  assert.equal(langOf('zh-TW'), 'zh')
  assert.equal(langOf('fr-FR'), 'en')
  assert.equal(langOf(undefined), 'en')
  const rows = [row('t1', 'waiting', 'Deploy', 1), row('t2', 'waiting', 'Push', 2), row('t3', 'working', 'x')]
  const c = countByCategory(rows)
  assert.equal(statusLine(rows, c, 'en'), 'Approval: Deploy +1')
  assert.equal(statusLine(rows, c, 'ja'), '承認待ち: Deploy ほか1件')
  assert.equal(statusLine(rows, c, 'zh'), '待批准：Deploy 等 2 个')
  assert.equal(ago(NOW - 5 * 60_000, NOW, 'en'), '5m ago')
  assert.equal(ago(NOW - 2 * 86_400_000 - 1, NOW + 2 * 86_400_000, 'ja'), '4日前')
  assert.match(chip(row('t1', 'done', 'x'), 'en'), />Done</)
  assert.match(chip(row('t1', 'done', 'x', 0, true), 'zh'), /已查看/)
  assert.match(tabsHtml(c, 'all', 'ja'), /すべて <b>3<\/b>/)
})

test('언어: 네 언어 모두 같은 글자 항목을 빠짐없이 가진다', () => {
  const keys = (l: Lang) => Object.keys(MESSAGES[l]).sort()
  for (const l of ['ko', 'zh', 'ja'] as Lang[]) {
    assert.deepEqual(keys(l), keys('en'), `${l} 글자 항목이 영어와 다름`)
    assert.deepEqual(Object.keys(MESSAGES[l].tab).sort(), Object.keys(MESSAGES.en.tab).sort())
    assert.deepEqual(Object.keys(MESSAGES[l].state).sort(), Object.keys(MESSAGES.en.state).sort())
  }
  assert.equal(t('xx' as Lang), MESSAGES.en)
})

test('제목을 모르는 세션은 언어에 맞는 이름, 보관 기간이 지난 완료는 만료', () => {
  const chat: Row = { ...row('s:1', 'working', ''), terminalId: null, chat: true }
  assert.equal(displayTitle(chat, 'ko'), 'claude 채팅')
  assert.equal(displayTitle(chat, 'en'), 'claude chat')
  assert.equal(displayTitle({ ...row('t1', 'working', ''), agent: null }, 'ja'), 'エージェント')
  const week = 7 * 86_400_000
  assert.equal(expired(row('t1', 'done', 'a', 0), week + 1, week), true)
  assert.equal(expired(row('t1', 'done', 'a', 0, true), week + 1, week), true)
  assert.equal(expired(row('t1', 'done', 'a', 0), week - 1, week), false)
  assert.equal(expired(row('t1', 'waiting', 'a', 0), week * 10, week), false) // 승인 대기는 기간과 상관없이 남김
  assert.equal(expired(row('t1', 'done', 'a', 0), week * 10, 0), false) // 0 = 계속 보관
})

test('캐릭터: 담이 하나, 상태마다 다른 그림', () => {
  assert.equal(DAM.name, '담이')
  const pics = [DAM.waiting, DAM.stopped, DAM.done, DAM.working, DAM.idle]
  assert.equal(new Set(pics).size, 5)
  assert.ok(pics.every((p) => typeof p === 'string' && p.startsWith('<svg')))
  assert.ok(chipHtml(row('t1', 'working', 'a'), NOW, DAM, 'ko').includes(DAM.working))
  assert.ok(chipHtml(row('t2', 'blocked', 'a'), NOW, DAM, 'ko').includes(DAM.waiting))
})

test('채팅 칩·승인 미리보기', () => {
  assert.equal(subText(chip({ ...row('s:1', 'working', '정리'), terminalId: null, chat: true })), '홈페이지 · 채팅 · 10분 전')
  const waiting = chip({ ...row('t1', 'waiting', 'x'), preview: ['Do you want to proceed?', '<b>1. Yes</b>'] })
  assert.match(waiting, /class="pv"/)
  assert.ok(waiting.includes('&#60;b&#62;1. Yes'))
  assert.ok(!chip({ ...row('t2', 'working', 'x'), preview: ['a'] }).includes('class="pv"'))
})

test('터미널 미리보기 줄: 승인 창이면 하려는 일 + 질문 (선택지·안내 줄 빼고)', () => {
  const lines = [
    '⏺ 빌드 결과를 지웁니다', '╭────────────────────────╮', '│ Bash command │', '│   rm -rf dist │', '│   빌드 산출물 삭제 │',
    '│ Do you want to proceed? │', '│ ❯ 1. Yes │', "│   2. Yes, and don't ask again for rm commands │", '│   3. No, and tell Claude what to do differently (esc) │',
    '╰────────────────────────╯', '  Esc to cancel · Tab to amend', ''
  ]
  const pv = previewLines(lines)
  assert.deepEqual(pv, ['Bash command', 'rm -rf dist', '빌드 산출물 삭제', 'Do you want to proceed?'])
  assert.ok(hasQuestion(pv))
  assert.deepEqual(previewLines(['a', 'b', 'c', 'd', 'e']), ['b', 'c', 'd', 'e'])
  assert.equal(hasQuestion(['a', 'b']), false)
})

test('백그라운드 셸 판정: 일하는 표시가 있으면 아님, 셸 표시만 있으면 개수', () => {
  assert.equal(backgroundShells(['done', '❯', '  ⏵⏵ auto mode on · 1 shell · ↓ to manage']), 1)
  assert.equal(backgroundShells(['✻ Worked for 2m · 2 shells still running', '❯', '  ⏵⏵ auto mode on']), 2)
  assert.equal(backgroundShells(['✻ Thinking… (esc to interrupt)', '  ⏵⏵ auto mode on · 1 shell · ↓ to manage']), null)
  assert.equal(backgroundShells(['❯', '  ⏵⏵ auto mode on (shift+tab to cycle)']), null)
  assert.equal(backgroundShells([]), null)
  const bg: Row = { ...row('t1', 'working', '서버'), background: 1 }
  const html = chip(bg)
  assert.match(html, /st-bg/)
  assert.match(html, /백그라운드 셸 1개/)
  assert.ok(html.includes(BLOB.idle))
  const rows = [bg, row('t2', 'working', 'x')]
  assert.equal(statusLine(rows, countByCategory(rows), 'ko'), '작업 1 · 백그라운드 1')
  assert.equal(statusLine([bg], countByCategory([bg]), 'en'), 'Background 1')
})

test('승인 대기 화면: 승인 창이 떠 있는지, 사라지고 다시 일하는지 본다 (issue #4)', () => {
  // 실제 Claude Code 화면에서 딴 줄 (훅이 확인을 요구한 승인 창 → 허용 뒤 도구 실행 중 → 답이 끝남)
  const DIALOG = [
    ' Bash command', " perl -e 'sleep 30'", ' │ Hook PreToolUse:Bash requires confirmation for this command:', ' Do you want to proceed?',
    ' ❯ 1. Yes', '   2. No', ' tab to amend · ctrl+x r to report unwanted prompt · esc to cancel'
  ]
  const BUSY = [
    '⏺ Running the requested perl sleep command once · 11s', "  ⎿  $ perl -e 'sleep 30' (3s)", '     (ctrl+b to run in background)',
    '✢ Ideating… (8s · ↓ 409 tokens)', '────', '❯', '────', '  ⏸ manual mode on · esc to interrupt'
  ]
  const DONE = ['⏺ done', '✻ Sautéed for 35s · done 9:10 AM', '────', '❯', '────', '  ⏸ manual mode on']
  assert.equal(waitScreen(DIALOG), 'dialog')
  assert.equal(waitScreen(['│ Do you want to proceed? │', '│ ❯ 1. Yes │', '│   2. No │', '╰───╯']), 'dialog') // 테두리 안의 선택지
  assert.equal(waitScreen(['Which one?', '› 1. Yes, proceed', '  2. No', 'Press enter to confirm or esc to cancel']), 'dialog')
  assert.equal(waitScreen(BUSY), 'busy')
  assert.equal(waitScreen(['⏺ 답변', '❯', '  ⏵⏵ auto mode on (shift+tab to cycle) · esc to interrupt']), 'busy')
  assert.equal(waitScreen(DONE), null) // 일하는 표시도 승인 창도 없으면 모른다
  assert.equal(waitScreen([]), null)
  // 승인 창이 떠 있으면, 그 위에 예전 "esc to interrupt" 가 남아 있어도 승인 창이다
  assert.equal(waitScreen([...BUSY, ...DIALOG]), 'dialog')
  // 예전 승인 창이 위로 밀려 올라갔으면 지금 화면(아래쪽)만 본다
  assert.equal(waitScreen([...DIALOG, ...Array<string>(6).fill('출력 한 줄'), ...BUSY]), 'busy')
  // 도구 출력에 승인 창과 같은 글자가 찍혀도(깊이 들여쓴 줄, 맨 아래가 아닌 "esc to cancel") 승인 창으로 보지 않는다
  assert.equal(waitScreen(['⏺ Bash(grep -n Yes src)', '  ⎿  ❯ 1. Yes', '     tab to amend · esc to cancel', '     ❯ 2. No', '✢ Ideating… (8s)', '❯', '  ⏸ manual mode on · esc to interrupt']), 'busy')
  // 일하는 표시가 맨 아래 5줄 밖이면 세지 않는다 (알 수 없는 모양의 창이 아래를 차지한 경우)
  assert.equal(waitScreen(['✻ Thinking… (esc to interrupt)', 'Pick one', '( ) A', '( ) B', '( ) C', 'Enter to confirm']), null)
  // 번호 목록이 든 보통 답변은 승인 창이 아니다
  assert.equal(waitScreen(['1. 첫째 단계', '2. 둘째 단계', '❯', '  ⏵⏵ auto mode on · esc to interrupt']), 'busy')
})

test('터미널 미리보기 줄: 색·제어·방향 바꾸기 문자를 지우고 길이를 자른다', () => {
  assert.deepEqual(previewLines(['\x1b[31mred\x1b[0m']), ['red'])
  assert.deepEqual(previewLines(['\x1b]0;title\x07ok']), ['ok'])
  assert.deepEqual(previewLines(['abc‮fed']), ['abcfed'])
  assert.equal([...previewLines(['x'.repeat(500)])[0]].length, 200)
})

// ── 멈춤: 실패·중단으로 끝난 세션 (issue #3) ─────────────────────────────
const halted = (key: string, title = '토큰 소진'): Row => ({ ...row(key, 'done', title), stopped: true })

test('멈춤: 실패·중단으로 끝난 완료는 따로 세고, 확인하면 확인함으로 간다', () => {
  assert.equal(sessions.categoryOf(halted('t1')), 'stopped')
  assert.equal(sessions.categoryOf({ ...halted('t1'), dismissed: true }), 'idle')
  // 멈춤은 완료 상태에서만 뜻이 있다 (다시 일하는 줄에 남아 있어도 작업 중)
  assert.equal(sessions.categoryOf({ ...row('t2', 'working', 'x'), stopped: true }), 'working')
  const rows = [halted('t1'), row('t2', 'done', '끝'), row('t3', 'working', '빌드')]
  assert.deepEqual(countByCategory(rows), { all: 3, waiting: 0, stopped: 1, done: 1, working: 1, idle: 0 })
})

test('멈춤 판정: 메인 에이전트가 실패·중단으로 끝났을 때만 (Orca 가 빨간 점을 찍는 기준)', () => {
  const lead = (outcome?: string, state = 'done') => ({ state, ...(outcome ? { outcome } : {}) })
  assert.equal(sessions.stopVerdict(lead('failure')), true)
  assert.equal(sessions.stopVerdict(lead('interruption')), true)
  // 사람이 멈춘 것(cancellation)·새 지시로 바뀐 것(superseded)·확인 못 한 끝(unconfirmed)·성공은 멈춤이 아니다
  for (const outcome of ['success', 'cancellation', 'superseded', 'unconfirmed']) assert.equal(sessions.stopVerdict(lead(outcome)), false, outcome)
  // 판정이 실리지 않은 이벤트: 옛 Orca(mainAgent 없음), 결과 없는 완료, 아직 끝나지 않은 메인 에이전트
  assert.equal(sessions.stopVerdict(undefined), undefined)
  assert.equal(sessions.stopVerdict(lead()), undefined)
  assert.equal(sessions.stopVerdict(lead('failure', 'working')), undefined)
})

test('멈춤 칩: 멈춤 글자·그림에 완료처럼 ✓ 와 ×, 확인하면 확인함 칩', () => {
  const html = chip(halted('t1'))
  assert.match(html, /class="chip st-stopped"/)
  assert.match(html, /<span class="st">멈춤<\/span>/)
  assert.ok(html.includes('data-dismiss="t1"') && html.includes('data-hide="t1"'))
  assert.ok(DAM.stopped && html.includes(DAM.stopped))
  assert.match(chip(halted('t1'), 'en'), /<span class="st">Stopped<\/span>/)
  const seen = chip({ ...halted('t2'), dismissed: true })
  assert.match(seen, /class="chip st-idle"/)
  assert.ok(!seen.includes('data-dismiss') && seen.includes('data-hide="t2"'))
})

test('멈춤 탭: 기본 순서에서 승인 바로 뒤에 오고, 누르면 멈춤만 보인다', () => {
  const rows = [halted('t1'), row('t2', 'done', '끝')]
  const c = countByCategory(rows)
  const tabs = tabsHtml(c, 'stopped', 'ko')
  assert.deepEqual([...tabs.matchAll(/data-filter="(\w+)"/g)].map((x) => x[1]), ['all', 'waiting', 'stopped', 'done', 'working', 'idle'])
  assert.match(tabs, /class="tab t-stopped on"[^>]*><i><\/i>멈춤 <b>1<\/b>/)
  const only = listHtml(rows, c, 'stopped', NOW, BLOB, 'ko')
  assert.ok(only.includes('data-open="t1"') && !only.includes('data-open="t2"'))
})

test('상태 표시줄: 멈춤은 승인 다음에 세고 빨간색, 승인 대기가 있으면 승인이 먼저', () => {
  const rows = [halted('t1'), row('t2', 'done', '끝'), row('t3', 'working', '빌드')]
  const c = countByCategory(rows)
  assert.equal(statusLine(rows, c, 'ko'), '멈춤 1 · 완료 1 · 작업 1')
  assert.equal(statusLine(rows, c, 'en'), 'Stopped 1 · Done 1 · Working 1')
  assert.equal(sessions.statusTone(c), 'danger')
  assert.match(t('ko').tooltip(c), /승인 0 · 멈춤 1 · 완료 1/)
  const waiting = [...rows, row('t4', 'blocked', '허용할까요')]
  assert.equal(sessions.statusTone(countByCategory(waiting)), 'warning')
  assert.equal(statusLine(waiting, countByCategory(waiting), 'ko'), '승인 대기: 허용할까요')
  assert.equal(sessions.statusTone(countByCategory([row('t2', 'done', '끝')])), 'success')
})

test('알림 종류: 멈춤으로 끝나면 완료 대신 멈춤. 처음 보는 줄과 이미 끝나 있던 줄은 알리지 않는다', () => {
  assert.equal(sessions.notifyKind('working', 'done', true), 'stopped')
  assert.equal(sessions.notifyKind('blocked', 'done', true), 'stopped')
  assert.equal(sessions.notifyKind('working', 'done'), 'done')
  assert.equal(sessions.notifyKind(undefined, 'done', true), null)
  assert.equal(sessions.notifyKind('done', 'done', true, true), null) // 이미 멈춤이던 줄을 다시 읽은 것
  assert.equal(sessions.notifyKind('working', 'waiting', true), 'waiting')
})

test('완료 전체 읽음 처리: 버튼 이름은 하는 일을, 설명은 몇 개를 어디로 옮기는지 알려 준다', () => {
  assert.equal(t('ko').markAllSeen, '완료 전체 읽음 처리') // 버튼은 ✓✓ 그림이고, 이 이름은 화면 낭독기가 읽는다
  for (const lang of Object.keys(MESSAGES) as Lang[]) assert.ok(!/[✓↻]/.test(t(lang).markAllSeen), lang)
  assert.equal(t('ko').markAllSeenTip(3), '완료 3개를 모두 확인함으로 옮겨요')
  assert.equal(t('en').markAllSeenTip(3), 'Move all 3 done sessions to Seen')
  assert.equal(t('en').markAllSeenTip(1), 'Move the done session to Seen')
  for (const lang of ['zh', 'ja'] as Lang[]) assert.ok(t(lang).markAllSeenTip(2).includes('2'), lang)
  // 칩의 ✓ 도 같은 말을 쓴다
  assert.match(chip(row('t2', 'done', '리뷰')), /title="읽음 처리 \(확인함으로 옮기기\)"/)
})

test('멈춤 판정: 모르는 끝난 모양(새 Orca 가 늘린 값)은 멈춤 아님으로 단정하지 않고 판정 없음으로 둔다', () => {
  assert.equal(sessions.stopVerdict({ state: 'done', outcome: 'timeout' }), undefined)
})

test('알림 종류: 완료로 먼저 알려진 줄에 멈춤 판정이 뒤늦게 붙으면 그때 멈춤으로 알린다', () => {
  assert.equal(sessions.notifyKind('done', 'done', true, false), 'stopped')
  assert.equal(sessions.notifyKind('done', 'done', false, true), null) // 멈춤이 풀린 것은 알리지 않는다
  assert.equal(sessions.notifyKind('done', 'done', false, false), null)
  assert.equal(sessions.notifyKind(undefined, 'done', true, false), null) // 처음 보는 줄(시작 때)은 알리지 않는다
})

test('상태 표시줄 아이콘: 평소에는 사이드바 패널과 같은 종, 승인 대기는 경고, 멈춤은 오류', () => {
  assert.equal(sessions.statusIcon(countByCategory([row('t1', 'working', '작업'), row('t2', 'done', '끝')])), 'bell')
  assert.equal(sessions.statusIcon(countByCategory([])), 'bell')
  assert.equal(sessions.statusIcon(countByCategory([row('t3', 'blocked', '허용할까요'), halted('t4')])), 'warning')
  assert.equal(sessions.statusIcon(countByCategory([halted('t4'), row('t2', 'done', '끝')])), 'error')
})

// ── 지금 보고 있는 워크스페이스 표시 ──────────────────────────────────────
const at = (key: string, workspaceId: string | null, extra: Partial<Row> = {}): Row => ({ ...row(key, 'working', key), workspaceId, ...extra })

test('focusedKeys: 포커스가 없으면 아무것도 고르지 않는다', () => {
  assert.equal(sessions.focusedKeys([at('t1', 'w1')], null).size, 0)
})

test('focusedKeys: 터미널 id 가 맞는 행, 같은 워크스페이스의 채팅 행을 고른다', () => {
  const rows = [at('t1', 'w1'), at('c1', 'w1', { terminalId: null, chat: true }), at('t2', 'w2')]
  assert.deepEqual([...sessions.focusedKeys(rows, { workspaceId: 'w1', terminals: [{ id: 't1' }] })].sort(), ['c1', 't1'])
})

test('focusedKeys: 채팅 행은 focus.workspaceId 만으로도 맞는다 (터미널이 없어도)', () => {
  const rows = [at('c1', 'w1', { terminalId: null, chat: true }), at('t2', 'w2')]
  assert.deepEqual([...sessions.focusedKeys(rows, { workspaceId: 'w1', terminals: [] })], ['c1'])
})

test('focusedKeys: focus.workspaceId 가 목록이 쓰는 id 가 아니어도 터미널로 이어서 채팅 행을 고른다', () => {
  const rows = [at('t1', 'w1'), at('c1', 'w1', { terminalId: null, chat: true }), at('t2', 'w2')]
  assert.deepEqual([...sessions.focusedKeys(rows, { workspaceId: 'unknown-id', terminals: [{ id: 't1' }] })].sort(), ['c1', 't1'])
})

test('focusedKeys: 다른 워크스페이스의 행은 고르지 않는다', () => {
  const rows = [at('t2', 'w2'), at('t3', null)]
  assert.equal(sessions.focusedKeys(rows, { workspaceId: 'w1', terminals: [{ id: 'tx' }] }).size, 0)
})

test('focusedKeys: context 에 workspaceId 가 없으면 터미널로 워크스페이스를 찾아 같은 곳의 채팅 행도 고른다', () => {
  const rows = [at('t1', 'w1'), at('c1', 'w1', { terminalId: null, chat: true }), at('t2', 'w2')]
  assert.deepEqual([...sessions.focusedKeys(rows, { terminals: [{ id: 't1' }] })].sort(), ['c1', 't1'])
})

/** 칩 맨 바깥 div 의 속성들 */
const chipAttrs = (html: string) => (html.match(/^<div ([^>]*)>/)?.[1] ?? '')
/** 칩 안 요소들의 class 이름 모두 */
const classesIn = (html: string) => [...html.matchAll(/class="([^"]*)"/g)].flatMap((x) => x[1].split(' '))

test('칩: 보고 있는 워크스페이스면 here 클래스·눈 아이콘이 붙고, 설명은 칩 툴팁과 화면 낭독기용 글자로 준다', () => {
  const html = chip({ ...row('t1', 'done', '정리'), here: true }, 'ko')
  assert.ok(html.includes('class="chip st-done here"'), html)
  // 여러 칩에 같이 붙어 "현재"로만 읽히는 aria-current 는 쓰지 않는다
  assert.ok(!/\baria-current=/.test(html))
  // 눈은 꾸밈이라 aria-hidden, 13px 아이콘에 따로 title 을 달지 않는다
  assert.ok(html.includes('<span class="eye" aria-hidden="true"><svg viewBox="0 0 16 16"'))
  assert.ok(html.indexOf('class="eye"') < html.indexOf('class="name"'))
  assert.ok(html.includes('</svg></span><span class="name">'))
  // 칩 툴팁: 마지막 "눌러서 …" 줄 바로 앞에 한 줄
  assert.match(chipAttrs(html), /title="정리\n홈페이지 · 완료 · 10분 전\n지금 보고 있는 워크스페이스\n[^\n"]+"/)
  assert.ok(chip({ ...row('t1', 'done', '정리'), here: true }, 'en').includes(`\nThe workspace you&#39;re viewing\n`))
  // 화면 낭독기: 워크스페이스 이름 바로 뒤에 보이지 않는 글자
  assert.ok(html.includes('<span class="ws">홈페이지</span><span class="sr"> (지금 보고 있는 워크스페이스)</span><span class="rest">'), html)
})

test('칩: 보고 있지 않으면 here 클래스·눈·낭독기 글자·툴팁 줄이 없다', () => {
  for (const r of [row('t1', 'done', '정리'), { ...row('t1', 'done', '정리'), here: false }]) {
    // 글자 안의 "there"·"where" 같은 말에 걸리지 않게 class·속성만 본다
    const html = chip({ ...r, title: 'where is there' }, 'en')
    const cls = classesIn(html)
    assert.ok(!cls.includes('here') && !cls.includes('eye') && !cls.includes('sr'), html)
    assert.ok(!/\baria-current=/.test(html))
    assert.ok(!html.includes(t('en').viewing.replace(/'/g, '&#39;')))
    assert.ok(html.includes('class="chip st-done"'))
  }
})

test('칩: 보고 있는 워크스페이스의 다른 탭 뒤에 있으면 here behind 클래스, 눈 없음, 낭독기·툴팁은 "다른 탭"', () => {
  const html = chip({ ...row('t1', 'done', '정리'), here: true, behind: true }, 'ko')
  assert.ok(html.includes('class="chip st-done here behind"'), html)
  const cls = classesIn(html)
  assert.ok(!cls.includes('eye'), html)
  assert.ok(html.includes('<span class="line"><span class="name">'))
  assert.ok(html.includes('<span class="ws">홈페이지</span><span class="sr"> (보고 있는 워크스페이스의 다른 탭)</span><span class="rest">'), html)
  assert.match(chipAttrs(html), /title="정리\n홈페이지 · 완료 · 10분 전\n보고 있는 워크스페이스의 다른 탭\n[^\n"]+"/)
  assert.ok(!html.includes('지금 보고 있는 워크스페이스'))
  const en = chip({ ...row('t1', 'done', '정리'), here: true, behind: true }, 'en')
  assert.ok(en.includes(`\nAnother tab in the workspace you&#39;re viewing\n`), en)
  assert.ok(en.includes('<span class="sr"> (Another tab in the workspace you&#39;re viewing)</span>'), en)
  // here 가 없으면 behind 가 와도 아무 표시도 없다
  const away = chip({ ...row('t1', 'done', '정리'), behind: true }, 'ko')
  assert.ok(!classesIn(away).includes('behind') && !classesIn(away).includes('sr'), away)
})

test('다른 탭 문구는 네 언어 모두 있다', () => {
  assert.equal(t('en').viewingOther, "Another tab in the workspace you're viewing")
  assert.equal(t('ko').viewingOther, '보고 있는 워크스페이스의 다른 탭')
  assert.equal(t('zh').viewingOther, '正在查看的工作区中的其他标签页')
  assert.equal(t('ja').viewingOther, '表示中のワークスペースの別のタブ')
})

test('목록 조각: 칩마다 하나, 빈 안내도 하나. listHtml 은 이어 붙인 것', () => {
  const rows = [row('t1', 'working', '빌드'), row('t2', 'done', '정리')]
  const c = countByCategory(rows)
  const items = listItems(rows, c, 'all', NOW, BLOB, 'ko')
  assert.equal(items.length, 2)
  assert.ok(items.every((x) => x.startsWith('<div class="chip ') && x.endsWith('</div>')))
  assert.equal(items.join(''), listHtml(rows, c, 'all', NOW, BLOB, 'ko'))
  assert.deepEqual(listItems(rows, c, 'waiting', NOW, BLOB, 'ko'), ['<div class="empty">해당 세션 없음</div>'])
  assert.equal(listItems([], countByCategory([]), 'all', NOW, BLOB, 'ko').length, 1)
})

test('탭 여백 고르기: 들어가는 첫 단계, 하나도 안 들어가면 첫 단계(넉넉한 여백으로 줄바꿈)', () => {
  const levels = ['roomy', 'tight', 'nodot'] as const
  assert.equal(firstFit(levels, () => true), 'roomy')
  assert.equal(firstFit(levels, (l) => l !== 'roomy'), 'tight')
  assert.equal(firstFit(levels, (l) => l === 'nodot'), 'nodot')
  assert.equal(firstFit(levels, () => false), 'roomy')
  // 넉넉한 쪽부터 재고, 들어가면 더 재지 않는다
  const tried: string[] = []
  firstFit(levels, (l) => (tried.push(l), l === 'tight'))
  assert.deepEqual(tried, ['roomy', 'tight'])
})

// ── 최근에 닫은 세션 칸 ──────────────────────────────────────────────────
const shut = (sessionId: string, title: string, closedAt = NOW - 3 * 60_000, extra: Partial<Closed> = {}): Closed => ({
  sessionId, agent: 'claude', workspaceId: 'w1', workspaceName: '홈페이지', title, closedAt, ...extra
})
const idle = { opening: null, failed: new Set<string>() }

test('닫은 세션 칸: 옛 Orca 라 목록이 없으면(다시 열 수 없다) 칸을 그리지 않는다', () => {
  assert.equal(closedHtml(undefined, true, NOW, 'ko', idle), '')
  assert.equal(closedHtml(undefined, false, NOW, 'ko', idle), '')
})

test('닫은 세션 칸: 비어 있어도 머리(0)와 안내 한 줄을 그린다. 접으면 머리만', () => {
  const html = closedHtml([], true, NOW, 'ko', idle)
  assert.ok(html.includes('id="closedToggle"') && html.includes('aria-expanded="true"'))
  assert.ok(html.includes('최근에 닫은 세션') && html.includes('<b>0</b>'))
  assert.ok(html.includes(`<div id="closedList" class="cl-list"><div class="cl-empty">${t('ko').closedEmpty}</div></div>`))
  assert.ok(!html.includes('data-reopen') && !html.includes('cl-row'))
  const folded = closedHtml([], false, NOW, 'ko', idle)
  assert.ok(folded.includes('aria-expanded="false"') && folded.includes('<b>0</b>'))
  assert.ok(!folded.includes('cl-empty'))
  // 언어마다 안내가 있다
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) assert.ok(closedHtml([], true, NOW, lang, idle).includes(t(lang).closedEmpty) && t(lang).closedEmpty.length > 0)
})

test('닫은 세션 칸: 펼치면 줄마다 제목 · 워크스페이스 · 닫은 지 얼마 · 다시 열기 · ×', () => {
  const html = closedHtml([shut('s-1', '데이터 이전 스크립트'), shut('s-2', '', NOW - 25 * 60_000, { project: '웹', workspaceName: '모바일 앱' })], true, NOW, 'ko', idle)
  assert.ok(html.includes('id="closedToggle"') && html.includes('aria-expanded="true"'))
  assert.ok(html.includes('최근에 닫은 세션') && html.includes('<b>2</b>'))
  assert.ok(html.includes('data-reopen="s-1"') && html.includes('data-forget="s-1"') && html.includes('data-reopen="s-2"'))
  const text = html.replace(/<[^>]+>/g, '|')
  assert.ok(text.includes('데이터 이전 스크립트'))
  assert.ok(text.includes('홈페이지 · 3분 전'))
  assert.ok(text.includes('웹 › 모바일 앱 · 25분 전'))
  assert.ok(text.includes('|claude|')) // 제목을 모르면 에이전트 이름
  assert.ok(html.includes('↻ 다시 열기'))
  assert.ok(html.includes(`title="${t('ko').reopenTip}"`))
})

test('닫은 세션 칸: 접으면 머리만 (개수는 보인다)', () => {
  const html = closedHtml([shut('s-1', '가')], false, NOW, 'ko', idle)
  assert.ok(html.includes('aria-expanded="false"') && html.includes('<b>1</b>'))
  assert.ok(!html.includes('data-reopen'))
})

test('닫은 세션 칸: 여는 중이면 그 줄을 흐리게 하고 다시 열기 버튼을 모두 막는다. 열지 못한 줄은 빨간 안내', () => {
  const html = closedHtml([shut('s-1', '가'), shut('s-2', '나')], true, NOW, 'ko', { opening: 's-1', failed: new Set(['s-2']) })
  assert.ok(/class="cl-row opening" data-closed="s-1"/.test(html))
  assert.ok(/class="cl-row" data-closed="s-2"/.test(html))
  assert.equal(html.split('여는 중…').length, 2) // 여는 줄에만
  assert.ok(/data-reopen="s-1"[^>]*disabled/.test(html) && /data-reopen="s-2"[^>]*disabled/.test(html))
  assert.ok(html.includes(`<span class="cl-fail">${t('ko').reopenFailed}</span>`))
  // 여는 것이 없으면 막지 않는다
  assert.ok(!closedHtml([shut('s-1', '가')], true, NOW, 'ko', idle).includes('disabled'))
})

test('닫은 세션 칸: 이름·id 는 이스케이프한다', () => {
  const html = closedHtml([shut('a"b<c', '<img src=x>', NOW, { workspaceName: '<b>ws</b>' })], true, NOW, 'en', idle)
  assert.ok(!html.includes('<img src=x>') && !html.includes('<b>ws</b>'))
  assert.ok(html.includes('data-reopen="a&#34;b&#60;c"'))
  assert.ok(html.includes('Recently closed') && html.includes('↻ Reopen'))
})


test('placeOf: 프로젝트가 워크스페이스 이름과 다를 때만 "프로젝트 › 워크스페이스" (#9)', () => {
  assert.equal(sessions.placeOf({ workspaceName: 'develop', project: 'g2t' }, '현재'), 'g2t › develop')
  assert.equal(sessions.placeOf({ workspaceName: 'my-app', project: 'my-app' }, '현재'), 'my-app')
  assert.equal(sessions.placeOf({ workspaceName: 'my-app', project: '  ' }, '현재'), 'my-app')
  assert.equal(sessions.placeOf({ workspaceName: 'my-app' }, '현재'), 'my-app')
  assert.equal(sessions.placeOf({ workspaceName: '', project: 'g2t' }, '현재'), 'g2t › 현재')
})

// ── 패널 뼈대 (0.24): 바(⚙·의견·별·✓✓)가 분류 탭 위, 패널의 맨 위에 있다. 바에는 아이콘만 있다 ──────────────────
const PANEL_SRC: string = readFileSync(new URL('./panel.ts', import.meta.url), 'utf8')
const LANGS = Object.keys(MESSAGES) as Lang[]
/** 바 안의 버튼들 (HTML 조각) */
const barButtons = (lang: Lang): string[] => {
  const html = shellHtml(lang)
  return html.slice(0, html.indexOf('<div id="set"')).match(/<button.*?<\/button>/g) ?? []
}
const attr = (html: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(html)?.[1]

test('패널 뼈대: 바 → 업데이트 소식 → 탭 → 목록 → 최근에 닫은 세션 순서이고, 탭 키 순서도 같다', () => {
  for (const lang of LANGS) {
    const html = shellHtml(lang)
    const at = (id: string) => html.indexOf(`<div id="${id}"`)
    const order = ['bar', 'upd', 'tabs', 'err', 'list', 'closed'].map(at)
    assert.ok(order.every((v, i) => v >= 0 && (i === 0 || order[i - 1] < v)), `${lang} ${order}`)
    assert.equal(at('bar'), 0, lang) // 패널의 맨 위
    // 바 안의 순서: ⚙ · 의견 · 별 · ✓✓ 완료 전체 읽음 처리. 새로 고침은 없다 (목록은 저절로 바뀌고, 못 읽으면 저절로 다시 읽는다)
    const bar = html.slice(0, at('upd'))
    const buttons = [...bar.matchAll(/<button id="(\w+)"/g)].map((x) => x[1])
    assert.deepEqual(buttons, ['setBtn', 'reportBtn', 'starBtn', 'dismissAll'], lang)
    // 누르는 곳은 모두 바 안에 있고 (탭·목록은 나중에 그린다), 순서를 바꾸는 tabindex 는 없다
    assert.equal((html.match(/<button/g) ?? []).length, 4, lang)
    assert.ok(!html.includes('tabindex'), lang)
    const m = t(lang)
    assert.ok(bar.includes(`<button id="setBtn" type="button" aria-expanded="false" aria-controls="set" aria-label="${esc(m.settings)}" `), lang)
    assert.ok(html.includes(`<div class="empty">${esc(m.loading)}</div>`), lang)
  }
  // 설정 화면(#set)은 ⚙ 가 여는 곳이라 바 바로 다음에 둔다. 열리면 나머지를 다 숨기므로 화면 순서는 그대로다
  const ko = shellHtml('ko')
  assert.ok(ko.indexOf('<div id="bar"') < ko.indexOf('<div id="set"') && ko.indexOf('<div id="set"') < ko.indexOf('<div id="upd"'))
  assert.match(ko, /<div id="set" role="region" aria-labelledby="setT"><\/div>/)
})

test('바에는 아이콘만 둔다: 버튼마다 그림 하나, 짧은 이름(aria-label)과 하는 일을 알려 주는 설명(data-tip)', () => {
  for (const lang of LANGS) {
    const m = t(lang)
    const buttons = barButtons(lang)
    assert.equal(buttons.length, 4, lang)
    for (const b of buttons) {
      // 글자는 없고 그림만 (그림은 화면 낭독기에 숨긴다)
      assert.match(b, /^<button id="\w+" type="button"[^>]*><svg [^>]*aria-hidden="true">(?:<(?:path|circle) [^>]*\/>)+<\/svg><\/button>$/, `${lang} ${b}`)
      // 브라우저 설명(title)은 쓰지 않는다: 늦게 뜨고, 우리 설명과 겹쳐 두 개가 뜬다
      assert.ok(!b.includes(' title='), `${lang} ${b}`)
      // 화면 낭독기에는 설명도 간다 (화면의 설명은 CSS 가 그려서 읽히지 않는다)
      assert.equal(attr(b, 'aria-description'), attr(b, 'data-tip'), `${lang} ${b}`)
    }
    const [set, report, star, all] = buttons
    assert.deepEqual([set, report, star, all].map((b) => attr(b, 'aria-label')), [m.settings, m.feedback, m.star, m.markAllSeen].map(esc), lang)
    assert.deepEqual([set, report, star].map((b) => attr(b, 'data-tip')), [m.settingsTip, m.feedbackTip, m.starTip].map(esc), lang)
    // ✓✓ 의 설명은 개수가 들어가서 패널이 그릴 때마다 넣는다. 그 전에는 이름을 둔다
    assert.equal(attr(all, 'data-tip'), esc(m.markAllSeen), lang)
    // 설명은 이름보다 길다: 이름만 되풀이하지 않고 무엇을 하는지 알려 준다
    for (const [name, tip] of [[m.settings, m.settingsTip], [m.feedback, m.feedbackTip], [m.star, m.starTip], [m.markAllSeen, m.markAllSeenTip(3)]]) {
      assert.ok(tip !== name && tip.length > name.length, `${lang}: ${tip}`)
    }
    // 새로 고침 문구는 남아 있지 않다
    assert.ok(!('refresh' in m), lang)
  }
  assert.ok(!shellHtml('ko').includes('refresh'))
})

test('⚙ 의 설명은 설정 화면에서 바꿀 수 있는 것을 화면에 나오는 순서대로 든다', () => {
  // 설정 화면의 부분 제목 (보관·알림은 워커에서 값을 읽은 뒤에 나온다)
  const titles = (lang: Lang) => {
    const m = t(lang)
    return [m.charTitle, m.sizeTitle, m.viewTitle, m.layoutTitle, m.orderTitle, m.keepTitle, m.notifyTitle]
  }
  for (const lang of LANGS) {
    const m = t(lang)
    const [name, list] = m.settingsTip.split(/[:：]\s*/)
    assert.equal(name, m.settings, lang)
    const items = list.split(/[,、，]\s*/)
    assert.equal(items.length, titles(lang).length, `${lang}: ${m.settingsTip}`)
    // 든 것마다 그 부분의 제목에 있는 말이다 ("크기" ← "캐릭터 크기")
    items.forEach((item, i) => assert.ok(titles(lang)[i].toLowerCase().includes(item.toLowerCase()), `${lang}: ${item} ↔ ${titles(lang)[i]}`))
  }
  assert.equal(t('ko').settingsTip, '설정: 내 캐릭터, 크기, 색, 목록 모양, 순서, 보관, 알림')
  assert.equal(t('en').settingsTip, 'Settings: character, size, color, list layout, order, retention, notifications')
})

test('의견·별의 설명은 누르면 브라우저에 무엇이 열리는지 알려 준다', () => {
  assert.equal(t('ko').feedbackTip, '의견·문제 보내기: 브라우저에 GitHub 새 이슈 화면이 열려요')
  assert.equal(t('en').feedbackTip, 'Send feedback or report a problem: opens a new GitHub issue in your browser')
  assert.equal(t('ko').starTip, 'GitHub에서 별 주기: 브라우저에 저장소 페이지가 열려요')
  assert.equal(t('en').starTip, 'Star on GitHub: opens the repository page in your browser')
  for (const lang of LANGS) for (const tip of [t(lang).feedbackTip, t(lang).starTip]) assert.match(tip, /GitHub/, `${lang}: ${tip}`)
})

test('바의 설명은 기다림 없이 바 아래에 뜨고, 업데이트 소식·탭·목록 위에 겹치며, 바의 너비를 넘지 않는다', () => {
  const style: string = PANEL_SRC.slice(PANEL_SRC.indexOf('const STYLE = `')).split('`')[1].replace(/\/\*[\s\S]*?\*\//g, '')
  const rule = (sel: string) => new RegExp(`(?:^|[}\\n])\\s*${sel.replace(/[.*+?^$()[\]{}|\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(style)?.[1] ?? ''
  // 커서를 올리거나 키보드 초점이 오면 바로 (CSS 만으로 그려서 기다림이 없다)
  const tip = rule('#bar button:hover::after, #bar button:focus-visible::after')
  assert.match(tip, /content:attr\(data-tip\)/)
  assert.ok(!/transition|animation/.test(tip), tip)
  // 바가 기준이다: 바 아래쪽에, 왼쪽 끝에 맞춰, 바보다 넓지 않게. 길면 줄을 바꾼다 (잘리지 않게)
  assert.match(rule('#bar'), /position:relative/)
  assert.match(tip, /position:absolute/)
  assert.match(tip, /top:calc\(100% \+ \d+px\)/)
  assert.match(tip, /left:0/)
  assert.match(tip, /max-width:100%/)
  assert.match(tip, /box-sizing:border-box/)
  assert.match(tip, /white-space:normal/)
  assert.ok(!/overflow|text-overflow/.test(tip), tip)
  // 오른쪽 끝의 ✓✓ 는 오른쪽 끝에 맞춘다
  assert.match(rule('#bar #dismissAll::after'), /left:auto; right:0/)
  // 아래의 칩·폴더(position:relative)보다 위에 그린다. 누름은 가로채지 않는다
  assert.match(tip, /z-index:[1-9]/)
  assert.match(tip, /pointer-events:none/)
  // 커서가 한 버튼 위에 있으면 키보드 초점이 있는 다른 버튼의 설명은 숨긴다 (두 개가 겹쳐 뜨지 않게)
  assert.match(rule('#bar:has(button:hover) button:focus-visible:not(:hover)::after'), /content:none/)
  // 설정 화면의 ← 는 ⚙ 와 같은 자리다: 마우스로 돌아온 직후에는 ⚙ 의 커서 설명을 쉬고(.rest), 커서가 ⚙ 밖에서 움직이면 다시 켠다. 키보드 초점의 설명은 쉬지 않는다
  assert.match(rule('#bar #setBtn.rest:hover:not(:focus-visible)::after'), /content:none/)
  const rest = PANEL_SRC.slice(PANEL_SRC.indexOf('function restGearTip()'), PANEL_SRC.indexOf('function closeChar('))
  assert.match(rest, /gear\.classList\.add\('rest'\)/)
  assert.match(rest, /if \(gear\.contains\(ev\.target as Node\)\) return\n\s+gear\.classList\.remove\('rest'\)\n\s+document\.removeEventListener\('pointermove', wake\)/)
  assert.match(PANEL_SRC.slice(PANEL_SRC.indexOf('function closeChar(')).split('\n}\n')[0], /\n  restGearTip\(\)$/)
  // 버튼은 모두 그림이라 너비가 같다 (26px: 눌러지는 곳 24px 이상)
  assert.match(rule('#bar button'), /height:24px/)
  assert.match(rule('#bar button'), /padding:0 6px/)
  assert.match(rule('#bar button svg'), /display:block/)
  // ✓✓ 의 설명은 그릴 때마다 개수를 넣는다 (멈춤은 옮기지 않는다). 버튼 안의 그림을 눌러도 된다
  assert.match(PANEL_SRC, /const tip = m\.markAllSeenTip\(counts\.done\)/)
  assert.match(PANEL_SRC, /all\.dataset\.tip = tip/)
  assert.match(PANEL_SRC, /all\.setAttribute\('aria-description', tip\)/)
  assert.ok(!PANEL_SRC.includes(".title = m.markAllSeenTip"))
  assert.ok(PANEL_SRC.includes("t.closest('#dismissAll')"))
  // 완료가 없으면 ✓✓ 는 숨긴다
  assert.match(PANEL_SRC, /all\.style\.display = counts\.done \? '' : 'none'/)
})

test('새로 고침 버튼은 없다: 패널은 목록을 sessions.get 으로만 읽고, 못 읽으면 3초 뒤 저절로 다시 읽는다', () => {
  assert.ok(!PANEL_SRC.includes('sessions.refresh'))
  assert.ok(!/['"#]refresh['"]/.test(PANEL_SRC))
  assert.match(PANEL_SRC, /const RETRY_MS = 3_000\n/)
  assert.match(PANEL_SRC, /const sessionReads = retryRead\(\(\) => orca\.plugin\.request\('sessions\.get'\), apply, \(e\) => \{/)
  assert.match(PANEL_SRC, /\}, RETRY_MS\)\nconst load = sessionReads\.read\n/)
})

test('목록이 어느 길로 오든(읽기·워커의 알림) 그려지면 기다리던 다시 읽기를 버린다: 정상 목록 위에 읽기 오류가 다시 뜨지 않는다', () => {
  // 워커의 알림도 읽기와 같은 apply 로 그린다
  assert.match(PANEL_SRC, /orca\.plugin\.on\('sessions\.changed', apply\)/)
  const apply = /\nfunction apply\(snap: Snapshot\): void \{\n([\s\S]*?)\n\}\n/.exec(PANEL_SRC)?.[1] ?? ''
  // 늦게 온 옛 목록은 그리지 않으므로 세지 않는다. 그린 때에만 알린다 (오류 글씨를 지우는 곳과 같다)
  assert.match(apply, /^  if \(snap\.rev < rev\) return[^\n]*\n/)
  assert.match(apply, /\$\('err'\)\.style\.display = 'none'\n  sessionReads\.applied\(\)[^\n]*\n  render\(\)$/)
})

test('✓✓ 가 숨을 때 그 버튼에 초점이 있었으면 활성 분류 탭으로 옮긴다 (Enter 로 완료를 모두 옮긴 뒤 초점이 BODY 로 빠지지 않게)', () => {
  // 숨기기 직전에 초점을 본다. 그 버튼에 초점이 없었으면 (설정 화면이 열려 있을 때 포함) 초점을 건드리지 않는다
  assert.match(PANEL_SRC, /const leaving = !counts\.done && document\.activeElement === all\n  all\.style\.display = counts\.done \? '' : 'none'\n  if \(leaving\) focusTab\(\)\n/)
  // 옮기는 곳은 업데이트 소식 줄을 닫을 때와 같다: 켜진 탭, 없으면 첫 탭
  assert.match(PANEL_SRC, /const focusTab = \(\): void => \(\$\('tabs'\)\.querySelector<HTMLElement>\('\[data-filter\]\.on'\) \?\? \$\('tabs'\)\.querySelector<HTMLElement>\('\[data-filter\]'\)\)\?\.focus\(\)\n/)
  assert.match(PANEL_SRC, /if \(hadFocus\) focusTab\(\)\n/)
})

test('패널 뼈대: 패널이 그 뼈대를 그대로 쓰고, 예전 아래 바(#foot)는 남아 있지 않다', () => {
  assert.match(PANEL_SRC, /document\.body\.innerHTML = shellHtml\(lang\)/)
  assert.ok(!PANEL_SRC.includes('#foot') && !PANEL_SRC.includes('id="foot"'))
  const style: string = PANEL_SRC.slice(PANEL_SRC.indexOf('const STYLE = `')).split('`')[1].replace(/\/\*[\s\S]*?\*\//g, '')
  // 설정 화면이 열리면 바도 함께 숨는다 (패널 전체가 설정 화면)
  assert.match(style, /body\.set-open #bar,/)
  // 위쪽 두 바(바·탭)와 그 사이 업데이트 소식의 간격은 같다
  const gap = (sel: string) => new RegExp(`${sel} \\{[^}]*margin(?:-bottom)?:(?:0 0 )?(\\d+px)`).exec(style)?.[1]
  assert.equal(gap('#bar'), '6px')
  assert.equal(gap('\\.upd'), gap('#bar'))
  // 예전 위치 설명이 화면 글자에 남아 있지 않다
  for (const lang of Object.keys(MESSAGES) as Lang[]) {
    const m = t(lang)
    for (const text of [m.settings, m.feedback, m.star, m.settingsTip, m.feedbackTip, m.starTip, m.markAllSeenTip(2), m.charHint, m.orderHint]) assert.ok(!/bottom|아래|底部|下部|下の/.test(text), `${lang}: ${text}`)
  }
})
