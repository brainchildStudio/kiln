// 작업대 둘레: 바닥 상태 줄, 좁은 화면의 패널 닫기와 아래 도크
import type { ComponentProps } from 'react'
import { t } from '../../i18n'
import { Icon } from '../icons'
import { Dot, StatusBar, StatusItem, StatusSep } from '../kit'
import type { useLanes } from '../useLanes'

type Lanes = ReturnType<typeof useLanes>

interface StatusProps {
  lanes: Pick<Lanes, 'keys' | 'loaded'>
  styleName: string
  saving: boolean
  checkSev: ComponentProps<typeof Dot>['sev']
  checkText: string
  previewWidth: number
}

export function WkStatus({ lanes, styleName, saving, checkSev, checkText, previewWidth }: StatusProps) {
  const keyText = (p: 'anthropic' | 'openai') => (!lanes.loaded ? t('wk.keyChecking') : lanes.keys[p] ? t('hm.keyYes') : t('hm.keyNo'))
  return (
    <StatusBar
      right={
        <>
          <StatusItem dot={lanes.keys.anthropic ? 'ok' : undefined}>Claude {keyText('anthropic')}</StatusItem>
          <StatusItem dot={lanes.keys.openai ? 'ok' : undefined}>GPT {keyText('openai')}</StatusItem>
          <StatusSep />
          <StatusItem icon="sliders">{styleName}</StatusItem>
        </>
      }
    >
      <StatusItem icon={saving ? undefined : 'check'}>{saving ? t('sb.saving') : t('hm.saved')}</StatusItem>
      <StatusSep />
      <StatusItem dot={checkSev}>{checkText}</StatusItem>
      <StatusSep />
      <StatusItem icon="monitor">
        {t('sb.preview')} <span className="k-m">{previewWidth}</span>
      </StatusItem>
    </StatusBar>
  )
}

/** 좁은 화면에서 왼쪽, 오른쪽 패널이 열려 있을 때 덮개와 닫기 단추 */
export function MobileClose({ onClose }: { onClose: () => void }) {
  return (
    <>
      <button type="button" className="k-mscrim" aria-label={t('wk.mClose')} onClick={onClose} />
      <button type="button" className="k-mclose" onClick={onClose}>
        <Icon name="close" />
        {t('wk.mClose')}
      </button>
    </>
  )
}

/** 좁은 화면 아래 도크: 점검 패널 열기 */
export function MobileDock({ open, count, onOpen }: { open: boolean; count: number; onOpen: () => void }) {
  return (
    <div className="k-mdock">
      <button type="button" className="k-mdock-b" aria-expanded={open} onClick={onOpen}>
        <Icon name="checks" />
        {t('wk.mPanel')} <span className="k-m">{count}</span>
      </button>
    </div>
  )
}
