// 큰 GIF 를 움직이는 채로 줄이기 (순수 함수, #11). 브라우저의 WebP 인코더 자리에는 크기만 흉내 낸 가짜를 넣는다
// @ts-expect-error 플러그인 타입에는 Node 가 없지만 orca plugin test 는 Node 에서 돈다
import { readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { isImageDataUrl, keepsGif, keyOf, MAX_IMAGE_CHARS, MAX_SAVE_CHARS, parseCustom, SLOTS } from './custom'
import { fileSizeText, gifDataUrl, gifFrames, isGif, movingWebp, parseGif, stillWebpChunks, thin, type EncodeFrame, type Gif } from './gif'

type TestFrame = { delay?: number; dispose?: number; clear?: number; x?: number; y?: number; w?: number; h?: number; interlace?: boolean; px: number[] }
const COLORS = [[0, 0, 0], [255, 0, 0], [0, 255, 0], [0, 0, 255]]
const u16 = (n: number) => [n & 255, n >> 8]

/** 압축하지 않는 LZW: 픽셀마다 3비트 코드, 사전이 자라 코드 길이가 늘기 전에 비운다 */
function lzw(px: number[]): number[] {
  const codes: number[] = []
  px.forEach((p, i) => { if (i % 2 === 0) codes.push(4); codes.push(p) })
  codes.push(5)
  const bytes: number[] = []
  let acc = 0, bits = 0
  for (const c of codes) {
    acc |= c << bits
    bits += 3
    while (bits >= 8) { bytes.push(acc & 255); acc >>= 8; bits -= 8 }
  }
  if (bits) bytes.push(acc & 255)
  const out = [2]
  for (let i = 0; i < bytes.length; i += 255) { const b = bytes.slice(i, i + 255); out.push(b.length, ...b) }
  return [...out, 0]
}

function makeGif(w: number, h: number, frames: TestFrame[], loop: number | null = 0, padding = 0): Uint8Array {
  const parts: number[] = [...'GIF89a'].map((c) => c.charCodeAt(0))
  parts.push(...u16(w), ...u16(h), 0x81, 0, 0, ...COLORS.flat())
  if (loop !== null) parts.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, ...u16(loop), 0)
  for (let left = padding; left > 0; left -= 255) { const n = Math.min(255, left); parts.push(0x21, 0xfe, n); for (let i = 0; i < n; i++) parts.push(65); parts.push(0) }
  for (const f of frames) {
    parts.push(0x21, 0xf9, 4, ((f.dispose ?? 0) << 2) | (f.clear === undefined ? 0 : 1), ...u16(f.delay ?? 10), f.clear ?? 0, 0)
    parts.push(0x2c, ...u16(f.x ?? 0), ...u16(f.y ?? 0), ...u16(f.w ?? w), ...u16(f.h ?? h), f.interlace ? 0x40 : 0, ...lzw(f.px))
  }
  return Uint8Array.from([...parts, 0x3b])
}

const parsed = (b: Uint8Array): Gif => {
  const g = parseGif(b)
  assert.ok(g)
  return g as Gif
}
/** 장면마다 픽셀을 색 번호로 ('.' 은 투명) */
const drawn = (b: Uint8Array): string[] =>
  Array.from(gifFrames(parsed(b)), (p) => { // 배열을 다시 쓰므로 장면마다 바로 읽는다
    let s = ''
    for (let i = 0; i < p.length; i += 4) s += p[i + 3] === 0 ? '.' : String(COLORS.findIndex((c) => c[0] === p[i] && c[1] === p[i + 1] && c[2] === p[i + 2]))
    return s
  })

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))
const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]
const riff = (...chunks: number[][]) => Uint8Array.from([...ascii('RIFF'), ...u32(4 + chunks.flat().length), ...ascii('WEBP'), ...chunks.flat()])
const chunk = (id: string, size: number) => [...ascii(id), ...u32(size), ...new Array(size + (size & 1)).fill(7)]
/** 품질에 비례하는 크기의 WebP 한 장 */
const fakeEncode = (perQuality: number): EncodeFrame<number> => (_i, q) => riff(chunk('VP8 ', Math.round(perQuality * q)))
const bytesOf = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
/** 움직이는 WebP 를 다시 읽는다: 장면별 시간과 반복 횟수 */
function readWebp(url: string): { delays: number[]; plays: number } {
  const b = bytesOf(url)
  const v = new DataView(b.buffer)
  const id = (at: number) => String.fromCharCode(...b.subarray(at, at + 4))
  assert.equal(id(0) + id(8), 'RIFFWEBP')
  assert.equal(v.getUint32(4, true) + 8, b.length)
  const delays: number[] = []
  let plays = -1
  for (let at = 12; at < b.length; at += 8 + v.getUint32(at + 4, true) + (v.getUint32(at + 4, true) & 1)) {
    if (id(at) === 'ANIM') plays = v.getUint16(at + 12, true)
    if (id(at) === 'ANMF') delays.push(v.getUint32(at + 8 + 12, true) & 0xffffff)
  }
  return { delays, plays }
}
const moving = (n: number): TestFrame[] => Array.from({ length: n }, (_, i) => ({ px: [i % 4, 1, 2, 3] }))

