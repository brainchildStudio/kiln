import { t, type Key } from '../i18n'
import { READ_KEYS, type ReadKey, type StyleRead } from '../profile/read'
import { Button } from './kit'

const LABEL: Record<ReadKey, Key> = { hue: 'sy.hue', radius: 'sy.radius', scale: 'sy.scale', unit: 'sy.unit' }
const UNIT: Record<ReadKey, string> = { hue: '°', radius: 'px', scale: '%', unit: 'px' }

/** 가져온 시안에서 읽은 스타일. 값마다 근거 한 줄을 보이고, 한 번에 스타일 기준으로 적용한다 */
export function StyleReadCard({ read, swatches, source, busy, onApply, onDismiss, ai }: { read: StyleRead; /** 그림에서 읽은 대표 색. 캡처일 때만 */ swatches?: string[]; source: 'code' | 'image' | 'design' | 'design-prose'; busy: boolean; onApply: () => void; onDismiss: () => void; /** 키가 있을 때만 준다. 누르면 AI 에 그림을 보내 나머지를 읽음 */ ai?: { onRead: () => void; busy: boolean; error: string; done: boolean } }) {
  const any = Object.keys(read.overrides).length > 0
  return (
    <section className="k-sread" aria-label={t('sr.title')}>
      <div className="k-sr-head">
        <b>{t('sr.title')}</b>
        <small>{source === 'image' ? t('sr.subImage') : source === 'design' ? t('sr.subDesign') : source === 'design-prose' ? t('sr.subDesignProse') : t('sr.subCode')}</small>
      </div>
      {source === 'image' && swatches && swatches.length > 0 && (
        <div className="k-sr-sw" aria-label={t('sr.swatches')}>
          {swatches.map((c) => (
            <i key={c} style={{ background: c }} title={c} />
          ))}
        </div>
      )}
      <ul className="k-sr-list">
        {READ_KEYS.filter((k) => source !== 'image' || k === 'hue' || ai?.done).map((k) => {
          const v = read.overrides[k]
          const ev = read.evidence[k]
          const skip = source === 'image' && k !== 'hue' && !(ev && ev.code.endsWith('.ai'))
          const conf = read.confidence[k]
          return (
            <li key={k} className={v === undefined ? 'is-off' : ''}>
              <span className="k-sr-k">{t(LABEL[k])}</span>
              <span className="k-sr-v k-m">{v === undefined ? t('sr.skipped') : `${v}${UNIT[k]}`}</span>
              <span className="k-sr-why">{skip ? t('sr.notRead') : ev ? t(`sr.ev.${ev.code}` as Key, ev.vars) + (ev.note ? ` (${ev.note})` : '') : ''}</span>
              {v !== undefined && conf && <span className="k-chip">{t(`sr.conf.${conf}` as Key)}</span>}
            </li>
          )
        })}
      </ul>
      {source === 'image' && !ai?.done && <p className="k-hm-zip">{t('sr.imageNote')}</p>}
      {source === 'image' && ai?.done && <p className="k-hm-zip">{t('sr.aiNote')}</p>}
      {ai && !ai.done && (
        <div className="k-sr-ai">
          <Button small disabled={ai.busy} onClick={ai.onRead}>
            {ai.busy ? t('sr.aiBusy') : t('sr.aiRead')}
          </Button>
          <small>{t('sr.aiSend')}</small>
        </div>
      )}
      {ai?.error && (
        <p className="k-hm-zip is-err" role="alert">
          {ai.error}
        </p>
      )}
      {!any && <p className="k-hm-zip">{t('sr.empty')}</p>}
      <div className="k-sr-actions">
        <Button small onClick={onDismiss}>
          {t('sr.dismiss')}
        </Button>
        <Button small variant="primary" disabled={!any || busy} onClick={onApply}>
          {busy ? t('sr.applying') : source === 'image' ? t('sr.applyColor') : t('sr.apply')}
        </Button>
      </div>
    </section>
  )
}
