// Figma 플러그인 패널. 본체(code.ts)가 넘긴 레이어로 내 스타일과 비교하고, 줄을 누르면 그 레이어를 고르게 한다.
// 계산은 앱과 같은 compareStyle. 화면은 작은 패널이라 React 없이 문자열로 그린다(이벤트는 data-act 하나로 받는다).
import './ui.css'
import '../i18n/all'
import { setLang, t } from '../i18n'
import { compareStyle, paletteOf, pct, type CatKey, type ColorRow, type Compare, type NumRow } from '../profile/compare'
import { colorsOfRow, samplesFromNodes, type FNode, type Refs } from '../profile/figmaSamples'
import { defaultDials, type StyleDials } from '../profile/style'
import { decodeStyle, encodeStyle } from '../profile/styleCode'
import { tokenLabel } from '../profile/tokenName'
import type { FixItem, ToMain, ToUi } from './protocol'

if (/^ko\b/i.test(navigator.language)) setLang('ko')

type Style = { dials: StyleDials; accent: string }
type Result = { cmp: Compare; refs: Refs; count: number; capped: boolean }

const S = {
  style: null as Style | null,
  editing: false,
  draft: '',
  names: [] as string[],
  roots: [] as FNode[],
  reading: false,
  result: null as Result | null,
  cat: null as CatKey | null,
  fold: false,
  picked: null as { key: string; count: number } | null,
  fixing: false,
  note: '',
}

const post = (m: ToMain) => parent.postMessage({ pluginMessage: m }, '*')
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const sevOf = (v: number) => (v >= 85 ? 'ok' : v >= 60 ? 'warn' : 'err')
const CATS: CatKey[] = ['color', 'radius', 'font', 'space']

const I = {
  frame: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3 1v10M9 1v10M1 3h10M1 9h10"/></svg>',
  chev: '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 3.5 5 6.5 8 3.5"/></svg>',
  radius: '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 12V7a5 5 0 0 1 5-5h5"/></svg>',
  font: '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2.5 3.5h9M7 3.5v8"/></svg>',
  space: '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 2v10M12 2v10M4.5 7h5M4.5 7l1.5-1.5M4.5 7 6 8.5M9.5 7 8 5.5M9.5 7 8 8.5"/></svg>',
}

const styleOrDefault = (): Style => S.style ?? { dials: defaultDials(''), accent: '' }

function recompute() {
  if (!S.roots.length || !S.style) {
    S.result = null
    return
  }
  const { samples, refs, count, capped } = samplesFromNodes(S.roots)
  const cmp = compareStyle(samples, S.style.dials, S.style.accent)
  S.result = { cmp, refs, count, capped }
  // 처음 보는 칸: 비율이 가장 낮은 칸
  if (!S.cat || cmp[S.cat].ratio === null) {
    const have = CATS.filter((k) => cmp[k].ratio !== null)
    S.cat = have.length ? have.reduce((a, k) => (cmp[k].ratio! < cmp[a].ratio! ? k : a), have[0]) : 'color'
  }
}

// ── 조각 ──
function ring(v: number) {
  const C = 2 * Math.PI * 40
  return `<div class="ring is-${sevOf(v)}" role="img" aria-label="${v}%"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" class="tr"/><circle cx="50" cy="50" r="40" class="ar" stroke-dasharray="${(C * v) / 100} ${C}" transform="rotate(-90 50 50)"/></svg><b>${v}<small>%</small></b></div>`
}
const dialsList = (d: StyleDials) =>
  [
    [t('sy.hue'), `${d.hue}°`],
    [t('sy.radius'), `${d.radius}px`],
    [t('sy.scale'), `${d.scale}%`],
    [t('sy.unit'), `${d.unit}px`],
  ] as const
