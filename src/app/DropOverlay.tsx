import { t } from '../i18n'

/** 파일을 끌고 창 위에 있는 동안 덮는 안내. 포인터는 통과시켜 놓기를 방해하지 않는다 */
export function DropOverlay() {
  return (
    <div className="k-dropov" aria-hidden="true">
      <div>
        <b>{t('dnd.drop')}</b>
        <small>{t('dnd.dropSub')}</small>
      </div>
    </div>
  )
}
