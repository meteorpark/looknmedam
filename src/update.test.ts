// 업데이트 소식 한 줄: 띄울지 정하는 규칙, 문구, 줄 HTML
import { assert, test } from 'orca/testing'
import { MESSAGES, t, type Lang } from './i18n'
import { bootNotice, compareVersions, releaseUrl, SEEN_KEY, updateHtml } from './update'

test('버전 비교: 점으로 나눈 숫자를 앞에서부터 견준다', () => {
  assert.ok(compareVersions('0.19.0', '0.18.0') > 0)
  assert.ok(compareVersions('0.18.10', '0.18.9') > 0)
  assert.ok(compareVersions('1.0.0', '0.99.99') > 0)
  assert.equal(compareVersions('0.19.0', '0.19.0'), 0)
  assert.ok(compareVersions('0.9.0', '0.10.0') < 0)
})

test('띄울지: 본 버전이 낮으면 띄우고, 없으면 언어 저장값으로 처음 설치인지 가린다', () => {
  assert.equal(SEEN_KEY, 'seenVersion')
  const cur = '0.19.0'
  assert.deepEqual(bootNotice(null, true, cur), { show: true, write: null }) // 0.8.0 부터 써 온 사람의 업데이트
  assert.deepEqual(bootNotice(null, false, cur), { show: false, write: cur }) // 처음 설치
  assert.deepEqual(bootNotice('0.18.0', true, cur), { show: true, write: null })
  assert.deepEqual(bootNotice('0.18.0', false, cur), { show: true, write: null }) // 본 버전이 있으면 언어 저장값과 무관
  assert.deepEqual(bootNotice('0.19.0', true, cur), { show: false, write: null })
  assert.deepEqual(bootNotice('99.0.0', true, cur), { show: false, write: cur }) // 되돌림: 지금 버전으로 고쳐 적는다
})

test('띄울지: 저장값이 이상하면 없는 것으로 본다', () => {
  const cur = '0.19.0'
  for (const bad of [5, {}, 'abc', '', [], true]) {
    assert.deepEqual(bootNotice(bad, true, cur), { show: true, write: null }, JSON.stringify(bad))
    assert.deepEqual(bootNotice(bad, false, cur), { show: false, write: cur }, JSON.stringify(bad))
  }
})

test('새로워진 점: 그 버전의 GitHub 릴리스 페이지', () => {
  assert.equal(releaseUrl('0.19.0'), 'https://github.com/meteorpark/looknmedam/releases/tag/v0.19.0')
})

test('한국어 조사: 버전 끝 숫자가 0·3·6 이면 "으로", 나머지는 "로"', () => {
  const ko = t('ko')
  assert.equal(ko.updated('0.19.0'), '0.19.0으로 업데이트됨')
  assert.equal(ko.updated('0.19.3'), '0.19.3으로 업데이트됨')
  assert.equal(ko.updated('0.19.6'), '0.19.6으로 업데이트됨')
  assert.equal(ko.updated('0.19.1'), '0.19.1로 업데이트됨')
  assert.equal(ko.updated('0.19.7'), '0.19.7로 업데이트됨')
})

test('문구: 4개 언어', () => {
  const want: Record<Lang, { whatsNew: string; dismissUpdate: string }> = {
    en: { whatsNew: "What's new", dismissUpdate: 'Dismiss' },
    ko: { whatsNew: '새로워진 점', dismissUpdate: '닫기' },
    zh: { whatsNew: '更新内容', dismissUpdate: '关闭' },
    ja: { whatsNew: '変更点', dismissUpdate: '閉じる' }
  }
  for (const lang of Object.keys(MESSAGES) as Lang[]) {
    const m = t(lang)
    assert.ok(m.updated('0.19.0').includes('0.19.0'), lang)
    assert.equal(m.whatsNew, want[lang].whatsNew, lang)
    assert.equal(m.dismissUpdate, want[lang].dismissUpdate, lang)
  }
  assert.equal(t('en').updated('0.19.0'), 'Updated to 0.19.0')
  assert.equal(t('zh').updated('0.19.0'), '已更新到 0.19.0')
  assert.equal(t('ja').updated('0.19.0'), '0.19.0 に更新しました')
})

test('줄 HTML: 링크·닫기 버튼과 이름, 버전은 굵게, 글자는 이스케이프', () => {
  const html = updateHtml('0.19.0', 'ko')
  assert.ok(html.startsWith('<div class="upd"'), html)
  assert.ok(html.includes('id="updGo"'), html)
  assert.ok(html.includes('id="updX"'), html)
  assert.ok(html.includes('aria-label="닫기"'), html)
  assert.ok(html.includes('새로워진 점'), html)
  assert.ok(html.includes('<b>0.19.0</b>'), html)
  assert.ok(html.includes('으로 업데이트됨'), html)
  assert.ok(!updateHtml('<x>', 'en').includes('<x>'))
})
