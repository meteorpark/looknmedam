// 테마의 완료 효과: 세션이 완료되면 패널 위에 한 번 그리는 것 (네온 시티의 빛기둥, 성운 궤도의 유성).
// 효과는 테마마다 파일 하나에 자료로 둔다 (src/effects-neon.ts, src/effects-nebula.ts) 고, 테마 목록(src/themes.ts)의 piece.effect 에 넣는다.
// html 은 앞쪽 층(.lt-fx) 안에 넣는 것, css 는 그 테마의 CSS 에 붙는 것, ms 는 다 그릴 때까지의 시간이다. 화면에 넣고 지우는 일은 src/panel/fall.ts 가 한다.
// 움직임은 CSS 와 SVG 로만 그린다 (그림 파일·스크립트 없음): 층을 넣은 때부터 시간이 흐르고, 한 번만 그린다
export type Effect = { html: string; css: string; ms: number }
