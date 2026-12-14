// 작업대가 여는 작업: 작업, 프로젝트, 판 목록, 캔버스에 놓인 판을 읽어 둔다
import { useCallback, useEffect, useRef, useState } from 'react'
import { navigate } from '../../router'
import { getProject, getWork, listVersions, type Project, type Version, type Work } from '../../store/db'
import { ensureDefaultProject } from '../../store/projects'
import { createExampleWork } from '../example'

function readView(versions: Version[], work: Work): string[] {
  const ids = (new URLSearchParams(window.location.search).get('v') ?? '').split(',').filter((id) => versions.some((v) => v.id === id))
  return ids.length ? ids.slice(0, 3) : [work.currentId]
}

/** onUrl: 주소로 가져온 작업이면 처음 열 때 부른다(비교 탭으로) */
export function useWorkData(id: string, onUrl: () => void) {
  const [work, setWork] = useState<Work | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [versions, setVersions] = useState<Version[]>([])
  const [missing, setMissing] = useState(false)
  const [view, setView] = useState<string[]>([])
  const versionsRef = useRef<Version[]>([])
  versionsRef.current = versions

  useEffect(() => {
    let dead = false
    ;(async () => {
      if (id === 'example') {
        const w = await createExampleWork((await ensureDefaultProject()).id)
        if (!dead) navigate(`/w/${w.id}`, true)
        return
      }
      const w = await getWork(id)
      if (dead) return
      if (!w) return setMissing(true)
      const vs = await listVersions(id)
      const pj = await getProject(w.projectId)
      if (dead) return
      setProject(pj ?? null)
      setWork(w)
      if (w.sourceUrl) onUrl()
      setVersions(vs)
      setView(readView(vs, w))
    })()
    return () => {
      dead = true
    }
  }, [id])

  // 다른 곳(일 맡기기)에서 판이 붙으면 작업을 다시 읽는다
  const refreshWork = useCallback(async () => {
    const w = await getWork(id)
    if (!w) return
    setWork(w)
    setVersions(await listVersions(id))
    setView([w.currentId])
    window.history.replaceState({}, '', `/w/${id}`)
  }, [id])

  return { work, setWork, project, setProject, versions, setVersions, missing, view, setView, versionsRef, refreshWork }
}
