// art/<캐릭터>/{waiting,done,working,idle}.svg 를 읽어 src/characters.ts 를 만든다.
// 새 캐릭터: art/<id>/ 에 SVG 네 장 + art/<id>/name.txt(표시 이름) 를 넣고
//   node tools/gen-characters.mjs
// 를 실행한 뒤, orca-plugin.json 의 character 설정 enum 에 <id> 를 더한다.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const STATES = ['waiting', 'done', 'working', 'idle']
/** 기본 캐릭터 (orca-plugin.json 의 character 설정 default 와 같게) */
const DEFAULT = 'dam'
const ids = readdirSync(join(root, 'art'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort((a, b) => (a === DEFAULT ? -1 : b === DEFAULT ? 1 : a.localeCompare(b)))

const out = ['// 만들어진 파일 — 고치지 말고 art/ 를 고친 뒤 `node tools/gen-characters.mjs` 를 실행한다.', '']
out.push('export type Art = { name: string; waiting: string; done: string; working: string; idle: string }', '')
out.push('export const CHARACTERS: Record<string, Art> = {')
for (const id of ids) {
  const dir = join(root, 'art', id)
  const nameFile = join(dir, 'name.txt')
  const name = existsSync(nameFile) ? readFileSync(nameFile, 'utf8').trim() : id
  out.push(`  ${JSON.stringify(id)}: {`, `    name: ${JSON.stringify(name)},`)
  for (const s of STATES) {
    const svg = readFileSync(join(dir, `${s}.svg`), 'utf8').replace(/\s*\n\s*/g, '').trim()
    if (!svg.startsWith('<svg')) throw new Error(`${id}/${s}.svg 가 SVG 가 아니에요`)
    out.push(`    ${s}: ${JSON.stringify(svg)},`)
  }
  out.push('  },')
}
out.push('}', '', `export const DEFAULT_CHARACTER = ${JSON.stringify(ids[0])}`, '')
writeFileSync(join(root, 'src', 'characters.ts'), out.join('\n'))
console.log(`src/characters.ts: ${ids.join(', ')}`)
