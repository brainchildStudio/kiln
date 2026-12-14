import { t } from '../i18n'
import { Link } from '../router'
import { BrandLogo } from './BrandLogo'

/** 저장돼 있지 않거나 지워진 작업 주소. 돌아갈 길을 단추로 둔다 */
export function MissingWork() {
  return (
    <div className="kiln-app k-wk">
      <header className="k-top">
        <Link to="/" className="k-brand">
          <BrandLogo />
          <span className="k-sr"> {t('wk.home')}</span>
        </Link>
      </header>
      <div className="k-missing">
        <b>{t('wk.missing')}</b>
        <p className="k-note">{t('wk.missingBody')}</p>
        <Link to="/projects" className="k-btn is-primary k-missing-back">
          {t('nb.back')}
        </Link>
      </div>
    </div>
  )
}