test('#11 재현: 한도를 넘는 GIF 도 움직이는 그림으로 저장할 수 있다', async () => {
  const gif = makeGif(2, 2, moving(30), 0, 600_000)
  assert.ok(gif.length > 600_000)
  assert.equal(keepsGif('image/gif', gifDataUrl(gif)), false) // 원본은 칸에 들어가지 않는다
  const url = await movingWebp(parsed(gif), 128, () => 0, fakeEncode(1500), MAX_SAVE_CHARS)
  assert.ok(isImageDataUrl(url))
  assert.ok((url as string).length <= MAX_SAVE_CHARS)
  assert.ok(parseCustom({ all: url })) // 저장한 뒤 다시 읽을 때도 받아들인다
  const got = readWebp(url as string)
  assert.equal(got.delays.length, 30)
  assert.equal(got.plays, 0)
})

test('#11 원인: 저장 요청 하나가 Orca 의 패널 요청 한도(64KiB)를 넘지 않는다. 예전 한도의 그림은 계속 읽는다', () => {
  // 실제 Orca 1.4.320 에서 잰 값: 패널의 storage.set 은 값 65,429자까지, 그 위는 too_large
  for (const s of SLOTS) {
    const request = JSON.stringify({ method: 'storage.set', params: { key: keyOf(s), value: 'A'.repeat(MAX_SAVE_CHARS) } })
    assert.ok(request.length < 65_429)
  }
  const gif100KB = new Uint8Array(100_000)
  gif100KB.set(makeGif(2, 2, moving(2)))
  assert.equal(keepsGif('image/gif', gifDataUrl(gif100KB)), false) // 전에는 원본 그대로 저장하려다 실패했다
  assert.ok(parseCustom({ all: 'data:image/gif;base64,' + 'A'.repeat(MAX_SAVE_CHARS * 2) }))
})

test('경계: 한도에 딱 맞는 GIF 는 원본, 한 묶음(3바이트)만 넘어도 줄이는 쪽', () => {
  const max = Math.floor((MAX_SAVE_CHARS - 'data:image/gif;base64,'.length) / 4) * 3
  const sized = (n: number) => { const b = new Uint8Array(n); b.set(makeGif(2, 2, moving(2))); return b }
  assert.equal(keepsGif('image/gif', gifDataUrl(sized(max))), true)
  assert.equal(keepsGif('image/gif', gifDataUrl(sized(max + 1))), false)
})

test('GIF 인지는 파일 형식 글자가 아니라 내용으로 본다 (형식이 비어 있거나 틀린 파일)', () => {
  const gif = makeGif(2, 2, moving(2))
  assert.equal(isGif(gif), true)
  assert.equal(isGif(Uint8Array.from(ascii('GIF87a'))), true)
  assert.equal(isGif(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), false)
  assert.equal(isGif(new Uint8Array()), false)
  assert.ok(gifDataUrl(gif).startsWith('data:image/gif;base64,R0lGODlh'))
  assert.deepEqual(bytesOf(gifDataUrl(gif)), gif)
})

