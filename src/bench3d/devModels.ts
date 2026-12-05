// 개발 서버에서만 보이는 예시 3D 파일 목록. 배포 빌드에서는 import.meta.env.DEV 가 거짓이라 빈 목록이다.
export interface DevModel {
  id: string
  name: string
  kind: 'character' | 'icon'
  url: string
  thumb: string | null
}

export async function loadDevModels(): Promise<DevModel[]> {
  if (!import.meta.env.DEV) return []
  try {
    const res = await fetch('/__dev-models/index.json')
    return res.ok ? ((await res.json()) as DevModel[]) : []
  } catch {
    return []
  }
}

/** 처음부터 들어 있는 기본 캐릭터. 파일은 public/samples/3d 에 있고 목록에서 지울 수 없다 */
export const SAMPLE_PREFIX = 'sample-'
export const FIRST_SAMPLE_ID = 'sample-mongi'
const SAMPLE_BASE = `${import.meta.env.BASE_URL}samples/3d/`
export const SAMPLES: DevModel[] = [
  ['mongi', '몽이'],
  ['bori', '보리'],
  ['soli', '솔이'],
  ['dami', '다미'],
  ['haru', '하루'],
].map(([file, name]) => ({ id: SAMPLE_PREFIX + file, name, kind: 'character' as const, url: `${SAMPLE_BASE}${file}.glb`, thumb: `${SAMPLE_BASE}${file}.png` }))
