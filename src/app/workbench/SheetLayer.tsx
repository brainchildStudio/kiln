// 작업대 시트를 그린다. 여닫는 상태는 useSheets
import type { StyleOverrides } from '../../profile/style'
import type { Provider } from '../../agent'
import type { Version } from '../../store/db'
import { openByRule, openFindings, recentReasons } from '../../store/exceptions'
import { ImportSheet, type ImageInput, type ImportInput } from '../ImportSheet'
import { DeleteVersionSheet, ExceptionSheet, FireSheet, type Parts } from '../Sheets'
import type { SheetState } from './useSheets'

interface Props {
  sheets: SheetState
  cur: Version
  workName: string
  has: Record<Provider, boolean>
  /** 판을 저장하거나 굽는 중 */
  saving: boolean
  on: {
    applyStyle: (o: StyleOverrides) => Promise<void>
    import: (i: ImportInput) => void
    image: (i: ImageInput) => void
    except: (reason: string, whole: boolean, all: boolean) => void
    fire: (parts: Parts) => void
    remove: () => void
  }
}

export function SheetLayer({ sheets: s, cur, workName, has, saving, on }: Props) {
  return (
    <>
      {s.importOpen && <ImportSheet initial={s.importSrc} prefill={s.prefill} has={has} onApplyStyle={on.applyStyle} busy={s.importing} onClose={s.closeImport} onImport={on.import} onImage={on.image} />}
      {s.exTarget && <ExceptionSheet target={s.exTarget} sameRule={openFindings(cur).filter((f) => f.ruleId === s.exTarget!.ruleId).length} others={openByRule(cur, s.exTarget.ruleId)} recent={recentReasons(cur)} onClose={() => s.setExTarget(null)} onSubmit={on.except} />}
      {s.fireOpen && <FireSheet workName={workName} cur={cur} busy={saving} onClose={() => s.setFireOpen(false)} onFire={on.fire} />}
      {s.delTarget && <DeleteVersionSheet version={s.delTarget} onClose={() => s.setDelTarget(null)} onDelete={on.remove} />}
    </>
  )
}
