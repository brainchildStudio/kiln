// 검사는 무거워서(oxc 파서 wasm) 따로 돌린다. browser.ts 가 같은 oxc-parser 의 wasm 빌드를 host 에 꽂는다.
// wasm 은 최상위 await 로 불러와져서, 정적으로 import 하면 그 사이에 온 메시지를 잃는다. onmessage 를 먼저 달고 파서 준비를 기다린다.
import { analyze, autofix, type Analysis, type FixResult, type Lang } from './analyze'
import type { LintConfig } from './vendor/tools/ds-lint/types.ts'

export type Req = { id: number; op: 'analyze' | 'autofix'; lang: Lang; code: string; cfg?: LintConfig }
export type Res = { id: number; ok: true; analysis?: Analysis; fix?: FixResult } | { id: number; ok: false; error: string }

const parserReady = import('./vendor/tools/ds-lint/browser.ts')

self.onmessage = async (e: MessageEvent<Req>) => {
  const r = e.data
  try {
    await parserReady
    const res: Res = r.op === 'analyze' ? { id: r.id, ok: true, analysis: analyze(r.lang, r.code, r.cfg) } : { id: r.id, ok: true, fix: autofix(r.lang, r.code, r.cfg) }
    self.postMessage(res)
  } catch (err) {
    self.postMessage({ id: r.id, ok: false, error: String(err) } satisfies Res)
  }
}
