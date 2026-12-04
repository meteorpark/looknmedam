// 화면 글자 (영어·한국어·중국어 간체·일본어). Orca 의 UI 언어(orca.locale)를 따른다.
// 모르는 언어는 영어로 보여 준다.
export type Lang = 'en' | 'ko' | 'zh' | 'ja'
export type Kind = 'waiting' | 'done' | 'working' | 'idle'
export type Filter = 'all' | Kind

/** BCP-47 언어 태그 → 지원 언어 (ko-KR → ko, zh-Hans-CN → zh, 그 밖은 en) */
export function langOf(locale: unknown): Lang {
  const tag = typeof locale === 'string' ? locale.toLowerCase() : ''
  if (tag.startsWith('ko')) return 'ko'
  if (tag.startsWith('ja')) return 'ja'
  if (tag.startsWith('zh')) return 'zh'
  return 'en'
}

type Messages = {
  tab: Record<Filter, string>
  state: Record<Kind, string>
  justNow: string
  minutesAgo: (n: number) => string
  hoursAgo: (n: number) => string
  daysAgo: (n: number) => string
  chat: string
  agent: string
  agentChat: (agent: string) => string
  currentWorkspace: string
  openTerminal: string
  openWorkspace: string
  markSeen: string
  remove: string
  emptyFilter: string
  emptyTitle: string
  emptyBody: string
  markAllSeen: string
  refresh: string
  loading: string
  loadError: (msg: string) => string
  statusWaiting: (title: string, more: number) => string
  statusCounts: (parts: { waiting: number; done: number; working: number; background: number }) => string
  /** 답은 끝났는데 백그라운드 셸이 돌고 있어 에이전트가 '작업 중'으로 남은 세션 */
  background: (shells: number) => string
  statusSeenOnly: (n: number) => string
  statusNone: string
  tooltip: (c: Record<Filter, number>) => string
  notifyWaiting: string
  notifyDone: string
  movedTo: (title: string) => string
  moveFailed: (title: string) => string
  noneWaiting: string
}

const join = (parts: (string | false)[]) => parts.filter(Boolean).join(' · ')

