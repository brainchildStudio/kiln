// 작업대 동작 모듈이 함께 받는 값
import type { Dispatch, SetStateAction } from 'react'
import type { Version, Work } from '../../store/db'
import type { ResolvedStyle } from '../../store/projects'
import type { Guard } from './guard'

export type Set<T> = Dispatch<SetStateAction<T>>

export interface Base {
  id: string
  work: Work | null
  cur: Version | undefined
  versions: Version[]
  lintConfig: ResolvedStyle['lintConfig']
  guard: Guard
}
