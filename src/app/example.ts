import { t } from '../i18n'
import { analyzeCode } from '../lint/client'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'
import { getProject, saveProject, type Work } from '../store/db'
import { createWork } from '../store/works'

export { example as EXAMPLE_CODE }
export const EXAMPLE_NAME = '송금 확인 화면'

/** 규칙을 일부러 어긴 예시 시안을 프로젝트 안에 하나 만든다 */
export async function createExampleWork(projectId: string): Promise<Work> {
  const analysis = await analyzeCode('react', example)
  const { work } = await createWork({ projectId, name: t('ex.copy', { name: EXAMPLE_NAME }), lang: 'react', code: example, analysis, example: true })
  return work
}

/** 붙여 넣은 코드를 프로젝트 안의 작업 하나로 만든다. 프로젝트도 방금 손댄 것으로 친다 */
export async function importInto(projectId: string, i: { name: string; lang: 'react' | 'html'; code: string }): Promise<Work> {
  const analysis = await analyzeCode(i.lang, i.code)
  const { work } = await createWork({ projectId, ...i, analysis })
  const p = await getProject(projectId)
  if (p) await saveProject({ ...p, updatedAt: Date.now() })
  return work
}
