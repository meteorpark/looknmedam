// 저장소 칸에 들어가지 않는 큰 GIF 를 움직이는 채로 줄인다 (#11). 순수 함수, DOM 을 쓰지 않아 Node 테스트가 된다.
// canvas 는 GIF 의 첫 장면만 그리므로 장면을 여기서 직접 풀고, 작게 줄인 장면들을 움직이는 WebP 하나로 묶는다.
// 장면 하나를 WebP 로 만드는 일은 브라우저(canvas.toDataURL)가 하고, 여기서는 그 조각을 이어 붙이기만 한다.
// WebP 를 쓰는 이유: 같은 화질에서 GIF 보다 훨씬 작고, 저장 값 검사(isImageDataUrl)가 전부터 받아들이던 형식이다.

type GifFrame = {
  x: number
  y: number
  w: number
  h: number
  /** 보이는 시간(ms) */
  delay: number
  /** 다음 장면 전에 할 일. 2: 이 자리를 비운다, 3: 그리기 전으로 되돌린다, 그 밖: 그대로 둔다 */
  dispose: number
  /** 투명한 색 번호. 없으면 -1 */
  clear: number
  interlace: boolean
  /** RGB 가 이어진 색표 */
  palette: Uint8Array
  minCode: number
  data: Uint8Array
}
/** plays: 재생 횟수. 0 은 끝없이 */
export type Gif = { width: number; height: number; plays: number; frames: GifFrame[] }

/** 화면 한 장의 픽셀 수 한도 (그리는 동안 한 장에 4바이트씩 쓴다) */
const MAX_SCREEN = 16_000_000
/** 모든 장면을 합친 픽셀 수 한도. 넘으면 푸는 데 너무 오래 걸려 풀지 않는다 */
const MAX_WORK = 1_000_000_000
/** 줄인 그림에 남기는 장면 수 한도 */
const MAX_FRAMES = 120
const QUALITIES = [0.8, 0.6, 0.4] as const
/** 화면이 멈추지 않게 이만큼(ms) 일할 때마다 쉰다 */
const SLICE_MS = 30

/** 파일 내용이 GIF 인가. 파일 형식 글자(file.type)는 확장자로 정해져서 비어 있거나 틀릴 수 있다 */
export function isGif(b: Uint8Array): boolean {
  return b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61 // GIF87a, GIF89a
}

function dataUrl(type: string, b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return `data:${type};base64,${btoa(s)}`
}
export const gifDataUrl = (b: Uint8Array): string => dataUrl('image/gif', b)

