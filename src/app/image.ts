// 이미지로 시안 만들기: 고른 그림 한 장의 검사와 읽기.
import { REF_IMAGE_TYPES } from '../agent/types'

export const IMAGE_MAX_BYTES = 2 * 1024 * 1024

/** 쓸 수 없는 그림이면 이유(type: 종류, size: 용량), 쓸 수 있으면 null */
export const imageProblem = (f: { type: string; size: number }): 'type' | 'size' | null => (!REF_IMAGE_TYPES.includes(f.type) ? 'type' : f.size > IMAGE_MAX_BYTES ? 'size' : null)

export const readDataUrl = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(f)
  })
