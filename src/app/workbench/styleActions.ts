// 스타일 기준 바꾸기: 대비 단계, 읽은 스타일 적용(카드, 그림 시트, 비교 탭 공용). 다이얼 편집은 스타일 화면 하나에서만 한다
import { navigate } from '../../router'
import type { StyleDials, StyleOverrides } from '../../profile/style'
import type { ContrastLevel } from '../../preview/measure'
import { listVersions, type Project, type Version } from '../../store/db'
import { saveContrast, saveDials } from '../../store/projects'
import { restyleProject } from '../restyle'
import { clearStyleStart } from '../styleStart'
import type { Guard } from './guard'
import type { Set } from './base'

interface Opts {
  id: string
  project: Project | null
  setProject: Set<Project | null>
  setVersions: Set<Version[]>
  /** 저장된 다이얼 값 */
  dials: StyleDials
  setStyleSaving: Set<boolean>
  /** 읽은 스타일을 적용하면 카드와 가져오기 시트를 닫는다 */
  closeRead: () => void
  guard: Guard
}

export function styleActions({ id, project, setProject, setVersions, dials, setStyleSaving, closeRead, guard }: Opts) {
  const setLevel = guard(async (l: ContrastLevel) => {
    if (!project) return
    setProject(await saveContrast(project, l))
  })
  // 읽은 스타일 적용: 다이얼 저장 뒤 이 프로젝트의 작업을 새 기준으로 다시 점검한다(카드, 그림 시트 공용)
  const applyRead = async (o: StyleOverrides) => {
    if (!project) return
    setStyleSaving(true)
    try {
      const next = await saveDials(project, { ...dials, ...o })
      await restyleProject(next)
      setProject(next)
      setVersions(await listVersions(id))
      closeRead()
    } finally {
      setStyleSaving(false)
    }
  }
  // 비교 탭의 동작: 읽은 값을 기준으로 가져오기는 읽은 스타일 적용과 같은 길
  const adoptSite = guard(async (o: StyleOverrides, toStyle: boolean) => {
    await applyRead(o)
    clearStyleStart(id)
    if (toStyle && project) navigate(`/p/${project.id}/style`)
  })
  return { setLevel, applyRead, adoptSite }
}