function topbar() {
  const chip = S.style && !S.editing ? `<span class="chip-style mono"><span>${esc(encodeStyle(S.style.dials, S.style.accent))}</span><button data-act="edit">${t('fg.change')}</button></span>` : ''
  return `<div class="top"><span class="logo">${t('fg.style')}</span>${chip}</div>`
}
const frameName = () => {
  const name = S.names.length > 1 ? t('fg.more', { name: S.names[0], n: S.names.length - 1 }) : (S.names[0] ?? '')
  return `<div class="fname">${I.frame}<span>${esc(name)}</span></div>`
}
const bar = (title: string, sub: string, btn = '') => `<div class="bar"><div class="t"><b>${esc(title)}</b><span>${esc(sub)}</span></div>${btn}</div>`

// ── 화면 ──
function startView() {
  const code = S.draft.trim()
  const parsed = code ? decodeStyle(code) : null
  const state = !code ? '' : parsed ? `<div class="ok-line"><span aria-hidden="true">✓</span>${t('fg.codeOk')}</div>` : `<div class="err-line" role="alert">${t('fg.codeBad')}</div>`
  const dials = parsed ? `<ul class="dials">${dialsList(parsed.dials).map(([k, v]) => `<li>${k}<b>${v}</b></li>`).join('')}</ul>` : ''
  const back = S.style ? `<button class="btn ghost" data-act="cancel">${t('fg.cancel')}</button>` : ''
  return `${topbar()}<div class="body" style="gap:12px">
<div class="intro"><h2>${t('fg.startTitle')}</h2><p class="sub">${t('fg.startSub')}</p></div>
<textarea id="code" aria-label="${t('fg.codeLabel')}" placeholder="kiln1.h220.r8.s100.u4.mcalm.f1" spellcheck="false">${esc(S.draft)}</textarea>
${state}${dials}
<div class="spacer"></div>
<div class="step"><b>1</b><span>${t('fg.step1')}</span></div>
<div class="step"><b>2</b><span>${t('fg.step2')}</span></div>
<button class="btn prim" data-act="apply" ${parsed ? '' : 'disabled'}>${t('fg.apply')}</button>
<div class="or">${t('fg.or')}</div>
<button class="btn" data-act="default">${t('fg.default')}</button>${back}</div>`
}

function emptyView() {
  const st = styleOrDefault()
  const pal = paletteOf(st.dials, st.accent).filter((p) => p.theme === 'light')
  const strip = pal.filter((_, i) => i % Math.max(1, Math.floor(pal.length / 8)) === 0).slice(0, 8)
  return `${topbar()}<div class="body" style="gap:12px">
<div class="empty"><div class="frame-ico"></div><h2 style="margin-top:8px">${t('fg.emptyTitle')}</h2><p class="sub">${t('fg.emptySub')}</p></div>
<section class="card sumcard"><div class="head"><b>${t('fg.now')}</b><span class="mono" style="color:var(--tx-98)">${esc(encodeStyle(st.dials, st.accent))}</span></div>
<div class="strip" aria-hidden="true">${strip.map((p) => `<i style="background:${p.hex}"></i>`).join('')}</div>
<dl class="vals">${dialsList(st.dials).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</dl>
<button class="btn" data-act="edit">${t('fg.changeStyle')}</button></section></div>
${bar(t('fg.none'), t('fg.layers', { n: 0 }))}`
}

function readingView() {
  return `${topbar()}<div class="body" style="gap:12px">
<section class="card reading" aria-busy="true">${frameName()}<h2>${t('fg.reading')}</h2><p class="sub">${t('fg.readingSub')}</p>
<div class="prog is-wait"><i></i></div></section>
<ul class="tiles" style="opacity:.45">${CATS.map((k) => `<li class="tile"><span>${t(`cmp.cat.${k}`)}</span><b>-</b></li>`).join('')}</ul></div>
${bar(t('fg.frames', { n: S.names.length }), '')}`
}

