import { chromium } from '/Users/jiyu/Works_jiyu/lab/kiln/node_modules/playwright-core/index.mjs'
import path from 'path'; import { fileURLToPath } from 'url'
const here = path.dirname(fileURLToPath(import.meta.url))
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } })
await p.goto('file://' + here + '/slides.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400)
const names = { cover: '00-cover', s1: '01-score', s2: '02-select-layers', s3: '03-fix', s4: '04-style-code', s5: '05-honest' }
for (const [id, n] of Object.entries(names)) await p.locator('#' + id).screenshot({ path: path.join(here, '..', n + '.png') })
await b.close()
