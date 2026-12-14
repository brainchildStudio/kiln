import { t } from '../i18n'
import { Button } from './kit'

/** 주소줄(?url=)로 들어온 주소는 바로 받지 않고 이 확인을 한 번 거친다. 링크를 누른 것만으로 서버가 남의 주소를 받아 오지 않게 한다 */
export function DeepLinkConfirm({ url, onConfirm, onCancel }: { url: string; onConfirm: () => void; onCancel: () => void }) {
  let host = ''
  try {
    host = new URL(url).hostname
  } catch {
    /* normalizeUrl 을 거친 주소라 여기 오지 않음 */
  }
  return (
    <div className="kiln-app k-dl" role="dialog" aria-labelledby="k-dl-title">
      <div className="k-dl-card">
        <h1 id="k-dl-title">{t('dl.url.title')}</h1>
        <p>{t('dl.url.lead')}</p>
        <div className="k-dl-url">
          <small>{t('dl.url.label')}</small>
          {host && <b>{host}</b>}
          <code>{url}</code>
        </div>
        <p className="k-dl-note">{t('dl.url.note')}</p>
        <div className="k-dl-act">
          <Button onClick={onCancel}>{t('c.cancel')}</Button>
          <Button variant="primary" autoFocus onClick={onConfirm}>
            {t('im.urlGo')}
          </Button>
        </div>
      </div>
    </div>
  )
}
