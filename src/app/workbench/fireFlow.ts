// 굽기 흐름: 코드 읽기 확인, 지금 단계와 굽기 막힘 이유, 굽기, 다시 내려받기, 구운 판에서 이어 고치기
import { useEffect, useState } from 'react'
import { ZIP_NAME, buildZip, checkerCommitOf } from '../../fire/bundle'
import type { Version, Work } from '../../store/db'
import { canFire } from '../../store/exceptions'
import { markFiredByWork } from '../../store/tasks'
import { fireVersion, forkVersion } from '../../store/works'
import { analysisOf } from '../Frame'
import { blockedWhy, nextAction } from '../nextAction'
import type { Tab } from '../Panels'
import { rebuildZip, saveZip } from '../redownload'
import type { Parts } from '../Sheets'
import type { Base, Set } from './base'

type Parse = { id: string; err: string | null } | null

// 코드를 읽지 못하면 위반이 0 으로 보여도 굽지 않는다
export function useParseCheck(cur: Version | undefined) {
  const [parse, setParse] = useState<Parse>(null)
  useEffect(() => {
    if (!cur) return
    let dead = false
    setParse(null)
    analysisOf(cur).then((a) => !dead && setParse({ id: cur.id, err: a.parseError?.message ?? null }))
    return () => {
      dead = true
    }
  }, [cur?.id])
  return parse
}

interface StateIn {
  cur: Version
  original: Version | undefined
  parse: Parse
  /** 저장 전 스타일 편집값이 있으면 true */
  edited: boolean
  open: number
  fix: { fixed: number; busy: boolean }
}

export function fireStateOf({ cur, original, parse, edited, open, fix }: StateIn) {
  const fired = cur.source === 'fired'
  const parsed = parse?.id === cur.id
  const fireOk = canFire(cur) && parsed && !parse.err && !edited
  // 원본을 보는 중이면 가져오기는 끝나고 점검 중, 고친 판이면 고치기, 굽기 가능하면 굽기
  const step = fired ? 4 : cur.id === original?.id ? 1 : fireOk ? 3 : 2
  // 오른쪽 패널 바닥 「지금 할 일」 바의 단계. 굽기가 막힌 이유도 여기서 나온다
  const next = nextAction({ fired, edited, parsed, parseErr: !!parse?.err, open, fixable: fix.fixed, fixBusy: fix.busy })
  const fireWhy = blockedWhy(next) ?? ''
  /** 지금 판의 코드를 읽었는데 읽기에 실패했으면 true */
  const parseFail = parsed && !!parse.err
  return { fired, parsed, parseFail, fireOk, step, next, fireWhy }
}

interface Opts {
  tokensCss: string
  addAndShow: (w: Work, v: Version) => void
  setSaving: Set<boolean>
  closeFire: () => void
  setTab: (t: Tab) => void
}

export function fireActions({ work, cur, versions, guard }: Base, { tokensCss, addAndShow, setSaving, closeFire, setTab }: Opts) {
  const fire = guard(async (parts: Parts) => {
    if (!work || !cur) return
    setSaving(true)
    try {
      const zip = buildZip({ workName: work.name, version: cur, versions, tokensCss, checkerCommit: checkerCommitOf(tokensCss), parts })
      const r = await fireVersion(work, cur)
      await markFiredByWork(work.projectId, work.id)
      saveZip(zip, ZIP_NAME(work.name))
      addAndShow(r.work, r.version)
      closeFire()
    } finally {
      setSaving(false)
    }
  })
  // 구운 뒤에도 같은 묶음을 다시 받는다(새 판을 만들지 않는다)
  const redownload = guard(async () => {
    if (!work || !cur) return
    const z = rebuildZip({ workName: work.name, version: cur, versions, tokensCss })
    saveZip(z.bytes, z.name)
  })
  const fork = guard(async () => {
    if (!work || !cur) return
    const r = await forkVersion(work, cur)
    addAndShow(r.work, r.version)
    setTab('code')
  })
  return { fire, redownload, fork }
}
