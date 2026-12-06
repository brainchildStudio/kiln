// 스타일 다이얼을 돌릴 때 지금 판을 새 기준으로 다시 점검한다. 디바운스로 부드럽게, 새 값이 올 때까지는 앞의 값을 들고 있는다.
import { useEffect, useState } from 'react'
import type { Analysis, Lang } from '../lint/analyze'
import { analyzeCode } from '../lint/client'
import type { LintConfig } from '../lint/vendor/tools/ds-lint/types.ts'

export function useAnalysis(v: { id: string; lang: Lang; code: string } | undefined, cfg: LintConfig | undefined, key: string, on: boolean, delay = 120): Analysis | null {
  const [r, setR] = useState<{ id: string; a: Analysis } | null>(null)
  useEffect(() => {
    if (!on || !v) return
    let dead = false
    const h = window.setTimeout(() => {
      analyzeCode(v.lang, v.code, cfg)
        .then((a) => !dead && setR({ id: v.id, a }))
        .catch(() => {})
    }, delay)
    return () => {
      dead = true
      window.clearTimeout(h)
    }
  }, [v?.id, v?.code, key, on])
  return on && v && r?.id === v.id ? r.a : null
}