/** GIF 의 구조만 읽는다 (픽셀은 gifFrames 가 푼다). 읽을 수 없거나 지나치게 크면 null, 중간에 잘렸으면 읽은 데까지 */
export function parseGif(b: Uint8Array): Gif | null {
  if (!isGif(b) || b.length < 13) return null
  const u16 = (at: number) => b[at] | (b[at + 1] << 8)
  let width = u16(6)
  let height = u16(8)
  let at = 13
  const table = (flags: number): Uint8Array | null => {
    if (!(flags & 0x80)) return null
    const size = 3 * (2 << (flags & 7))
    at += size
    return b.subarray(at - size, at)
  }
  const shared = table(b[10])
  /** 길이가 앞에 붙은 조각들을 0 이 나올 때까지 이어 붙인다 */
  const blocks = (): Uint8Array => {
    const parts: Uint8Array[] = []
    let total = 0
    while (at < b.length) {
      const n = b[at++]
      if (!n) break
      const part = b.subarray(at, at + n)
      parts.push(part)
      total += part.length
      at += n
    }
    const out = new Uint8Array(total)
    let to = 0
    for (const p of parts) {
      out.set(p, to)
      to += p.length
    }
    return out
  }
  const frames: GifFrame[] = []
  let plays = 1 // 반복 표시가 없으면 한 번만 재생한다
  let work = 0
  let control = { delay: 100, dispose: 0, clear: -1 }
  while (at < b.length) {
    const kind = b[at++]
    if (kind === 0x21) {
      const label = b[at++]
      const body = blocks()
      if (label === 0xf9 && body.length >= 4) {
        const ms = (body[1] | (body[2] << 8)) * 10
        // 브라우저처럼 10ms 이하는 100ms 로 본다
        control = { delay: ms <= 10 ? 100 : ms, dispose: (body[0] >> 2) & 7, clear: body[0] & 1 ? body[3] : -1 }
      } else if (label === 0xff && body.length >= 14 && body[11] === 1 && /^(NETSCAPE2\.0|ANIMEXTS1\.0)$/.test(String.fromCharCode(...body.subarray(0, 11)))) {
        const again = body[12] | (body[13] << 8) // 첫 재생 뒤에 더 도는 횟수
        plays = again ? Math.min(again + 1, 65535) : 0
      }
    } else if (kind === 0x2c) {
      if (at + 10 > b.length) break
      const x = u16(at), y = u16(at + 2), w = u16(at + 4), h = u16(at + 6), flags = b[at + 8]
      at += 9
      const palette = table(flags) ?? shared
      const minCode = b[at++]
      const data = blocks()
      if (!frames.length) {
        // 첫 장면이 화면보다 크면 브라우저처럼 화면을 넓힌다
        width = Math.max(width, x + w)
        height = Math.max(height, y + h)
        if (!width || !height || width * height > MAX_SCREEN) return null
      }
      if (palette && minCode >= 1 && minCode <= 8) {
        // 되돌리는 장면(3)은 화면 전체를 복사해 둔다
        work += w * h + (control.dispose === 3 ? width * height : 0)
        if (work > MAX_WORK) return null
        frames.push({ x, y, w, h, ...control, interlace: !!(flags & 0x40), palette, minCode, data })
      }
      control = { delay: 100, dispose: 0, clear: -1 }
    } else break // 0x3b(끝) 또는 깨진 자리
  }
  return frames.length ? { width, height, plays, frames } : null
}

/** LZW(Lempel–Ziv–Welch) 압축을 풀어 색 번호를 out 에 채운다. 채운 개수를 돌려준다 (깨진 데이터면 거기까지) */
function unpack(data: Uint8Array, minCode: number, out: Uint8Array, prefix: Uint16Array, suffix: Uint8Array, stack: Uint8Array): number {
  const reset = 1 << minCode
  const end = reset + 1
  for (let i = 0; i < reset; i++) suffix[i] = i
  let size = minCode + 1
  let next = end + 1
  let prev = -1
  let first = 0
  let acc = 0
  let bits = 0
  let n = 0
  for (let i = 0; i < data.length; i++) {
    acc |= data[i] << bits
    bits += 8
    while (bits >= size) {
      let code = acc & ((1 << size) - 1)
      acc >>>= size
      bits -= size
      if (code === reset) {
        size = minCode + 1
        next = end + 1
        prev = -1
        continue
      }
      if (code === end || code > next || (code === next && prev < 0)) return n
      const read = code
      let top = 0
      if (code === next) {
        // 아직 사전에 없는 바로 다음 코드: 앞 글자열 + 그 첫 글자
        stack[top++] = first
        code = prev
      }
      while (code > end) {
        stack[top++] = suffix[code]
        code = prefix[code]
      }
      first = suffix[code]
      stack[top++] = first
      while (top && n < out.length) out[n++] = stack[--top]
      if (n === out.length) return n
      if (prev >= 0 && next < 4096) {
        prefix[next] = prev
        suffix[next++] = first
        if (next === 1 << size && size < 12) size++
      }
      prev = read
    }
  }
  return n
}

