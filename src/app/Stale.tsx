import { useEffect, useState } from 'react'
import { DB_STALE_EVENT, open } from '../store/db'
import './sb.css'

/** 저장소 알림 띠. 다른 탭이 저장소 판을 올려 이 연결이 닫혔거나, 저장소를 열지 못했을 때 이유와 할 일을 보인다 */
export function StoreBanner() {
  const [note, setNote] = useState<{ kind: 'stale' | 'blocked'; text: string } | null>(null)
  useEffect(() => {
    const stale = () => setNote({ kind: 'stale', text: '다른 탭에서 킬른이 새 판으로 올라가 이 탭의 저장 연결이 닫힘. 새로고침 후 이어서 작업.' })
    window.addEventListener(DB_STALE_EVENT, stale)
    open().catch((e: unknown) => setNote({ kind: 'blocked', text: e instanceof Error ? e.message : '저장소를 열지 못함.' }))
    return () => window.removeEventListener(DB_STALE_EVENT, stale)
  }, [])
  if (!note) return null
  return (
    <div className="k-stale" role="alert" data-kind={note.kind}>
      <span>{note.text}</span>
      <button type="button" onClick={() => window.location.reload()}>
        새로고침
      </button>
    </div>
  )
}
