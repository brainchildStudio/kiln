// 표지용 가짜 프레임(로그인 화면). Figma 노드를 평범한 객체로 옮긴 꼴(FNode)
const solid = (hex) => { const n = (i) => parseInt(hex.slice(i, i + 2), 16) / 255; return [{ type: 'SOLID', color: { r: n(1), g: n(3), b: n(5) } }] }
let k = 0
const id = () => `1:${++k}`
export const R = (hex, w, h, o = {}) => ({ id: id(), type: 'RECTANGLE', width: w, height: h, fills: solid(hex), cornerRadius: o.r ?? 0, ...o.x })
export const T = (s, fs, hex) => ({ id: id(), type: 'TEXT', characters: s, fontSize: fs, fills: solid(hex), width: s.length * fs * 0.5, height: fs * 1.3 })
export const F = (hex, w, h, o = {}, children = []) => ({ id: id(), type: 'FRAME', width: w, height: h, fills: solid(hex), cornerRadius: o.r ?? 0, layoutMode: o.pad != null ? 'VERTICAL' : 'NONE', paddingTop: o.pad ?? 0, paddingBottom: o.pad ?? 0, paddingLeft: o.pad ?? 0, paddingRight: o.pad ?? 0, itemSpacing: o.gap ?? 0, children })
