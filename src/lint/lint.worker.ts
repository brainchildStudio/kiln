// 검사는 무거워서(oxc 파서 wasm) 따로 돌린다. browser.ts 가 같은 oxc-parser 의 wasm 빌드를 host 에 꽂는다.
import './vendor/tools/ds-lint/browser.ts'
import { analyze, autofix, type Analysis, type FixResult, type Lang } from './analyze'

export type Req = { id: number; op: 'analyze'; lang: Lang; code: string } | { id: number; op: 'autofix'; lang: Lang; code: string }
export type Res = { id: number; ok: true; analysis?: Analysis; fix?: FixResult } | { id: number; ok: false; error: string }

self.onmessage = (e: MessageEvent<Req>) => {
  const r = e.data
  try {
    const res: Res = r.op === 'analyze' ? { id: r.id, ok: true, analysis: analyze(r.lang, r.code) } : { id: r.id, ok: true, fix: autofix(r.lang, r.code) }
    self.postMessage(res)
  } catch (err) {
    self.postMessage({ id: r.id, ok: false, error: String(err) } satisfies Res)
  }
}