test('GIF 읽기: 겹쳐 그리기·투명·지우기(2)·되돌리기(3)', () => {
  assert.deepEqual(drawn(makeGif(2, 2, [
    { px: [1, 1, 1, 1] },
    { px: [0, 2, 0, 2], clear: 0, dispose: 3 }, // 투명한 곳은 앞 장면이 남고, 다음에는 되돌린다
    { px: [3], x: 1, y: 1, w: 1, h: 1, dispose: 2 }, // 한 칸만 그리고, 다음에는 그 칸을 비운다
    { px: [2], x: 0, y: 0, w: 1, h: 1 }
  ])), ['1111', '1212', '1113', '211.'])
  // 화면 밖으로 나간 장면은 잘라 그린다
  assert.deepEqual(drawn(makeGif(2, 1, [{ px: [1, 1] }, { px: [2, 3], x: 1, w: 2, h: 1 }])), ['11', '12'])
})

test('GIF 읽기: 줄을 건너뛰어 저장한(interlace) 장면', () => {
  // 저장 순서는 0, 4, 2, 6, 1, 3, 5, 7 번째 줄
  assert.deepEqual(drawn(makeGif(1, 8, [{ px: [0, 1, 2, 3, 0, 1, 2, 3], interlace: true }])), ['00211233'])
})

test('GIF 읽기: 시간과 반복 횟수는 브라우저와 같게', () => {
  const g = parsed(makeGif(2, 2, [{ delay: 0, px: [0, 0, 0, 0] }, { delay: 1, px: [0, 0, 0, 0] }, { delay: 4, px: [0, 0, 0, 0] }]))
  assert.deepEqual(g.frames.map((f) => f.delay), [100, 100, 40]) // 10ms 이하는 100ms
  assert.equal(g.plays, 0)
  assert.equal(parsed(makeGif(2, 2, moving(2), null)).plays, 1) // 반복 표시가 없으면 한 번
  assert.equal(parsed(makeGif(2, 2, moving(2), 3)).plays, 4) // 3번 더
})

test('GIF 읽기: 실제 GIF (assets/demo.gif) 를 끝까지 읽는다', () => {
  const g = parsed(new Uint8Array(readFileSync('assets/demo.gif')))
  let n = 0
  for (const p of gifFrames(g)) {
    if (n++ === 0) for (let i = 3; i < p.length; i += 4) if (p[i] !== 255) assert.fail('첫 장면에 빈 곳이 있다')
  }
  assert.equal(n, g.frames.length)
  assert.ok(n > 1)
})

test('GIF 읽기: 깨진 파일은 null, 중간에 잘린 파일은 읽은 데까지', () => {
  assert.equal(parseGif(new Uint8Array()), null)
  assert.equal(parseGif(Uint8Array.from(ascii('GIF89a'))), null)
  assert.equal(parseGif(Uint8Array.from(ascii('<html></html>  '))), null)
  const whole = makeGif(2, 2, moving(3))
  for (let n = 0; n < whole.length; n++) {
    const g = parseGif(whole.subarray(0, n))
    if (g) assert.equal([...gifFrames(g)].length, g.frames.length) // 어디서 잘려도 오류 없이 끝난다
  }
  assert.equal(parsed(whole.subarray(0, whole.length - 3)).frames.length, 3)
})

test('GIF 읽기: 화면이나 전체 계산량이 지나치게 큰 GIF 는 풀지 않는다', () => {
  const huge = makeGif(2, 2, moving(2))
  huge.set([255, 255, 255, 255], 6) // 화면 65535×65535
  assert.equal(parseGif(huge), null)
  // 화면은 작아도 뒤 장면이 지나치게 크다고 적힌 파일
  assert.equal(parseGif(makeGif(2, 2, [{ px: [0, 1, 2, 3] }, { w: 65535, h: 65535, px: [0] }])), null)
  // 되돌리는 장면은 화면을 통째로 복사하므로 작은 장면이어도 화면 크기만큼 센다
  const dots = (dispose: number) => makeGif(4000, 4000, Array.from({ length: 70 }, () => ({ w: 1, h: 1, px: [1], dispose })))
  assert.equal(parseGif(dots(3)), null)
  assert.ok(parseGif(dots(1)))
})

