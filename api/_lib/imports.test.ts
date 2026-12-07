// Vercel 함수(Node ESM)는 상대 경로 import 에 확장자(.js)가 없으면 운영에서만 죽는다(개발 서버·시험은 통과). 그 실수를 시험에서 막는다
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? [join(dir, e.name)] : []))

test('api 의 상대 경로 import 는 모두 .js 로 끝난다', () => {
  const bad: string[] = []
  for (const f of files('api')) {
    for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(?:import|export)[^'"]*from\s+['"](\.{1,2}\/[^'"]+)['"]/gm)) if (!m[1].endsWith('.js')) bad.push(`${f}: ${m[1]}`)
  }
  expect(bad).toEqual([])
})
