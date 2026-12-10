// 패널 칩 HTML·상태 표시줄 문구·화면 글자 (순수 함수)
import { assert, test } from 'orca/testing'
import { DAM } from './characters'
import { ago, chipHtml, esc, listHtml, splitProject, tabsHtml } from './chips'
import { langOf, MESSAGES, t, type Lang } from './i18n'
import { backgroundShells, countByCategory, displayTitle, expired, hasQuestion, oldestWaiting, previewLines, statusLine, waitScreen, type Row } from './sessions'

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
  const pics = [DAM.waiting, DAM.done, DAM.working, DAM.idle]
  assert.equal(new Set(pics).size, 4)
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
