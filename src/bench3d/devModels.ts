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
