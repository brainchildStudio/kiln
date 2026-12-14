// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { t } from '../i18n'
import type { Finding } from '../lint/analyze'
import { ExceptionSheet } from './Sheets'

afterEach(cleanup)

const target: Finding = { n: 3, ruleId: 'copy/haeyo', severity: 'warn', message: '해요체 문구', how: '', line: 12, col: 1, snippet: 's', fixable: false, el: null }

function setup(props: { sameRule?: number; recent?: string[] } = {}) {
  const onClose = vi.fn()
  const onSubmit = vi.fn()
  render(<ExceptionSheet target={target} sameRule={props.sameRule ?? 4} recent={props.recent} onClose={onClose} onSubmit={onSubmit} />)
  return { onClose, onSubmit, user: userEvent.setup() }
}
const reasonBox = () => screen.getByRole('textbox', { name: t('sh.reason') }) as HTMLInputElement
const submitBtn = () => screen.getByRole('button', { name: t('pn.except') })
const whole = () => screen.getByRole('checkbox', { name: t('sh.sameRule', { n: 4 }) }) as HTMLInputElement

describe('예외 시트', () => {
  test('같은 규칙 모두가 기본으로 켜져 있고 건수가 보인다', () => {
    setup()
    expect(whole().checked).toBe(true)
    expect(screen.getByText(t('sh.sameRule', { n: 4 }))).toBeTruthy()
  })
  test('같은 규칙이 하나뿐이면 체크 칸이 없다', () => {
    setup({ sameRule: 1 })
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
  test('끄고 제출하면 wholeRule 이 false 로 나간다', async () => {
    const { user, onSubmit } = setup()
    await user.type(reasonBox(), '사유')
    await user.click(whole())
    await user.click(submitBtn())
    expect(onSubmit).toHaveBeenCalledWith('사유', false)
  })

  test('직전 사유가 없으면 칩 묶음이 없다', () => {
    setup()
    expect(screen.queryByRole('group', { name: t('sh.recent') })).toBeNull()
    expect(reasonBox().value).toBe('')
  })
  test('직전 사유 칩은 받은 순서대로 최대 3개만 보인다', () => {
    setup({ recent: ['넷', '셋', '둘', '하나'] })
    const chips = screen.getByRole('group', { name: t('sh.recent') }).querySelectorAll('button')
    expect([...chips].map((b) => b.textContent)).toEqual(['넷', '셋', '둘'])
  })
  test('칩을 누르면 사유 칸이 채워지고 입력 칸에 포커스가 돌아와 Enter 로 끝난다', async () => {
    const { user, onSubmit } = setup({ recent: ['지도 라이브러리 요소', '법적 고지'] })
    await user.click(screen.getByRole('button', { name: '법적 고지' }))
    expect(reasonBox().value).toBe('법적 고지')
    expect(document.activeElement).toBe(reasonBox())
    await user.keyboard('{Enter}')
    expect(onSubmit).toHaveBeenCalledWith('법적 고지', true)
  })
  test('가장 최근 사유가 미리 채워져 있어 열자마자 Enter 로 끝난다', async () => {
    const { user, onSubmit } = setup({ recent: ['지도 라이브러리 요소'] })
    expect(reasonBox().value).toBe('지도 라이브러리 요소')
    await user.keyboard('{Enter}')
    expect(onSubmit).toHaveBeenCalledWith('지도 라이브러리 요소', true)
  })
  test('미리 채운 사유는 선택돼 있어 새로 적으면 바뀐다', async () => {
    const { user, onSubmit } = setup({ recent: ['옛 사유'] })
    await user.keyboard('새 사유{Enter}')
    expect(onSubmit).toHaveBeenCalledWith('새 사유', true)
  })
  test('칩은 탭으로 닿는다', async () => {
    const { user } = setup({ recent: ['가', '나'] })
    expect(document.activeElement).toBe(reasonBox())
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '가' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '나' }))
  })

  test('Esc 로 닫히고 제출은 일어나지 않는다', async () => {
    const { user, onClose, onSubmit } = setup()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onSubmit).not.toHaveBeenCalled()
  })
  test('입력 칸에 포커스가 있어 열자마자 바로 적을 수 있고 Enter 로 제출된다', async () => {
    const { user, onSubmit } = setup()
    expect(document.activeElement).toBe(reasonBox())
    await user.keyboard('법적 고지{Enter}')
    expect(onSubmit).toHaveBeenCalledWith('법적 고지', true)
  })
  test('빈 사유는 제출할 수 없다(Enter, 단추 모두)', async () => {
    const { user, onSubmit } = setup()
    expect((submitBtn() as HTMLButtonElement).disabled).toBe(true)
    await user.keyboard('{Enter}')
    await user.type(reasonBox(), '   {Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
