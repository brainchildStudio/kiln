import { t } from '../i18n'
// 아이콘 작업대의 문서 모양: 브랜드 킷 한 벌(마크, 로고 글자, 색, 글자 굵기).
// 팀 스튜디오(d13e689)의 builder/brand/model.ts 에서 가져와 줄였다. 줄인 것: 로고 라이브러리와 로고 샘플 심볼(사용자 결정 12-05, 로고 자산은 추후 직접 제작),
// 모노그램과 엠블럼 스타일, 글꼴 짝(Pretendard 하나라 굵기만), 「프로필을 따름」 own/kept 구조(글자와 색은 빈 값이면 프로필, 값이 있으면 이 문서만의 값),
// 명함 견본과 가이드 한 장. 로고 자산을 끼울 자리는 `studio/render/shapes.tsx` 의 MARKS 목록(여기도 같은 목록을 읽는다).
// 저장 검사도 읽으니 React, DOM 을 쓰지 않는다(백업 검사가 이 파일을 읽는다).

export const ICON_SHAPES = ['round', 'soft', 'square'] as const
export type IconShape = (typeof ICON_SHAPES)[number]
export const ICON_SHAPE_LABEL: Record<IconShape, string> = { get round() { return t('ic.round') }, get soft() { return t('ic.soft') }, get square() { return t('ic.square') } }
export const ICON_BGS = ['solid', 'gradient'] as const
export type IconBg = (typeof ICON_BGS)[number]
export const ICON_BG_LABEL: Record<IconBg, string> = { get solid() { return t('ic.solid') }, get gradient() { return t('ic.gradient') } }
/** 마크가 바탕 안에서 차지하는 비율(%) */
export const ICON_GLYPHS = [50, 60, 70] as const
export type IconGlyph = (typeof ICON_GLYPHS)[number]
export const ICON_WEIGHTS = [500, 700, 900] as const
export type IconWeight = (typeof ICON_WEIGHTS)[number]
export const ICON_WEIGHT_LABEL: Record<IconWeight, string> = { get 500() { return t('ic.w500') }, get 700() { return t('ic.w700') }, get 900() { return t('ic.w900') } }

export type IconBody = {
  /** 도형 마크 id(studio/render/shapes.tsx) */
  mark: string
  shape: IconShape
  bg: IconBg
  glyph: IconGlyph
  /** 로고 글자. 빈 글이면 프로필의 영문 이름(없으면 이름) */
  word: string
  weight: IconWeight
  /** 이 문서만의 주색. 빈 글이면 프로젝트 기준 색(프로필 강조색) */
  accent: string
  /** 내보낼 PNG 크기(px) */
  sizes: number[]
}

export const ICON_LIMITS = { wordChars: 40 }
/** 고를 수 있는 PNG 크기. 16, 32 는 파비콘, 180 은 앱 아이콘(터치), 192 와 512 는 웹 앱, 1024 는 스토어 */
export const ICON_SIZES = [16, 32, 64, 128, 180, 192, 512, 1024] as const
export const DEFAULT_SIZES = [32, 180, 512, 1024]

export const startIcon = (): IconBody => ({ mark: 'ring', shape: 'round', bg: 'gradient', glyph: 60, word: '', weight: 700, accent: '', sizes: [...DEFAULT_SIZES] })

// ---- 저장 검사 ---------------------------------------------------------------------------------------------------
// oxlint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f]/
const HEX = /^#[0-9a-f]{6}$/i
const KEYS = Object.keys(startIcon())
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 본문 꼴 검사(저장과 백업 가져오기 공용). 문제가 있으면 이유, 없으면 null */
export function validateIconBody(b: unknown): string | null {
  if (!isObj(b)) return t('icv.notObj')
  const stray = Object.keys(b).find((k) => !KEYS.includes(k))
  if (stray) return t('icv.stray', { k: stray })
  if (typeof b.mark !== 'string' || !/^[a-z0-9-]{1,20}$/.test(b.mark)) return t('icv.mark')
  if (!(ICON_SHAPES as readonly unknown[]).includes(b.shape)) return t('icv.shape')
  if (!(ICON_BGS as readonly unknown[]).includes(b.bg)) return t('icv.bg')
  if (!(ICON_GLYPHS as readonly unknown[]).includes(b.glyph)) return t('icv.glyph')
  if (!(ICON_WEIGHTS as readonly unknown[]).includes(b.weight)) return t('icv.weight')
  if (typeof b.word !== 'string' || [...b.word].length > ICON_LIMITS.wordChars || CONTROL.test(b.word)) return t('icv.word', { n: ICON_LIMITS.wordChars })
  if (typeof b.accent !== 'string' || (b.accent !== '' && !HEX.test(b.accent))) return t('icv.accent')
  if (!Array.isArray(b.sizes) || b.sizes.length < 1 || b.sizes.length > ICON_SIZES.length || b.sizes.some((s) => !(ICON_SIZES as readonly unknown[]).includes(s)) || new Set(b.sizes).size !== b.sizes.length) return t('icv.sizes')
  return null
}

export const readIcon = (body: unknown): IconBody | null => (validateIconBody(body) === null ? (body as IconBody) : null)
