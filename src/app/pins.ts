// 미리보기 위 핀 배치. 같은 요소(또는 모서리가 12px 안)의 위반을 한 무더기로 묶고,
// 무더기마다 핀 하나를 요소 모서리 바깥쪽에 놓는다. 화면과 무관한 순수 계산이다.

export type Rect = [number, number, number, number]

export interface PinInput {
  n: number
  severity: 'error' | 'warn' | string
  ruleId: string
  el: number | null
}

export interface Cluster<T extends PinInput = PinInput> {
  /** 무더기에 든 위반(번호 순) */
  members: T[]
  /** 대표 위반: 초점, 없으면 열린 규칙, 없으면 가장 심각한 것 */
  rep: T
  /** 무더기를 이루는 요소들 중 기준이 되는 요소의 사각형 */
  rect: Rect
}

export interface PlacedPin<T extends PinInput = PinInput> extends Cluster<T> {
  key: string
  x: number
  y: number
  w: number
  h: number
  /** 핀이 요소의 오른쪽 모서리 쪽인가 왼쪽 쪽인가 */
  side: 'right' | 'left'
}

export const MERGE_PX = 12
const GAP = 2
const EDGE = 2
const OVERLAP = 4
const PIN_H = 20

const anchor = (r: Rect): [number, number] => [r[0] + r[2], r[1]]

/** 위반을 요소별로 모으고, 오른쪽 위 모서리가 mergePx 안인 요소끼리 한 무더기로 합친다 */
export function clusterPins<T extends PinInput>(
  findings: T[],
  rects: Record<string, Rect>,
  focus: number | null,
  openRule?: string,
  mergePx = MERGE_PX,
): Cluster<T>[] {
  const els = new Map<number, T[]>()
  for (const f of findings) {
    if (f.el === null || !rects[f.el]) continue
    els.set(f.el, [...(els.get(f.el) ?? []), f])
  }
  const ids = [...els.keys()]
  const parent = new Map(ids.map((i) => [i, i]))
  const find = (i: number): number => {
    let p = parent.get(i)!
    while (p !== parent.get(p)!) p = parent.get(p)!
    parent.set(i, p)
    return p
  }
  for (let a = 0; a < ids.length; a++) {
    for (let b = a + 1; b < ids.length; b++) {
      const [ax, ay] = anchor(rects[ids[a]])
      const [bx, by] = anchor(rects[ids[b]])
      if (Math.abs(ax - bx) <= mergePx && Math.abs(ay - by) <= mergePx) parent.set(find(ids[b]), find(ids[a]))
    }
  }
  const groups = new Map<number, number[]>()
  for (const i of ids) groups.set(find(i), [...(groups.get(find(i)) ?? []), i])

  const rank = (f: T) => (f.n === focus ? 0 : 4) + (openRule && f.ruleId === openRule ? 0 : 2) + (f.severity === 'error' ? 0 : 1)
  return [...groups.values()].map((elIds) => {
    const members = elIds.flatMap((i) => els.get(i)!).sort((a, b) => a.n - b.n)
    const rep = [...members].sort((a, b) => rank(a) - rank(b) || a.n - b.n)[0]
    return { members, rep, rect: rects[rep.el!] }
  })
}

/** 핀 칸 크기. 초점·열림 여부와 무관하게 고정해 초점이 바뀌어도 배치가 흔들리지 않는다 */
export function pinSize(c: Pick<Cluster, 'rep' | 'members'>): [number, number] {
  const num = Math.max(PIN_H, 8 + String(c.rep.n).length * 7)
  const tail = c.members.length > 1 ? 8 + String(c.members.length - 1).length * 6 + 2 : 0
  return [num + tail, PIN_H]
}

const hit = (a: Rect, b: Rect) => a[0] < b[0] + b[2] + GAP && b[0] < a[0] + a[2] + GAP && a[1] < b[1] + b[3] + GAP && b[1] < a[1] + a[3] + GAP

/**
 * 무더기마다 핀 자리를 정한다. 요소 모서리 바깥쪽(위 오른쪽, 안 되면 위 왼쪽, 그다음 아래쪽)을
 * 먼저 보고, 이미 놓은 핀과 겹치면 모서리를 따라 옆으로 밀고, 그래도 안 되면 아래로 민다.
 * 프레임(width x height) 밖으로는 나가지 않는다.
 */
export function placePins<T extends PinInput>(clusters: Cluster<T>[], width: number, height: number): PlacedPin<T>[] {
  const order = [...clusters].sort((a, b) => a.rep.n - b.rep.n)
  const placed: PlacedPin<T>[] = []
  const boxes: Rect[] = []
  const clampX = (x: number, w: number) => Math.min(Math.max(x, EDGE), Math.max(width - w - EDGE, EDGE))
  const inY = (y: number, h: number) => y >= EDGE && y + h <= height - EDGE

  for (const c of order) {
    const [w, h] = pinSize(c)
    const [rx, ry, rw, rh] = c.rect
    const cands: { x: number; y: number; side: 'right' | 'left' }[] = []
    const top = ry - h + OVERLAP
    const bottom = ry + rh - OVERLAP
    for (let k = 0; k < 4; k++) cands.push({ x: rx + rw - w + OVERLAP - k * (w + GAP), y: top, side: 'right' })
    cands.push({ x: rx - OVERLAP, y: top, side: 'left' })
    cands.push({ x: rx + rw - w + OVERLAP, y: bottom, side: 'right' })
    cands.push({ x: rx - OVERLAP, y: bottom, side: 'left' })
    let pick: { x: number; y: number; side: 'right' | 'left' } | undefined
    for (const cd of cands) {
      const x = clampX(cd.x, w)
      if (!inY(cd.y, h)) continue
      if (boxes.some((b) => hit([x, cd.y, w, h], b))) continue
      pick = { ...cd, x }
      break
    }
    if (!pick) {
      // 자리가 없다: 첫 후보를 프레임 안으로 끌어들인 뒤 겹치지 않을 때까지 아래로 민다
      const f = cands[0]
      let y = Math.min(Math.max(f.y, EDGE), Math.max(height - h - EDGE, EDGE))
      const x = clampX(f.x, w)
      for (let i = 0; i < 40 && boxes.some((b) => hit([x, y, w, h], b)); i++) y = Math.min(y + h + GAP, Math.max(height - h - EDGE, EDGE))
      pick = { x, y, side: f.side }
    }
    boxes.push([pick.x, pick.y, w, h])
    placed.push({ ...c, key: String(c.rep.n), x: pick.x, y: pick.y, w, h, side: pick.side })
  }
  return placed
}
