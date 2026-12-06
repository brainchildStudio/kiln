import { t } from '../i18n'
// 3D 장면 상태와 한계값. 화면, AI 동작, 점검, 내보내기가 모두 이 모양을 쓴다.

export type Rotation = { x: number; y: number; z: number }
export type LightId = 'soft' | 'studio' | 'rim'
export type Background = { mode: 'transparent' } | { mode: 'solid'; color: string }
/** original 은 파일에 든 재질 그대로 */
export type Finish = 'original' | 'clay' | 'gloss' | 'glass'
export type Pan = { x: number; y: number }

export type SceneState = {
  /** 고른 3D 파일. 없으면 빈 글자 */
  assetId: string
  rotation: Rotation
  distance: number
  fov: number
  background: Background
  light: LightId
  finish: Finish
  /** 바닥 그림자 세기 0~1 */
  shadow: number
  /** 화면 이동(월드 단위). 0,0 이 원위치 */
  pan: Pan
  /** 마스코트 표정(face.ts 의 FACES id). 표정 부품이 없는 파일에는 쓰이지 않는다 */
  face: string
  /** 주색을 바꿀 색(#rrggbb). 빈 글자면 파일 색 그대로 */
  tint: string
}

export const LIMITS = {
  rotation: { min: -180, max: 180 },
  distance: { min: 2.5, max: 12 },
  fov: { min: 15, max: 60 },
  pan: { min: -6, max: 6 },
  shadow: { min: 0, max: 1 },
} as const

export const EXPORT_SIZES = [512, 1024, 2048] as const
export type ExportSize = (typeof EXPORT_SIZES)[number]

export type PresetId = 'front' | 'three-quarter' | 'side' | 'back' | 'top'
export const PRESETS: { id: PresetId; label: string; rotation: Rotation }[] = [
  { id: 'front', get label() { return t('pre.front') }, rotation: { x: 0, y: 0, z: 0 } },
  { id: 'three-quarter', label: '3/4', rotation: { x: 8, y: 35, z: 0 } },
  { id: 'side', get label() { return t('pre.side') }, rotation: { x: 0, y: 90, z: 0 } },
  { id: 'back', get label() { return t('pre.back') }, rotation: { x: 0, y: 180, z: 0 } },
  { id: 'top', get label() { return t('pre.top') }, rotation: { x: 90, y: 0, z: 0 } },
]

export const LIGHTS: { id: LightId; label: string }[] = [
  { id: 'soft', get label() { return t('lt.soft') } },
  { id: 'studio', get label() { return t('lt.studio') } },
  { id: 'rim', get label() { return t('lt.rim') } },
]

export const FINISHES: { id: Finish; label: string }[] = [
  { id: 'original', get label() { return t('fin.original') } },
  { id: 'clay', get label() { return t('fin.clay') } },
  { id: 'gloss', get label() { return t('fin.gloss') } },
  { id: 'glass', get label() { return t('fin.glass') } },
]

export const DEFAULT_STATE: SceneState = {
  assetId: '',
  rotation: { x: 0, y: 0, z: 0 },
  distance: 5.5,
  fov: 32,
  background: { mode: 'transparent' },
  light: 'soft',
  finish: 'original',
  shadow: 0.3,
  pan: { x: 0, y: 0 },
  face: 'smile',
  tint: '',
}

export const DEFAULT_SIZE: ExportSize = 1024

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const clampRotation = (n: number) => clamp(n, LIMITS.rotation.min, LIMITS.rotation.max)

/** 회전을 -180..180 로 감는다. 끌어서 여러 바퀴 돌려도 입력 범위에 머문다 */
export function wrapDegrees(n: number): number {
  const m = (((n + 180) % 360) + 360) % 360
  return m - 180
}

/** 지금 회전이 프리셋과 같으면 그 id, 아니면 null */
export function matchPreset(r: Rotation): PresetId | null {
  const hit = PRESETS.find((p) => p.rotation.x === Math.round(r.x) && p.rotation.y === Math.round(r.y) && p.rotation.z === Math.round(r.z))
  return hit ? hit.id : null
}

/** 내보내기 파일명의 각도 부분. 프리셋이면 이름, 아니면 y35x8z0 꼴 */
export function angleSlug(r: Rotation): string {
  const preset = matchPreset(r)
  if (preset) return preset
  const f = (n: number) => String(Math.round(n)).replace('-', 'm')
  return `y${f(r.y)}x${f(r.x)}z${f(r.z)}`
}

const slug = (s: string) => s.replace(/\.[^.]+$/, '').replace(/[^\w가-힣-]+/g, '-').replace(/^-+|-+$/g, '') || 'model'
export const exportFileName = (assetName: string, r: Rotation) => `${slug(assetName)}-${angleSlug(r)}.png`

/** 저장된 장면을 읽을 때 빠진 칸을 기본값으로 채운다 */
export const readState = (raw: unknown): SceneState => ({ ...DEFAULT_STATE, ...(typeof raw === 'object' && raw ? (raw as Partial<SceneState>) : {}) })
