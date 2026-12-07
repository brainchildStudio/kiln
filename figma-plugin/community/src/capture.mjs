// 실제 플러그인 패널(figma-plugin/dist/ui.html)을 헤드리스로 띄워 상태별로 캡처한다. 먼저 pnpm figma:build.
import { chromium } from '/Users/jiyu/Works_jiyu/lab/kiln/node_modules/playwright-core/index.mjs'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { R, T, F } from './tree.mjs'
const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, 'panels'); fs.mkdirSync(out, { recursive: true })
const html = fs.readFileSync(path.join(here, '../../dist/ui.html'), 'utf8')
const CODE = 'kiln1.h220.r8.s100.u4.mcalm.f1'
const ST = (hex) => [{ type: 'SOLID', color: { r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 } }]

// 로그인 화면. 일부러 내 스타일에서 벗어난 값을 섞었다
export const loginTree = () => {
  const root = F('#E8EEF9', 360, 780, { pad: 20, gap: 16 }, [
    F('#4A7BE0', 320, 190, { pad: 20, gap: 8, r: 16 }, [T('Welcome back', 28, '#FFFFFF'), T('Sign in to keep going', 15, '#E8EEF9')]),
    F('#FFFFFF', 320, 52, { pad: 16, r: 8 }, [T('Email', 13, '#8B93A1')]),
    F('#FFFFFF', 320, 52, { pad: 16, r: 8 }, [T('Password', 13, '#8B93A1')]),
    F('#4A7BE0', 320, 52, { pad: 16, r: 8 }, [T('Sign in', 16, '#FFFFFF')]),
    F('#FFFFFF', 320, 120, { pad: 16, gap: 8, r: 12 }, [T('Forgot your password?', 14, '#8B93A1'), R('#F25C3B', 90, 26, { r: 6 })]),
  ])
  root.name = 'Home / Login'
  return root
}
// 표본이 모자란 프레임(칸 하나가 몇 개 안 되는 경우)
export const sparseTree = () => F('#E8EEF9', 360, 640, { pad: 20, gap: 16 }, [R('#4A7BE0', 320, 48, { r: 10 }), T('Hi', 28, '#1B2330')])

export async function openPanel(browser, { w = 340, h = 640, light = false } = {}) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  await p.setContent(`<body style="margin:0;background:#1b1b1b"><iframe id=f style="width:${w}px;height:${h}px;border:0;display:block"></iframe></body>`)
  const st = { root: null }
  await p.exposeFunction('__post', (m) => {
    // 부모 쪽 흉내: 선택은 개수를 돌려주고, 고치기는 트리를 바꿔 다시 보낸다
    if (m.type === 'select') send({ type: 'selected', count: m.ids.length })
    if (m.type === 'fix') {
      let changed = 0
      const hit = (it, n) => it.ids.includes(n.id)
      const walk = (n) => {
        for (const it of m.items) if (hit(it, n)) {
          if (it.kind === 'color') { for (const key of ['fills', 'strokes']) if (Array.isArray(n[key]) && n[key][0]) n[key] = ST(it.to) }
          if (it.kind === 'radius') n.cornerRadius = it.to
          if (it.kind === 'font') n.fontSize = it.to
          if (it.kind === 'space') for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'itemSpacing']) if (n[k] === it.from) n[k] = it.to
          changed++
        }
        n.children?.forEach(walk)
      }
      walk(st.root)
      send({ type: 'fixed', changed, skipped: 0 }).then(() => send({ type: 'selection', id: 9, names: [st.root.name], roots: [st.root] }))
    }
  })
  const send = (m) => p.evaluate((m) => document.getElementById('f').contentWindow.postMessage({ pluginMessage: m }, '*'), m)
  await p.evaluate((src) => {
    window.addEventListener('message', (e) => { if (e.data && e.data.pluginMessage) window.__post(e.data.pluginMessage) })
    document.getElementById('f').srcdoc = src
  }, html)
  await p.waitForTimeout(500)
  const fr = p.frames()[1]
  if (light) await fr.evaluate(() => document.documentElement.classList.add('figma-light'))
  return {
    p, fr, send,
    async show(root) { st.root = root; await send({ type: 'selection', id: 1, names: [root.name ?? 'Frame'], roots: [root] }); await p.waitForTimeout(250) },
    async shot(name) { await p.waitForTimeout(250); await p.locator('#f').screenshot({ path: path.join(out, name + '.png') }) },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const b = await chromium.launch()
  // 1 처음: 스타일 붙여 넣기
  { const o = await openPanel(b); await o.send({ type: 'style', code: '' }); await o.p.waitForTimeout(200)
    await o.fr.evaluate(() => document.querySelector('[data-act=edit]')?.click())
    await o.fr.fill('#code', CODE); await o.shot('paste'); await o.p.close() }
  // 2 결과
  { const o = await openPanel(b); await o.send({ type: 'style', code: CODE }); await o.show(loginTree()); await o.fr.evaluate(() => document.querySelector('[data-cat=color]').click()); await o.shot('result')
    // 3 줄 누름
    await o.fr.evaluate(() => document.querySelector('[data-act=pick]').click()); await o.shot('picked')
    // 4 모두 고치기
    await o.fr.evaluate(() => document.querySelector('[data-act=back]').click())
    await o.fr.evaluate(() => document.querySelector('[data-cat=color]').click())
    await o.fr.evaluate(() => document.querySelector('[data-act=fixall]').click()); await o.p.waitForTimeout(500); await o.fr.evaluate(() => document.querySelector('[data-cat=color]').click()); await o.shot('fixed')
    console.log(await o.fr.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ')))
    await o.p.close() }
  // 5 표본 부족
  { const o = await openPanel(b); await o.send({ type: 'style', code: CODE }); await o.show(sparseTree()); await o.shot('sparse'); await o.p.close() }
  await b.close()
}
