// 스튜디오 작업대의 작업과 문서(SNS 카드 묶음, 인쇄물 한 건)를 만들고 읽는 규칙
import { t } from '../i18n'
import { getDoc, getProject, getWork, listWorks, newId, putDoc, save, saveProject, type Work } from './db'
import { readDoc, startDoc, STUDIO_NAME, docKindOf, type StudioDoc, type StudioKind } from '../studio/model'
import { accentOf, startCards, snsSourceOf } from '../studio/apply'
import { profileOf } from '../profile/model'

export interface StudioRec {
  doc: StudioDoc
  firedSig: string | null
}

/** 작업 하나를 읽는다. 문서가 없거나 깨졌으면 null */
export async function loadStudioDoc(workId: string): Promise<StudioRec | null> {
  const r = await getDoc(workId)
  if (!r || r.kind === 'brand') return null
  const doc = readDoc(r.kind, r.body)
  return doc ? { doc, firedSig: r.firedSig } : null
}

export async function saveStudioDoc(workId: string, doc: StudioDoc, firedSig: string | null): Promise<void> {
  await putDoc({ workId, kind: doc.kind, body: doc.body, firedSig, updatedAt: Date.now() })
}

/** 스튜디오 작업 하나를 프로젝트 안에 만든다. SNS 카드는 지금 프로필 글로 채워 시작한다 */
export async function createWorkStudio(projectId: string, kind: StudioKind, name?: string): Promise<Work> {
  const now = Date.now()
  const work: Work = { id: newId(), projectId, bench: 'studio', name: name ?? STUDIO_NAME[kind], lang: 'html', currentId: '', example: false, createdAt: now, updatedAt: now }
  const p = await getProject(projectId)
  let doc = startDoc(kind)
  if (doc.kind === 'sns' && p) {
    const prof = profileOf(p)
    doc = { kind: 'sns', body: { ...doc.body, cards: startCards(snsSourceOf(prof, accentOf(prof))) } }
  }
  await save(work)
  await putDoc({ workId: work.id, kind: doc.kind, body: doc.body, firedSig: null, updatedAt: now })
  if (p) await saveProject({ ...p, updatedAt: now })
  return work
}

/** 복제: 문서를 그대로 옮기고 굽기 표시는 비운다 */
export async function duplicateWorkStudio(work: Work): Promise<void> {
  const rec = await getDoc(work.id)
  const id = newId()
  const now = Date.now()
  await save({ ...work, id, name: t('hm.copy', { name: work.name }), createdAt: now, updatedAt: now })
  if (rec) await putDoc({ ...rec, workId: id, firedSig: null, updatedAt: now })
}

/** 이 프로젝트의 스튜디오 작업 목록(최근 순) */
export async function studioWorks(projectId: string): Promise<Work[]> {
  return (await listWorks()).filter((w) => w.projectId === projectId && w.bench === 'studio')
}

/** 작업의 종류(목록 표시용). 문서가 없으면 null */
export async function studioKindOf(workId: string) {
  const r = await loadStudioDoc(workId)
  return r ? docKindOf(r.doc) : null
}

export { getWork }
