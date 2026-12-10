// art/dam/{waiting,stopped,done,working,idle}.svg 를 읽어 src/characters.ts 를 만든다.
// 그림을 고친 뒤 `node tools/gen-characters.mjs` 를 실행한다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const STATES = ['waiting', 'stopped', 'done', 'working', 'idle']
const dir = join(root, 'art', 'dam')
const nameFile = join(dir, 'name.txt')
const name = existsSync(nameFile) ? readFileSync(nameFile, 'utf8').trim() : 'dam'

const out = ['// 만들어진 파일 — 고치지 말고 art/dam/ 을 고친 뒤 `node tools/gen-characters.mjs` 를 실행한다.', '']
out.push('export type Art = { name: string; waiting: string; stopped: string; done: string; working: string; idle: string }', '')
out.push('export const DAM: Art = {', `  name: ${JSON.stringify(name)},`)
for (const s of STATES) {
  const svg = readFileSync(join(dir, `${s}.svg`), 'utf8').replace(/\s*\n\s*/g, '').trim()
  if (!svg.startsWith('<svg')) throw new Error(`dam/${s}.svg 가 SVG 가 아니에요`)
  out.push(`  ${s}: ${JSON.stringify(svg)},`)
}
out.push('}', '')
writeFileSync(join(root, 'src', 'characters.ts'), out.join('\n'))
console.log('src/characters.ts: dam')
