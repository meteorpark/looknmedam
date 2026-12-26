// 화면 글자 (영어·한국어·중국어 간체·일본어). Orca 의 UI 언어(orca.locale)를 따른다.
// 모르는 언어는 영어로 보여 준다.
export type Lang = 'en' | 'ko' | 'zh' | 'ja'
export type Kind = 'waiting' | 'stopped' | 'done' | 'working' | 'idle'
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
  viewing: string
  /** 보고 있는 워크스페이스인데 다른 터미널 탭 뒤에 있는 세션 */
  viewingOther: string
  openTerminal: string
  openWorkspace: string
  markSeen: string
  remove: string
  emptyFilter: string
  emptyTitle: string
  emptyBody: string
  /** 맨 위 바의 ✓✓ 버튼 이름. 바의 버튼은 그림뿐이라 이름은 화면 낭독기가 읽고(aria-label), 화면에는 아래의 설명(…Tip)이 뜬다 */
  markAllSeen: string
  /** '완료 전체 읽음 처리' 버튼 설명: 몇 개를 어디로 옮기는지 */
  markAllSeenTip: (n: number) => string
  /** 말풍선 버튼: GitHub 에 의견·문제 보내기 */
  feedback: string
  /** 말풍선 버튼 설명: 누르면 무엇이 열리는지 */
  feedbackTip: string
  /** 패널 맨 위 바의 ☆ 버튼 이름 (저장소 페이지를 연다) */
  star: string
  /** ☆ 버튼 설명: 누르면 무엇이 열리는지 */
  starTip: string
  /** 업데이트 뒤 패널 맨 위 한 줄: 'v 로 업데이트됨' (src/update.ts) */
  updated: (v: string) => string
  /** 그 줄의 링크: 그 버전의 릴리스 노트를 연다 */
  whatsNew: string
  /** 그 줄의 × 이름 */
  dismissUpdate: string
  loading: string
  loadError: (msg: string) => string
  statusWaiting: (title: string, more: number) => string
  statusCounts: (parts: { waiting: number; stopped: number; done: number; working: number; background: number }) => string
  /** 답은 끝났는데 백그라운드 셸이 돌고 있어 에이전트가 '작업 중'으로 남은 세션 */
  background: (shells: number) => string
  statusSeenOnly: (n: number) => string
  statusNone: string
  tooltip: (c: Record<Filter, number>) => string
  notifyWaiting: string
  notifyDone: string
  /** 실패·중단으로 끝난 세션 알림 (승인 알림 설정을 따른다) */
  notifyStopped: string
  movedTo: (title: string) => string
  moveFailed: (title: string) => string
  noneWaiting: string
  settings: string
  /** ⚙ 버튼 설명: 설정 화면에서 바꿀 수 있는 것을 화면에 나오는 순서대로 (부분 제목의 말로) */
  settingsTip: string
  orderTitle: string
  orderHint: string
  moveUp: (what: string) => string
  moveDown: (what: string) => string
  resetOrder: string
  charTitle: string
  charHint: string
  charSizeHint: string
  charAll: string
  choose: string
  clear: string
  resetDam: string
  /** 설정 화면 '내 캐릭터'의 폴더 속 그림 칸: 워크스페이스 묶음의 폴더에 넣는 그림 */
  folderPic: string
  folderPicHint: string
  /** 설정 화면 머리줄의 ← 버튼: 목록 화면으로 돌아가기 */
  back: string
  charError: string
  /** 큰 GIF 를 움직이는 채로 줄이는 동안 (#11). size 는 파일 크기 */
  gifShrinking: (size: string) => string
  /** 움직이는 채로 줄이지 못해 멈춘 그림으로 저장했을 때 */
  gifStill: (size: string) => string
  /** 읽는 한도(20MB)보다 큰 파일 */
  charTooBig: (size: string, max: string) => string
  charSaveError: (size: string) => string
  /** 넣은 그림을 빼지 못했을 때 */
  charClearError: string
  sizeTitle: string
  /** 보고 있는 워크스페이스 색 (#7) */
  viewTitle: string
  viewHint: string
  viewColor: { cyan: string; blue: string; violet: string; pink: string; orange: string; yellow: string; green: string; gray: string }
  viewCustom: string
  strengthTitle: string
  strength: { soft: string; normal: string; strong: string }
  viewDemo: string
  size: { normal: string; large: string; xlarge: string; xxlarge: string; xxxlarge: string }
  /** 캐릭터 크기 미리보기 칩의 제목 (#13) */
  sizeDemo: string
  /** 설정 화면 '보관' 부분 (워커가 저장하는 prefs.keepDays) */
  keepTitle: string
  keepLabel: string
  keepHint: string
  keepUnit: (n: number) => string
  keepLess: string
  keepMore: string
  /** 설정 화면 '알림' 부분 (워커가 저장하는 prefs.notifyWaiting·notifyDone) */
  notifyTitle: string
  notifyWaitingLabel: string
  notifyWaitingHint: string
  notifyDoneLabel: string
  notifyDoneHint: string
  /** 목록 아래 '최근에 닫은 세션' 칸 */
  closedTitle: string
  /** 닫은 세션이 없을 때 칸 안의 안내 */
  closedEmpty: string
  reopen: string
  reopenTip: string
  reopening: string
  reopenFailed: string
  /** 묶은 목록의 맨 위 칸: 승인·멈춤 세션 */
  myTurn: string
  /** 묶은 목록의 워크스페이스 칸 제목 */
  groupsTitle: string
  foldAll: string
  unfoldAll: string
  /** 설정 화면 '목록 모양' 부분 */
  layoutTitle: string
  layoutHint: string
  layout: { groups: string; flat: string }
}