function colorRow(r: ColorRow, key: string, ids: number) {
  const sel = S.picked?.key === key
  const mark = r.match ? `<em aria-hidden="true" style="background:var(--ok-bg);color:var(--ok)">=</em><span class="sr">${t('cmp.same')}</span>` : `<em aria-hidden="true">≠</em><span class="sr">${t('cmp.differs')}</span>`
  const s = Math.round(r.share * 100)
  return `<li><button class="row${sel ? ' sel' : ''}" aria-pressed="${sel}" data-act="pick" data-key="${key}"><i class="sw" style="background:${r.hex}"></i><span class="v"><b class="mono">${r.hex}</b>${mark}</span><span class="share mono">${s}%<i style="width:${Math.max(2, s * 0.9)}px${r.match ? ';background:var(--ok)' : ''}"></i></span><span class="near"><span class="arr" aria-hidden="true">→</span><i class="sw" style="background:${r.tokenHex}"></i><span class="tk" title="${esc(r.token)}">${esc(tokenLabel(r.token))}</span><span class="mono">${r.tokenHex}</span><span class="n">${t('fg.layers', { n: ids })}</span></span></button></li>`
}
function numRow(cat: Exclude<CatKey, 'color'>, r: NumRow, key: string, ids: number) {
  const sel = S.picked?.key === key
  const v = (n: number) => (n >= 999 ? t('cmp.pill') : `${n}px`)
  const near = r.match ? (cat === 'space' ? t('cmp.gridIn') : t('cmp.stepIn')) : `${cat === 'space' ? t('cmp.gridNear') : t('cmp.stepNear')} ${v(r.snap)}`
  const mark = r.match ? `<em aria-hidden="true" style="background:var(--ok-bg);color:var(--ok)">=</em><span class="sr">${t('cmp.same')}</span>` : `<em aria-hidden="true">≠</em><span class="sr">${t('cmp.differs')}</span>`
  const s = Math.round(r.share * 100)
  return `<li><button class="row${sel ? ' sel' : ''}" aria-pressed="${sel}" data-act="pick" data-key="${key}"><span class="glyph">${I[cat]}</span><span class="v"><b class="mono">${v(r.value)}</b>${mark}</span><span class="share mono">${s}%<i style="width:${Math.max(2, s * 0.9)}px${r.match ? ';background:var(--ok)' : ''}"></i></span><span class="near"><span class="arr" aria-hidden="true">→</span><span class="tk">${near}</span><span class="n">${t('fg.layers', { n: ids })}</span></span></button></li>`
}

/** 줄 key 로 레이어 id 를 찾는다 */
function idsOf(key: string): string[] {
  const res = S.result
  if (!res) return []
  const [cat, val] = key.split(':') as [CatKey, string]
  if (cat === 'color') return colorsOfRow(val, res.cmp.color.rows.map((r) => r.hex), res.refs).ids
  const m = cat === 'radius' ? res.refs.radius : cat === 'font' ? res.refs.font : res.refs.space
  return m[Number(val)] ?? []
}

/** 다른 값 줄 하나를 고치기 한 건으로. 알약 모서리처럼 단계로 옮길 수 없는 값은 null */
function fixOf(key: string): FixItem | null {
  const res = S.result
  if (!res) return null
  const [cat, val] = key.split(':') as [CatKey, string]
  if (cat === 'color') {
    const r = res.cmp.color.rows.find((x) => x.hex === val)
    if (!r || r.match) return null
    const { hexes, ids } = colorsOfRow(val, res.cmp.color.rows.map((x) => x.hex), res.refs)
    return ids.length ? { kind: 'color', ids, from: hexes, to: r.tokenHex } : null
  }
  const r = (res.cmp[cat].rows as NumRow[]).find((x) => x.value === Number(val))
  if (!r || r.match || r.value >= 999 || r.snap >= 999) return null
  const ids = idsOf(key)
  return ids.length ? { kind: cat, ids, from: r.value, to: r.snap } : null
}
const keysOf = (k: CatKey): string[] => (S.result ? (S.result.cmp[k].rows as (ColorRow | NumRow)[]).filter((r) => !r.match).map((r) => (k === 'color' ? `color:${(r as ColorRow).hex}` : `${k}:${(r as NumRow).value}`)) : [])

function runFix(items: FixItem[]) {
  if (!items.length || S.fixing) return
  S.fixing = true
  S.note = ''
  post({ type: 'fix', items, done: t('fg.notify') })
  render()
}

