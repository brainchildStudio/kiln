# Kiln for Figma: community listing

Submit from the Figma desktop app (Plugins > Manage plugins > Publish). Images are in this folder.

## Name

Kiln

## Tagline (100 characters max)

Check any frame against your style. Free, no library needed.

(59 characters)

## Description (English)

Free plan, no library needed: see how well any frame matches your own style, the one you set in Kiln or write in DESIGN.md.

Select a frame and Kiln reads its layers and shows:

- One score for the whole frame.
- A ratio for each section: color, corners, type size and spacing.
- The values that are off, biggest first, with the nearest value in your style.

Click a row to select every layer that uses that value on the canvas. Then press "Use mine" to change them to the nearest value in your style, or "Fix all" to fix a whole section. One undo (Cmd+Z) reverts a fix. Values bound to variables or text styles are left alone.

How it works
1. In the Kiln app, open the Style tab and copy "Style code for the Figma plugin".
2. Run the plugin and paste the code once. It is remembered.
3. Select a frame.

Honest by design: when a section has too few samples to judge, Kiln says "Too few samples" instead of showing a made-up percentage.

Kiln is a free workbench for designers who use AI. The plugin works on its own and needs no account.

Support: hello@brainchild.works

## 설명 (한국어)

무료 플랜에서, 라이브러리 없이, 내 DESIGN.md·스타일과 얼마나 맞는지 확인합니다.

프레임을 고르면 킬른이 레이어를 읽고 아래를 보여 줍니다.

- 프레임 전체 점수 하나
- 칸별 비율: 색, 모서리, 글자 크기, 간격
- 다른 값(큰 것부터)과 내 스타일에서 가장 가까운 값

줄을 누르면 그 값을 쓰는 레이어가 캔버스에서 모두 선택됩니다. 「내 값으로」를 누르면 가장 가까운 내 스타일 값으로 바꾸고, 「모두 고치기」는 칸 하나를 한 번에 고칩니다. 고친 뒤 Cmd+Z 한 번으로 되돌릴 수 있고, 변수나 글자 스타일에 묶인 값은 건드리지 않습니다.

사용 방법
1. 킬른 앱의 Style 탭에서 「Figma 플러그인용 스타일 코드」를 복사합니다.
2. 플러그인을 실행해 코드를 한 번 붙여 넣습니다. 기억해 둡니다.
3. 프레임을 고릅니다.

표본이 모자란 칸은 퍼센트를 지어내지 않고 「표본 부족」이라고 알려 줍니다.

킬른은 AI를 쓰는 디자이너를 위한 무료 작업대입니다. 이 플러그인은 계정 없이 단독으로 쓸 수 있습니다.

문의: hello@brainchild.works

## Tags

design system, design tokens, lint, audit, consistency, DESIGN.md, style guide, QA

(Category: pick the closest of Figma's list, such as "Design systems" or "Developer tools".)

## Support contact

hello@brainchild.works

## Privacy

- No network requests. The manifest sets `networkAccess` to none, so Figma should not show "Unknown network access".
- The plugin reads layer values in the selected frame only (fills, strokes, corner radius, font size, auto layout padding and gap, and the layer names it needs to select them).
- It changes the file only when you press "Use mine" or "Fix all". Nothing else is written.
- The style code you paste is kept on your machine through Figma's local plugin storage. Nothing is sent anywhere.
- No account, no analytics, no tracking.

## Review notes: how Kiln differs from Figma's own "Check designs"

(Paste into the review notes field if asked, or keep for a rejection reply.)

1. Check designs needs an Organization, Enterprise, Education or Government plan and a published variable library. Kiln works on any plan, including Free, with no library.
2. Check designs suggests variables from your library. Kiln compares against a style you define outside the file (Kiln app or DESIGN.md), so it also fits files with no variables at all.
3. Kiln gives a match score and a per-section ratio (color, corners, type size, spacing), not only a list of suggestions, and says so when there are too few samples to judge.

## Image list

| File | Use |
|---|---|
| `icon-128.png` | Plugin icon, 128 x 128 |
| `00-cover.png` | Cover (thumbnail), 1920 x 1080 |
| `01-score.png` | Carousel 1: score and per-section ratios |
| `02-select-layers.png` | Carousel 2: row click selects layers |
| `03-fix.png` | Carousel 3: Use mine and Fix all |
| `04-style-code.png` | Carousel 4: paste the style code |
| `05-honest.png` | Carousel 5: "Too few samples" |

The panel in the images is the real built plugin UI (`figma-plugin/dist/ui.html`) driven with sample data. The Figma canvas, frame and app Style tab are mock-ups. Re-make with `pnpm figma:build`, then `node figma-plugin/community/src/capture.mjs` and `node figma-plugin/community/src/render.mjs`.

## Submit checklist

- [ ] `manifest.json`: replace `"id": "kiln-style-check-dev"`. Figma issues the real id on first publish; paste it in, then rebuild. (Do not edit it before.)
- [ ] `manifest.json`: `networkAccess` is `{"allowedDomains": ["none"]}`. Keep it.
- [ ] Name the plugin "Kiln" in the publish form (manifest `name` already matches).
- [ ] Run `pnpm figma:build` so `figma-plugin/dist/` is fresh, and run the plugin once in Figma desktop: paste a code, select a frame, fix one row, press Cmd+Z.
- [ ] Check with no selection, with a very large frame, and with text that uses a missing font (no developer-style error text should appear).
- [ ] Confirm 2FA is on for the publishing Figma account, and publish from the desktop app.
- [ ] Upload `icon-128.png`, `00-cover.png` as the cover, and `01` to `05` as the carousel, in order.
- [ ] Paste the tagline, description, tags, support email and privacy text above. Add a link to setup docs (the README in the repo or the landing page) because review asks for install instructions.
- [ ] Pick the plugin category and set it free.
- [ ] Review takes up to 2 weeks. A big update later means a re-review.
