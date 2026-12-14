import { afterEach, describe, expect, test, vi } from 'vitest'
import { samplesFromNodes } from '../profile/figmaSamples'
import { fetchFigmaFrame, figmaHtml, parseFigmaUrl, restToFNode, type RNode } from './rest'

describe('parseFigmaUrl', () => {
  test('design, file, proto 꼴', () => {
    expect(parseFigmaUrl('https://www.figma.com/design/AbC123/Name?node-id=12-34&t=x')).toEqual({ fileKey: 'AbC123', nodeId: '12:34' })
    expect(parseFigmaUrl('https://figma.com/file/AbC123/Name?node-id=1-2')).toEqual({ fileKey: 'AbC123', nodeId: '1:2' })
    expect(parseFigmaUrl('https://www.figma.com/proto/AbC123/Name?node-id=5-6')).toEqual({ fileKey: 'AbC123', nodeId: '5:6' })
    expect(parseFigmaUrl('www.figma.com/design/AbC123/Name?node-id=7-8')).toEqual({ fileKey: 'AbC123', nodeId: '7:8' })
  })
  test('브랜치는 브랜치 키를 쓴다', () => {
    expect(parseFigmaUrl('https://www.figma.com/design/Main1/branch/Br2/Name?node-id=3-4')).toEqual({ fileKey: 'Br2', nodeId: '3:4' })
  })
  test('node-id 없음, 다른 사이트, 이상한 값은 null', () => {
    expect(parseFigmaUrl('https://www.figma.com/design/AbC123/Name')).toBeNull()
    expect(parseFigmaUrl('https://example.com/design/AbC123/Name?node-id=1-2')).toBeNull()
    expect(parseFigmaUrl('https://notfigma.com/design/A/N?node-id=1-2')).toBeNull()
    expect(parseFigmaUrl('https://www.figma.com/board/A/N?node-id=1-2')).toBeNull()
    expect(parseFigmaUrl('')).toBeNull()
    expect(parseFigmaUrl('::::')).toBeNull()
  })
})

const root: RNode = {
  id: '1:1',
  name: 'Card',
  type: 'FRAME',
  absoluteBoundingBox: { width: 360, height: 200 },
  fills: [{ type: 'SOLID', color: { r: 1, g: 1, b: 1, a: 1 } }],
  cornerRadius: 12,
  layoutMode: 'VERTICAL',
  paddingTop: 16,
  paddingRight: 20,
  paddingBottom: 16,
  paddingLeft: 20,
  itemSpacing: 8,
  children: [
    { id: '1:2', type: 'TEXT', characters: '이번 달 지출', style: { fontSize: 15 }, fills: [{ type: 'SOLID', color: { r: 0.0667, g: 0.0667, b: 0.0667, a: 1 } }] },
    { id: '1:3', type: 'RECTANGLE', absoluteBoundingBox: { width: 320, height: 40 }, fills: [{ type: 'SOLID', color: { r: 0.96, g: 0.94, b: 0.9, a: 0.5 }, opacity: 0.5 }], cornerRadius: 20 },
    { id: '1:4', type: 'RECTANGLE', absoluteBoundingBox: { width: 10, height: 10 }, visible: false, fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }] },
  ],
}

describe('restToFNode', () => {
  test('칠, 글자, 간격을 FNode 로 옮긴다', () => {
    const n = restToFNode(root)
    expect(n).toMatchObject({ id: '1:1', width: 360, height: 200, cornerRadius: 12, layoutMode: 'VERTICAL', paddingLeft: 20, itemSpacing: 8 })
    expect(n.children?.[0]).toMatchObject({ type: 'TEXT', characters: '이번 달 지출', fontSize: 15 })
    expect(n.children?.[1].fills).toEqual([{ type: 'SOLID', color: { r: 0.96, g: 0.94, b: 0.9 }, opacity: 0.25 }])
    expect(n.children?.[2].visible).toBe(false)
  })
  test('samplesFromNodes 에 넣으면 값이 나온다', () => {
    const { samples } = samplesFromNodes([restToFNode(root)])
    expect(samples.fonts).toEqual([{ px: 15, weight: 7 }])
    expect(samples.radii).toContain(12)
    expect(samples.spacing).toEqual(expect.arrayContaining([16, 20, 8]))
    expect(samples.colors.length).toBeGreaterThan(0)
  })
})

describe('figmaHtml', () => {
  test('이름을 이스케이프한다', () => {
    expect(figmaHtml('a"<b', 'data:x')).toBe('<img src="data:x" alt="a&quot;&lt;b" style="width:100%;display:block">')
  })
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

afterEach(() => vi.unstubAllGlobals())

describe('fetchFigmaFrame', () => {
  const stub = (f: (url: string) => Response | Promise<Response>) => vi.stubGlobal('fetch', vi.fn((u: string) => Promise.resolve(f(u))))

  test('성공: 노드와 그림 data URL', async () => {
    stub((u) => (u.includes('/nodes') ? json({ nodes: { '1:1': { document: root } } }) : u.includes('/images/') ? json({ images: { '1:1': 'https://img/x.png' } }) : new Response(new Blob(['png'], { type: 'image/png' }))))
    const r = await fetchFigmaFrame('tok', 'AbC', '1:1')
    expect(r.ok && r.name).toBe('Card')
    expect(r.ok && r.imageDataUrl).toMatch(/^data:/)
    expect(r.ok && r.root.id).toBe('1:1')
  })
  test('그림 받기가 막히면 주소 그대로', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((u: string) => (u.startsWith('https://img') ? Promise.reject(new TypeError('cors')) : Promise.resolve(u.includes('/nodes') ? json({ nodes: { '1:1': { document: root } } }) : json({ images: { '1:1': 'https://img/x.png' } })))),
    )
    const r = await fetchFigmaFrame('tok', 'AbC', '1:1')
    expect(r.ok && r.imageUrl).toBe('https://img/x.png')
    expect(r.ok && r.imageDataUrl).toBeUndefined()
  })
  test('토큰은 헤더로만 보낸다', async () => {
    const f = vi.fn(() => Promise.resolve(json({}, 403)))
    vi.stubGlobal('fetch', f)
    await fetchFigmaFrame('secret', 'AbC', '1:1')
    const call = (f.mock.calls as unknown as [string, { headers: Record<string, string> }][])[0]
    expect(call[0]).not.toContain('secret')
    expect(call[1].headers['X-Figma-Token']).toBe('secret')
  })
  test('403, 404, 노드 없음, 토큰 없음, 네트워크', async () => {
    stub(() => json({}, 403))
    expect(await fetchFigmaFrame('bad', 'A', '1:1')).toMatchObject({ ok: false, error: expect.stringContaining('접속 키') })
    stub(() => json({}, 404))
    expect(await fetchFigmaFrame('t', 'A', '1:1')).toMatchObject({ ok: false, error: expect.stringContaining('파일') })
    stub(() => json({ nodes: { '1:1': null } }))
    expect(await fetchFigmaFrame('t', 'A', '1:1')).toMatchObject({ ok: false, error: expect.stringContaining('프레임') })
    expect(await fetchFigmaFrame('  ', 'A', '1:1')).toMatchObject({ ok: false })
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('x'))))
    expect(await fetchFigmaFrame('t', 'A', '1:1')).toMatchObject({ ok: false, error: expect.stringContaining('연결') })
  })
})