function catNote(c: Compare, k: CatKey) {
  const st = styleOrDefault().dials
  if (k === 'color') {
    const off = Math.round((1 - (c.color.ratio ?? 1)) * 100)
    return off > 0 ? t('cmp.colorNote', { n: off }) : t('cmp.colorAllIn')
  }
  if (k === 'radius') return t('cmp.radiusNote', { r: st.radius, steps: c.steps.radius.map((v) => (v >= 999 ? t('cmp.pill') : v)).join(' ') })
  if (k === 'font') return t('cmp.fontNote', { steps: c.steps.font.join(' ') })
  return t('cmp.spaceNote', { u: c.steps.unit })
}

function resultView() {
  const res = S.result!
  const c = res.cmp
  const score = c.score
  const k = S.cat ?? 'color'
  const cat = c[k]
  const rowsOf = (match: boolean) =>
    (cat.rows as (ColorRow | NumRow)[])
      .filter((r) => r.match === match)
      .map((r) => {
        const key = k === 'color' ? `color:${(r as ColorRow).hex}` : `${k}:${(r as NumRow).value}`
        const n = idsOf(key).length
        return k === 'color' ? colorRow(r as ColorRow, key, n) : numRow(k, r as NumRow, key, n)
      })
      .join('')
  const offRows = rowsOf(false)
  const okRows = S.fold ? rowsOf(true) : ''
  const fold = cat.ok ? `<button class="fold" data-act="fold" aria-expanded="${S.fold}"><span style="transform:rotate(${S.fold ? 0 : -90}deg);display:flex">${I.chev}</span>${S.fold ? t('fg.foldHide') : t('fg.foldShow', { n: cat.ok })}</button>` : ''
  const section = cat.rows.length
    ? `<section class="sec"><header><h3>${t(`cmp.cat.${k}`)}</h3><span class="chips"><span class="chip ok">${t('cmp.ok', { n: cat.ok })}</span><span class="chip warn">${t('cmp.off', { n: cat.off })}</span>${keysOf(k).some((x) => fixOf(x)) ? `<button class="btn sm" data-act="fixall" ${S.fixing ? 'disabled' : ''}>${S.fixing ? t('fg.fixing') : t('fg.fixAll')}</button>` : ''}</span><span class="note">${esc(catNote(c, k))}</span></header><ul>${offRows || (cat.off ? '' : `<li class="fold" style="cursor:default">${t('fg.allOk')}</li>`)}${okRows}</ul>${fold}</section>`
    : `<section class="sec"><header><h3>${t(`cmp.cat.${k}`)}</h3><span class="note">${t('cmp.empty')}</span></header></section>`
  const tiles = CATS.map((key) => {
    const v = pct(c[key].ratio)
    const on = key === k
    const few = v !== null && !c[key].enough
    return `<li><button class="tile ${v === null ? '' : few ? 'is-few' : `is-${sevOf(v)}`}${on ? ' on' : ''}" aria-pressed="${on}" data-act="cat" data-cat="${key}" style="width:100%"${few ? ` title="${esc(t('cmp.fewTip', { n: c[key].count, m: c[key].min }))}"` : ''}><span>${t(`cmp.cat.${key}`)}</span><b>${v === null ? '-' : few ? t('cmp.few') : `${v}%`}</b></button></li>`
  }).join('')
  const head =
    score === null
      ? `<div class="card topc"><div class="head3">${frameName()}<h2>${t(c.sparse ? 'cmp.headFew' : 'cmp.headNone')}</h2></div></div>`
      : `<div class="card topc">${ring(score)}<div class="head3">${frameName()}<h2>${t('cmp.head', { n: score })}</h2><p>${t('cmp.sum', { n: c.ok + c.off, m: c.ok })}</p></div></div>`
  const one = S.picked ? fixOf(S.picked.key) : null
  const foot = S.picked
    ? bar(t('fg.selected', { n: S.picked.count }), t('fg.selectedSub'), `${one ? `<button class="btn sm prim" data-act="fixone" ${S.fixing ? 'disabled' : ''}>${S.fixing ? t('fg.fixing') : t('fg.fixOne')}</button>` : ''}<button class="btn sm" data-act="back" style="margin-left:${one ? '0' : 'auto'}">${t('fg.back')}</button>`)
    : bar(t('fg.frames', { n: S.names.length }), S.note || (res.capped ? t('fg.capped', { n: res.count }) : t('fg.read', { n: res.count })), `<button class="btn sm" data-act="refresh">${t('cmp.recheck')}</button>`)
  return `${topbar()}<div class="body scroll">${head}<ul class="tiles" aria-label="${t('cmp.tiles')}">${tiles}</ul>${section}</div>${foot}`
}

