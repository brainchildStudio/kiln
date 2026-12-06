// 강조색 고르기. 아이콘 작업대와 검사가 쓴다. React, DOM 을 쓰지 않는다.
import type { ProjectProfile } from '../profile/model'
import { HEX } from './render/color'

/** 앱 기본 스타일 기준의 강조색(기본 토큰 CSS 의 accent-500). 시험이 이 값과 토큰 CSS 가 같은지 본다 */
export const DEFAULT_ACCENT = '#00a061'

/** 지금 쓰는 강조색. 문서가 덮은 색(own)이 있으면 그것, 없으면 프로필, 그것도 없으면 앱 기본 */
export const accentOf = (p: Pick<ProjectProfile, 'accent'>, own = ''): string => (HEX.test(own) ? own.toLowerCase() : HEX.test(p.accent) ? p.accent.toLowerCase() : DEFAULT_ACCENT)