/** 장면을 차례로 그려 화면 전체의 RGBA 를 준다. 같은 배열을 다시 쓰므로 다음 장면을 부르기 전에 읽어야 한다 */
export function* gifFrames(gif: Gif): Generator<Uint8ClampedArray> {
  const { width, height } = gif
  const screen = new Uint8ClampedArray(width * height * 4)
  const px = new Uint32Array(screen.buffer)
  const rgba = new Uint8Array(4)
  const one = new Uint32Array(rgba.buffer)
  const prefix = new Uint16Array(4096)
  const suffix = new Uint8Array(4096)
  const stack = new Uint8Array(4097)
  for (const f of gif.frames) {
    const wide = Math.max(0, Math.min(f.w, width - f.x))
    const eachRow = (fn: (from: number, row: number) => void) => {
      for (let row = 0; row < f.h && f.y + row < height; row++) fn((f.y + row) * width + f.x, row)
    }
    const before = f.dispose === 3 ? px.slice() : null
    const colors = new Uint32Array(256)
    for (let i = 0; i < 256; i++) {
      rgba.set([f.palette[i * 3] ?? 0, f.palette[i * 3 + 1] ?? 0, f.palette[i * 3 + 2] ?? 0, 255])
      colors[i] = one[0]
    }
    const index = new Uint8Array(f.w * f.h)
    const got = unpack(f.data, f.minCode, index, prefix, suffix, stack)
    /** 건너뛰어 저장한 장면은 화면의 줄이 저장된 몇 번째 줄인지 찾는다 */
    const rows = new Int32Array(f.h)
    let stored = 0
    for (const [start, step] of f.interlace ? [[0, 8], [4, 8], [2, 4], [1, 2]] : [[0, 1]]) for (let r = start; r < f.h; r += step) rows[r] = stored++
    eachRow((to, row) => {
      const from = rows[row] * f.w
      for (let i = 0; i < wide && from + i < got; i++) {
        const c = index[from + i]
        if (c !== f.clear) px[to + i] = colors[c]
      }
    })
    yield screen
    if (before) px.set(before)
    else if (f.dispose === 2) eachRow((from) => { if (wide) px.fill(0, from, from + wide) })
  }
}

/** 장면을 count 개로 솎는다. 이어진 장면끼리 묶어 가장 오래 보이던 장면을 남기고 시간을 합친다 (전체 시간은 그대로) */
export function thin(delays: readonly number[], count: number): { at: number; delay: number }[] {
  const groups = Math.min(count, delays.length)
  const out: { at: number; delay: number }[] = []
  let longest = 0
  delays.forEach((delay, at) => {
    const g = Math.floor((at * groups) / delays.length)
    if (g === out.length) {
      out.push({ at, delay })
      longest = delay
      return
    }
    if (delay > longest) {
      out[g].at = at
      longest = delay
    }
    out[g].delay += delay
  })
  return out
}

const tag = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4))
const u24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255]
const u32 = (n: number) => [...u24(n), n >>> 24]

/** WebP 한 장에서 그림 조각(투명도 ALPH, 그림 VP8·VP8L)만 꺼낸다. WebP 가 아니면 null */
export function stillWebpChunks(b: Uint8Array): { data: Uint8Array; alpha: boolean } | null {
  if (b.length < 20 || tag(b, 0) !== 'RIFF' || tag(b, 8) !== 'WEBP') return null
  const view = new DataView(b.buffer, b.byteOffset, b.length)
  const parts: Uint8Array[] = []
  let alpha = false
  let picture = false
  for (let at = 12; at + 8 <= b.length; ) {
    const id = tag(b, at)
    const size = view.getUint32(at + 4, true)
    const end = at + 8 + size + (size & 1)
    if (end > b.length) return null
    if (id === 'ALPH' || id === 'VP8 ' || id === 'VP8L') parts.push(b.subarray(at, end))
    if (id === 'ALPH' || id === 'VP8L') alpha = true
    if (id === 'VP8 ' || id === 'VP8L') picture = true
    at = end
  }
  return picture ? { data: join(parts), alpha } : null
}

