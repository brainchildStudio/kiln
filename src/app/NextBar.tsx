import { t } from '../i18n'
import { Button, Dot } from './kit'
import { blockedWhy, type Next } from './nextAction'

interface NextBarProps {
  next: Next
  /** 안전한 자동 고침을 적용하는 중 */
  fixBusy: boolean
  onFix: () => void
  /** 남은 곳 중 첫 번째로 이동 */
  onRest: () => void
  onFire: () => void
  /** 구운 판의 zip 을 다시 내려받음 */
  onRedownload: () => void
  /** 일 맡기기의 확인 필요 작업이면 다시 요청 */
  onAsk?: () => void
}

/**
 * 오른쪽 패널 바닥의 「지금 할 일」 바. 주 행동은 단계마다 하나.
 * 굽기가 막힌 이유는 title 이 아니라 글자로 늘 보인다. 주황은 굽기 단계의 버튼에만 쓴다.
 */
export function NextBar({ next, fixBusy, onFix, onRest, onFire, onRedownload, onAsk }: NextBarProps) {
  const why = blockedWhy(next)
  const { kind } = next
  return (
    <div className="k-next" data-kind={kind} role="group" aria-label={t('nb.label')}>
      {why && (
        <p className="k-next-why">
          <Dot sev={kind === 'broken' ? 'err' : 'warn'} /> {why}
        </p>
      )}
      {kind === 'fire' && (
        <p className="k-next-why">
          <Dot sev="ok" /> {t('nb.zero')}
        </p>
      )}
      {kind === 'done' && (
        <p className="k-next-why">
          <Dot sev="ok" /> {t('nb.done')}
        </p>
      )}
      <div className="k-next-act">
        {onAsk && kind !== 'done' && <Button onClick={onAsk}>{t('tk.askAgain')}</Button>}
        {kind === 'fix' && (
          <Button variant="primary" block disabled={fixBusy} onClick={onFix}>
            {t('pn.autofix', { n: next.fixable })}
          </Button>
        )}
        {kind === 'rest' && (
          <Button variant="primary" block onClick={onRest}>
            {t('nb.rest', { n: next.open })}
          </Button>
        )}
        {kind === 'fire' && (
          <Button variant="fire" className="is-ready" block icon="flame" onClick={onFire}>
            {t('hm.step3')}
          </Button>
        )}
        {kind === 'done' && (
          <Button block icon="download" onClick={onRedownload}>
            {t('nb.redownload')}
          </Button>
        )}
      </div>
    </div>
  )
}

/** 점수 옆 예외 건수. 예외로 둔 것이 있을 때만 보인다(점수가 그만큼 후해졌다는 뜻) */
export function ScoreExNote({ n }: { n: number }) {
  return n > 0 ? <span className="k-exnote">{t('pn.scoreEx', { n })}</span> : null
}
