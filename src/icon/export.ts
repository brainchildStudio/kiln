import { t } from '../i18n'
// 아이콘 내보내기 목록. 조각마다 SVG 글과 PNG 로 구울 크기를 정하고, 그리기는 화면 쪽(무대)이 한다.
// 변환은 스튜디오와 같은 html-to-image, 묶음은 같은 fflate(studio/export.ts).
import type { ProjectProfile } from '../profile/model'
import { safeName } from '../studio/export'
import { zipSync } from 'fflate'
import { FONT } from '../studio/render/color'
import { MARKS } from '../studio/render/shapes'
import type { IconBody } from './model'
import { appIconSvg, colorsOf, lockupH, lockupV, markSvg, wordOf, type IconColors } from './render'

export type Piece = {
  /** zip 안 파일 이름(폴더 포함, 확장자 없음) */
  file: string
  label: string
  w: number
  h: number
  svg: string
  /** PNG 로 굽는 크기 배율(1 이면 w x h 그대로) */
  ratio?: number
  /** 이 조각은 SVG 도 내보낸다 */
  vector: boolean
  /** 이 조각은 PNG 도 내보낸다(파비콘은 SVG 만) */
  png?: false
}

/** 마크 한 크기: 정사각 */
const sq = (file: string, label: string, size: number, svg: string, vector = false): Piece => ({ file, label, w: size, h: size, svg, vector })

export function piecesOf(body: IconBody, profile: ProjectProfile): Piece[] {
  const c = colorsOf(profile, body.accent)
  const word = wordOf(body, profile)
  const H = lockupH(body, c, word, 'color')
  const V = lockupV(body, c, word)
  const mb = lockupH(body, c, word, 'black')
  const mw = lockupH(body, c, word, 'white')
  const scaleTo = (l: { w: number; h: number }, h: number) => ({ w: Math.round((l.w / l.h) * h), h, ratio: h / l.h })
  const out: Piece[] = [
    sq('logo/mark', t('wi.mark'), 1024, markSvg(body, c, 100), true),
    sq('logo/mark-round', t('wi.round'), 1024, markSvg(body, c, 100, 'round'), true),
    { file: 'logo/lockup-horizontal', label: t('wi.horiz'), vector: true, svg: H.svg, ...scaleTo(H, 320) },
    { file: 'logo/lockup-vertical', label: t('wi.vert'), vector: true, svg: V.svg, ...scaleTo(V, 1024) },
    { file: 'logo/mono-black', label: t('wi.black'), vector: true, svg: mb.svg, ...scaleTo(mb, 320) },
    { file: 'logo/mono-white', label: t('wi.white'), vector: true, svg: mw.svg, ...scaleTo(mw, 320) },
  ]
  for (const s of body.sizes) out.push(sq(`apps/icon-${s}`, t('ie.app', { n: s }), s, appIconSvg(body, c, s)))
  out.push({ file: 'apps/favicon', label: t('ie.favicon'), w: 64, h: 64, svg: appIconSvg(body, c, 64), vector: true, png: false })
  return out
}

/** 안내문과 색 값 */
export function readmeOf(body: IconBody, profile: ProjectProfile, c: IconColors): string {
  const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16)
    return `RGB ${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`
  }
  const word = wordOf(body, profile)
  const lines = [
    `${profile.name.trim() || word || '브랜드'} 아이콘 묶음`,
    '',
    `로고 글자: ${word}`,
    profile.tagline.trim() ? `한 줄 소개: ${profile.tagline.trim()}` : '',
    `마크: ${MARKS[body.mark]?.label ?? body.mark}`,
    '',
    '색',
    `  주색   ${c.primary.toUpperCase()}  ${rgb(c.primary)}`,
    `  보조색 ${c.secondary.toUpperCase()}  ${rgb(c.secondary)}`,
    `  글자색 ${c.ink.toUpperCase()}  ${rgb(c.ink)}`,
    `  바탕색 ${c.paper.toUpperCase()}  ${rgb(c.paper)}`,
    '',
    '글꼴',
    `  프리텐다드 (${FONT})`,
    '',
    '폴더',
    '  logo/  마크, 원형 마크, 가로형, 세로형, 단색 로고(PNG 와 SVG, 바탕 투명)',
    `  apps/  앱 아이콘 PNG(${body.sizes.join(', ')}px)와 파비콘 SVG`,
    '',
    'SVG 의 글자는 Pretendard 글꼴이 있어야 같게 보임. 글꼴이 없는 곳에서는 PNG 사용',
    '',
  ]
  return lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n')
}

export const colorsJson = (c: IconColors) => JSON.stringify({ primary: c.primary, secondary: c.secondary, ink: c.ink, paper: c.paper }, null, 2) + '\n'

export const iconSlug = (word: string) => word.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || safeName(word) || 'brand'

/** 파일 여럿을 한 zip 으로(PNG 는 이미 압축돼 있고 글은 작아서 압축하지 않음) */
export async function zipFiles(files: { name: string; data: Blob | string }[]): Promise<Blob> {
  const enc = new TextEncoder()
  const out: Record<string, Uint8Array> = {}
  for (const f of files) out[f.name] = typeof f.data === 'string' ? enc.encode(f.data) : new Uint8Array(await f.data.arrayBuffer())
  return new Blob([zipSync(out, { level: 0 }) as BlobPart], { type: 'application/zip' })
}
