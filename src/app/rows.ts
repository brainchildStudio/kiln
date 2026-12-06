import { t } from '../i18n'
import { listProjects, listVersions, listWorks, newId, save, type Project, type Version, type Work } from '../store/db'

export interface Row {
  project: Project
  works: Work[]
  vs: Map<string, Version[]>
  /** 프로젝트 안에서 마지막으로 손댄 때 */
  last: number
}
export const firedOf = (vs: Version[] | undefined) => (vs ?? []).filter((v) => v.source === 'fired')
export const curOf = (w: Work, vs: Map<string, Version[]>) => vs.get(w.id)?.find((v) => v.id === w.currentId)

/** 프로젝트 안에서 가장 최근에 구운 판 */
export function lastBaked(row: Row): { work: Work; version: Version } | null {
  let best: { work: Work; version: Version } | null = null
  for (const w of row.works) for (const v of firedOf(row.vs.get(w.id))) if (!best || v.createdAt > best.version.createdAt) best = { work: w, version: v }
  return best
}

/** 프로젝트 복제 없이, 작업 하나를 판 통째로 복제한다 */
export async function duplicateWork(work: Work) {
  const vs = await listVersions(work.id)
  const id = newId()
  const map = new Map(vs.map((v) => [v.id, newId()]))
  const copies = vs.map((v) => ({ ...v, id: map.get(v.id)!, workId: id, parentId: v.parentId ? map.get(v.parentId)! : null }))
  const now = Date.now()
  await save({ ...work, id, name: t('hm.copy', { name: work.name }), currentId: map.get(work.currentId)!, createdAt: now, updatedAt: now }, copies)
}

export async function loadRows(): Promise<Row[]> {
  const [projects, works] = await Promise.all([listProjects(), listWorks()])
  const all = await Promise.all(works.map((w) => listVersions(w.id)))
  const vs = new Map(works.map((w, i) => [w.id, all[i]]))
  return projects
    .map((project) => {
      // 뺀 작업대(스튜디오, 3D, 아이콘)의 옛 작업은 목록에서 조용히 뺀다(저장소와 백업에는 그대로 남는다)
      const mine = works.filter((w) => w.projectId === project.id && w.bench === 'screen')
      return { project, works: mine, vs, last: Math.max(project.updatedAt, ...mine.map((w) => w.updatedAt)) }
    })
    .sort((a, b) => b.last - a.last)
}
