// 굽기 묶음(zip) 만들기와 저장. 굽기와 「zip 다시 내려받기」가 같은 저장 경로를 쓴다.
import { buildZip, checkerCommitOf, ZIP_NAME, type Bundle } from '../fire/bundle'

/** 다시 내려받을 때는 코드, 스타일 파일, 보고서를 모두 담는다 */
export const ALL_PARTS: Bundle['parts'] = { code: true, tokens: true, report: true }

/** 구운 판으로 같은 묶음을 다시 만든다. 판이나 작업 기록은 건드리지 않는다 */
export function rebuildZip(b: Pick<Bundle, 'workName' | 'version' | 'versions' | 'tokensCss'>) {
  return {
    name: ZIP_NAME(b.workName),
    bytes: buildZip({ ...b, checkerCommit: checkerCommitOf(b.tokensCss), parts: ALL_PARTS }),
  }
}

/** 브라우저 내려받기를 시작한다 */
export function saveZip(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}
