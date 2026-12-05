// 3D 작업대의 기본 샘플. 파일은 public/samples/3d 에 있고 목록에서 지울 수 없다. 빌드에도 그대로 들어간다.
export interface DevModel {
  id: string
  name: string
  kind: 'character' | 'icon'
  url: string
  thumb: string | null
}

export const SAMPLE_PREFIX = 'sample-'
export const FIRST_SAMPLE_ID = 'sample-mongi'
const SAMPLE_BASE = `${import.meta.env.BASE_URL}samples/3d/`
const sample = (kind: DevModel['kind'], file: string, name: string): DevModel => ({
  id: SAMPLE_PREFIX + file,
  name,
  kind,
  url: `${SAMPLE_BASE}${file}.glb`,
  thumb: `${SAMPLE_BASE}${file}.png`,
})

export const SAMPLES: DevModel[] = [
  // 곰 다섯(scripts/sample-chars.py), 몽이 움직임은 같은 곰에 동작 클립 셋을 더한 판
  ...(
    [
      ['mongi', '몽이'],
      ['bori', '보리'],
      ['soli', '솔이'],
      ['dami', '다미'],
      ['haru', '하루'],
    ] as const
  ).map(([f, n]) => sample('character', f, n)),
  // 마스코트 다섯(팀 레포 리그 판 포함, 붐치와 솔치는 scripts/shrink-glb.py 로 줄임)
  ...(
    [
      ['menchi', '멘치'],
      ['hochi', '호치'],
      ['boomchi', '붐치'],
      ['dandi', '단디'],
      ['solchi', '솔치'],
      ['mongi-move', '몽이 움직임'],
    ] as const
  ).map(([f, n]) => sample('character', f, n)),
  // 3D 아이콘 열(scripts/sample-icons.py)
  ...(
    [
      ['bell', '알림 종'],
      ['card', '카드'],
      ['chart', '차트 막대'],
      ['gift', '선물'],
      ['coin', '동전'],
      ['home', '집'],
      ['lock', '자물쇠'],
      ['heart', '하트'],
      ['chat', '말풍선'],
      ['star', '별'],
    ] as const
  ).map(([f, n]) => sample('icon', `icon-${f}`, n)),
]
