import { t, type Key } from '../i18n'
import { READ_KEYS, type ReadKey, type StyleRead } from '../profile/read'
import { Button } from './kit'

const LABEL: Record<ReadKey, Key> = { hue: 'sy.hue', radius: 'sy.radius', scale: 'sy.scale', unit: 'sy.unit' }
const UNIT: Record<ReadKey, string> = { hue: '°', radius: 'px', scale: '%', unit: 'px' }

/** 가져온 시안에서 읽은 스타일. 값마다 근거 한 줄을 보이고, 한 번에 스타일 기준으로 적용한다 */
export function StyleReadCard({ read, source, busy, onApply, onDismiss }: { read: StyleRead; source: 'code' | 'image'; busy: boolean; onApply: () => void; onDismiss: () => void }) {
  const any = Object.keys(read.overrides).length > 0
  return (
    <section className="k-sread" aria-label={t('sr.title')}>
      <div className="k-sr-head">
        <b>{t('sr.title')}</b>
        <small>{source === 'image' ? t('sr.subImage') : t('sr.subCode')}</small>
      </div>
      <ul className="k-sr-list">
        {READ_KEYS.map((k) => {
          const v = read.overrides[k]
          const skip = source === 'image' && k !== 'hue'
          const ev = read.evidence[k]
          const conf = read.confidence[k]
          return (
            <li key={k} className={v === undefined ? 'is-off' : ''}>
              <span className="k-sr-k">{t(LABEL[k])}</span>
              <span className="k-sr-v k-m">{v === undefined ? t('sr.skipped') : `${v}${UNIT[k]}`}</span>
              <span className="k-sr-why">{skip ? t('sr.notRead') : ev ? t(`sr.ev.${ev.code}` as Key, ev.vars) : ''}</span>
              {v !== undefined && conf && <span className="k-chip">{t(`sr.conf.${conf}` as Key)}</span>}
            </li>
          )
        })}
      </ul>
      {source === 'image' && <p className="k-hm-zip">{t('sr.imageNote')}</p>}
      {!any && <p className="k-hm-zip">{t('sr.empty')}</p>}
      <div className="k-sr-actions">
        <Button small onClick={onDismiss}>
          {t('sr.dismiss')}
        </Button>
        <Button small variant="primary" disabled={!any || busy} onClick={onApply}>
          {busy ? t('sr.applying') : t('sr.apply')}
        </Button>
      </div>
    </section>
  )
}
