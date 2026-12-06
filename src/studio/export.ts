import { t } from '../i18n'
// 내보내기 공용: 화면에 그려 둔 DOM 을 PNG 로 바꾸고 내려받는다(아이콘 작업대가 쓴다).
// 변환은 html-to-image(작고 의존이 없음, DOM 그대로 SVG 로 감싸 그림으로 굽는 방식)를 쓰고, 무거우니 처음 쓸 때 불러온다.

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

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