const join = (parts: (string | false)[]) => parts.filter(Boolean).join(' · ')

export const MESSAGES: Record<Lang, Messages> = {
  en: {
    tab: { all: 'All', waiting: 'Approval', stopped: 'Stopped', done: 'Done', working: 'Working', idle: 'Seen' },
    state: { waiting: 'Needs approval', stopped: 'Stopped', done: 'Done', working: 'Working', idle: 'Seen' },
    justNow: 'just now',
    minutesAgo: (n) => `${n}m ago`,
    hoursAgo: (n) => `${n}h ago`,
    daysAgo: (n) => `${n}d ago`,
    chat: 'chat',
    agent: 'Agent',
    agentChat: (a) => `${a} chat`,
    currentWorkspace: 'Current workspace',
    viewing: "The workspace you're viewing",
    viewingOther: "Another tab in the workspace you're viewing",
    openTerminal: 'Click to go to this terminal',
    openWorkspace: 'Click to open this workspace',
    markSeen: 'Mark as seen',
    remove: 'Remove from list',
    emptyFilter: 'No sessions here',
    emptyTitle: 'No agent sessions',
    emptyBody: 'Start an agent such as Claude Code in Orca and it shows up here.',
    markAllSeen: 'Mark all done as seen',
    markAllSeenTip: (n) => (n === 1 ? 'Move the done session to Seen' : `Move all ${n} done sessions to Seen`),
    feedback: 'Send feedback or report a problem (GitHub)',
    feedbackTip: 'Send feedback or report a problem: opens a new GitHub issue in your browser',
    star: 'Star on GitHub',
    starTip: 'Star on GitHub: opens the repository page in your browser',
    updated: (v) => `Updated to ${v}`,
    whatsNew: "What's new",
    dismissUpdate: 'Dismiss',
    loading: 'Loading…',
    loadError: (m) => `Could not read sessions: ${m}`,
    statusWaiting: (t, more) => `Approval: ${t}${more ? ` +${more}` : ''}`,
    statusCounts: (p) => join([p.waiting > 0 && `Approval ${p.waiting}`, p.stopped > 0 && `Stopped ${p.stopped}`, p.done > 0 && `Done ${p.done}`, p.working > 0 && `Working ${p.working}`, p.background > 0 && `Background ${p.background}`]),
    background: (n) => `Background shell${n > 1 ? `s ${n}` : ''}`,
    statusSeenOnly: (n) => `Seen ${n}`,
    statusNone: 'No sessions',
    tooltip: (c) => `Looknme Dam — ${c.all} sessions · approval ${c.waiting} · stopped ${c.stopped} · done ${c.done} · working ${c.working} · seen ${c.idle}`,
    notifyWaiting: 'Needs approval',
    notifyDone: 'Done',
    notifyStopped: 'Stopped',
    movedTo: (t) => `Went to: ${t}`,
    moveFailed: (t) => `Could not go to: ${t}`,
    noneWaiting: 'No session is waiting for approval',
    settings: 'Settings',
    settingsTip: 'Settings: character, size, color, list layout, order, retention, notifications',
    orderTitle: 'Order',
    orderHint: 'Order of the tabs, and of the chips under All.',
    moveUp: (w) => `Move ${w} up`,
    moveDown: (w) => `Move ${w} down`,
    resetOrder: 'Default order',
    charTitle: 'My character',
    charHint: 'Use your own picture instead of Dam: one for every state, or a different one per state. A GIF keeps moving; a large one is made smaller for you. Pictures stay on this computer.',
    charSizeHint: 'A square picture of 128×128 px or larger works best. It is cropped to a centered square and shown as a circle, so keep the face in the middle.',
    charAll: 'Every state',
    choose: 'Choose picture',
    clear: 'Remove',
    resetDam: 'Back to Dam',
    folderPic: 'Picture in the folders',
    folderPicHint: 'Every workspace folder shows this picture, whatever its state. Remove it and the folders go back to your character, or Dam. The whole picture is used, not cropped.',
    back: 'Back to the list',
    charError: 'Could not read that picture. Use PNG, JPG, GIF, WebP or SVG.',
    gifShrinking: (s) => `Making this ${s} GIF smaller…`,
    gifStill: (s) => `This GIF (${s}) could not be made smaller while moving, so it was saved as a still picture. Try a GIF resized to about 128×128 px, or a shorter one.`,
    charTooBig: (s, max) => `This file is ${s}. Use a picture up to ${max}; resizing it to about 128×128 px is enough.`,
    charSaveError: (s) => `Could not save this picture (${s}). Try again, or use a smaller one.`,
    charClearError: 'Could not remove the picture. Try again.',
    sizeTitle: 'Character size',
    viewTitle: 'Color of the workspace you are viewing',
    viewHint: 'Used for its chip background, the eye and its workspace name. Adjusted for light and dark themes.',
    viewColor: { cyan: 'Teal', blue: 'Blue', violet: 'Violet', pink: 'Pink', orange: 'Orange', yellow: 'Yellow', green: 'Green', gray: 'Gray' },
    viewCustom: 'Custom',
    strengthTitle: 'Strength',
    strength: { soft: 'Subtle', normal: 'Normal', strong: 'Strong' },
    viewDemo: 'Workspace you are viewing',
    size: { normal: 'Normal', large: 'Large', xlarge: 'Extra large', xxlarge: 'Huge', xxxlarge: 'Largest' },
    sizeDemo: 'Preview',
    keepTitle: 'Retention',
    keepLabel: 'Keep finished sessions',
    keepHint: 'Done, stopped and seen sessions leave the list after this many days. 0 keeps them until the terminal closes.',
    keepUnit: (n) => (n === 1 ? 'day' : 'days'),
    keepLess: 'One day fewer',
    keepMore: 'One day more',
    notifyTitle: 'Notifications',
    notifyWaitingLabel: 'When approval is needed',
    notifyWaitingHint: 'Also when an agent stops on a failure.',
    notifyDoneLabel: 'When an agent is done',
    notifyDoneHint: 'Can be frequent with many sessions.',
    closedTitle: 'Recently closed',
    closedEmpty: 'Close an agent tab and you can reopen it here for a day',
    reopen: '↻ Reopen',
    reopenTip: 'Continue this conversation in a new tab',
    reopening: 'Opening…',
    reopenFailed: "Couldn't reopen it",
    myTurn: 'Your turn',
    groupsTitle: 'Workspaces',
    foldAll: 'Collapse all',
    unfoldAll: 'Expand all',
    layoutTitle: 'List layout',
    layoutHint: 'By workspace keeps approval and stopped sessions on top and folds the rest under their workspaces.',
    layout: { groups: 'By workspace', flat: 'One list' }
  },
  ko: {
    tab: { all: '전체', waiting: '승인', stopped: '멈춤', done: '완료', working: '작업', idle: '확인함' },
    state: { waiting: '승인 필요', stopped: '멈춤', done: '완료', working: '작업 중', idle: '확인함' },
    justNow: '방금',
    minutesAgo: (n) => `${n}분 전`,
    hoursAgo: (n) => `${n}시간 전`,
    daysAgo: (n) => `${n}일 전`,
    chat: '채팅',
    agent: '에이전트',
    agentChat: (a) => `${a} 채팅`,
    currentWorkspace: '현재 워크스페이스',
    viewing: '지금 보고 있는 워크스페이스',
    viewingOther: '보고 있는 워크스페이스의 다른 탭',
    openTerminal: '누르면 이 터미널로 이동',
    openWorkspace: '누르면 이 워크스페이스를 엶',
    markSeen: '읽음 처리 (확인함으로 옮기기)',
    remove: '목록에서 빼기',
    emptyFilter: '해당 세션 없음',
    emptyTitle: '열린 에이전트 세션 없음',
    emptyBody: 'Orca 에서 Claude Code 같은 에이전트를 실행하면 여기에 보여요.',
    markAllSeen: '완료 전체 읽음 처리',
    markAllSeenTip: (n) => `완료 ${n}개를 모두 확인함으로 옮겨요`,
    feedback: '의견·문제 보내기 (GitHub)',
    feedbackTip: '의견·문제 보내기: 브라우저에 GitHub 새 이슈 화면이 열려요',
    star: 'GitHub에서 별 주기',
    starTip: 'GitHub에서 별 주기: 브라우저에 저장소 페이지가 열려요',
    // 조사는 버전 끝 숫자의 읽는 소리로 고른다: 영·삼·육(받침 ㅇ·ㅁ·ㄱ) → 으로, 나머지(ㄹ 받침·받침 없음) → 로
    updated: (v) => `${v}${/[036]$/.test(v) ? '으로' : '로'} 업데이트됨`,
    whatsNew: '새로워진 점',
    dismissUpdate: '닫기',
    loading: '불러오는 중…',
    loadError: (m) => `세션을 읽지 못했어요: ${m}`,
    statusWaiting: (t, more) => `승인 대기: ${t}${more ? ` 외 ${more}` : ''}`,
    statusCounts: (p) => join([p.waiting > 0 && `승인 ${p.waiting}`, p.stopped > 0 && `멈춤 ${p.stopped}`, p.done > 0 && `완료 ${p.done}`, p.working > 0 && `작업 ${p.working}`, p.background > 0 && `백그라운드 ${p.background}`]),
    background: (n) => `백그라운드 셸 ${n}개`,
    statusSeenOnly: (n) => `확인함 ${n}`,
    statusNone: '세션 없음',
    tooltip: (c) => `룩앤미담 — 세션 ${c.all} · 승인 ${c.waiting} · 멈춤 ${c.stopped} · 완료 ${c.done} · 작업 ${c.working} · 확인함 ${c.idle}`,
    notifyWaiting: '승인 필요',
    notifyDone: '완료',
    notifyStopped: '멈춤',
    movedTo: (t) => `승인 대기로 이동: ${t}`,
    moveFailed: (t) => `이동하지 못했어요: ${t}`,
    noneWaiting: '승인을 기다리는 세션이 없어요',
    settings: '설정',
    settingsTip: '설정: 내 캐릭터, 크기, 색, 목록 모양, 순서, 보관, 알림',
    orderTitle: '순서',
    orderHint: '위쪽 탭과 전체 목록에 보이는 순서예요.',
    moveUp: (w) => `${w} 위로`,
    moveDown: (w) => `${w} 아래로`,
    resetOrder: '기본 순서로',
    charTitle: '내 캐릭터',
    charHint: '담이 대신 내 그림을 써요. 한 장으로 모든 상태에 쓰거나, 상태마다 따로 넣을 수 있어요. GIF는 움직이는 그대로 보여요. 큰 GIF는 알아서 줄여 드려요. 그림은 이 컴퓨터에만 저장돼요.',
    charSizeHint: '정사각형 그림, 128×128px 이상을 권해요. 가운데를 정사각형으로 잘라 동그랗게 보여 주니 얼굴이 가운데 오게 해 주세요.',
    charAll: '모든 상태',
    choose: '그림 고르기',
    clear: '빼기',
    resetDam: '담이로 되돌리기',
    folderPic: '폴더 속 그림',
    folderPicHint: '넣으면 모든 워크스페이스 폴더가 상태와 상관없이 이 그림을 써요. 빼면 내 캐릭터(없으면 담이)로 돌아가요. 그림은 자르지 않고 통째로 넣어요.',
    back: '목록으로',
    charError: '그림을 읽지 못했어요. PNG·JPG·GIF·WebP·SVG 를 써 주세요.',
    gifShrinking: (s) => `GIF(${s})를 줄이는 중이에요…`,
    gifStill: (s) => `이 GIF(${s})는 움직이는 채로 줄이지 못해서 멈춘 그림으로 저장했어요. 128×128px 정도로 줄이거나 더 짧은 GIF로 해 보세요.`,
    charTooBig: (s, max) => `이 파일은 ${s}예요. ${max} 이하의 그림을 써 주세요. 128×128px 정도로 줄이면 충분해요.`,
    charSaveError: (s) => `이 그림(${s})을 저장하지 못했어요. 다시 해 보거나 더 작은 그림으로 해 보세요.`,
    charClearError: '그림을 빼지 못했어요. 다시 해 보세요.',
    sizeTitle: '캐릭터 크기',
    viewTitle: '보고 있는 워크스페이스 색',
    viewHint: '지금 보고 있는 워크스페이스의 칩 배경·눈·이름에 쓰는 색입니다. 밝은·어두운 테마에 맞게 조절됩니다.',
    viewColor: { cyan: '청록', blue: '파랑', violet: '보라', pink: '분홍', orange: '주황', yellow: '노랑', green: '초록', gray: '회색' },
    viewCustom: '직접 고르기',
    strengthTitle: '진하기',
    strength: { soft: '옅게', normal: '보통', strong: '진하게' },
    viewDemo: '보고 있는 워크스페이스',
    size: { normal: '보통', large: '크게', xlarge: '아주 크게', xxlarge: '훨씬 크게', xxxlarge: '가장 크게' },
    sizeDemo: '미리보기',
    keepTitle: '보관',
    keepLabel: '끝난 세션 보관',
    keepHint: '완료·멈춤·확인함은 이 기간이 지나면 목록에서 빠져요. 0이면 터미널을 닫을 때까지 둬요.',
    keepUnit: () => '일',
    keepLess: '하루 줄이기',
    keepMore: '하루 늘리기',
    notifyTitle: '알림',
    notifyWaitingLabel: '승인이 필요할 때',
    notifyWaitingHint: '실패로 멈췄을 때도 알려요.',
    notifyDoneLabel: '완료했을 때',
    notifyDoneHint: '세션이 많으면 자주 올 수 있어요.',
    closedTitle: '최근에 닫은 세션',
    closedEmpty: '에이전트 탭을 닫으면 하루 동안 여기서 다시 열 수 있습니다',
    reopen: '↻ 다시 열기',
    reopenTip: '새 탭에서 이 대화를 이어서 엽니다',
    reopening: '여는 중…',
    reopenFailed: '열지 못했습니다',
    myTurn: '내 차례',
    groupsTitle: '워크스페이스',
    foldAll: '모두 접기',
    unfoldAll: '모두 펼치기',
    layoutTitle: '목록 모양',
    layoutHint: '워크스페이스로 묶으면 승인·멈춤은 맨 위에 펼쳐 두고 나머지는 워크스페이스마다 접어 둬요.',
    layout: { groups: '워크스페이스로 묶기', flat: '한 목록' }
  },
  zh: {
    tab: { all: '全部', waiting: '待批准', stopped: '已停止', done: '已完成', working: '进行中', idle: '已查看' },
    state: { waiting: '需要批准', stopped: '已停止', done: '已完成', working: '进行中', idle: '已查看' },
    justNow: '刚刚',
    minutesAgo: (n) => `${n} 分钟前`,
    hoursAgo: (n) => `${n} 小时前`,
    daysAgo: (n) => `${n} 天前`,
    chat: '聊天',
    agent: '智能体',
    agentChat: (a) => `${a} 聊天`,
    currentWorkspace: '当前工作区',
    viewing: '正在查看的工作区',
    viewingOther: '正在查看的工作区中的其他标签页',
    openTerminal: '点击跳转到此终端',
    openWorkspace: '点击打开此工作区',
    markSeen: '标记为已查看',
    remove: '从列表中移除',
    emptyFilter: '没有相关会话',
    emptyTitle: '没有打开的智能体会话',
    emptyBody: '在 Orca 中运行 Claude Code 等智能体后，它们会显示在这里。',
    markAllSeen: '将已完成全部标为已查看',
    markAllSeenTip: (n) => `将 ${n} 个已完成会话全部移到“已查看”`,
    feedback: '发送意见或反馈问题 (GitHub)',
    feedbackTip: '发送意见或反馈问题：在浏览器中打开 GitHub 新 issue 页面',
    star: '在 GitHub 上点星',
    starTip: '在 GitHub 上点星：在浏览器中打开仓库页面',
    updated: (v) => `已更新到 ${v}`,
    whatsNew: '更新内容',
    dismissUpdate: '关闭',
    loading: '加载中…',
    loadError: (m) => `无法读取会话：${m}`,
    statusWaiting: (t, more) => `待批准：${t}${more ? ` 等 ${more + 1} 个` : ''}`,
    statusCounts: (p) => join([p.waiting > 0 && `待批准 ${p.waiting}`, p.stopped > 0 && `已停止 ${p.stopped}`, p.done > 0 && `已完成 ${p.done}`, p.working > 0 && `进行中 ${p.working}`, p.background > 0 && `后台 ${p.background}`]),
    background: (n) => `后台 shell ${n} 个`,
    statusSeenOnly: (n) => `已查看 ${n}`,
    statusNone: '没有会话',
    tooltip: (c) => `Looknme Dam — 会话 ${c.all} · 待批准 ${c.waiting} · 已停止 ${c.stopped} · 已完成 ${c.done} · 进行中 ${c.working} · 已查看 ${c.idle}`,
    notifyWaiting: '需要批准',
    notifyDone: '已完成',
    notifyStopped: '已停止',
    movedTo: (t) => `已跳转：${t}`,
    moveFailed: (t) => `无法跳转：${t}`,
    noneWaiting: '没有等待批准的会话',
    settings: '设置',
    settingsTip: '设置：我的角色、大小、颜色、列表样式、顺序、保留、通知',
    orderTitle: '顺序',
    orderHint: '顶部标签和“全部”列表中的显示顺序。',
    moveUp: (w) => `${w} 上移`,
    moveDown: (w) => `${w} 下移`,
    resetOrder: '恢复默认顺序',
    charTitle: '我的角色',
    charHint: '用你自己的图片代替 Dam：一张图用于所有状态，或每个状态各放一张。GIF 会保持动画，较大的 GIF 会自动缩小。图片只保存在这台电脑上。',
    charSizeHint: '建议使用 128×128px 以上的正方形图片。图片会从中间裁成正方形并显示为圆形，请把脸放在中间。',
    charAll: '所有状态',
    choose: '选择图片',
    clear: '移除',
    resetDam: '恢复为 Dam',
    folderPic: '文件夹里的图片',
    folderPicHint: '放入后，所有工作区文件夹都会显示这张图片，不随状态变化。移除后会恢复为你的角色（没有则为 Dam）。图片不会被裁剪，会完整显示。',
    back: '返回列表',
    charError: '无法读取这张图片。请使用 PNG、JPG、GIF、WebP 或 SVG。',
    gifShrinking: (s) => `正在缩小这个 GIF（${s}）…`,
    gifStill: (s) => `这个 GIF（${s}）无法在保持动画的情况下缩小，已保存为静态图片。请换成约 128×128px 或更短的 GIF。`,
    charTooBig: (s, max) => `这个文件有 ${s}。请使用 ${max} 以内的图片，缩小到约 128×128px 就足够了。`,
    charSaveError: (s) => `无法保存这张图片（${s}）。请重试，或换一张小一些的。`,
    charClearError: '无法移除图片，请重试。',
    sizeTitle: '角色大小',
    viewTitle: '正在查看的工作区颜色',
    viewHint: '用于正在查看的工作区的卡片背景、眼睛图标和工作区名称，并按浅色和深色主题自动调整。',
    viewColor: { cyan: '青色', blue: '蓝色', violet: '紫色', pink: '粉色', orange: '橙色', yellow: '黄色', green: '绿色', gray: '灰色' },
    viewCustom: '自定义',
    strengthTitle: '浓度',
    strength: { soft: '浅', normal: '标准', strong: '深' },
    viewDemo: '正在查看的工作区',
    size: { normal: '标准', large: '大', xlarge: '特大', xxlarge: '超特大', xxxlarge: '最大' },
    sizeDemo: '预览',
    keepTitle: '保留',
    keepLabel: '保留已结束的会话',
    keepHint: '已完成、已停止和已查看的会话超过这个天数后会从列表中移除。设为 0 则保留到终端关闭。',
    keepUnit: () => '天',
    keepLess: '减少一天',
    keepMore: '增加一天',
    notifyTitle: '通知',
    notifyWaitingLabel: '需要批准时',
    notifyWaitingHint: '因失败而停止时也会通知。',
    notifyDoneLabel: '完成时',
    notifyDoneHint: '会话多时可能会很频繁。',
    closedTitle: '最近关闭的会话',
    closedEmpty: '关闭智能体标签页后，一天内可在这里重新打开',
    reopen: '↻ 重新打开',
    reopenTip: '在新标签页中继续此对话',
    reopening: '正在打开…',
    reopenFailed: '无法重新打开',
    myTurn: '待你处理',
    groupsTitle: '工作区',
    foldAll: '全部折叠',
    unfoldAll: '全部展开',
    layoutTitle: '列表样式',
    layoutHint: '按工作区分组时，待批准和已停止的会话始终显示在最上方，其余会话折叠在各自的工作区下。',
    layout: { groups: '按工作区分组', flat: '单一列表' }
  },
  ja: {
    tab: { all: 'すべて', waiting: '承認', stopped: '停止', done: '完了', working: '作業中', idle: '確認済み' },
    state: { waiting: '承認が必要', stopped: '停止', done: '完了', working: '作業中', idle: '確認済み' },
    justNow: 'たった今',
    minutesAgo: (n) => `${n}分前`,
    hoursAgo: (n) => `${n}時間前`,
    daysAgo: (n) => `${n}日前`,
    chat: 'チャット',
    agent: 'エージェント',
    agentChat: (a) => `${a} チャット`,
    currentWorkspace: '現在のワークスペース',
    viewing: 'いま表示しているワークスペース',
    viewingOther: '表示中のワークスペースの別のタブ',
    openTerminal: 'クリックでこのターミナルへ移動',
    openWorkspace: 'クリックでこのワークスペースを開く',
    markSeen: '確認済みにする',
    remove: 'リストから外す',
    emptyFilter: '該当するセッションはありません',
    emptyTitle: 'エージェントのセッションはありません',
    emptyBody: 'Orca で Claude Code などのエージェントを起動するとここに表示されます。',
    markAllSeen: '完了をすべて確認済みにする',
    markAllSeenTip: (n) => `完了 ${n}件をすべて「確認済み」へ移します`,
    feedback: '意見・問題を送る (GitHub)',
    feedbackTip: '意見・問題を送る: ブラウザーで GitHub の新しい Issue 画面を開きます',
    star: 'GitHub でスターを付ける',
    starTip: 'GitHub でスターを付ける: ブラウザーでリポジトリのページを開きます',
    updated: (v) => `${v} に更新しました`,
    whatsNew: '変更点',
    dismissUpdate: '閉じる',
    loading: '読み込み中…',
    loadError: (m) => `セッションを読み込めません: ${m}`,
    statusWaiting: (t, more) => `承認待ち: ${t}${more ? ` ほか${more}件` : ''}`,
    statusCounts: (p) => join([p.waiting > 0 && `承認待ち ${p.waiting}`, p.stopped > 0 && `停止 ${p.stopped}`, p.done > 0 && `完了 ${p.done}`, p.working > 0 && `作業中 ${p.working}`, p.background > 0 && `バックグラウンド ${p.background}`]),
    background: (n) => `バックグラウンド シェル ${n}件`,
    statusSeenOnly: (n) => `確認済み ${n}`,
    statusNone: 'セッションなし',
    tooltip: (c) => `Looknme Dam — セッション ${c.all} · 承認 ${c.waiting} · 停止 ${c.stopped} · 完了 ${c.done} · 作業中 ${c.working} · 確認済み ${c.idle}`,
    notifyWaiting: '承認が必要',
    notifyDone: '完了',
    notifyStopped: '停止',
    movedTo: (t) => `移動しました: ${t}`,
    moveFailed: (t) => `移動できません: ${t}`,
    noneWaiting: '承認待ちのセッションはありません',
    settings: '設定',
    settingsTip: '設定: マイキャラクター、大きさ、色、リストの表示、順番、保持、通知',
    orderTitle: '順番',
    orderHint: '上のタブと「すべて」の一覧に並ぶ順番です。',
    moveUp: (w) => `${w} を上へ`,
    moveDown: (w) => `${w} を下へ`,
    resetOrder: '既定の順番に戻す',
    charTitle: 'マイキャラクター',
    charHint: 'Dam の代わりに自分の画像を使います。1 枚をすべての状態に使うことも、状態ごとに別の画像を入れることもできます。GIF は動いたまま表示され、大きい GIF は自動で小さくします。画像はこのコンピューターにだけ保存されます。',
    charSizeHint: '128×128px 以上の正方形の画像がおすすめです。中央を正方形に切り抜いて丸く表示するので、顔が中央に来るようにしてください。',
    charAll: 'すべての状態',
    choose: '画像を選ぶ',
    clear: '外す',
    resetDam: 'Dam に戻す',
    folderPic: 'フォルダーの中の画像',
    folderPicHint: '入れると、すべてのワークスペースのフォルダーが状態に関係なくこの画像を表示します。外すとマイキャラクター（なければ Dam）に戻ります。画像は切り抜かず、全体を表示します。',
    back: '一覧に戻る',
    charError: '画像を読み込めません。PNG・JPG・GIF・WebP・SVG を使ってください。',
    gifShrinking: (s) => `GIF（${s}）を小さくしています…`,
    gifStill: (s) => `この GIF（${s}）は動いたまま小さくできなかったため、静止画として保存しました。128×128px くらいに縮小した GIF か、もっと短い GIF で試してください。`,
    charTooBig: (s, max) => `このファイルは ${s} です。${max} までの画像を使ってください。128×128px くらいに縮小すれば十分です。`,
    charSaveError: (s) => `この画像（${s}）を保存できません。もう一度試すか、小さい画像を使ってください。`,
    charClearError: '画像を外せませんでした。もう一度試してください。',
    sizeTitle: 'キャラクターの大きさ',
    viewTitle: '表示中のワークスペースの色',
    viewHint: '表示中のワークスペースのチップの背景・目のアイコン・ワークスペース名に使う色です。ライト・ダークテーマに合わせて調整されます。',
    viewColor: { cyan: 'ティール', blue: 'ブルー', violet: 'バイオレット', pink: 'ピンク', orange: 'オレンジ', yellow: 'イエロー', green: 'グリーン', gray: 'グレー' },
    viewCustom: 'カスタム',
    strengthTitle: '濃さ',
    strength: { soft: '淡い', normal: '標準', strong: '濃い' },
    viewDemo: '表示中のワークスペース',
    size: { normal: '標準', large: '大', xlarge: '特大', xxlarge: '超特大', xxxlarge: '最大' },
    sizeDemo: 'プレビュー',
    keepTitle: '保持',
    keepLabel: '終了したセッションの保持',
    keepHint: '完了・停止・確認済みのセッションは、この日数を過ぎると一覧から消えます。0 にするとターミナルを閉じるまで残します。',
    keepUnit: () => '日',
    keepLess: '1 日減らす',
    keepMore: '1 日増やす',
    notifyTitle: '通知',
    notifyWaitingLabel: '承認が必要なとき',
    notifyWaitingHint: '失敗で止まったときも通知します。',
    notifyDoneLabel: '完了したとき',
    notifyDoneHint: 'セッションが多いと頻繁になることがあります。',
    closedTitle: '最近閉じたセッション',
    closedEmpty: 'エージェントのタブを閉じると、1日のあいだここから開き直せます',
    reopen: '↻ もう一度開く',
    reopenTip: '新しいタブでこの会話を続けます',
    reopening: '開いています…',
    reopenFailed: '開けませんでした',
    myTurn: 'あなたの番',
    groupsTitle: 'ワークスペース',
    foldAll: 'すべて折りたたむ',
    unfoldAll: 'すべて展開',
    layoutTitle: 'リストの表示',
    layoutHint: 'ワークスペースでまとめると、承認と停止は常に一番上に表示し、残りはワークスペースごとに折りたたみます。',
    layout: { groups: 'ワークスペースでまとめる', flat: '1 つのリスト' }
  }
}

export const t = (lang: Lang): Messages => MESSAGES[lang] ?? MESSAGES.en
