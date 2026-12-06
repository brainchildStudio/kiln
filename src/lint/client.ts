import { t } from '../i18n'
import type { Analysis, FixResult, Lang } from './analyze'
import type { LintConfig } from './vendor/tools/ds-lint/types.ts'
import type { Req, Res } from './lint.worker'

let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (r: Res) => void>()

function get(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./lint.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = (e) => {
      const err: Res = { id: 0, ok: false, error: e.message || t('lint.loadFail') }
      for (const [id, done] of waiting) done({ ...err, id })
      waiting.clear()
      worker = null
    }
    worker.onmessage = (e: MessageEvent<Res>) => {
      waiting.get(e.data.id)?.(e.data)
      waiting.delete(e.data.id)
    }
  }
  return worker
}

function call(req: Omit<Req, 'id'>): Promise<Res & { ok: true }> {
  return new Promise((resolve, reject) => {
    const id = ++seq
    waiting.set(id, (r) => (r.ok ? resolve(r) : reject(new Error(r.error))))
    get().postMessage({ ...req, id })
  })
}

// cfg: 스타일 기준에서 만든 검사 설정(styleOf(project).lintConfig). 없으면 기본 검사
export const analyzeCode = async (lang: Lang, code: string, cfg?: LintConfig): Promise<Analysis> => (await call({ op: 'analyze', lang, code, cfg })).analysis!
export const autofixCode = async (lang: Lang, code: string, cfg?: LintConfig): Promise<FixResult> => (await call({ op: 'autofix', lang, code, cfg })).fix!
