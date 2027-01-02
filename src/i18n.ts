// 화면 글자 (영어·한국어·중국어 간체·일본어). Orca 의 UI 언어(orca.locale)를 따른다.
// 모르는 언어는 영어로 보여 준다.
export type Lang = 'en' | 'ko' | 'zh' | 'ja'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
/** '계절 따라 바꾸기'가 계절마다 무엇을 보이는가 (src/themes.ts 의 seasonPlan 이 테마 목록에서 만든다).
 *  shown: 테마가 있는 계절과 그 계절에 보일 테마의 이름 (테마가 여럿이라 고른 것이 보이는 계절은 null), plain: 아직 테마가 없어 기본으로 보이는 계절 */
export type SeasonPlan = { shown: readonly (readonly [Season, string | null])[]; plain: readonly Season[] }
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
  /** 폴더 머리 줄 (화면 낭독기용): 이 폴더에 보고 있는 워크스페이스가 있다 */
  viewingInside: string
  /** 폴더 줄 풍선 도움말의 둘째 줄 (첫 줄은 그 폴더의 실제 경로, #28): 이 컴퓨터의 폴더를 여는 법. mod 는 ⌘ 나 Ctrl */
  folderOpenHint: (mod: string) => string
  /** 같은 자리: 다른 컴퓨터(SSH 등)의 폴더라 여기서는 열 수 없다 */
  folderElsewhere: string
  /** 폴더를 열지 못했을 때 패널 아래쪽의 짧은 안내: 그 경로에 폴더가 없다 / 그 밖의 실패 */
  folderMissing: string
  folderOpenFailed: string
  openTerminal: string
  openWorkspace: string
  markSeen: string
  remove: string
  emptyFilter: string
  emptyTitle: string
  emptyBody: string
  /** 목록 제목 줄의 ✓✓ 버튼 글자이자 화면 낭독기 이름 */
  markAllSeen: string
  /** 좁아서 한 줄에 안 들어갈 때의 짧은 글자. 이름의 일부여야 한다 (보이는 글자로 부르는 음성 제어) */
  markAllSeenShort: string
  /** 그 버튼의 설명: 몇 개를 어디로 옮기는지 */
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
  /** 설정 화면 '내 캐릭터'의 폴더 속 그림 칸: 목록의 폴더에 넣는 그림 */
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
  /** 보고 있는 곳의 색을 테마의 색으로 되돌리는 단추 */
  viewTheme: string
  strengthTitle: string
  strength: { soft: string; normal: string; strong: string }
  viewDemo: string
  size: { small: string; normal: string; large: string; xlarge: string; xxlarge: string; xxxlarge: string }
  /** 캐릭터 크기 미리보기 칩의 제목 (#13) */
  sizeDemo: string
  /** 설정 화면 '확인함' 부분 (워커가 저장하는 prefs.seenByViewing): 패널을 누르지 않고 Orca 에서 직접 본 완료·멈춤도 확인함으로 */
  seenTitle: string
  seenByViewingLabel: string
  seenByViewingHint: string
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
  /** 자주 연 폴더 칸 (#34)과 그 설정. 풍선 도움말에는 누르면 갈 워크스페이스 이름을 넣는다 */
  frequentTitle: string
  frequentLabel: string
  frequentHint: string
  frequentLess: string
  frequentMore: string
  frequentTip: (workspace: string) => string
  frequentFailed: string
  reopen: string
  reopenTip: string
  reopening: string
  reopenFailed: string
  /** 묶은 목록의 맨 위 칸: 승인·멈춤 세션 */
  myTurn: string
  /** 봇 폴더들의 칸 제목 */
  botsTitle: string
  /** 묶은 목록의 폴더 칸 제목 */
  groupsTitle: string
  foldAll: string
  unfoldAll: string
  /** 설정 화면 '목록 모양' 부분 */
  layoutTitle: string
  layoutHint: string
  layout: { groups: string; flat: string }
  /** 책갈피 칸의 제목 (src/pins.ts) */
  marks: string
  /** 꽂은 것이 없을 때의 쓰는 법 한 줄 */
  marksHint: string
  /** 저장해 둔 책갈피를 읽지 못했을 때 (빈 것처럼 보이지 않게) */
  marksUnread: string
  /** 리본 버튼의 화면 낭독기 이름. 꽂혔는지는 aria-pressed 가 알린다 */
  markName: (title: string) => string
  markOn: string
  markOff: string
  /** 꽂거나 뺀 뒤의 짧은 안내와 되돌리기 */
  marked: string
  unmarked: string
  undo: string
  markFull: (max: number) => string
  markNoId: string
  markFailed: string
  unmarkFailed: string
  markResume: string
  markWorkspace: string
  markOpened: string
  markChecking: string
  markNone: string
  /** 줄이 없는 책갈피 (화면 낭독기용) */
  markNotOpen: string
  /** 책갈피에서 열지 못했을 때 */
  markOpenFailed: string
  /** '한 목록' 모양에서 책갈피 아래 나머지 세션의 제목 */
  others: string
  /** 설정 화면의 '테마' 칸 (src/themes.ts) */
  themeTitle: string
  themeHint: string
  /** 테마 없음(0.27 까지의 모습)과 내 그림 테마의 이름. 나머지 테마의 이름은 테마 자료(THEMES)에 있다 */
  themeNone: string
  themeOwn: string
  /** 세션이 완료되면 조각(꽃잎·눈송이…)을 날리는 스위치. piece: 그 테마의 조각 이름 */
  fallLabel: (piece: string) => string
  fallHint: string
  seasonLabel: string
  /** '계절 따라 바꾸기'의 설명. 스위치는 계절 테마를 골랐을 때만 나오므로 plan.shown 은 비어 있지 않다 */
  seasonHint: (plan: SeasonPlan) => string
  season: Record<Season, string>
  /** 계절 따라 바꾸기 때문에 고른 테마와 보이는 테마가 다를 때의 한 줄 */
  seasonNow: (season: string, theme: string) => string
  /** 내 그림 칸: 그림이 없을 때의 이름과 받는 종류, 넣은 그림의 크기 */
  ownDrop: string
  ownTypes: string
  ownInfo: (w: number, h: number, size: string) => string
  /** 놓는 방법 셋과 방법마다의 권장 크기 */
  ownFitTitle: string
  ownFit: Record<'top' | 'fill' | 'tile', string>
  ownGuide: Record<'top' | 'fill' | 'tile', string>
  /** 놓는 방법과 그림 크기가 맞는지의 안내 (src/backdrop.ts 의 adviceOf). w: 그림의 가로, need: 권장 가로 (px) */
  ownAdvice: { tileGood: string; tileBad: string; narrow: (w: number, need: number) => string; shrunk: (w: number, need: number) => string; cropped: string; good: string }
  ownVeilTitle: string
  ownVeil: Record<'high' | 'mid' | 'low', string>
  ownLocal: string
  ownError: string
  ownMoving: string
  ownTooBig: (size: string, max: string) => string
  ownSaving: string
}

