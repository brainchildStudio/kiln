// 3D 작업대의 작업, 장면, 3D 파일을 만들고 읽는 규칙
import { t } from '../i18n'
import { FIRST_SAMPLE_ID, resolveSampleId } from '../bench3d/devModels'
import { DEFAULT_SIZE, DEFAULT_STATE, readState, type ExportSize, type SceneState } from '../bench3d/scene'
import { createWorkStudio } from './studio'
import { createWorkIcon } from './icon'
import { getProject, getScene, listModels, listWorks, newId, putModel, putScene, removeModel, save, saveProject, type Bench, type ModelRec, type SceneRec, type Work } from './db'

export interface SceneDoc {
  state: SceneState
  size: ExportSize
  angles: string[]
  firedSig: string | null
}

const fromRec = (r: SceneRec | undefined): SceneDoc => {
  const state = readState(r?.state)
  return {
    state: { ...state, assetId: resolveSampleId(state.assetId) },
    size: ([512, 1024, 2048].includes(r?.size ?? 0) ? r!.size : DEFAULT_SIZE) as ExportSize,
    angles: r?.angles?.length ? r.angles : ['front'],
    firedSig: r?.firedSig ?? null,
  }
}

export async function loadSceneDoc(workId: string): Promise<SceneDoc> {
  return fromRec(await getScene(workId))
}

export async function saveSceneDoc(workId: string, doc: SceneDoc): Promise<void> {
  await putScene({ workId, state: doc.state, size: doc.size, angles: doc.angles, firedSig: doc.firedSig, updatedAt: Date.now() })
}

/** 3D 작업 하나를 프로젝트 안에 만든다. 첫 장면은 기본값 */
export async function createWork3d(projectId: string, name = t('pj.new3d'), state: SceneState = { ...DEFAULT_STATE, assetId: FIRST_SAMPLE_ID }): Promise<Work> {
  const now = Date.now()
  const work: Work = { id: newId(), projectId, bench: '3d', name, lang: 'html', currentId: '', example: false, createdAt: now, updatedAt: now }
  await save(work)
  await putScene({ workId: work.id, state, size: DEFAULT_SIZE, angles: ['front'], firedSig: null, updatedAt: now })
  const p = await getProject(projectId)
  if (p) await saveProject({ ...p, updatedAt: now })
  return work
}

/** 작업 이름이나 시각만 바꿀 때 */
export async function touchWork(work: Work, patch: Partial<Work> = {}): Promise<Work> {
  const next = { ...work, ...patch, updatedAt: Date.now() }
  await save(next)
  return next
}

/** 작업대 전환: 그 프로젝트에서 가장 최근에 손댄 작업의 주소. 3D 는 없으면 새로 만든다. 없고 만들 수도 없으면 null */
export async function benchTarget(projectId: string, bench: Bench): Promise<string | null> {
  const mine = (await listWorks()).filter((w) => w.projectId === projectId && w.bench === bench)
  if (mine[0]) return `/w/${mine[0].id}`
  if (bench === '3d') return `/w/${(await createWork3d(projectId)).id}`
  if (bench === 'studio') return `/w/${(await createWorkStudio(projectId, 'sns')).id}`
  if (bench === 'icon') return `/w/${(await createWorkIcon(projectId)).id}`
  return null
}

/** 3D 작업을 복제한다(장면만. 3D 파일은 프로젝트 공용이라 그대로 쓴다) */
export async function duplicateWork3d(work: Work): Promise<void> {
  const rec = await getScene(work.id)
  const id = newId()
  const now = Date.now()
  await save({ ...work, id, name: t('hm.copy', { name: work.name }), createdAt: now, updatedAt: now })
  if (rec) await putScene({ ...rec, workId: id, firedSig: null, updatedAt: now })
}

export interface ImportedModel {
  rec: ModelRec
}

/** .glb 파일을 프로젝트에 저장한다. 같은 이름이 있어도 따로 둔다 */
export async function importModel(projectId: string, file: File, kind: ModelRec['kind']): Promise<ModelRec> {
  const buf = await file.slice(0, 4).arrayBuffer()
  const magic = new TextDecoder().decode(buf)
  if (magic !== 'glTF') throw new Error(t('b3.notGlb'))
  const rec: ModelRec = { id: newId(), projectId, name: file.name.replace(/\.glb$/i, '') || t('b3.untitled'), kind, blob: file, createdAt: Date.now() }
  await putModel(rec)
  return rec
}

export const projectModels = listModels
export const saveModel = putModel
export const dropModel = removeModel
