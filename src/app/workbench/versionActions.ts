// 판 고르기와 판 기록: 캔버스에 놓을 판, 지금 판 바꾸기, 새 판 붙이기, 판 지우기
import type { Version, Work } from '../../store/db'
import { removeVersion, setCurrent } from '../../store/works'
import type { TryEdit } from '../fixPick'
import type { Base, Set } from './base'

interface Opts {
  view: string[]
  /** 사용자가 판을 바꾼 뒤 이 작업에 연결된 일의 점수와 상태를 다시 계산한다 */
  syncTask: (w: Work, vs: Version[]) => Promise<unknown>
  setWork: Set<Work | null>
  setVersions: Set<Version[]>
  setView: Set<string[]>
  setFocus: Set<number | null>
  setTryEdit: Set<TryEdit | null>
  /** 지우기 시트에 올라온 판과 시트 닫기 */
  delTarget: Version | null
  closeDelete: () => void
}

export function versionActions({ id, work, versions, guard }: Base, { view, syncTask, setWork, setVersions, setView, setFocus, setTryEdit, delTarget, closeDelete }: Opts) {
  const show = (ids: string[]) => {
    setView(ids)
    const q = ids.length === 1 && ids[0] === work?.currentId ? '' : `?v=${ids.join(',')}`
    window.history.replaceState({}, '', `/w/${id}${q}`)
    setFocus(null)
  }
  const pick = guard(async (v: Version, multi: boolean) => {
    if (multi) {
      const next = view.includes(v.id) ? view.filter((x) => x !== v.id) : [...view, v.id].slice(-3)
      if (next.length) show(next)
      return
    }
    if (work && work.currentId !== v.id) {
      const w = await setCurrent(work, v.id)
      setWork(w)
      await syncTask(w, versions)
    }
    show([v.id])
  })
  const replaceVersion = (v: Version, w: Work) => {
    setWork(w)
    setVersions((vs) => vs.map((x) => (x.id === v.id ? v : x)))
    void syncTask(w, versions.map((x) => (x.id === v.id ? v : x)))
  }
  const addAndShow = (w: Work, v: Version) => {
    setWork(w)
    setVersions((vs) => [...vs, v])
    void syncTask(w, [...versions, v])
    setView([v.id])
    window.history.replaceState({}, '', `/w/${id}`)
    setFocus(null)
    setTryEdit(null)
  }
  const dropVersion = guard(async () => {
    if (!work || !delTarget) return
    const r = await removeVersion(work, versions, delTarget.id)
    setWork(r.work)
    setVersions(r.versions)
    void syncTask(r.work, r.versions)
    setView((vw) => {
      const left = vw.filter((x) => x !== delTarget.id)
      return left.length ? left : [r.work.currentId]
    })
    window.history.replaceState({}, '', `/w/${id}`)
    closeDelete()
  })
  return { show, pick, replaceVersion, addAndShow, dropVersion }
}
