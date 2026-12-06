import { getLang, t } from '../i18n'
import { analyzeCode } from '../lint/client'
import exampleEn from './examples/run-summary.en.tsx?raw'
import exampleKo from './examples/run-summary.ko.tsx?raw'
import { getProject, saveProject, type Work } from '../store/db'
import { styleOf } from '../store/projects'
import { createWork } from '../store/works'

/** 프로젝트에 저장된 스타일 기준의 검사 설정(기본 스타일이면 없음) */
const cfgOf = async (projectId: string) => styleOf(await getProject(projectId)).lintConfig

/** 현재 언어 판 예시 코드 */
export const exampleCode = () => (getLang() === 'ko' ? exampleKo : exampleEn)

/** 규칙을 일부러 어긴 예시 시안을 프로젝트 안에 하나 만든다 */
export async function createExampleWork(projectId: string): Promise<Work> {
  const code = exampleCode()
  const analysis = await analyzeCode('react', code, await cfgOf(projectId))
  const { work } = await createWork({ projectId, name: t('ex.copy', { name: t('ex.name') }), lang: 'react', code, analysis, example: true })
  return work
}

/** 붙여 넣은 코드를 프로젝트 안의 작업 하나로 만든다. 프로젝트도 방금 손댄 것으로 친다 */
export async function importInto(projectId: string, i: { name: string; lang: 'react' | 'html'; code: string }): Promise<Work> {
  const analysis = await analyzeCode(i.lang, i.code, await cfgOf(projectId))
  const { work } = await createWork({ projectId, ...i, analysis })
  const p = await getProject(projectId)
  if (p) await saveProject({ ...p, updatedAt: Date.now() })
  return work
}
