// 패널의 모양(CSS). 색 변수(COLORS)와 배치(LAYOUT)를 나누어 둔다: 배치는 색을 변수로만 부른다
// (상태 표시의 흰 글자와 그림자처럼 두 테마가 같이 쓰는 색 몇 개는 배치에 그대로 있다)
/** 테마마다 다른 색 변수 (밝은 테마, 어두운 테마) */
const COLORS = `
/* 밝은 테마 (기본): 흰 바탕 위 연한 회색 칩 */
:root {
  --r:8px; --r-in:5px; /* 모서리: 칩·탭 바처럼 바깥 틀은 8px, 그 안의 탭·버튼·알약은 5px */
  --chip:#F1F3F5; --chip-hover:#E9ECEF; --chip-fg:#212529; --muted:#868E96; --chip-border:#E9ECEF; --shadow:0 1px 2px rgba(0,0,0,.06);
  --bar:#F1F3F5; --bar-fg:#495057; --tab-on:#FFFFFF; --tab-on-fg:#212529; --tab-on-shadow:0 1px 2px rgba(0,0,0,.12); --tab-hover:rgba(0,0,0,.05); --pj-bg:rgba(0,0,0,.07); --pj-fg:#495057;
  --wait:#F76707; --wait-fg:#D9480F; --wait-glow:rgba(247,103,7,.28);
  --done:#40C057; --done-fg:#2B8A3E; --work-fg:#4263EB; --idle:#ADB5BD; --stop:#F03E3E; --stop-fg:#C92A2A;
  --ok-bg:rgba(0,0,0,.05); --pv-bg:rgba(247,103,7,.08); --pv-fg:#495057;
  --view:#1098AD; --view-fg:#0C5F6E; --view-mix:20%;
  --cl-open-bg:#E7F5FF; --cl-open-fg:#1971C2;
  --fd:#F2C46D; --fd-back:#D9A445; --fd-line:#8A6322; --fd-ink:#1C1200;
}
/* 어두운 테마: 예전 앱처럼 짙은 칩 */
html.dark {
  --view:#3BC9DB; --view-fg:#66D9E8; --view-mix:24%;
  --chip:#2B2D35; --chip-hover:#34363F; --chip-fg:#F1F3F5; --muted:#ADB5BD; --chip-border:#3A3C45; --shadow:0 2px 8px rgba(0,0,0,.25);
  --bar:#2B2D35; --bar-fg:#DEE2E6; --tab-on:#F1F3F5; --tab-on-fg:#1D1F27; --tab-on-shadow:none; --tab-hover:rgba(255,255,255,.08); --pj-bg:rgba(255,255,255,.10); --pj-fg:#DEE2E6;
  --wait:#E8590C; --wait-fg:#FFA94D; --wait-glow:rgba(232,89,12,.35);
  --done:#2F9E44; --done-fg:#8CE99A; --work-fg:#91A7FF; --idle:#868E96; --stop:#E03131; --stop-fg:#FFA8A8;
  --ok-bg:rgba(255,255,255,.08); --pv-bg:rgba(255,169,77,.1); --pv-fg:#CED4DA;
  --cl-open-bg:rgba(116,192,252,.16); --cl-open-fg:#A5D8FF;
  --fd:#D9A84F; --fd-back:#A87A2C; --fd-line:#5E4316; --fd-ink:#1C1200;
}
`

