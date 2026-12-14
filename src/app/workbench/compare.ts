// 주소·Figma 로 가져온 작업의 비교: 읽은 스타일 값, 일치율, 다시 확인, 기준선 고정
import { useMemo, useState } from 'react'
import { t } from '../../i18n'
import { analyzeCode } from '../../lint/client'
import { fetchFigmaFrame, figmaHtml, parseFigmaUrl } from '../../figma/rest'
import { compareStyle } from '../../profile/compare'
import { samplesFromNodes } from '../../profile/figmaSamples'
import { readStyle, type StyleRead, type StyleSamples } from '../../profile/read'
import type { StyleDials } from '../../profile/style'
import { getFigmaToken, type Version, type Work } from '../../store/db'
import { addVersion, latestFetchOf, saveSamples, setBaseline } from '../../store/works'
import { takeStyleRead } from '../example'
import { importFromUrl } from '../urlImport'
import type { Base, Set } from './base'

export function useCompare(work: Work | null, cur: Version | undefined, dials: StyleDials, accent: string) {
  const [site, setSite] = useState<{ key: string; samples: StyleSamples } | null>(null)
  const [remeasure, setRemeasure] = useState(0)
  const [rechecking, setRechecking] = useState(false)
  const [cmpNote, setCmpNote] = useState<{ id: string; text: string } | null>(null)
  // 주소·Figma 작업의 머리 배지가 쓰는 일치율(비교 탭과 같은 계산)
  const siteSamples = cur?.samples ?? (cur && site && site.key === `${cur.id}:${remeasure}` ? site.samples : null)
  const cmpNow = useMemo(() => (work?.sourceUrl && siteSamples ? compareStyle(siteSamples, dials, accent) : null), [work?.sourceUrl, siteSamples, dials, accent])
  return { siteSamples, cmpNow, remeasure, setRemeasure, rechecking, setRechecking, cmpNote, setCmpNote, setSite }
}

interface Opts {
  cmp: ReturnType<typeof useCompare>
  addAndShow: (w: Work, v: Version) => void
  setWork: Set<Work | null>
  setVersions: Set<Version[]>
  setReadCard: Set<StyleRead | null>
}

export function compareActions({ id, work, cur, versions, lintConfig, guard }: Base, { cmp, addAndShow, setWork, setVersions, setReadCard }: Opts) {
  const { siteSamples, remeasure, setRemeasure, setRechecking, setCmpNote, setSite } = cmp
  // 방금 가져온 작업이 처음 그려지면 그 값에서 스타일을 읽는다
  const onStyleRead = (s: StyleSamples) => {
    if (cur) setSite({ key: `${cur.id}:${remeasure}`, samples: s })
    // 주소로 받아 온 판은 측정값을 판마다 저장한다(「지난번과 차이」가 견주는 값)
    if (work?.sourceUrl && cur && !cur.samples && (cur.source === 'original' || cur.source === 'site')) {
      const vid = cur.id
      saveSamples(work, cur, s)
        .then((nv) => setVersions((vs) => vs.map((v) => (v.id === vid ? { ...v, samples: nv.samples } : v))))
        .catch(() => {})
    }
    // 주소로 가져온 작업은 비교 탭이 같은 값을 보여 주므로 카드를 따로 띄우지 않는다
    if (takeStyleRead(id) && !work?.sourceUrl) setReadCard(readStyle(s))
  }
  // 다시 확인: 같은 주소를 다시 받아 와 가장 최근에 받아 온 판과 견준다. 같으면 지금 판을 다시 재고,
  // 달라졌으면 그 판 아래에 「다시 가져옴」 판으로 붙인다(작업은 하나, 이전 판은 그대로 남음)
  const recheck = guard(async () => {
    if (!work?.sourceUrl) return
    setRechecking(true)
    setCmpNote(null)
    try {
      const ref = parseFigmaUrl(work.sourceUrl)
      if (ref) {
        const r = await fetchFigmaFrame(await getFigmaToken(), ref.fileKey, ref.nodeId)
        if (!r.ok) return setCmpNote({ id, text: r.error })
        const samples = samplesFromNodes([r.root]).samples
        const base = latestFetchOf(versions)
        // 값이 같아도 그림이 임시 주소(만료됨)로 들어간 판이면 새 그림으로 판을 붙인다
        if (!base) return
        if (JSON.stringify(base.samples) === JSON.stringify(samples) && base.code.includes('src="data:')) return setCmpNote({ id, text: t('cmp.recheckSameFigma') })
        const code = figmaHtml(r.name, r.imageDataUrl ?? r.imageUrl ?? '')
        const a = await addVersion(work, base, 'site', code, await analyzeCode('html', code, lintConfig), undefined, samples)
        addAndShow(a.work, a.version)
        return setCmpNote({ id, text: t('cmp.recheckNew') })
      }
      const r = await importFromUrl(work.sourceUrl)
      if (!r.ok) throw new Error(r.error)
      const base = latestFetchOf(versions)
      if (!base || base.code === r.input.code) {
        setSite(null)
        setRemeasure((n) => n + 1)
        setCmpNote({ id, text: t('cmp.recheckSame') })
        return
      }
      const analysis = await analyzeCode(r.input.lang, r.input.code, lintConfig)
      const a = await addVersion(work, base, 'site', r.input.code, analysis)
      addAndShow(a.work, a.version)
      setCmpNote({ id, text: t('cmp.recheckNew') })
    } finally {
      setRechecking(false)
    }
  })
  // 기준선 고정과 풀기. 고정할 판에 측정값이 없으면 지금 읽은 값을 먼저 저장한다
  const pinBaseline = guard(async (on: boolean) => {
    if (!work || !cur) return
    if (on && !cur.samples && siteSamples) {
      const nv = await saveSamples(work, cur, siteSamples)
      setVersions((vs) => vs.map((v) => (v.id === nv.id ? nv : v)))
    }
    setWork(await setBaseline(work, on ? cur.id : null))
  })
  return { onStyleRead, recheck, pinBaseline }
}

/** 「지난번과 차이」가 견줄 판: 기준선으로 고정한 판, 없으면 직전에 받아 온 판 */
export function refOf(work: Work, cur: Version, versions: Version[]) {
  const fetched = versions.filter((v) => (v.source === 'original' || v.source === 'site') && v.samples)
  const baseV = work.baselineId ? fetched.find((v) => v.id === work.baselineId) : undefined
  const prevV = fetched.filter((v) => v.createdAt < cur.createdAt).sort((a, b) => b.createdAt - a.createdAt)[0]
  return baseV && baseV.id !== cur.id ? { kind: 'base' as const, samples: baseV.samples! } : prevV && !(baseV && baseV.id === cur.id) ? { kind: 'prev' as const, samples: prevV.samples! } : null
}
