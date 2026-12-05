// 그림 쪽(SNS 카드, 인쇄물)이 받는 브랜드와 사람 값. 프로젝트 프로필에서 apply.ts 가 만들어 넘긴다.

/** 그림이 읽는 브랜드 값 */
export interface TeamInfo {
  name: string
  nameEn: string
  tagline: string
  web: string
  email: string
  /** #rrggbb */
  accent: string
}

/** SNS 「사람들」 카드에 나오는 사람 */
export interface PersonInfo {
  name: string
  role?: string
}
