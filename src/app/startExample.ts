import { t } from '../i18n'
import { removeProject } from '../store/db'
import { createProject } from '../store/projects'
import { createExampleWork } from './example'

/**
 * 예시 프로젝트와 시안을 만들고 열 곳을 돌려준다.
 * 시안을 만들다 실패하면 방금 만든 프로젝트를 지우고(시안 없는 프로젝트를 남기지 않음) 오류를 그대로 던진다.
 */
export async function startExample(): Promise<string> {
  const p = await createProject(t('hm.exampleName'))
  try {
    return `/w/${(await createExampleWork(p.id)).id}`
  } catch (e) {
    await removeProject(p.id).catch(() => {})
    throw e
  }
}
