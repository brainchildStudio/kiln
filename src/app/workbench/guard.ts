// 화면 동작은 실패해도 멈추지 않고 한 줄로 알린다
import { t } from '../../i18n'

export function makeGuard(setFailMsg: (m: string | null) => void) {
  return <A extends unknown[]>(f: (...a: A) => Promise<void>) =>
    async (...a: A) => {
      setFailMsg(null)
      try {
        await f(...a)
      } catch (e) {
        setFailMsg(e instanceof Error && e.message ? e.message : t('wk.actionFail'))
      }
    }
}

export type Guard = ReturnType<typeof makeGuard>