export const MESSAGES: Record<Lang, Messages> = {
  en: {
    tab: { all: 'All', waiting: 'Approval', done: 'Done', working: 'Working', idle: 'Seen' },
    state: { waiting: 'Needs approval', done: 'Done', working: 'Working', idle: 'Seen' },
    justNow: 'just now',
    minutesAgo: (n) => `${n}m ago`,
    hoursAgo: (n) => `${n}h ago`,
    daysAgo: (n) => `${n}d ago`,
    chat: 'chat',
    agent: 'Agent',
    agentChat: (a) => `${a} chat`,
    currentWorkspace: 'Current workspace',
    openTerminal: 'Click to go to this terminal',
    openWorkspace: 'Click to open this workspace',
    markSeen: 'Mark as seen',
    remove: 'Remove from list',
    emptyFilter: 'No sessions here',
    emptyTitle: 'No agent sessions',
    emptyBody: 'Start an agent such as Claude Code in Orca and it shows up here.',
    markAllSeen: '✓ Mark all done as seen',
    refresh: '↻ Refresh',
    loading: 'Loading…',
    loadError: (m) => `Could not read sessions: ${m}`,
    statusWaiting: (t, more) => `Approval: ${t}${more ? ` +${more}` : ''}`,
    statusCounts: (p) => join([p.waiting > 0 && `Approval ${p.waiting}`, p.done > 0 && `Done ${p.done}`, p.working > 0 && `Working ${p.working}`, p.background > 0 && `Background ${p.background}`]),
    background: (n) => `Background shell${n > 1 ? `s ${n}` : ''}`,
    statusSeenOnly: (n) => `Seen ${n}`,
    statusNone: 'No sessions',
    tooltip: (c) => `Looknme Dam — ${c.all} sessions · approval ${c.waiting} · done ${c.done} · working ${c.working} · seen ${c.idle}`,
    notifyWaiting: 'Needs approval',
    notifyDone: 'Done',
    movedTo: (t) => `Went to: ${t}`,
    moveFailed: (t) => `Could not go to: ${t}`,
    noneWaiting: 'No session is waiting for approval'
  },
  ko: {
    tab: { all: '전체', waiting: '승인', done: '완료', working: '작업', idle: '확인함' },
    state: { waiting: '승인 필요', done: '완료', working: '작업 중', idle: '확인함' },
    justNow: '방금',
    minutesAgo: (n) => `${n}분 전`,
    hoursAgo: (n) => `${n}시간 전`,
    daysAgo: (n) => `${n}일 전`,
    chat: '채팅',
    agent: '에이전트',
    agentChat: (a) => `${a} 채팅`,
    currentWorkspace: '현재 워크스페이스',
    openTerminal: '누르면 이 터미널로 이동',
    openWorkspace: '누르면 이 워크스페이스를 엶',
    markSeen: '확인함으로 옮기기',
    remove: '목록에서 빼기',
    emptyFilter: '해당 세션 없음',
    emptyTitle: '열린 에이전트 세션 없음',
    emptyBody: 'Orca 에서 Claude Code 같은 에이전트를 실행하면 여기에 보여요.',
    markAllSeen: '✓ 완료 모두 확인',
    refresh: '↻ 새로 고침',
    loading: '불러오는 중…',
    loadError: (m) => `세션을 읽지 못했어요: ${m}`,
    statusWaiting: (t, more) => `승인 대기: ${t}${more ? ` 외 ${more}` : ''}`,
    statusCounts: (p) => join([p.waiting > 0 && `승인 ${p.waiting}`, p.done > 0 && `완료 ${p.done}`, p.working > 0 && `작업 ${p.working}`, p.background > 0 && `백그라운드 ${p.background}`]),
    background: (n) => `백그라운드 셸 ${n}개`,
    statusSeenOnly: (n) => `확인함 ${n}`,
    statusNone: '세션 없음',
    tooltip: (c) => `룩앤미담 — 세션 ${c.all} · 승인 ${c.waiting} · 완료 ${c.done} · 작업 ${c.working} · 확인함 ${c.idle}`,
    notifyWaiting: '승인 필요',
    notifyDone: '완료',
    movedTo: (t) => `승인 대기로 이동: ${t}`,
    moveFailed: (t) => `이동하지 못했어요: ${t}`,
    noneWaiting: '승인을 기다리는 세션이 없어요'
  },
  zh: {
    tab: { all: '全部', waiting: '待批准', done: '已完成', working: '进行中', idle: '已查看' },
    state: { waiting: '需要批准', done: '已完成', working: '进行中', idle: '已查看' },
    justNow: '刚刚',
    minutesAgo: (n) => `${n} 分钟前`,
    hoursAgo: (n) => `${n} 小时前`,
    daysAgo: (n) => `${n} 天前`,
    chat: '聊天',
    agent: '智能体',
    agentChat: (a) => `${a} 聊天`,
    currentWorkspace: '当前工作区',
    openTerminal: '点击跳转到此终端',
    openWorkspace: '点击打开此工作区',
    markSeen: '标记为已查看',
    remove: '从列表中移除',
    emptyFilter: '没有相关会话',
    emptyTitle: '没有打开的智能体会话',
    emptyBody: '在 Orca 中运行 Claude Code 等智能体后，它们会显示在这里。',
    markAllSeen: '✓ 将已完成全部标为已查看',
    refresh: '↻ 刷新',
    loading: '加载中…',
    loadError: (m) => `无法读取会话：${m}`,
    statusWaiting: (t, more) => `待批准：${t}${more ? ` 等 ${more + 1} 个` : ''}`,
    statusCounts: (p) => join([p.waiting > 0 && `待批准 ${p.waiting}`, p.done > 0 && `已完成 ${p.done}`, p.working > 0 && `进行中 ${p.working}`, p.background > 0 && `后台 ${p.background}`]),
    background: (n) => `后台 shell ${n} 个`,
    statusSeenOnly: (n) => `已查看 ${n}`,
    statusNone: '没有会话',
    tooltip: (c) => `Looknme Dam — 会话 ${c.all} · 待批准 ${c.waiting} · 已完成 ${c.done} · 进行中 ${c.working} · 已查看 ${c.idle}`,
    notifyWaiting: '需要批准',
    notifyDone: '已完成',
    movedTo: (t) => `已跳转：${t}`,
    moveFailed: (t) => `无法跳转：${t}`,
    noneWaiting: '没有等待批准的会话'
  },
  ja: {
    tab: { all: 'すべて', waiting: '承認', done: '完了', working: '作業中', idle: '確認済み' },
    state: { waiting: '承認が必要', done: '完了', working: '作業中', idle: '確認済み' },
    justNow: 'たった今',
    minutesAgo: (n) => `${n}分前`,
    hoursAgo: (n) => `${n}時間前`,
    daysAgo: (n) => `${n}日前`,
    chat: 'チャット',
    agent: 'エージェント',
    agentChat: (a) => `${a} チャット`,
    currentWorkspace: '現在のワークスペース',
    openTerminal: 'クリックでこのターミナルへ移動',
    openWorkspace: 'クリックでこのワークスペースを開く',
    markSeen: '確認済みにする',
    remove: 'リストから外す',
    emptyFilter: '該当するセッションはありません',
    emptyTitle: 'エージェントのセッションはありません',
    emptyBody: 'Orca で Claude Code などのエージェントを起動するとここに表示されます。',
    markAllSeen: '✓ 完了をすべて確認済みにする',
    refresh: '↻ 更新',
    loading: '読み込み中…',
    loadError: (m) => `セッションを読み込めません: ${m}`,
    statusWaiting: (t, more) => `承認待ち: ${t}${more ? ` ほか${more}件` : ''}`,
    statusCounts: (p) => join([p.waiting > 0 && `承認待ち ${p.waiting}`, p.done > 0 && `完了 ${p.done}`, p.working > 0 && `作業中 ${p.working}`, p.background > 0 && `バックグラウンド ${p.background}`]),
    background: (n) => `バックグラウンド シェル ${n}件`,
    statusSeenOnly: (n) => `確認済み ${n}`,
    statusNone: 'セッションなし',
    tooltip: (c) => `Looknme Dam — セッション ${c.all} · 承認 ${c.waiting} · 完了 ${c.done} · 作業中 ${c.working} · 確認済み ${c.idle}`,
    notifyWaiting: '承認が必要',
    notifyDone: '完了',
    movedTo: (t) => `移動しました: ${t}`,
    moveFailed: (t) => `移動できません: ${t}`,
    noneWaiting: '承認待ちのセッションはありません'
  }
}

export const t = (lang: Lang): Messages => MESSAGES[lang] ?? MESSAGES.en
