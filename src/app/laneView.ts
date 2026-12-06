// AI 탭에서 새 판이 생긴 뒤 나란히 볼 판 id 를 정한다. 순수 함수라 시험할 수 있다.
import type { Provider } from '../store/db'

type Done = { s: 'done'; versionId: string } | { s: string }

/**
 * 순서는 anthropic, openai. 이번에 새로 만든 판이 먼저고, 없으면 지난번에 만든 판을 같이 보인다.
 * 지난번 판이 그 사이 지워졌으면(exists 가 거짓) 빼서 빈 화면을 막는다.
 */
export function laneView(order: Provider[], fresh: ReadonlyMap<Provider, string>, lanes: Record<Provider, Done>, exists: (id: string) => boolean): string[] {
  return order.flatMap((p) => {
    const l = lanes[p]
    const prev = l.s === 'done' ? (l as { versionId: string }).versionId : undefined
    const id = fresh.get(p) ?? prev
    return id && (fresh.has(p) || exists(id)) ? [id] : []
  })
}
