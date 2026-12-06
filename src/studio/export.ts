import { t } from '../i18n'
// 스튜디오 내보내기: 화면에 그려 둔 종이(DOM)를 PNG 로 바꾸고, 여럿이면 zip 으로 묶는다.
// 변환은 html-to-image(작고 의존이 없음, DOM 그대로 SVG 로 감싸 그림으로 굽는 방식)를 쓰고, 무거우니 처음 쓸 때 불러온다.
// 3D 작업대의 내보내기는 캔버스를 읽는 방식이라 DOM 을 그릴 수 없어 겹치지 않는다. zip 은 3D 쪽과 같은 fflate 를 쓴다.
import { zipSync } from 'fflate'

/** DOM 한 덩어리를 PNG 로 바꾼다. pixelRatio 는 화면 px 에 곱하는 배율 */
export async function elementToPng(el: HTMLElement, pixelRatio: number): Promise<Blob> {
  const { toBlob } = await import('html-to-image')
  await document.fonts.ready
  const blob = await toBlob(el, { pixelRatio, cacheBust: false })
  if (!blob) throw new Error(t('stx.fail'))
  return blob
}

/** 이름 그대로 파일 이름으로 쓸 수 있게 */
export const safeName = (s: string) => s.replace(/[^\w가-힣-]+/g, '-').replace(/^-+|-+$/g, '') || 'studio'

/** 여러 PNG 를 한 zip 으로(PNG 는 이미 압축돼 있어 level 0) */
export async function zipPngs(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const out: Record<string, Uint8Array> = {}
  for (const f of files) out[f.name] = new Uint8Array(await f.blob.arrayBuffer())
  return new Blob([zipSync(out, { level: 0 }) as BlobPart], { type: 'application/zip' })
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

/** 내보낼 파일 이름: 두 자리 번호 + 라벨 */
export const pngName = (slug: string, i: number, label: string) => `${slug}-${String(i + 1).padStart(2, '0')}-${safeName(label)}.png`