test('장면 솎기: 묶음마다 오래 보이던 장면을 남기고 전체 시간은 그대로', () => {
  assert.deepEqual(thin([10, 20, 30, 40], 9), [{ at: 0, delay: 10 }, { at: 1, delay: 20 }, { at: 2, delay: 30 }, { at: 3, delay: 40 }])
  assert.deepEqual(thin([40, 5000, 40, 40], 2), [{ at: 1, delay: 5040 }, { at: 2, delay: 80 }])
  const many = thin(new Array(1000).fill(30), 120)
  assert.equal(many.length, 120)
  assert.equal(many.reduce((n, f) => n + f.delay, 0), 30_000)
})

test('줄이기: 안 들어가면 품질을 먼저 낮추고, 그래도 안 되면 장면을 솎는다 (시간은 유지)', async () => {
  const gif = parsed(makeGif(2, 2, moving(40)))
  const used: number[] = []
  const enc = (per: number): EncodeFrame<number> => (i, q) => { used.push(q); return fakeEncode(per)(i, q) }
  const low = readWebp((await movingWebp(gif, 128, () => 0, enc(1600), MAX_SAVE_CHARS)) as string)
  assert.equal(low.delays.length, 40)
  assert.deepEqual([...new Set(used)], [0.8, 0.6]) // 높은 품질부터, 들어가면 더 낮추지 않는다
  const url = (await movingWebp(gif, 128, () => 0, enc(12_000), MAX_SAVE_CHARS)) as string
  assert.ok(url.length <= MAX_SAVE_CHARS)
  const few = readWebp(url)
  assert.ok(few.delays.length >= 2 && few.delays.length < 40)
  assert.equal(few.delays.reduce((a, b) => a + b, 0), 4000)
})

test('줄이기: 움직이지 않는 GIF, WebP 를 못 만드는 환경, 끝내 안 들어가는 그림은 null', async () => {
  const two = parsed(makeGif(2, 2, moving(2)))
  assert.equal(await movingWebp(parsed(makeGif(2, 2, moving(1))), 128, () => 0, fakeEncode(100), MAX_IMAGE_CHARS), null)
  assert.equal(await movingWebp(two, 128, () => 0, () => null, MAX_IMAGE_CHARS), null)
  assert.equal(await movingWebp(two, 128, () => 0, fakeEncode(900_000), MAX_IMAGE_CHARS), null)
})

test('줄이기: 그만두라고 하면 남은 장면을 풀거나 만들지 않는다', async () => {
  const gif = parsed(makeGif(2, 2, moving(40)))
  let thumbs = 0
  assert.equal(await movingWebp(gif, 128, () => ++thumbs, fakeEncode(100), MAX_IMAGE_CHARS, () => thumbs >= 3), null)
  assert.equal(thumbs, 3)
  let made = 0
  assert.equal(await movingWebp(gif, 128, () => 0, (i, q) => { made++; return fakeEncode(100)(i, q) }, MAX_IMAGE_CHARS, () => made >= 2), null)
  assert.equal(made, 2)
})

test('WebP 한 장에서 그림 부분만 꺼낸다 (투명이 있으면 ALPH 도), WebP 가 아니면 null', () => {
  const plain = stillWebpChunks(riff(chunk('VP8 ', 5)))
  assert.deepEqual([plain?.data.length, plain?.alpha], [14, false]) // 홀수 길이는 한 바이트 채운다
  const clear = stillWebpChunks(riff(chunk('VP8X', 10), chunk('ALPH', 4), chunk('VP8 ', 6)))
  assert.deepEqual([clear?.data.length, clear?.alpha], [26, true])
  assert.equal(stillWebpChunks(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), null) // toDataURL 이 PNG 로 답한 경우
  assert.equal(stillWebpChunks(riff(chunk('VP8X', 10))), null)
})

test('파일 크기 글자: Windows 탐색기처럼 1024 단위로 올림', () => {
  assert.equal(fileSizeText(1), '1 KB')
  assert.equal(fileSizeText(150 * 1024), '150 KB')
  assert.equal(fileSizeText(150 * 1024 + 1), '151 KB')
  assert.equal(fileSizeText(1024 * 1024), '1 MB')
  assert.equal(fileSizeText(20 * 1024 * 1024 + 1), '20.1 MB')
})