const LAYOUT = `html, body { margin:0; background:var(--orca-background); color:var(--orca-foreground);
  font:12px/1.4 var(--orca-font-sans, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif); }
body { padding:10px; box-sizing:border-box; user-select:none; }
/* 탭 여섯 개는 한 줄에 두려 한다. 그려 보고 넘치면 패널이 여백을 줄이고(.tight), 그래도 넘치면 색 점을 숨긴다(.nodot).
   그래도 안 들어가면 넉넉한 여백으로 돌아가 줄을 바꾼다. 글자 수·언어·글꼴·패널 너비가 바뀌어도 다시 잰다 (fitTabs) */
#tabs { display:flex; flex-wrap:wrap; gap:2px; padding:3px; border-radius:var(--r); background:var(--bar); color:var(--bar-fg); margin-bottom:10px; }
.tab { all:unset; display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:var(--r-in); cursor:pointer; font-size:11px; white-space:nowrap; }
#tabs.tight { gap:1px; } #tabs.tight .tab { gap:3px; padding:3px 6px; } #tabs.nodot .tab i { display:none; }
.tab:hover { background:var(--tab-hover); } .tab.on { background:var(--tab-on); color:var(--tab-on-fg); box-shadow:var(--tab-on-shadow); } .tab.zero { opacity:.45; }
/* 탭 사이가 1px 이어도 포커스 테두리가 옆 탭을 덮지 않게 안쪽에 그린다 */
.tab:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:-2px; }
.tab i { width:7px; height:7px; border-radius:50%; background:var(--muted); } .tab b { font-weight:700; }
.t-waiting i { background:var(--wait); } .t-stopped i { background:var(--stop); } .t-done i { background:var(--done); } .t-working i { background:var(--work-fg); } .t-idle i { background:var(--idle); }
#list { display:flex; flex-direction:column; gap:6px; }
.chip { position:relative; display:flex; align-items:center; gap:8px; padding:4px 10px 4px 5px; border-radius:var(--r); background:var(--chip); color:var(--chip-fg);
  border:1.5px solid var(--chip-border); box-shadow:var(--shadow); cursor:pointer; outline:none; }
.chip:hover { background:var(--chip-hover); } .chip { transition:transform .08s, opacity .12s; } .chip:active { transform:scale(.98); }
/* 지금 Orca 에서 보고 있는 워크스페이스의 칩: 배경을 옅게 물들이고 제목 앞에 눈 아이콘. 상태 테두리 색은 그대로 둔다.
   그 가운데 다른 터미널 탭 뒤에 있는 칩(.behind)은 물들임·눈 없이 워크스페이스 이름만 굵은 글씨로 남긴다.
   색(기본 청록)과 진하기는 ⚙ 에서 고르고, #viewStyle 의 규칙(viewCss)이 --view 변수들을 덮는다 */
.eye { flex:none; align-self:center; margin-right:-3px; color:var(--view-fg); } .eye svg { display:block; }
.chip.here:not(.behind) { --chip-here:color-mix(in srgb, var(--chip), var(--view) var(--view-mix)); background:var(--chip-here); }
.chip.here:not(.behind):hover { --chip-here:color-mix(in srgb, var(--chip-hover), var(--view) var(--view-mix)); }
.chip.here:not(.behind) .art.badge::after { box-shadow:0 0 0 1.5px var(--chip-here); } .chip.here:not(.behind) .rm:not(:hover) { background:var(--chip-here); }
/* 물든 배경 위 글자(상태·둘째 줄)의 대비는 고른 색·진하기에 맞춰 #viewStyle 이 칩 안의 글자 변수를 덮어 다른 칩만큼 맞춘다 (viewCss) */
.chip.here .ws { color:var(--view-fg); font-weight:700; }
/* 보고 있는 곳이면 확인함 칩도 흐리게 하지 않는다 (다른 탭 뒤에 있는 것은 다른 확인함 칩처럼 흐리게 둔다) */
.chip.here:not(.behind).st-idle:not(.opening) { opacity:1; }
.chip.opening { opacity:.6; transform:scale(.98); } .chip:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:1px; }
/* 캐릭터 크기는 ⚙ 에서 고른다 (--art, 내 그림의 상태 표시는 --badge·--badge-font). 기본은 28px */
.art { flex:none; width:var(--art, 28px); height:var(--art, 28px); align-self:flex-start; margin-top:max(2px, (32px - var(--art, 28px)) / 2); position:relative; } .art > svg { width:100%; height:100%; display:block; }
/* 내 캐릭터: 동그랗게 자른 그림 + 오른쪽 아래 상태 표시 (그림만으로는 상태를 모르니) */
.art > img, .pic img { width:100%; height:100%; display:block; border-radius:50%; object-fit:cover; }
.art.badge::after { position:absolute; right:-3px; bottom:-3px; width:var(--badge, 12px); height:var(--badge, 12px); border-radius:50%; color:#fff; text-align:center;
  font:700 var(--badge-font, 8px)/var(--badge, 12px) -apple-system, sans-serif; box-shadow:0 0 0 1.5px var(--chip); content:''; }
.st-waiting .art.badge::after { content:'!'; background:var(--wait); }
.st-stopped .art.badge::after { content:'■'; background:var(--stop); }
.st-done .art.badge::after { content:'✓'; background:var(--done); }
.st-working .art.badge::after { content:'•'; background:var(--work-fg); }
.st-idle .art.badge::after, .st-bg .art.badge::after { content:'z'; background:var(--idle); }
#set { display:none; margin-bottom:10px; padding:8px 10px 10px; border-radius:var(--r); background:var(--chip); color:var(--chip-fg); border:1px solid var(--chip-border); }
#set.open { display:block; }
/* ⚙ 를 누르면 패널 전체가 설정 화면이 된다: 맨 위 바·탭·목록을 숨기고, 설정은 카드 없이 패널 바탕 위에 바로 그린다.
   #err 는 글자를 띄울 때 style 로 display 를 바꾸므로 !important 로 숨긴다 */
body.set-open #bar, body.set-open #upd, body.set-open #tabs, body.set-open #err, body.set-open #list, body.set-open #closed, body.set-open #say { display:none !important; }
body.set-open #set { margin:0; padding:0; border:0; border-radius:0; background:none; color:inherit; }
.set-head { display:flex; align-items:center; gap:6px; font-size:13px; font-weight:700; }
#set h4 { margin:12px 0 0; font-size:12px; }
#set section + section { border-top:1px solid var(--chip-border); margin-top:12px; }
#set p { margin:2px 0 8px; color:var(--muted); font-size:11px; line-height:1.45; }
.slots { display:grid; grid-template-columns:repeat(auto-fill, minmax(78px, 1fr)); gap:6px; }
.slot { display:flex; flex-direction:column; align-items:center; gap:3px; padding:6px 4px; border-radius:var(--r); border:1.5px dashed var(--idle); }
.slot.own { border:1.5px solid var(--done); } .slot.drag { border-color:var(--orca-ring, #4263EB); background:var(--tab-hover); }
.pic { width:40px; height:40px; } .pic svg { width:100%; height:100%; display:block; }
.lbl { font-size:11px; font-weight:600; text-align:center; }
/* 폴더 속 그림 칸: 여섯 칸 아래. 첫 줄에 폴더에 담긴 미리보기(목록의 폴더와 같은 크기)·이름·고르기와 빼기, 그 아래 줄에 안내 */
.slot.wide { flex-flow:row wrap; align-items:center; gap:4px 8px; margin-top:6px; padding:6px 8px; }
.slot.wide .lbl { flex:1; min-width:0; font-size:12px; text-align:start; }
.slot.wide .acts { flex:none; display:flex; flex-direction:column; align-items:flex-end; gap:2px; }
.slot.wide small { flex-basis:100%; font-size:10.5px; line-height:1.4; color:var(--muted); }
#set button { all:unset; cursor:pointer; font-size:10.5px; padding:2px 6px; border-radius:var(--r-in); color:var(--muted); text-align:center; }
#set button:hover { background:var(--tab-hover); color:var(--chip-fg); }
#set button:focus-visible { outline:2px solid var(--orca-ring, #4263EB); }
#set .clr { color:var(--orca-destructive, #e03131); }
/* ← (목록으로): 24px 동그란 버튼 */
#set #setClose { box-sizing:border-box; width:24px; height:24px; padding:0; border-radius:var(--r-in); line-height:22px; font-size:15px; color:var(--bar-fg); background:var(--bar); }
#set #setClose:hover { background:var(--tab-on); color:var(--tab-on-fg); box-shadow:var(--tab-on-shadow); }
#set button:disabled { opacity:.3; cursor:default; background:none; }
.ord { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:3px; }
.ord li { display:flex; align-items:center; gap:6px; padding:3px 4px 3px 8px; border-radius:var(--r); background:var(--tab-hover); }
.ord li span { flex:1; font-size:12px; }
.ord li i { width:7px; height:7px; border-radius:50%; }
.ord button { font-size:13px !important; width:22px; padding:1px 0 !important; }
/* 캐릭터 크기(다섯)·진하기(셋): 나란히 붙은 버튼, 고른 것만 밝게 */
.sizes { display:flex; gap:2px; margin-top:6px; padding:2px; border-radius:var(--r); background:var(--tab-hover); }
#set .sizes button { flex:1; padding:4px 6px; border-radius:var(--r-in); font-size:11px; color:var(--chip-fg); }
#set .sizes button[aria-pressed="true"] { background:var(--tab-on); color:var(--tab-on-fg); box-shadow:var(--tab-on-shadow); font-weight:600; }
/* 크기는 다섯이라 똑같이 나누지 않고 글자 길이에 맞춰 나눈다 (긴 이름이 두 줄로 꺾이지 않게).
   한 줄에 다 들어가지 않는 좁은 패널에서는 버튼이 다음 줄로 넘어가고, 패널이 옆으로 넘치지 않는다 (#13) */
.sizes.fit { flex-wrap:wrap; } #set .sizes.fit button { flex:1 1 auto; }
/* 고른 버튼만 굵은 글씨라 너비가 달라진다 (영어는 굵은 쪽이, 한글은 띄어 쓴 이름에서 보통 쪽이 조금 넓다).
   모든 버튼이 두 굵기의 너비를 미리 차지해 두어 (보이지 않는 ::before·::after), 크기를 고를 때마다 버튼이 밀리거나 줄바꿈이 바뀌지 않게 한다 */
#set .sizes.fit button::before, #set .sizes.fit button::after { content:attr(data-label); display:block; height:0; overflow:hidden; visibility:hidden; }
#set .sizes.fit button::before { font-weight:400; } #set .sizes.fit button::after { font-weight:600; }
/* 캐릭터 크기 미리보기 (#13): 목록의 칩과 같은 모양·크기라 고르면 바로 보인다. 누르는 곳이 아니라 가리킴·눌림 표시가 없고, 상태 글자도 숨 쉬지 않는다
   (.chip 까지 적어 아래의 .st-working .st 보다 우선순위를 높인다) */
.size-demo { margin-top:8px; pointer-events:none; } .size-demo .chip .st { animation:none; }
/* 보고 있는 워크스페이스 색: 동그란 견본(테마별 색) + 직접 고르기, 미리보기는 보고 있는 칩과 같은 배경·글자색 */
.swatches { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:2px; }
#set .vsw { box-sizing:border-box; width:20px; height:20px; padding:0; border-radius:50%; background:var(--sw-l); box-shadow:inset 0 0 0 1px rgba(0,0,0,.12); }
html.dark #set .vsw { background:var(--sw-d); box-shadow:inset 0 0 0 1px rgba(255,255,255,.15); }
#set .vsw:hover { background:var(--sw-l); filter:brightness(1.08); } html.dark #set .vsw:hover { background:var(--sw-d); }
#set .vsw[aria-pressed="true"] { outline:2px solid var(--chip-fg); outline-offset:2px; }
.vsw-own { display:inline-flex; align-items:center; gap:4px; padding:1px 8px 1px 2px; border-radius:var(--r-in); background:var(--tab-hover); font-size:11px; color:var(--chip-fg); cursor:pointer; }
.vsw-own.on { outline:2px solid var(--chip-fg); outline-offset:1px; }
.vsw-own input { width:18px; height:18px; padding:0; border:0; border-radius:50%; background:none; cursor:pointer; }
.vsw-own input::-webkit-color-swatch-wrapper { padding:0; } .vsw-own input::-webkit-color-swatch { border:none; border-radius:50%; }
.vsw-own:focus-within { outline:2px solid var(--orca-ring, #4263EB); outline-offset:1px; }
.view-demo { display:flex; align-items:center; gap:5px; margin-top:8px; padding:6px 10px; border-radius:var(--r); background:color-mix(in srgb, var(--chip), var(--view) var(--view-mix)); color:var(--view-fg); font-size:12px; }
.view-demo .eye { margin:0; }
/* 보관·알림 줄. 알림 줄은 줄 전체가 <button> 이라 #set button 의 작은 글자·가운데 정렬에 눌리지 않게 #set .opt 로 우선순위를 높인다 */
#set .opt { box-sizing:border-box; width:100%; display:flex; align-items:center; gap:8px; padding:6px 8px; border-radius:var(--r); background:var(--tab-hover); margin-top:4px;
  font-size:12px; text-align:start; color:inherit; }
#set .opt:hover { background:var(--tab-hover); color:inherit; }
#set .tx { flex:1; min-width:0; } #set .tx b { display:block; font-size:12px; font-weight:600; }
#set .tx small { display:block; font-size:10.5px; line-height:1.4; color:var(--muted); }
/* 스위치 모양 (읽는 값은 버튼의 aria-checked): 꺼짐 회색, 켜짐 초록, 손잡이 흰색 */
#set .sw { flex:none; position:relative; width:30px; height:18px; border-radius:9px; background:var(--idle); }
#set .sw::after { content:''; position:absolute; top:2px; left:2px; width:14px; height:14px; border-radius:50%; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.2); }
#set .opt[aria-checked="true"] .sw { background:var(--done); } #set .opt[aria-checked="true"] .sw::after { left:14px; }
/* 보관 기간: − 숫자 + 일 */
#set .num { flex:none; display:flex; align-items:center; gap:3px; font-size:11px; color:var(--muted); }
#set .num button { width:20px; height:20px; padding:0; border-radius:var(--r-in); line-height:19px; font-size:13px; color:var(--bar-fg); }
#set .num output { min-width:22px; padding:2px 4px; border-radius:var(--r-in); text-align:center; font-size:12px; font-weight:600; color:var(--tab-on-fg); background:var(--tab-on); box-shadow:var(--tab-on-shadow); }
#charErr, #charBusy { font-size:11px; margin-top:6px; white-space:pre-line; } #charErr { color:var(--orca-destructive, #e03131); } #charBusy { color:var(--muted); } #charErr:empty, #charBusy:empty { display:none; }
.sec-foot { display:flex; justify-content:flex-end; margin-top:6px; }
/* 제목 칸(48px)이 들어갈 자리가 없으면(좁은 패널 + 큰 캐릭터) 상태 글자와 버튼이 아래 줄 오른쪽으로 내려간다 (제목이 사라지지 않게) */
.chip { flex-wrap:wrap; row-gap:0; } .body { flex:1 1 48px; min-width:0; display:flex; flex-direction:column; }
.line { display:flex; align-items:baseline; gap:8px; min-width:0; }
.name { font-weight:600; font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; }
.st { flex:none; font-size:12px; line-height:22px; color:var(--muted); }
/* 오른쪽 묶음: 상태 글자 + ✓ + ×. 칩 높이의 가운데에 한 줄로 */
.side { flex:none; align-self:center; display:flex; align-items:center; gap:6px; height:22px; margin-left:auto; padding-left:4px; }
.st-waiting .side { align-self:flex-start; margin-top:3px; }
.sub { display:flex; min-width:0; overflow:hidden; font-size:10.5px; color:var(--muted); white-space:nowrap; }
/* 좁아지면 긴 프로젝트 이름의 앞쪽(끝 10글자 .pt 는 남김) → 워크스페이스·짧은 프로젝트 이름(끝) 순서로 줄인다.
   채팅·시간은 줄이지 않는다 */
.sub .ph { min-width:1.2em; flex:0 1000 auto; overflow:hidden; text-overflow:ellipsis; }
.sub .ph.short { min-width:1.5em; flex:0 1 auto; }
/* 프로젝트 이름은 둥근 배경 (앞쪽 .ph 와 끝 글자 .pt 가 이어져 한 덩어리로 보이게) */
.sub .ph, .sub .pt { background:var(--pj-bg); color:var(--pj-fg); line-height:15px; }
.sub .ph { padding-left:5px; border-radius:var(--r-in) 0 0 var(--r-in); }
.sub .pt { padding-right:5px; border-radius:0 var(--r-in) var(--r-in) 0; }
.sub .ph.short { padding-right:5px; border-radius:var(--r-in); }
.sub .pt, .sub .rest, .sub .sep { flex:none; }
.sub .sep { margin:0 3px; opacity:.7; }
.sub .ws { min-width:1.5em; flex:0 1 auto; overflow:hidden; text-overflow:ellipsis; }
/* 봇 표시 (src/chips.ts 의 botMark): 봇 폴더와 같은 색이라 칩의 배경이 물들어도 읽힌다. 좁아도 줄이지 않는다 */
.bt { flex:none; align-self:center; padding:0 4px; border-radius:var(--r-in); background:var(--fd); color:var(--fd-ink); font-size:9.5px; font-weight:700; line-height:13px; } .sub .bt { margin-right:4px; } .mkb .bt { margin-right:-3px; }
/* 화면 낭독기에만 읽히는 글자: 자리를 차지하지 않아 둘째 줄의 줄임에 끼어들지 않는다 */
.sr { position:absolute; width:1px; height:1px; margin:-1px; padding:0; border:0; overflow:hidden; clip:rect(0 0 0 0); clip-path:inset(50%); white-space:nowrap; }
.pv { display:flex; flex-direction:column; margin:4px 0 2px; padding:4px 6px; border-radius:var(--r-in); background:var(--pv-bg); color:var(--pv-fg);
  font:10.5px/1.35 var(--orca-font-mono, ui-monospace, Menlo, monospace); }
.pv span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.st-waiting { border-color:var(--wait); animation:pulse 1.4s ease-in-out infinite; } .st-waiting .st { color:var(--wait-fg); font-weight:700; }
.st-done { border-color:var(--done); } .st-done .st { color:var(--done-fg); }
.st-stopped { border-color:var(--stop); } .st-stopped .st { color:var(--stop-fg); font-weight:700; }
.st-working .st { color:var(--work-fg); display:inline-block; transform-origin:right center; animation:breathe 1.8s ease-in-out infinite; } /* 작업 중 글자가 숨 쉬듯 밝기·크기가 바뀐다 (#8) */
.st-bg .st { color:var(--muted); }
.st-idle { opacity:.7; }
.ok { all:unset; flex:none; width:22px; height:22px; border-radius:var(--r-in); text-align:center; line-height:22px; color:var(--done-fg);
  background:var(--ok-bg); cursor:pointer; font-size:12px; } .ok:hover { background:var(--done); color:#fff; }
/* 멈춤 칩의 ✓ 는 완료 색(초록)으로 칠하지 않는다: 빨간 '멈춤' 글자 옆의 초록 ✓ 가 완료 표시로 읽혔다 (#14).
   상태는 왼쪽 그림의 표시·테두리·상태 글자가 알리고 ✓ 는 누르는 버튼이므로, 맨 위 바의 버튼 글자와 같은 무채색으로 그린다.
   --pj-fg 를 쓰는 까닭: 그 무채색(--bar-fg)과 값이 같으면서, 보고 있는 칩의 물든 배경에서도 대비가 맞춰지는 칩 글자 변수다 (custom.ts 의 CHIP_TEXT).
   마우스를 올리면 두 색을 뒤집는다: 배경이 그 무채색, 글자가 칩 배경색 (보고 있는 칩이면 물든 배경 --chip-here. --pj-fg 는 그 배경에 맞춰진 색이라 --chip 과는 대비가 안 날 수 있다).
   빨강은 쓰지 않는다 (지우는 버튼처럼 보이고, 적록 색각에서는 완료의 초록과 구별하기 어려울 수 있다) */
.st-stopped .ok { color:var(--pj-fg); } .st-stopped .ok:hover { background:var(--pj-fg); color:var(--chip-here, var(--chip)); }
.ok:focus-visible, .rm:focus-visible { outline:2px solid var(--orca-ring, #4263EB); }
/* × 는 자리를 차지하지 않게 칩 오른쪽 위 모서리에 띄운다 (✓·상태 글자가 오른쪽 끝에 붙도록) */
.rm { all:unset; position:absolute; top:-6px; right:-4px; width:18px; height:18px; border-radius:50%; text-align:center; line-height:17px;
  color:var(--muted); background:var(--chip); box-shadow:0 0 0 1px var(--ok-bg); cursor:pointer; font-size:12px; opacity:0; } .chip:hover .rm, .rm:focus-visible { opacity:1; }
.rm:hover { background:var(--ok-bg); color:var(--chip-fg); }
@media (hover: none) { .rm { opacity:1; } }
/* 책갈피 리본 (src/pins.ts): 캐릭터 그림 위에 겹치는 버튼. 크기는 캐릭터에 비례하고(--bw), 누르는 곳은 늘 24px 이상이다.
   자리(--bx·--by)는 그림 너비에 대한 리본 가운데의 위치: 담이는 머리 왼쪽, 직접 넣은 동그란 그림은 왼쪽 위 가장자리 (오른쪽 아래의 상태 표시와 반대쪽).
   꽂지 않은 리본은 칩에 커서나 키보드 초점이 왔을 때만 흐리게 보이고, 커서가 없는 터치 환경에서는 늘 흐리게 보인다 */
.rb { all:unset; --bw:.48; --bx:.27; --by:.42; position:absolute; z-index:1; display:grid; place-items:center; width:max(24px, var(--art, 28px) * var(--bw)); height:max(24px, var(--art, 28px) * var(--bw));
  left:calc(var(--rx, 0px) + var(--art, 28px) * var(--bx)); top:calc(var(--ry, 0px) + var(--art, 28px) * var(--by)); translate:-50% -50%; cursor:pointer; border-radius:var(--r-in); }
.rb.own { --bx:.16; --by:.16; }
.rb i { display:block; width:calc(var(--art, 28px) * var(--bw)); } .rb svg { display:block; width:100%; height:auto; overflow:visible; transform:rotate(-20deg); filter:drop-shadow(0 .5px .5px rgba(0,0,0,.35)); }
.rb:hover svg { transform:rotate(-20deg) scale(1.15); }
.rb:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:-2px; }
.rb:not(.on) { opacity:0; } .chip:hover .rb:not(.on), .chip:focus-visible .rb:not(.on), .chip:focus-within .rb:not(.on) { opacity:.45; }
.chip .rb:not(.on):hover, .chip .rb:not(.on):focus-visible { opacity:1; }
@media (hover: none) { .rb:not(.on) { opacity:.45; } }
@media (forced-colors: active) { .rb svg { forced-color-adjust:none; } }
/* 책갈피 칸: 한 세션이 한 줄(40px)이고 줄끼리 붙어 한 덩어리로 보인다 (#list 의 gap 을 되돌린다). 얼굴 크기는 캐릭터 크기 설정과 상관없이 30px 이다 */
.mk { --art:30px; --badge:13px; --badge-font:9px; --rx:8px; --ry:5px; position:relative; box-sizing:border-box; display:flex; height:40px; opacity:1; animation:none; background:var(--chip); color:var(--chip-fg); border-radius:var(--r) var(--r) 0 0; }
.mk + .mk { margin-top:-6px; border-radius:0; } .compact .mk + .mk { margin-top:-4px; }
.mk:not(:has(+ .mk)) { border-bottom-left-radius:var(--r); border-bottom-right-radius:var(--r); }
.mk + .mk::before { content:''; position:absolute; z-index:1; top:0; left:45px; right:10px; height:1px; background:var(--idle); opacity:.3; pointer-events:none; }
.mkb { all:unset; box-sizing:border-box; flex:1; min-width:0; display:flex; align-items:center; gap:7px; padding:0 10px 0 8px; cursor:pointer; }
.mk:has(.mkb:hover:enabled) { background:var(--chip-hover); } .mkb:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:-2px; border-radius:var(--r-in); } .mkb:disabled { cursor:default; } .mkb.opening { opacity:.6; }
.mk .art { align-self:center; margin:0; }
.mkn { flex:0 1 auto; min-width:4em; font-size:13px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mkp { flex:0 50 auto; min-width:0; font-size:11px; color:var(--bar-fg); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
@media (max-width: 320px) { .mkp { display:none; } }
.mks { flex:none; margin-left:auto; font-size:11.5px; color:var(--bar-fg); }
.mk.st-done .mks { color:var(--done-fg); font-weight:600; } .mk.st-working .mks { color:var(--work-fg); } .mk .again { color:var(--cl-open-fg); font-weight:600; }
/* 탭이 닫힌 줄은 얼굴만 흐리게 (글자는 그대로 읽히게). */
.shut .art > * { opacity:.45; } .shut .mkn { font-weight:400; }
.mk-hint { padding:9px 12px; border-radius:var(--r); background:var(--chip); font-size:11.5px; line-height:1.45; color:var(--bar-fg); }
/* 꽂거나 뺀 뒤의 짧은 안내 (say): 패널 아래쪽에 떠서 목록을 밀지 않는다 */
#say { position:fixed; z-index:3; left:10px; right:10px; bottom:10px; display:flex; align-items:center; gap:10px; padding:8px 12px; border-radius:var(--r); background:var(--chip-fg); color:var(--orca-background); font-size:12px; box-shadow:0 2px 10px rgba(0,0,0,.25); }
#say:empty { display:none; } #say span { flex:1; min-width:0; }
#say button { all:unset; flex:none; padding:4px 6px; margin:-4px -6px; border-radius:var(--r-in); font-weight:700; text-decoration:underline; text-underline-offset:2px; cursor:pointer; } #say button:focus-visible { outline:2px solid currentColor; }
.empty { padding:18px 8px; text-align:center; color:var(--orca-muted-foreground, #868e96); line-height:1.6; }
/* 폴더로 묶은 목록 (src/groups.ts): 칸 제목, 묶음 머리 줄(버튼), 들여 쓴 칩. 줄은 모두 #list 의 바로 아래 자식이다 */
.sec { position:relative; display:flex; align-items:center; gap:6px; padding:4px 4px 0; font-size:11px; color:var(--muted); white-space:nowrap; }
.sec > span { margin-right:auto; }
.sec button { all:unset; padding:2px 6px; border-radius:var(--r-in); cursor:pointer; } .sec button:hover { background:var(--tab-hover); }
/* ✓✓ 완료 모두 확인: 한 줄에 안 들어가면 짧은 글자(.short), 그래도 안 되면 그림만(.icon) 남긴다. 패널이 재어 고른다 (fitTitles) */
#dismissAll { display:inline-flex; align-items:center; gap:3px; color:var(--done-fg); font-weight:600; }
#dismissAll svg { width:13px; height:13px; }
.sec:not(.short) .short, .sec.short .full, .sec.icon .full { display:none; }
/* 묶음 머리 줄: 폴더 그림 + 이름 + 상태 알약. 높이는 폴더(23px)와 위아래 여백이 정하고(27px) 캐릭터를 크게 해도 커지지 않는다 (목록이 다시 길어지지 않게). 작게에서만 준다 (아래 .compact).
   접힌 묶음이 이어지면 줄 사이를 3px 로 좁힌다 (#list 의 gap 6px 에서 3px 를 뺀다) */
.gh { all:unset; position:relative; box-sizing:border-box; width:100%; display:flex; align-items:center; gap:7px; padding:2px 8px 2px 5px; border-radius:var(--r-in); cursor:pointer; }
.gh + .gh { margin-top:-3px; }
/* 묶음 줄 사이의 가는 선: 줄에 테두리가 없어 이름들만 떠 보이지 않게, 줄과 줄 사이 틈의 가운데에 긋는다. 폴더는 건너뛰고 이름이 시작하는 곳(5 + 26 + 7px)부터
   알약의 오른쪽 끝까지. 앞에 다른 묶음 줄이나 펼친 묶음의 칩이 있을 때만 긋고(칸 제목 바로 아래의 첫 줄 위에는 없다), 줄 높이와 줄 사이는 그대로다 */
.gh + .gh::before, .kid + .gh::before { content:''; position:absolute; left:38px; right:8px; top:-2px; height:1px; background:var(--chip-border); pointer-events:none; }
.kid + .gh::before { top:-3px; }
.gh:hover { background:var(--tab-hover); } .gh:focus-visible, .sec button:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:-1px; }
/* 폴더 (src/groups.ts 의 folderHtml): 뒷판(.bk) 위에 그림(.fa), 그 위에 앞판(.fr). 접기 화살표를 대신한다:
   펼치면 앞판이 앞으로 열리고 그림이 조금 올라온다. 틀은 늘 같고 사이의 그림만 바뀐다 */
.fo { flex:none; position:relative; width:26px; height:23px; }
.fo > * { position:absolute; }
.fo .bk { left:1px; top:6px; width:24px; height:17px; }
.fo .fa { left:5px; top:0; width:16px; height:16px; transition:transform .16s; }
.fo .fr { left:1px; top:14px; width:24px; height:9px; transform-origin:50% 100%; transition:transform .16s; }
.fa svg, .fa img { display:block; width:100%; height:100%; }
/* 직접 넣은 그림은 자르지 않는다: 얼굴이 어디 있는지 모르니 그림 전체를 줄여서 넣는다. 자리는 앞판(.fr, 위에서 14px 부터)에 가리지 않는
   높이까지만이고 그 아래에 맞춘다: 가로로 긴 그림도 앞판 뒤로 사라지지 않고 앞판 바로 위에 통째로 보인다 (설정 화면의 미리보기도 같다).
   앞판보다 1px 위에서 끝난다: 1px 보다 얇게 줄어든 그림은 화면 픽셀에 맞추느라 한 줄 아래에 그려질 수 있는데, 거기가 앞판의 윗선이면 안 된다 */
.fo .fa.own { height:13px; }
.fa.own img { object-fit:contain; object-position:50% 100%; }
.gh:hover .fa { transform:translateY(-1px); }
.gh[aria-expanded="true"] .fa { transform:translateY(-2px); }
.gh[aria-expanded="true"] .fr { transform:scaleY(.72) skewX(-8deg); }
.gh[aria-expanded="true"] .fr.bot { transform:skewX(-8deg); } /* 눕히면 글자가 납작해져 읽히지 않는다 → 기울이기만 한다 */
/* 폴더 오른쪽: 이름과 상태 개수 */
.gx { flex:1; min-width:0; display:flex; align-items:center; gap:0 6px; }
.gn { flex:1; min-width:0; display:flex; font-size:12.5px; white-space:nowrap; }
.gw { flex:0 1 auto; min-width:2em; overflow:hidden; text-overflow:ellipsis; } .gh.here .gw { color:var(--view-fg); }
/* 상태 알약: 상태 글자와 개수 ("작업 중 2"), 사용자 순서. 색 점(<i>)은 알약일 때 숨긴다 */
.gc { flex:none; margin-left:auto; display:flex; gap:4px; font-size:11px; color:var(--muted); }
.gc > span { display:inline-flex; align-items:center; gap:3px; padding:1px 8px; border-radius:var(--r-in); font-weight:600; white-space:nowrap; color:var(--pf, var(--muted)); background:color-mix(in srgb, var(--pc, var(--idle)) 16%, transparent); }
.gc i { display:none; width:7px; height:7px; border-radius:50%; }
.gc .t-waiting { --pc:var(--wait); --pf:var(--wait-fg); } .gc .t-stopped { --pc:var(--stop); --pf:var(--stop-fg); } .gc .t-done { --pc:var(--done); --pf:var(--done-fg); } .gc .t-working { --pc:var(--work-fg); --pf:var(--work-fg); }
/* 이름이 먼저다: 알약을 둔 채로는 이름이 잘리는 줄을 패널이 재어 (fitHeads) 색 점과 숫자로 줄이고(.dots),
   그래도 잘리면 이름을 자기 칸 안에서 줄바꿈한다(.wrap: 그 줄만 높아진다). 개수는 늘 이름 옆에 있다.
   상태 글자는 화면에서만 뺀다 (화면 낭독기에는 남는다) */
/* 점으로 줄인 줄은 사이도 좁힌다: 240px 패널에서 열다섯 글자 이름(looknmedam-orca)이 개수 셋 옆에 한 줄로 들어간다 */
.gh.dots .gx { column-gap:4px; } .gh.dots .gc { gap:5px; }
.gh.dots .gc > span { gap:2px; padding:0; border-radius:0; background:none; font-weight:400; color:inherit; }
.gh.dots .gc i { display:block; }
.gh.dots .gl { position:absolute; width:1px; height:1px; margin:-1px; overflow:hidden; clip:rect(0 0 0 0); clip-path:inset(50%); white-space:nowrap; }
.gh.wrap .gw { white-space:normal; overflow-wrap:anywhere; }
/* 들여 쓴 칩: 왼쪽 선은 폴더 가운데에서 내려오고, 끊기지 않게 줄 사이 간격(#list 의 gap 6px)까지 덮는다 */
.kid { margin:-6px 0 0 17px; padding:6px 0 0 10px; border-left:1.5px solid var(--chip-border); }
/* 폴더 안의 둘째 줄: 이름에 3em 도 안 남으면 채팅·시간을 다음 줄로 보낸다 (좁은 패널 + 아주 큰 캐릭터에서도 둘 다 읽히게).
   자리가 있으면 이름은 제 길이까지 늘어나고 줄은 하나다 */
.kid .sub { flex-wrap:wrap; } .kid .ws { flex:1 1 3em; max-width:max-content; } .kid .rest { flex:0 1 auto; white-space:normal; }
/* 캐릭터 크기 '작게': 폴더 그림과 칩의 위아래 여백도 줄여 목록을 짧게 한다 (src/custom.ts 의 compactList). 글자 크기는 그대로다.
   폴더 줄은 누르는 높이의 최소인 24px(폴더 18 + 여백 3·3). 선과 들여쓰기는 작은 폴더(20px)에 맞춘다 */
.compact #list { gap:4px; } .compact .chip { padding-top:1px; padding-bottom:1px; }
.compact .gh { padding:3px 8px 3px 5px; } .compact .gh + .gh { margin-top:-1px; }
.compact .gh + .gh::before, .compact .kid + .gh::before { left:32px; top:-2px; }
.compact .fo { width:20px; height:18px; }
.compact .fo .bk { top:5px; width:18px; height:13px; }
.compact .fo .fa { left:4px; width:12px; height:12px; } .compact .fo .fa.own { height:10px; }
.compact .fo .fr { top:11px; width:18px; height:7px; }
.compact .kid { margin-top:-4px; margin-left:14px; padding-top:4px; }
@media (max-width: 240px) { .kid, .compact .kid { margin-left:2px; padding-left:6px; } } /* 아주 좁으면 덜 들여 쓴다 (큰 캐릭터 + 긴 상태 글자가 넘치지 않게) */
/* 맨 위 바 (⚙·의견·별): 배경 없이 그림 버튼만 왼쪽에 두고 탭 바에 붙인다. 0.23 까지는 패널 맨 아래에 있었다 (뼈대는 src/chips.ts 의 shellHtml) */
#bar { position:relative; display:flex; align-items:center; gap:2px; margin-bottom:2px; padding:0 1px; }
#bar button { all:unset; box-sizing:border-box; display:inline-flex; white-space:nowrap; align-items:center; justify-content:center; height:24px; line-height:1; cursor:pointer; padding:0 6px; border-radius:var(--r-in); color:var(--bar-fg); font-size:11px; } /* 너비 26px (눌러지는 곳 24px 이상) */
#bar button svg { display:block; }
#bar button:hover { background:var(--tab-hover); }
#bar button:focus-visible { outline:2px solid var(--orca-ring, #4263EB); }
/* 아이콘 설명 (버튼의 data-tip): 커서를 올리거나 키보드 초점이 오면 기다리지 않고 바로 뜬다. 바 아래쪽에, 업데이트 소식·탭·목록 위에 겹쳐 그린다.
   버튼이 아니라 줄을 기준으로 놓아 좁은 패널에서도 밖으로 나가지 않는다: 바의 아이콘은 바의 왼쪽 끝, 목록 제목 줄의 ✓✓ 는 그 줄의 오른쪽 끝에 맞추고, 줄보다 길면 줄을 바꾼다 */
#bar button:hover::after, #bar button:focus-visible::after, #dismissAll:hover::after, #dismissAll:focus-visible::after { content:attr(data-tip); position:absolute; z-index:2; top:calc(100% + 4px); left:0; max-width:100%; box-sizing:border-box; padding:5px 9px; border-radius:var(--r); background:var(--chip-fg); color:var(--orca-background); font-size:11px; line-height:1.35; white-space:normal; pointer-events:none; }
#list #dismissAll::after { left:auto; right:0; font-weight:400; }
#list #dismissAll.up::after { top:auto; bottom:calc(100% + 4px); } /* 보이는 영역 아래쪽에 자리가 없을 때 (placeTip) */
/* 커서가 한 버튼 위에 있으면 키보드 초점이 있는 다른 버튼의 설명은 숨긴다 (같은 자리에 두 개가 겹쳐 뜨지 않게) */
#bar:has(button:hover) button:focus-visible:not(:hover)::after { content:none; }
/* 설정 화면에서 마우스로 돌아온 직후에는 ⚙ 의 커서 설명을 쉰다 (restGearTip). 키보드 초점의 설명은 그대로 뜬다 */
#bar #setBtn.rest:hover:not(:focus-visible)::after { content:none; }
/* 업데이트 소식 한 줄 (src/update.ts): 바와 탭 사이, '다시 열기'와 같은 파란 계열. 좁으면 문구 끝이 … 로 줄고 링크·× 는 남는다 */
.upd { display:flex; align-items:center; gap:6px; margin:0 0 6px; padding:5px 4px 5px 9px; border-radius:var(--r); background:var(--cl-open-bg); color:var(--cl-open-fg); font-size:11.5px; }
.upd svg { flex:none; }
.upd .t { flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.upd .t b { font-weight:700; }
#updGo { all:unset; cursor:pointer; flex:none; font-weight:600; text-decoration:underline; text-underline-offset:2px; white-space:nowrap; border-radius:var(--r-in); }
#updX { all:unset; cursor:pointer; flex:none; width:20px; height:20px; border-radius:50%; text-align:center; line-height:20px; font-size:14px; }
#updX:hover { background:var(--tab-hover); }
#updGo:focus-visible, #updX:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:1px; }
#err { display:none; color:var(--orca-destructive, #e03131); padding:8px 2px; }
/* 목록 아래 '최근에 닫은 세션' 칸: 점선으로 나눈 접히는 묶음. 줄은 (제목 / 워크스페이스·시간) · 다시 열기 · × */
#closed:empty { display:none; }
.cl-sec { margin-top:10px; padding-top:6px; border-top:1px dashed var(--chip-border); }
.cl-head { all:unset; box-sizing:border-box; width:100%; display:flex; align-items:center; gap:4px; padding:3px 6px; border-radius:var(--r); font-size:11.5px; color:var(--bar-fg); cursor:pointer; }
.cl-head:hover { background:var(--tab-hover); } .cl-head b { font-weight:700; } .cl-grow { flex:1; }
.cl-head:focus-visible, .cl-open:focus-visible, .cl-rm:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:-2px; }
.cl-caret { font-size:12px; transition:transform .12s; } .cl-head[aria-expanded="false"] .cl-caret { transform:rotate(-90deg); }
.cl-list { display:flex; flex-direction:column; margin-top:2px; }
.cl-row { display:flex; align-items:center; gap:6px; min-width:0; padding:4px 2px 4px 8px; border-radius:var(--r); }
.cl-row + .cl-row { border-top:1px solid var(--chip-border); } .cl-row.opening { opacity:.6; }
/* 제목 아래 줄에 워크스페이스·시간 (좁은 사이드바에서도 둘 다 보이게, 위 칩과 같은 두 줄) */
.cl-body { flex:1; min-width:0; display:flex; flex-direction:column; }
.cl-name { font-size:12px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cl-sub { font-size:10.5px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cl-fail { color:var(--orca-destructive, #e03131); }
.cl-empty { padding:3px 8px 4px; font-size:10.5px; color:var(--muted); line-height:1.4; }
.cl-open { all:unset; flex:none; font-size:11px; padding:2px 8px; border-radius:var(--r-in); background:var(--cl-open-bg); color:var(--cl-open-fg); font-weight:600; white-space:nowrap; cursor:pointer; }
.cl-open:hover { filter:brightness(.96); } .cl-open:disabled { cursor:default; filter:none; }
.cl-rm { all:unset; flex:none; width:18px; height:18px; border-radius:50%; text-align:center; line-height:17px; color:var(--muted); font-size:12px; cursor:pointer; }
.cl-rm:hover { background:var(--ok-bg); color:var(--chip-fg); }
@keyframes pulse { 0%,100% { box-shadow:var(--shadow); } 50% { box-shadow:0 0 0 3px var(--wait-glow), var(--shadow); } }
@keyframes breathe { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:.45; transform:scale(.9); } }
/* 움직임 줄이기: 깜빡임·숨쉬기를 멈추고, 폴더는 움직이지 않고 모양만 바뀐다 */
@media (prefers-reduced-motion: reduce) { .st-waiting, .st-working .st { animation:none; } .fo .fa, .fo .fr { transition:none; } }
`

