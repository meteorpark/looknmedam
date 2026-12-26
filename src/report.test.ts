// 의견·문제 보내기 주소·본문 (순수 함수)
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 orca plugin test 는 Node 에서 돈다
import { readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { t } from './i18n'
import { ISSUE_NEW_URL, issueBody, REPO_URL, issueUrl, MAX_URL, osOf, PLUGIN_VERSION, WORDS, type Diagnostics } from './report'

const D: Diagnostics = {
  api: '1.10',
  workspaces: { total: 71, read: 6, idle: 65 },
  agents: { terminal: 6, chat: 8, noId: 2 },
  untitled: 2,
  lastSyncSec: 12,
  failed: 0,
  settings: { keepDays: 7, notifyWaiting: true, notifyDone: false },
  errors: ['14:02:11 세션 제목을 읽지 못함: timeout'],
  tabs: 'ok'
}

test('플러그인 버전은 orca-plugin.json 과 같다', () => {
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))
  assert.equal(PLUGIN_VERSION, manifest.version)
})

test('OS 이름', () => {
  assert.equal(osOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Orca/1.4.297 Chrome/140'), 'Windows')
  assert.equal(osOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Orca/1.4.291'), 'macOS')
  assert.equal(osOf('Mozilla/5.0 (X11; Linux x86_64)'), 'Linux')
  assert.equal(osOf(''), 'unknown')
})

test('본문: 양식 칸과 진단 표를 언어에 맞게 채운다', () => {
  const body = issueBody(D, { os: 'Windows', lang: 'ko' })
  assert.ok(body.includes('### 어떤 이야기인가요?'))
  assert.ok(body.includes('문제든 제안이든 좋아요'))
  assert.ok(body.includes('### 어떻게 되면 좋을까요?'))
  assert.ok(body.includes(`| 플러그인 | Looknme Dam ${PLUGIN_VERSION} |`))
  assert.ok(body.includes('| OS | Windows |'))
  assert.ok(body.includes('전체 71 · 이번에 읽음 6 · 쉬는 곳 65'))
  assert.ok(body.includes('터미널 6 · 채팅 8 · id 없음 2'))
  assert.ok(body.includes('14:02:11 세션 제목을 읽지 못함: timeout'))
  for (const lang of ['en', 'zh', 'ja'] as const) assert.ok(issueBody(D, { os: 'macOS', lang }).includes(`### ${WORDS[lang].what}`))
  // 오류가 없으면 (없음)
  assert.ok(issueBody({ ...D, errors: [] }, { os: 'macOS', lang: 'ko' }).includes('(없음)'))
})

test('본문: orca 명령으로 탭 정보를 읽었는지 한 줄 (네 언어, 세 값)', () => {
  assert.ok(issueBody(D, { os: 'macOS', lang: 'en' }).includes('| Tab info (orca command) | ok |'))
  assert.ok(issueBody({ ...D, tabs: 'none' }, { os: 'macOS', lang: 'en' }).includes('| Tab info (orca command) | not found |'))
  assert.ok(issueBody({ ...D, tabs: 'error' }, { os: 'macOS', lang: 'en' }).includes('| Tab info (orca command) | failed |'))
  assert.ok(issueBody({ ...D, tabs: 'none' }, { os: 'Windows', lang: 'ko' }).includes('| 탭 정보 (orca 명령) | 못 찾음 |'))
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) {
    const w = WORDS[lang].tabs
    assert.ok(w.label && w.ok && w.none && w.error, lang)
    assert.ok(issueBody({ ...D, tabs: 'error' }, { os: 'Linux', lang }).includes(`| ${w.label} | ${w.error} |`), lang)
  }
})

test('주소: 새 이슈 화면에 제목·본문을 담고, 길면 오래된 오류부터 뺀다', () => {
  const url = new URL(issueUrl(D, { os: 'Windows', lang: 'ko' }))
  assert.equal(`${url.origin}${url.pathname}`, ISSUE_NEW_URL)
  assert.equal(url.searchParams.get('title'), '[의견] ')
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) assert.ok(issueUrl(D, { os: 'Windows', lang }).length <= MAX_URL, lang)
  assert.ok(url.searchParams.get('body')?.includes('id 없음 2'))
  const long = { ...D, errors: Array.from({ length: 5 }, (_, i) => `오류${i} ` + 'x'.repeat(2000)) }
  const cut = issueUrl(long, { os: 'Windows', lang: 'ko' })
  assert.ok(cut.length <= MAX_URL)
  const body = new URL(cut).searchParams.get('body') ?? ''
  assert.ok(body.includes('오류4')) // 가장 최근 오류는 남는다
  assert.ok(!body.includes('오류0'))
})

test('표 칸에 줄바꿈·| 가 들어와도 표가 깨지지 않는다', () => {
  const body = issueBody({ ...D, api: '1.10\n| x' }, { os: 'macOS', lang: 'en' })
  assert.ok(body.includes('| Orca host API | 1.10 / x |'))
})

test('상태 표시줄 항목의 기본 아이콘은 사이드바 패널과 같은 종이다', () => {
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))
  assert.equal(manifest.contributes.statusBarItems[0].icon, 'bell')
  assert.equal(manifest.contributes.statusBarItems[0].icon, manifest.contributes.panels[0].icon)
})

test('의견 버튼 글자: 문제와 제안 둘 다 받는다고 읽힌다', () => {
  assert.equal(t('ko').feedback, '의견·문제 보내기 (GitHub)')
  assert.equal(t('en').feedback, 'Send feedback or report a problem (GitHub)')
  assert.equal(t('zh').feedback, '发送意见或反馈问题 (GitHub)')
  assert.equal(t('ja').feedback, '意見・問題を送る (GitHub)')
  assert.ok(!('reportIssue' in t('ko')))
})

test('별 주기: 패널 맨 위 바의 ☆ 버튼이 여는 주소는 manifest 의 저장소이고, 의견 보내기 주소는 그 아래', () => {
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))
  assert.equal(REPO_URL, manifest.repository)
  assert.equal(ISSUE_NEW_URL, `${REPO_URL}/issues/new`)
  // 버튼은 아이콘뿐이라 이름(aria-label·title)이 네 언어 모두 있어야 한다
  for (const lang of ['en', 'ko', 'zh', 'ja'] as const) assert.match(t(lang).star, /GitHub/, lang)
})