const join = (parts: (string | false)[]) => parts.filter(Boolean).join(' · ')

/** 계절 이름. 계절 안내(seasonHint)와 '지금은 ○○이라'(seasonNow)가 같이 쓴다 */
const SEASON: Record<Lang, Record<Season, string>> = {
  en: { spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' },
  ko: { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' },
  zh: { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' },
  ja: { spring: '春', summer: '夏', autumn: '秋', winter: '冬' }
}
/** 'a' / 'a and b' / 'a, b and c' 처럼 잇는다. comma·and: 그 언어의 쉼표와 '그리고' */
const listed = (items: string[], comma: string, and: string): string =>
  items.length > 1 ? `${items.slice(0, -1).join(comma)}${and}${items[items.length - 1]}` : items[0]
/** 한국어 조사 '(으)로': 앞말의 끝 글자에 받침이 있으면(ㄹ 받침은 빼고) '으로', 받침이 없거나 한글이 아니면 '로' */
const ro = (word: string): string => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  const last = code >= 0 && code <= 11171 ? code % 28 : 0
  return last === 0 || last === 8 ? '로' : '으로'
}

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
    viewingInside: "has the workspace you're viewing",
    folderOpenHint: (mod) => `${mod}+click (or ${mod}+Enter) opens this folder`,
    folderElsewhere: "On another computer, so it can't be opened from here",
    folderMissing: 'That folder is no longer there.',
    folderOpenFailed: 'Could not open the folder.',
    openTerminal: 'Click to go to this terminal',
    openWorkspace: 'Click to open this workspace',
    markSeen: 'Mark as seen',
    remove: 'Remove from list',
    emptyFilter: 'No sessions here',
    emptyTitle: 'No agent sessions',
    emptyBody: 'Start an agent such as Claude Code in Orca and it shows up here.',
    markAllSeen: 'Mark all done as seen',
    markAllSeenShort: 'Mark all',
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
    folderPicHint: 'Every folder shows this picture, whatever its state. Remove it and the folders go back to your character, or Dam. The whole picture is used, not cropped.',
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
    viewTheme: 'Theme color',
    strengthTitle: 'Strength',
    strength: { soft: 'Subtle', normal: 'Normal', strong: 'Strong' },
    viewDemo: 'Workspace you are viewing',
    size: { small: 'Small', normal: 'Normal', large: 'Large', xlarge: 'Extra large', xxlarge: 'Huge', xxxlarge: 'Largest' },
    sizeDemo: 'Preview',
    seenTitle: 'Seen',
    seenByViewingLabel: 'Mark as seen when viewed in Orca',
    seenByViewingHint: 'A done or stopped session also moves to Seen when you look at it in Orca itself, without this panel. One that finishes on the screen you are viewing moves when you switch away.',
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
    frequentTitle: 'Frequent folders',
    frequentLabel: 'Folders to show',
    frequentHint: 'The folders you open most, under Recently closed. 0 hides them.',
    frequentLess: 'One folder fewer',
    frequentMore: 'One folder more',
    frequentTip: (w) => `Click to go to this workspace: ${w}`,
    frequentFailed: 'Could not go to that folder.',
    reopen: '↻ Reopen',
    reopenTip: 'Continue this conversation in a new tab',
    reopening: 'Opening…',
    reopenFailed: "Couldn't reopen it",
    myTurn: 'Your turn',
    botsTitle: 'Bots',
    groupsTitle: 'Folders',
    foldAll: 'Collapse all',
    unfoldAll: 'Expand all',
    layoutTitle: 'List layout',
    layoutHint: 'By folder keeps approval and stopped sessions on top and folds the rest into one folder per project (per workspace if it has no project).',
    layout: { groups: 'By folder', flat: 'One list' },
    marks: 'Bookmarks',
    marksHint: 'Point at a session you will come back to and press the bow on Dam’s head.',
    marksUnread: 'Could not read your bookmarks. Trying again shortly.',
    markName: (t) => `Bookmark: ${t}`,
    markOn: 'Bookmark this session (B)',
    markOff: 'Remove the bookmark (B)',
    marked: 'Bookmarked',
    unmarked: 'Bookmark removed',
    undo: 'Undo',
    markFull: (n) => `You can keep up to ${n} bookmarks. Remove one first.`,
    markNoId: 'Orca has not given this session an id yet, so it cannot be bookmarked.',
    markFailed: 'Could not save the bookmark. Try again.',
    unmarkFailed: 'Could not remove the bookmark. Try again.',
    markResume: 'Resume',
    markWorkspace: 'Open workspace',
    markOpened: 'Opened',
    markChecking: 'Checking…',
    markNone: 'Can’t open now',
    markNotOpen: 'not open',
    markOpenFailed: 'Could not open it',
    others: 'Other sessions',
    themeTitle: 'Theme',
    themeHint: 'Changes the colors and look of the panel. Approval, stopped and done colors stay the same in every theme.',
    themeNone: 'Default',
    themeOwn: 'My picture',
    fallLabel: (piece) => `Scatter ${piece} when a session is done`,
    fallHint: 'Only once, at the moment a session finishes. Paused while Reduce motion is on in your system settings.',
    seasonLabel: 'Follow the seasons',
    seasonHint: ({ shown, plain }) => {
      const first = `Shows ${listed(shown.map(([season, theme]) => `${theme ?? `your ${SEASON.en[season]} theme`} in ${SEASON.en[season]}`), ', ', ' and ')}.`
      if (!plain.length) return first
      const seasons = listed(plain.map((season) => SEASON.en[season]), ', ', ' and ')
      return `${first} ${seasons[0].toUpperCase()}${seasons.slice(1)} ${plain.length > 1 ? 'show Default until their themes arrive' : 'shows Default until its theme arrives'}.`
    },
    season: SEASON.en,
    seasonNow: (season, theme) => `It is ${season} now, so the ${theme} theme is shown.`,
    ownDrop: 'Drop a picture here',
    ownTypes: 'PNG, JPG, WebP',
    ownInfo: (w, h, size) => `${w}×${h} px, saved as ${size}`,
    ownFitTitle: 'Placement',
    ownFit: { top: 'Fit to top', fill: 'Fill', tile: 'Tile' },
    ownGuide: {
      top: 'At least 840 px wide, any height. If the panel is longer than the picture, the rest continues in the color of the picture’s bottom edge.',
      fill: 'A tall picture of about 840×2000 px works best. The sides or the bottom are cropped to the panel, so keep what matters at the top center.',
      tile: 'A 256×256 px square that repeats seamlessly on every side works best. It fills a panel of any length.'
    },
    ownAdvice: {
      tileGood: 'A good size for a pattern.',
      tileBad: 'A small square picture suits a pattern. For this one, try Fit to top.',
      narrow: (w, need) => `This picture is ${w} px wide and may look blurry. ${need} px or wider stays sharp.`,
      shrunk: (w) => `This picture is detailed, so it was saved ${w} px wide and may look a little blurry. Cropping it shorter keeps it sharper.`,
      cropped: 'In a long panel much of the left and right is cropped. Try Fit to top.',
      good: 'This picture is large enough.'
    },
    ownVeilTitle: 'Picture strength',
    ownVeil: { high: 'Subtle', mid: 'Normal', low: 'Strong' },
    ownLocal: 'Large pictures are made smaller for you and stay on this computer.',
    ownError: 'Could not open that picture. Choose a PNG, JPG or WebP picture.',
    ownMoving: 'A moving picture cannot be used as a background. Choose a still picture.',
    ownTooBig: (s, max) => `This file is ${s}. Use a picture up to ${max}.`,
    ownSaving: 'Making the picture smaller and saving it…'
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
    viewingInside: '보고 있는 워크스페이스가 있는 폴더',
    folderOpenHint: (mod) => `${mod}+클릭(또는 ${mod}+Enter)하면 이 폴더가 열려요`,
    folderElsewhere: '다른 컴퓨터에 있는 폴더라 여기서는 열 수 없어요',
    folderMissing: '그 폴더가 지금은 없어요.',
    folderOpenFailed: '폴더를 열지 못했어요.',
    openTerminal: '누르면 이 터미널로 이동',
    openWorkspace: '누르면 이 워크스페이스를 엶',
    markSeen: '읽음 처리 (확인함으로 옮기기)',
    remove: '목록에서 빼기',
    emptyFilter: '해당 세션 없음',
    emptyTitle: '열린 에이전트 세션 없음',
    emptyBody: 'Orca 에서 Claude Code 같은 에이전트를 실행하면 여기에 보여요.',
    markAllSeen: '완료 모두 확인',
    markAllSeenShort: '모두 확인',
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
    folderPicHint: '넣으면 모든 폴더가 상태와 상관없이 이 그림을 써요. 빼면 내 캐릭터(없으면 담이)로 돌아가요. 그림은 자르지 않고 통째로 넣어요.',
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
    viewTheme: '테마 색',
    strengthTitle: '진하기',
    strength: { soft: '옅게', normal: '보통', strong: '진하게' },
    viewDemo: '보고 있는 워크스페이스',
    size: { small: '작게', normal: '보통', large: '크게', xlarge: '아주 크게', xxlarge: '훨씬 크게', xxxlarge: '가장 크게' },
    sizeDemo: '미리보기',
    seenTitle: '확인함',
    seenByViewingLabel: 'Orca에서 본 완료도 확인함으로',
    seenByViewingHint: '패널을 누르지 않고 Orca에서 직접 본 완료·멈춤도 확인함으로 내려요. 보고 있는 화면에서 끝난 것은 다른 곳으로 옮길 때 내려요.',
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
    frequentTitle: '자주 연 폴더',
    frequentLabel: '보여 줄 개수',
    frequentHint: '자주 여는 폴더를 최근에 닫은 세션 아래에 보여 줘요. 0이면 숨겨요.',
    frequentLess: '하나 줄이기',
    frequentMore: '하나 늘리기',
    frequentTip: (w) => `누르면 이 워크스페이스로 이동: ${w}`,
    frequentFailed: '그 폴더로 이동하지 못했어요.',
    reopen: '↻ 다시 열기',
    reopenTip: '새 탭에서 이 대화를 이어서 엽니다',
    reopening: '여는 중…',
    reopenFailed: '열지 못했습니다',
    myTurn: '내 차례',
    botsTitle: '봇',
    groupsTitle: '폴더',
    foldAll: '모두 접기',
    unfoldAll: '모두 펼치기',
    layoutTitle: '목록 모양',
    layoutHint: '폴더로 묶으면 승인·멈춤은 맨 위에 펼쳐 두고 나머지는 프로젝트마다 폴더 하나에 접어 둬요. 프로젝트가 없으면 워크스페이스마다 묶어요.',
    layout: { groups: '폴더로 묶기', flat: '한 목록' },
    marks: '책갈피',
    marksHint: '다시 찾아올 세션에 커서를 올리고 담이 머리의 리본을 누르세요.',
    marksUnread: '책갈피를 읽지 못했어요. 잠시 뒤 다시 읽어요.',
    markName: (t) => `책갈피: ${t}`,
    markOn: '책갈피 꽂기 (B)',
    markOff: '책갈피 빼기 (B)',
    marked: '책갈피를 꽂았어요',
    unmarked: '책갈피를 뺐어요',
    undo: '되돌리기',
    markFull: (n) => `책갈피는 ${n}개까지 꽂을 수 있어요. 먼저 하나를 빼 주세요.`,
    markNoId: 'Orca가 이 세션의 id를 아직 알려 주지 않아 책갈피를 꽂을 수 없어요.',
    markFailed: '책갈피를 저장하지 못했어요. 다시 시도해 주세요.',
    unmarkFailed: '책갈피를 빼지 못했어요. 다시 시도해 주세요.',
    markResume: '이어 열기',
    markWorkspace: '워크스페이스 열기',
    markOpened: '열림',
    markChecking: '확인 중…',
    markNone: '지금 열 수 없음',
    markNotOpen: '열려 있지 않음',
    markOpenFailed: '열지 못했어요',
    others: '그 밖의 세션',
    themeTitle: '테마',
    themeHint: '패널의 색과 모양을 바꿔요. 승인·멈춤·완료 색은 어느 테마에서나 같아요.',
    themeNone: '기본',
    themeOwn: '내 그림',
    fallLabel: (piece) => `완료되면 ${piece} 날리기`,
    fallHint: '세션이 끝날 때 한 번만 날려요. 시스템에서 동작 줄이기를 켜면 쉬어요.',
    seasonLabel: '계절 따라 바꾸기',
    // 계절 이름은 넷 다 받침으로 끝나 뒤 문장의 조사는 늘 '은'이다
    seasonHint: ({ shown, plain }) => {
      const themes = shown.map(([season, theme]) => `${SEASON.ko[season]}에는 ${theme ?? `고른 ${SEASON.ko[season]} 테마`}`).join(', ')
      return `${themes}${ro(themes)} 바뀌어요.` + (plain.length ? ` ${plain.map((season) => SEASON.ko[season]).join('·')}은 테마가 나올 때까지 기본으로 보여요.` : '')
    },
    season: SEASON.ko,
    seasonNow: (season, theme) => `지금은 ${season}이라 ${theme} 테마를 보여 줘요.`,
    ownDrop: '그림을 여기에 놓으세요',
    ownTypes: 'PNG, JPG, WebP',
    ownInfo: (w, h, size) => `${w}×${h}px, 저장 크기 ${size}`,
    ownFitTitle: '놓는 방법',
    ownFit: { top: '위에 맞추기', fill: '꽉 채우기', tile: '무늬 반복' },
    ownGuide: {
      top: '가로 840px 이상, 세로는 자유예요. 패널이 그림보다 길면 아래는 그림 끝 색으로 자연스럽게 이어져요.',
      fill: '840×2000px 안팎의 세로 그림이 좋아요. 패널 모양에 따라 양옆이나 아래가 잘리니 중요한 것은 위쪽 가운데에 두세요.',
      tile: '256×256px 정사각형, 상하좌우가 이어지는 그림이 좋아요. 아무리 긴 패널도 끝없이 채워요.'
    },
    ownAdvice: {
      tileGood: '무늬로 쓰기 좋은 크기예요.',
      tileBad: '무늬에는 작은 정사각형 그림이 어울려요. 이 그림은 위에 맞추기를 권해요.',
      narrow: (w, need) => `가로가 ${w}px라 흐릴 수 있어요. ${need}px 이상이면 선명해요.`,
      shrunk: (w) => `그림이 복잡해서 가로 ${w}px로 줄여 저장했어요. 조금 흐릴 수 있으니 세로를 짧게 자르면 더 선명해요.`,
      cropped: '패널이 길면 양옆이 많이 잘려요. 위에 맞추기를 권해요.',
      good: '이 그림은 크기가 충분해요.'
    },
    ownVeilTitle: '그림 진하기',
    ownVeil: { high: '옅게', mid: '보통', low: '진하게' },
    ownLocal: '큰 그림은 알아서 줄여 이 컴퓨터에만 저장해요.',
    ownError: '이 그림은 열 수 없어요. PNG, JPG, WebP 그림을 골라 주세요.',
    ownMoving: '움직이는 그림은 배경으로 쓸 수 없어요. 멈춘 그림을 골라 주세요.',
    ownTooBig: (s, max) => `이 파일은 ${s}예요. ${max} 이하의 그림을 써 주세요.`,
    ownSaving: '그림을 줄여 저장하는 중이에요…'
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
    viewingInside: '包含正在查看的工作区',
    folderOpenHint: (mod) => `${mod}+点击（或 ${mod}+Enter）打开此文件夹`,
    folderElsewhere: '此文件夹在另一台电脑上，无法在这里打开',
    folderMissing: '该文件夹已不存在。',
    folderOpenFailed: '无法打开文件夹。',
    openTerminal: '点击跳转到此终端',
    openWorkspace: '点击打开此工作区',
    markSeen: '标记为已查看',
    remove: '从列表中移除',
    emptyFilter: '没有相关会话',
    emptyTitle: '没有打开的智能体会话',
    emptyBody: '在 Orca 中运行 Claude Code 等智能体后，它们会显示在这里。',
    markAllSeen: '将已完成全部标为已查看',
    markAllSeenShort: '全部标为已查看',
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
    folderPicHint: '放入后，所有文件夹都会显示这张图片，不随状态变化。移除后会恢复为你的角色（没有则为 Dam）。图片不会被裁剪，会完整显示。',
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
    viewTheme: '主题色',
    strengthTitle: '浓度',
    strength: { soft: '浅', normal: '标准', strong: '深' },
    viewDemo: '正在查看的工作区',
    size: { small: '小', normal: '标准', large: '大', xlarge: '特大', xxlarge: '超特大', xxxlarge: '最大' },
    sizeDemo: '预览',
    seenTitle: '已查看',
    seenByViewingLabel: '在 Orca 中看过的也算已查看',
    seenByViewingHint: '不通过面板、直接在 Orca 中看过的已完成或已停止会话也会移到“已查看”。在你正看着的画面上结束的会话，会在你切换到别处时移动。',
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
    frequentTitle: '常用文件夹',
    frequentLabel: '显示数量',
    frequentHint: '在“最近关闭的会话”下方显示你常打开的文件夹。设为 0 则隐藏。',
    frequentLess: '减少一个',
    frequentMore: '增加一个',
    frequentTip: (w) => `点击跳转到此工作区：${w}`,
    frequentFailed: '无法跳转到该文件夹。',
    reopen: '↻ 重新打开',
    reopenTip: '在新标签页中继续此对话',
    reopening: '正在打开…',
    reopenFailed: '无法重新打开',
    myTurn: '待你处理',
    botsTitle: '机器人',
    groupsTitle: '文件夹',
    foldAll: '全部折叠',
    unfoldAll: '全部展开',
    layoutTitle: '列表样式',
    layoutHint: '按文件夹分组时，待批准和已停止的会话始终显示在最上方，其余会话按项目折叠，每个项目一个文件夹（没有项目时按工作区）。',
    layout: { groups: '按文件夹分组', flat: '单一列表' },
    marks: '书签',
    marksHint: '将鼠标移到想再回来的会话上，点击 Dam 头上的蝴蝶结。',
    marksUnread: '无法读取书签，稍后会自动重试。',
    markName: (t) => `书签：${t}`,
    markOn: '添加书签 (B)',
    markOff: '移除书签 (B)',
    marked: '已添加书签',
    unmarked: '已移除书签',
    undo: '撤销',
    markFull: (n) => `最多可添加 ${n} 个书签。请先移除一个。`,
    markNoId: 'Orca 尚未提供此会话的 id，因此无法添加书签。',
    markFailed: '无法保存书签，请重试。',
    unmarkFailed: '无法移除书签，请重试。',
    markResume: '继续对话',
    markWorkspace: '打开工作区',
    markOpened: '已打开',
    markChecking: '正在确认…',
    markNone: '暂时无法打开',
    markNotOpen: '未打开',
    markOpenFailed: '无法打开',
    others: '其他会话',
    themeTitle: '主题',
    themeHint: '更改面板的颜色和外观。需要批准、已停止、已完成的颜色在所有主题中都相同。',
    themeNone: '默认',
    themeOwn: '我的图片',
    fallLabel: (piece) => `完成时飘落${piece}`,
    fallHint: '只在会话结束的那一刻飘落一次。在系统中开启“减弱动态效果”时会暂停。',
    seasonLabel: '跟随季节',
    // '你选的冬季主题': 계절 이름의 첫 글자(冬)에 季 를 붙인다
    seasonHint: ({ shown, plain }) =>
      `${shown.map(([season, theme]) => `${SEASON.zh[season]}显示${theme ?? `你选的${SEASON.zh[season][0]}季主题`}`).join('，')}。` +
      (plain.length ? `${listed(plain.map((season) => SEASON.zh[season]), '、', '和')}在主题推出之前显示默认。` : ''),
    season: SEASON.zh,
    seasonNow: (season, theme) => `现在是${season}，所以显示${theme}主题。`,
    ownDrop: '把图片拖到这里',
    ownTypes: 'PNG、JPG、WebP',
    ownInfo: (w, h, size) => `${w}×${h}px，保存大小 ${size}`,
    ownFitTitle: '摆放方式',
    ownFit: { top: '顶部对齐', fill: '铺满', tile: '平铺图案' },
    ownGuide: {
      top: '宽度 840px 以上，高度不限。面板比图片长时，下方会用图片底边的颜色自然延续。',
      fill: '建议使用约 840×2000px 的竖图。两侧或底部会按面板形状被裁掉，请把重要内容放在上方中间。',
      tile: '建议使用 256×256px、上下左右可以衔接的正方形图片。再长的面板也能铺满。'
    },
    ownAdvice: {
      tileGood: '这个尺寸很适合做图案。',
      tileBad: '图案适合用小的正方形图片。这张图片建议使用顶部对齐。',
      narrow: (w, need) => `宽度只有 ${w}px，可能会模糊。${need}px 以上会更清晰。`,
      shrunk: (w) => `图片比较复杂，已缩小到宽 ${w}px 保存，可能略显模糊。把图片裁短一些会更清晰。`,
      cropped: '面板较长时两侧会被裁掉很多。建议使用顶部对齐。',
      good: '这张图片足够大。'
    },
    ownVeilTitle: '图片浓度',
    ownVeil: { high: '浅', mid: '标准', low: '深' },
    ownLocal: '较大的图片会自动缩小，并且只保存在这台电脑上。',
    ownError: '无法打开这张图片。请选择 PNG、JPG 或 WebP 图片。',
    ownMoving: '动态图片不能用作背景。请选择静态图片。',
    ownTooBig: (s, max) => `这个文件有 ${s}。请使用 ${max} 以内的图片。`,
    ownSaving: '正在缩小并保存图片…'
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
    viewingInside: '表示中のワークスペースがあるフォルダー',
    folderOpenHint: (mod) => `${mod}+クリック（または ${mod}+Enter）でこのフォルダーを開きます`,
    folderElsewhere: '別のコンピューターにあるフォルダーのため、ここでは開けません',
    folderMissing: 'そのフォルダーはもうありません。',
    folderOpenFailed: 'フォルダーを開けませんでした。',
    openTerminal: 'クリックでこのターミナルへ移動',
    openWorkspace: 'クリックでこのワークスペースを開く',
    markSeen: '確認済みにする',
    remove: 'リストから外す',
    emptyFilter: '該当するセッションはありません',
    emptyTitle: 'エージェントのセッションはありません',
    emptyBody: 'Orca で Claude Code などのエージェントを起動するとここに表示されます。',
    markAllSeen: '完了をすべて確認済みにする',
    markAllSeenShort: 'すべて確認済みに',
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
    folderPicHint: '入れると、すべてのフォルダーが状態に関係なくこの画像を表示します。外すとマイキャラクター（なければ Dam）に戻ります。画像は切り抜かず、全体を表示します。',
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
    viewTheme: 'テーマの色',
    strengthTitle: '濃さ',
    strength: { soft: '淡い', normal: '標準', strong: '濃い' },
    viewDemo: '表示中のワークスペース',
    size: { small: '小', normal: '標準', large: '大', xlarge: '特大', xxlarge: '超特大', xxxlarge: '最大' },
    sizeDemo: 'プレビュー',
    seenTitle: '確認済み',
    seenByViewingLabel: 'Orca で見た完了も確認済みに',
    seenByViewingHint: 'パネルを使わず Orca で直接見た完了・停止のセッションも確認済みに移します。見ている画面で終わったものは、ほかへ移ったときに移します。',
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
    frequentTitle: 'よく開くフォルダー',
    frequentLabel: '表示する数',
    frequentHint: 'よく開くフォルダーを「最近閉じたセッション」の下に表示します。0 にすると隠します。',
    frequentLess: '1 つ減らす',
    frequentMore: '1 つ増やす',
    frequentTip: (w) => `クリックでこのワークスペースへ移動: ${w}`,
    frequentFailed: 'そのフォルダーへ移動できませんでした。',
    reopen: '↻ もう一度開く',
    reopenTip: '新しいタブでこの会話を続けます',
    reopening: '開いています…',
    reopenFailed: '開けませんでした',
    myTurn: 'あなたの番',
    botsTitle: 'ボット',
    groupsTitle: 'フォルダー',
    foldAll: 'すべて折りたたむ',
    unfoldAll: 'すべて展開',
    layoutTitle: 'リストの表示',
    layoutHint: 'フォルダーでまとめると、承認と停止は常に一番上に表示し、残りはプロジェクトごとに 1 つのフォルダーに折りたたみます（プロジェクトがなければワークスペースごと）。',
    layout: { groups: 'フォルダーでまとめる', flat: '1 つのリスト' },
    marks: 'ブックマーク',
    marksHint: 'また戻ってくるセッションにカーソルを合わせ、Dam の頭のリボンを押してください。',
    marksUnread: 'ブックマークを読み込めません。しばらくして読み直します。',
    markName: (t) => `ブックマーク: ${t}`,
    markOn: 'ブックマークする (B)',
    markOff: 'ブックマークを外す (B)',
    marked: 'ブックマークしました',
    unmarked: 'ブックマークを外しました',
    undo: '元に戻す',
    markFull: (n) => `ブックマークは ${n}件までです。先に 1 件外してください。`,
    markNoId: 'Orca がこのセッションの id をまだ渡していないため、ブックマークできません。',
    markFailed: 'ブックマークを保存できませんでした。もう一度試してください。',
    unmarkFailed: 'ブックマークを外せませんでした。もう一度試してください。',
    markResume: '続きを開く',
    markWorkspace: 'ワークスペースを開く',
    markOpened: '開いています',
    markChecking: '確認中…',
    markNone: 'いまは開けません',
    markNotOpen: '開いていません',
    markOpenFailed: '開けませんでした',
    others: 'その他のセッション',
    themeTitle: 'テーマ',
    themeHint: 'パネルの色と見た目を変えます。承認・停止・完了の色はどのテーマでも同じです。',
    themeNone: '標準',
    themeOwn: 'マイ画像',
    fallLabel: (piece) => `完了したら${piece}を舞わせる`,
    fallHint: 'セッションが終わったときに一度だけ舞います。システムで「視差効果を減らす」をオンにすると止まります。',
    seasonLabel: '季節に合わせて変える',
    seasonHint: ({ shown, plain }) =>
      `${shown.map(([season, theme]) => `${SEASON.ja[season]}は${theme ?? `選んだ${SEASON.ja[season]}のテーマ`}`).join('、')}に変わります。` +
      (plain.length ? `${plain.map((season) => SEASON.ja[season]).join('と')}はテーマが追加されるまで標準で表示します。` : ''),
    season: SEASON.ja,
    seasonNow: (season, theme) => `今は${season}なので、${theme}のテーマを表示しています。`,
    ownDrop: '画像をここにドロップ',
    ownTypes: 'PNG・JPG・WebP',
    ownInfo: (w, h, size) => `${w}×${h}px、保存サイズ ${size}`,
    ownFitTitle: '置き方',
    ownFit: { top: '上に合わせる', fill: '全体に広げる', tile: '模様としてくり返す' },
    ownGuide: {
      top: '横 840px 以上、縦は自由です。パネルが画像より長いときは、下は画像の下端の色で自然に続きます。',
      fill: '840×2000px くらいの縦長の画像がおすすめです。パネルの形に合わせて左右や下が切れるので、大事な部分は上の中央に置いてください。',
      tile: '256×256px の正方形で、上下左右がつながる画像がおすすめです。どんなに長いパネルもすき間なく埋めます。'
    },
    ownAdvice: {
      tileGood: '模様にちょうどよいサイズです。',
      tileBad: '模様には小さな正方形の画像が合います。この画像は「上に合わせる」がおすすめです。',
      narrow: (w, need) => `横が ${w}px なので、ぼやけることがあります。${need}px 以上ならくっきり表示されます。`,
      shrunk: (w) => `画像が細かいため、横 ${w}px に縮小して保存しました。少しぼやけることがあります。縦を短く切り取るとくっきりします。`,
      cropped: 'パネルが長いと左右が大きく切れます。「上に合わせる」がおすすめです。',
      good: 'この画像は十分な大きさです。'
    },
    ownVeilTitle: '画像の濃さ',
    ownVeil: { high: '淡い', mid: '標準', low: '濃い' },
    ownLocal: '大きい画像は自動で小さくして、このコンピューターにだけ保存します。',
    ownError: 'この画像は開けません。PNG・JPG・WebP の画像を選んでください。',
    ownMoving: '動く画像は背景に使えません。静止画を選んでください。',
    ownTooBig: (s, max) => `このファイルは ${s} です。${max} までの画像を使ってください。`,
    ownSaving: '画像を小さくして保存しています…'
  }
}

export const t = (lang: Lang): Messages => MESSAGES[lang] ?? MESSAGES.en