// 테마 (0.28). 여기에는 테마가 쓰는 틀만 있다: 색·그림·크기는 src/themes.ts 의 자료에서 만든 CSS 가 따로 들어온다.
// 기본 테마의 화면에는 아래 규칙이 가리키는 요소가 없다 (설정 화면의 테마 칸만 있다)
const THEMED = `html { --plain-bg:var(--orca-background); } /* 테마가 바탕색을 덮어도 '기본' 미리보기는 Orca 의 바탕색으로 그린다 */
/* 장식: 화면에 고정된 뒤쪽 층. 목록의 높이·스크롤·누르는 곳을 바꾸지 않는다 */
#lt { position:fixed; inset:0; z-index:-1; overflow:hidden; pointer-events:none; }
#lt > * { position:absolute; }
.lt-top { top:0; right:0; background-repeat:no-repeat; background-size:100% 100%; }
/* 아래 장식: 목록이 그 자리까지 내려오면 패널이 --dip 만큼 내리고, 반 넘게 가리면 숨긴다(.full). 설정 화면에서도 숨긴다 */
.lt-bot { left:0; right:0; bottom:0; background-repeat:no-repeat; background-position:100% 100%; background-size:auto 100%; transform:translateY(var(--dip, 0px)); transition:transform .4s, opacity .3s; }
#lt.full .lt-bot { opacity:0; } body.set-open .lt-bot { display:none; }
/* 완료되면 날리는 조각: 오른쪽 위에서 왼쪽 아래로 한 번. 누르는 것을 가로막지 않는다 */
.lt-fall { position:fixed; z-index:9; top:-20px; pointer-events:none; animation:ltFall var(--d) cubic-bezier(.3,.1,.6,1) var(--w) both; }
.lt-fall img { display:block; width:14px; height:auto; animation:ltSpin 1.7s ease-in-out infinite alternate; }
@keyframes ltFall { 0% { transform:translate(0, 0); opacity:0; } 8% { opacity:1; } 80% { opacity:1; } 100% { transform:translate(var(--x), var(--y)); opacity:0; } }
@keyframes ltSpin { from { transform:rotate(-50deg) rotateY(0); } to { transform:rotate(130deg) rotateY(65deg); } }
@media (prefers-reduced-motion: reduce) { .lt-fall { display:none; } .lt-bot { transition:none; } }
/* 설정의 테마 칸: 미리보기 버튼을 세 칸 격자로. 미리보기는 그 테마의 바탕색(--sw-l·--sw-d) 위에 아래 장식(--im-l·--im-d)을 놓는다 */
.th-row { display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-bottom:8px; }
#set .th { box-sizing:border-box; min-width:0; padding:4px 4px 5px; border:1.5px solid var(--chip-border); border-radius:var(--r); background:var(--chip); color:var(--chip-fg); font-size:11.5px; font-weight:600; overflow-wrap:anywhere; }
#set .th:hover { background:var(--chip-hover); } #set .th[aria-pressed="true"] { border-color:var(--chip-fg); }
.th i { display:block; position:relative; height:44px; margin-bottom:4px; border-radius:var(--r-in); overflow:hidden; background:var(--sw-l, var(--plain-bg)) center/cover; box-shadow:inset 0 0 0 1px var(--chip-border); }
html.dark .th i { background-color:var(--sw-d, var(--plain-bg)); }
.th i u { position:absolute; left:7px; right:30%; height:7px; border-radius:var(--r-in); background:var(--idle); opacity:.4; }
.th i u:nth-of-type(1) { top:10px; } .th i u:nth-of-type(2) { top:21px; right:14%; } .th i u:nth-of-type(3) { top:32px; right:42%; }
.th i span { position:absolute; left:0; right:0; bottom:0; background:var(--im-l) 100% 100% / auto 100% no-repeat; }
html.dark .th i span { background-image:var(--im-d); } .th i span.rep { background-repeat:repeat-x; }
.th i em { position:absolute; inset:0; display:grid; place-items:center; font:400 20px/1 sans-serif; color:var(--muted); }
/* 내 그림: 그림은 패널이 <html> 에 두는 --own-pic 으로 부른다 */
.th i.own, .thumb.own { background-image:var(--own-pic); }
#set .th-now { margin:0 0 4px; color:var(--chip-fg); }
/* 보고 있는 곳의 색: 테마의 색으로 되돌리는 단추 (옆의 '직접 고르기'와 같은 모양) */
#set .th-view { display:inline-flex; align-items:center; gap:4px; padding:1px 8px 1px 2px; background:var(--tab-hover); font-size:11px; color:var(--chip-fg); }
#set .th-view[aria-pressed="true"] { outline:2px solid var(--chip-fg); outline-offset:1px; } #set .th-view:focus-visible { outline:2px solid var(--orca-ring, #4263EB); outline-offset:1px; }
.th-view i { width:18px; height:18px; border-radius:50%; background:var(--sw-l); } html.dark .th-view i { background:var(--sw-d); }
.ownbox { margin-top:8px; }
.thumb { flex:none; width:34px; height:44px; border-radius:var(--r-in); background:var(--tab-hover) center/cover; }
#set .ownbox h5 { margin:10px 0 0; font-size:11.5px; } #set .ownbox p { margin:6px 0 0; }
#set .ownbox p.warn { color:var(--wait-fg); } #set .ownbox p.good { color:var(--done-fg); } #set .ownbox p.bad { color:var(--orca-destructive, #e03131); white-space:pre-line; }
`