function join(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

type WebpFrame = { data: Uint8Array; alpha: boolean; delay: number }
/** 정사각형(size px) 장면들을 움직이는 WebP 로 묶는다. 장면마다 화면 전체를 새로 그린다 */
function animatedWebp(frames: readonly WebpFrame[], size: number, plays: number): Uint8Array {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))
  const side = u24(size - 1)
  const parts: Uint8Array[] = [
    Uint8Array.from([...ascii('VP8X'), ...u32(10), 0x02 | (frames.some((f) => f.alpha) ? 0x10 : 0), 0, 0, 0, ...side, ...side]),
    Uint8Array.from([...ascii('ANIM'), ...u32(6), 0, 0, 0, 0, plays & 255, plays >> 8])
  ]
  for (const f of frames) {
    // 마지막 2: 앞 장면과 섞지 않고 덮어쓴다 (투명한 곳에 앞 장면이 비치지 않게)
    parts.push(Uint8Array.from([...ascii('ANMF'), ...u32(16 + f.data.length), ...u24(0), ...u24(0), ...side, ...side, ...u24(Math.min(f.delay, 0xffffff)), 2]), f.data)
  }
  const body = join(parts)
  return join([Uint8Array.from([...ascii('RIFF'), ...u32(4 + body.length), ...ascii('WEBP')]), body])
}

/** 작은 장면 하나를 WebP 로 만든다. 만들지 못하면 null */
export type EncodeFrame<T> = (thumb: T, quality: number) => Uint8Array | null

/** GIF 를 움직이는 WebP data URL 로 줄인다. 길이가 maxChars 안에 들 때까지 품질을 낮추고, 그래도 안 되면 장면을 솎는다.
 *  toThumb 는 화면 전체의 RGBA 를 size px 정사각형으로 줄인 것을 돌려준다.
 *  움직이지 않는 GIF 이거나 줄이지 못했으면, 또는 stopped 가 true 가 되면 null */
export async function movingWebp<T>(gif: Gif, size: number, toThumb: (screen: Uint8ClampedArray) => T, encode: EncodeFrame<T>, maxChars: number, stopped: () => boolean = () => false): Promise<string | null> {
  if (gif.frames.length < 2) return null
  let since = Date.now()
  const breathe = async () => {
    if (Date.now() - since < SLICE_MS) return
    await new Promise<void>((r) => setTimeout(r, 0))
    since = Date.now()
  }
  const kept = thin(gif.frames.map((f) => f.delay), MAX_FRAMES)
  const thumbs: T[] = []
  let at = 0
  for (const screen of gifFrames(gif)) {
    if (at++ === kept[thumbs.length]?.at) thumbs.push(toThumb(screen))
    await breathe()
    if (stopped()) return null
  }
  const made = new Map<string, { data: Uint8Array; alpha: boolean } | null>()
  const delays = kept.map((k) => k.delay)
  for (let count = kept.length; ; count = Math.max(2, Math.floor(count * 0.75))) {
    for (const quality of QUALITIES) {
      const frames: WebpFrame[] = []
      for (const { at: i, delay } of thin(delays, count)) {
        const key = `${i}:${quality}`
        if (!made.has(key)) {
          const webp = encode(thumbs[i], quality)
          made.set(key, webp && stillWebpChunks(webp))
          await breathe()
          if (stopped()) return null
        }
        const picture = made.get(key)
        if (!picture) return null
        frames.push({ ...picture, delay })
      }
      const url = dataUrl('image/webp', animatedWebp(frames, size, gif.plays))
      if (url.length <= maxChars) return url
    }
    if (count === 2) return null
  }
}

/** 안내에 쓰는 파일 크기. Windows 탐색기와 같은 1024 단위로, 한도를 넘은 파일이 한도와 같아 보이지 않게 올림한다 */
export function fileSizeText(bytes: number): string {
  const kb = Math.ceil(bytes / 1024)
  return kb < 1024 ? `${kb} KB` : `${Math.ceil((bytes / 1024 / 1024) * 10) / 10} MB`
}
