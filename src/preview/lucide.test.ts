import { describe, expect, test } from 'vitest'
import { lucideScript, resolveLucide, usedLucideNames, type LucideData } from './lucide'

const built = Object.values(import.meta.glob<string>('../../public/preview/lucide.json', { query: '?raw', import: 'default', eager: true }))[0]

describe('쓰인 lucide 이름 추출', () => {
  test('이름 import 는 별칭 앞 이름, type 은 뺀다', () => {
    expect(usedLucideNames(`import { A, B as C, type D } from "lucide-react"\nimport type { E } from 'lucide-react'\nimport { F } from 'other'`).sort()).toEqual(['A', 'B'])
  })
  test('여러 줄 import 와 네임스페이스 접근', () => {
    expect(usedLucideNames(`import {\n  Heart,\n  Star,\n} from 'lucide-react'`).sort()).toEqual(['Heart', 'Star'])
    expect(usedLucideNames(`import * as L from 'lucide-react'\nconst a = <L.Search /><L.Menu />; foo.L.Nope`).sort()).toEqual(['Menu', 'Search'])
  })
  test('lucide 를 안 쓰면 빈 목록', () => {
    expect(usedLucideNames(`import { A } from 'react'`)).toEqual([])
  })
})

describe('이름 해석', () => {
  const data: LucideData = { i: { 'chevron-right': 'CR', house: 'H', 'grid-2x2': 'G', 'a-arrow-down': 'A' }, n: { Home: 'house' } }
  test('접미 Icon, 접두 Lucide, 별칭, 숫자 이름을 푼다', () => {
    const r = resolveLucide(data, ['ChevronRight', 'ArrowRightIcon', 'LucideChevronRight', 'ChevronRightIcon', 'Home', 'HomeIcon', 'LucideHome', 'Grid2x2', 'AArrowDown', 'Nope'])
    expect(r).toEqual({ ChevronRight: 'CR', LucideChevronRight: 'CR', ChevronRightIcon: 'CR', Home: 'H', HomeIcon: 'H', LucideHome: 'H', Grid2x2: 'G', AArrowDown: 'A' })
  })
  // public/preview/lucide.json 은 pnpm dev/build 전에 scripts/build-preview.mjs 가 만든다. 없으면 이 한 건만 건너뛴다
  test.skipIf(!built)('생성한 데이터로 실제 이름이 풀린다', () => {
    const real = JSON.parse(built) as LucideData
    const r = resolveLucide(real, ['ChevronRight', 'Search', 'Heart', 'Settings', 'ArrowRightIcon', 'LucideHome', 'Home', 'Edit', 'Grid2x2', 'NoSuchIconXyz'])
    expect(Object.keys(r)).toEqual(['ChevronRight', 'Search', 'Heart', 'Settings', 'ArrowRightIcon', 'LucideHome', 'Home', 'Edit', 'Grid2x2'])
    expect(r.Search).toContain('<circle')
  })
  test('script 는 < 를 이스케이프한다', async () => {
    const s = await lucideScript(`import { X } from 'lucide-react'`, 'http://x', async () => ({ i: { x: '</script><path/>' }, n: {} }))
    expect(s).not.toContain('</script><path')
    expect(s.endsWith('</script>')).toBe(true)
  })
})