const app = document.getElementById('app')!
function render() {
  const focus = (document.activeElement as HTMLElement | null)?.id
  const caret = (document.getElementById('code') as HTMLTextAreaElement | null)?.selectionStart
  const html = !S.style || S.editing ? startView() : S.reading ? readingView() : S.roots.length && S.result ? resultView() : emptyView()
  app.innerHTML = `<div class="panel">${html}</div>`
  if (focus === 'code') {
    const ta = document.getElementById('code') as HTMLTextAreaElement | null
    ta?.focus()
    if (ta && caret !== undefined) ta.setSelectionRange(caret, caret)
  }
}

function setStyle(s: Style) {
  S.style = s
  S.editing = false
  S.picked = null
  post({ type: 'save-style', code: encodeStyle(s.dials, s.accent) })
  recompute()
  render()
}

app.addEventListener('input', (e) => {
  const el = e.target as HTMLTextAreaElement
  if (el.id !== 'code') return
  S.draft = el.value
  render()
})
app.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')
  if (!b || (b as HTMLButtonElement).disabled) return
  const act = b.dataset.act
  if (act === 'apply') {
    const p = decodeStyle(S.draft)
    if (p) setStyle(p)
  } else if (act === 'default') setStyle({ dials: defaultDials(''), accent: '' })
  else if (act === 'edit') {
    S.editing = true
    S.draft = S.style ? encodeStyle(S.style.dials, S.style.accent) : ''
    render()
  } else if (act === 'cancel') {
    S.editing = false
    render()
  } else if (act === 'cat') {
    S.cat = b.dataset.cat as CatKey
    S.fold = false
    render()
  } else if (act === 'fold') {
    S.fold = !S.fold
    render()
  } else if (act === 'pick') {
    const key = b.dataset.key!
    if (S.picked?.key === key) return back()
    const ids = idsOf(key)
    if (!ids.length) return
    S.picked = { key, count: ids.length }
    post({ type: 'select', ids })
    render()
  } else if (act === 'back') back()
  else if (act === 'refresh') post({ type: 'refresh' })
  else if (act === 'fixall') runFix(keysOf(S.cat ?? 'color').map(fixOf).filter((x): x is FixItem => !!x))
  else if (act === 'fixone' && S.picked) {
    const it = fixOf(S.picked.key)
    if (it) runFix([it])
  }
})

function back() {
  S.picked = null
  post({ type: 'select', ids: S.roots.map((r) => r.id) })
  render()
}

let noteTimer = 0
window.onmessage = (e: MessageEvent) => {
  const m = (e.data as { pluginMessage?: ToUi }).pluginMessage
  if (!m) return
  if (m.type === 'style') {
    const p = m.code ? decodeStyle(m.code) : null
    S.style = p
    recompute()
  } else if (m.type === 'reading') {
    S.names = m.names
    S.reading = true
  } else if (m.type === 'selection') {
    S.reading = false
    S.names = m.names
    S.roots = m.roots
    S.picked = null
    recompute()
  } else if (m.type === 'selected') {
    if (S.picked) S.picked.count = m.count
  } else if (m.type === 'fixed') {
    S.fixing = false
    S.picked = null
    S.note = [m.changed ? t('fg.fixedN', { n: m.changed }) : t('fg.fixedNone'), m.skipped ? t('fg.fixedSkip', { n: m.skipped }) : ''].filter(Boolean).join('. ')
    clearTimeout(noteTimer)
    noteTimer = window.setTimeout(() => {
      S.note = ''
      render()
    }, 6000)
  }
  render()
}

render()
post({ type: 'ready' })
