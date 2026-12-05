// 마스코트 glb(멘치·호치·단디)는 표정 부품(Eyes*, Mouth*, Brows)이 한 파일에 다 들어 있고
// 앱이 그중 몇 개만 켜서 쓴다. 다 켜 두면 얼굴이 겹쳐 보이므로 기본 표정만 남긴다.
export const FACE_PART = /^(Eyes|Mouth|Brows)/
export const DEFAULT_FACE = ['EyesDot', 'MouthSmile'] as const

/** 이름 목록을 받아 켤 표정 부품을 돌려준다. 표정 부품 구성이 아니면 null(손대지 않음) */
export function faceVisibility(names: string[]): Map<string, boolean> | null {
  const parts = names.filter((n) => FACE_PART.test(n))
  if (!DEFAULT_FACE.every((n) => parts.includes(n))) return null
  return new Map(parts.map((n) => [n, (DEFAULT_FACE as readonly string[]).includes(n)]))
}
