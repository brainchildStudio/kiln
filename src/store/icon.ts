// 아이콘 작업대의 작업과 문서(브랜드 킷 한 벌)를 만들고 읽는 규칙. 문서 본문은 스튜디오처럼 docs 칸(kind brand)에 둔다.
import { t } from '../i18n'
import { getDoc, getProject, listWorks, newId, putDoc, save, saveProject, type Work } from './db'
import { readIcon, startIcon, type IconBody } from '../icon/model'

export interface IconRec {
  body: IconBody
  firedSig: string | null
}

/** 작업 하나를 읽는다. 문서가 없거나 깨졌으면 null */
export async function loadIconDoc(workId: string): Promise<IconRec | null> {
  const r = await getDoc(workId)
  if (!r || r.kind !== 'brand') return null
  const body = readIcon(r.body)
  return body ? { body, firedSig: r.firedSig } : null
}

export async function saveIconDoc(workId: string, body: IconBody, firedSig: string | null): Promise<void> {
  await putDoc({ workId, kind: 'brand', body, firedSig, updatedAt: Date.now() })
}

/** 아이콘 작업 하나를 프로젝트 안에 만든다 */
export async function createWorkIcon(projectId: string, name = t('pj.newIcon')): Promise<Work> {
  const now = Date.now()
  const work: Work = { id: newId(), projectId, bench: 'icon', name, lang: 'html', currentId: '', example: false, createdAt: now, updatedAt: now }
  await save(work)
  await putDoc({ workId: work.id, kind: 'brand', body: startIcon(), firedSig: null, updatedAt: now })
  const p = await getProject(projectId)
  if (p) await saveProject({ ...p, updatedAt: now })
  return work
}

/** 복제: 문서를 그대로 옮기고 굽기 표시는 비운다 */
export async function duplicateWorkIcon(work: Work): Promise<void> {
  const rec = await getDoc(work.id)
  const id = newId()
  const now = Date.now()
  await save({ ...work, id, name: t('hm.copy', { name: work.name }), createdAt: now, updatedAt: now })
  if (rec) await putDoc({ ...rec, workId: id, firedSig: null, updatedAt: now })
}

/** 이 프로젝트의 아이콘 작업 목록(최근 순) */
export async function iconWorks(projectId: string): Promise<Work[]> {
  return (await listWorks()).filter((w) => w.projectId === projectId && w.bench === 'icon')
}
