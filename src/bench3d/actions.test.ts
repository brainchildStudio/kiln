import { describe, expect, it } from 'vitest'
import { applyActions, extractJson, parseActions } from './actions'
import { DEFAULT_STATE, angleSlug, exportFileName, wrapDegrees } from './scene'

const ids = ['a', 'b']

describe('actions', () => {
  it('코드펜스와 앞뒤 설명을 견딤', () => {
    expect(extractJson('네\n```json\n{"actions":[]}\n```\n끝')).toEqual({ actions: [] })
  })
  it('정상 동작은 통과, 잘못된 동작은 이유와 함께 버림', () => {
    const r = parseActions('{"actions":[{"type":"preset","name":"side"},{"type":"export","size":999},{"type":"select","asset":"zzz"}]}', ids)
    expect(r.actions).toHaveLength(1)
    expect(r.errors).toHaveLength(2)
  })
  it('적용: 프리셋, 배경, 내보내기 요청', () => {
    const r = applyActions(DEFAULT_STATE, parseActions('[{"type":"preset","name":"side"},{"type":"background","mode":"solid","color":"#FFFFFF"},{"type":"export","size":1024}]', ids).actions)
    expect(r.state.rotation.y).toBe(90)
    expect(r.state.background).toEqual({ mode: 'solid', color: '#ffffff' })
    expect(r.exports).toEqual([1024])
  })
  it('각도 이름과 파일 이름', () => {
    expect(angleSlug({ x: 8, y: 35, z: 0 })).toBe('three-quarter')
    expect(angleSlug({ x: -3, y: 20, z: 0 })).toBe('y20xm3z0')
    expect(exportFileName('몽이 v2.glb', { x: 0, y: 0, z: 0 })).toBe('몽이-v2-front.png')
    expect(wrapDegrees(190)).toBe(-170)
  })
})
