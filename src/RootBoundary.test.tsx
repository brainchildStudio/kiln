// @vitest-environment jsdom
import { lazy, Suspense } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { t } from './i18n'
import { RootBoundary } from './RootBoundary'

afterEach(cleanup)

function Boom(): never {
  throw new Error('렌더 실패')
}

describe('최상위 에러 경계', () => {
  test('그리는 중 에러가 나면 흰 화면 대신 안내와 새로고침 버튼', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onReload = vi.fn()
    render(
      <RootBoundary onReload={onReload}>
        <Boom />
      </RootBoundary>,
    )
    expect(screen.getByRole('alert').textContent).toContain(t('boot.title'))
    await userEvent.click(screen.getByRole('button', { name: t('boot.reload') }))
    expect(onReload).toHaveBeenCalledTimes(1)
  })
  test('lazy 조각을 받지 못해도 같은 안내', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Late = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))
    render(
      <RootBoundary>
        <Suspense fallback={null}>
          <Late />
        </Suspense>
      </RootBoundary>,
    )
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('button', { name: t('boot.reload') })).toBeTruthy()
  })
  test('에러가 없으면 그대로 그린다', () => {
    render(
      <RootBoundary>
        <p>ok</p>
      </RootBoundary>,
    )
    expect(screen.getByText('ok')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
