// 스타일 기준 바꾸기: 대비 단계, 다이얼 저장, 읽은 스타일 적용(카드, 그림 시트, 비교 탭 공용)
import { navigate } from '../../router'
import type { StyleDials, StyleOverrides } from '../../profile/style'
import type { ContrastLevel } from '../../preview/measure'
import { listVersions, type Project, type Version } from '../../store/db'
import { openFindings } from '../../store/exceptions'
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
  /** 저장된 다이얼 값과 저장 전 편집값 */
  dials: StyleDials
  draftDials: StyleDials | null
  setDraftDials: Set<StyleDials | null>
  setStyleSaving: Set<boolean>
  /** 읽은 스타일을 적용하면 카드와 가져오기 시트를 닫는다 */
  closeRead: () => void
  guard: Guard
}

export function styleActions({ id, project, setProject, setVersions, dials, draftDials, setDraftDials, setStyleSaving, closeRead, guard }: Opts) {
  const setLevel = guard(async (l: ContrastLevel) => {
    if (!project) return
    setProject(await saveContrast(project, l))
  })
  const saveStyle = guard(async () => {
    if (!project || !draftDials) return
    setStyleSaving(true)
    try {
      const next = await saveDials(project, draftDials)
      await restyleProject(next)
      setProject(next)
      setVersions(await listVersions(id))
      setDraftDials(null)
    } finally {
      setStyleSaving(false)
    }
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
  return { setLevel, saveStyle, applyRead, adoptSite }
}

/** 스타일 탭 점수: 편집값으로 잰 지금 판과 저장된 기준으로 잰 판의 건수 차이. 다시 재는 중이면 null */
export function styleScoreOf(liveCur: Version | undefined, baseCur: Version | undefined, ready: boolean) {
  const count = (v: Version | undefined) => {
    const o = v ? openFindings(v) : []
    const must = o.filter((f) => f.severity === 'error').length
    return { must, review: o.length - must }
  }
  const nowC = count(liveCur)
  const baseC = count(baseCur)
  return ready && liveCur ? { score: liveCur.score, ...nowC, dMust: nowC.must - baseC.must, dReview: nowC.review - baseC.review } : null
}