// 폴더 줄의 실제 경로 (#28). 커서를 올리면 칩처럼 기본 풍선 도움말(title)로 뜬다. 키보드 초점에는 title 이 뜨지 않으므로
// 같은 글(경로, 줄을 바꿔 여는 법)을 줄 아래에 띄운다. 긴 경로는 줄 너비에서 줄을 바꾸고, 아래 줄을 누르는 것을 막지 않는다.
// 앞의 규칙을 건드리지 않게 맨 뒤에 둔다: 경로를 아는 폴더 줄과 자주 연 폴더의 줄(data-place)에 키보드 초점이 있을 때만 걸린다
const PLACES = `.cl-head[data-place] { position:relative; }
.gh[data-place]:focus-visible::after, .cl-head[data-place]:focus-visible::after { content:attr(title); position:absolute; z-index:2; top:calc(100% + 4px); left:0; max-width:100%; box-sizing:border-box; padding:5px 9px; border-radius:var(--r); background:var(--chip-fg); color:var(--orca-background); font-size:11px; line-height:1.35; white-space:pre-wrap; overflow-wrap:anywhere; pointer-events:none; }
.gh.up[data-place]:focus-visible::after, .cl-head.up[data-place]:focus-visible::after { top:auto; bottom:calc(100% + 4px); }
`

export const STYLE = COLORS + LAYOUT + THEMED + PLACES
