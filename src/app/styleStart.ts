const FLAG = 'kiln:style-start:'

/** 홈 「스타일 만들기」에서 참고 주소로 만든 작업이라는 표시(탭 안에서만 유지). 비교 탭이 가져오기 제안을 바로 띄운다 */
export function markStyleStart(workId: string) {
  try {
    sessionStorage.setItem(FLAG + workId, '1')
  } catch {
    /* 저장소 막힘: 제안만 안 뜸 */
  }
}
export function hasStyleStart(workId: string): boolean {
  try {
    return !!sessionStorage.getItem(FLAG + workId)
  } catch {
    return false
  }
}
export function clearStyleStart(workId: string) {
  try {
    sessionStorage.removeItem(FLAG + workId)
  } catch {
    /* 무시 */
  }
}
