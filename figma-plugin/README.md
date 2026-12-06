# Kiln for Figma (development)

Select a frame in Figma and see how well it matches your Kiln style: a score, a ratio for color, corners, type size and spacing, and the values that are off. Click a row to select the layers that use that value, then "Use mine" to change them to the nearest value in your style, or "Fix all" for a whole section. One undo (⌘Z) reverts a fix. Values bound to variables or text styles are left as they are.

1. In the Kiln app, open the Style tab and copy "Style code for the Figma plugin".
2. `pnpm figma:build` (writes `figma-plugin/dist/`).
3. Figma desktop: Plugins > Development > Import plugin from manifest, pick `figma-plugin/manifest.json`.
4. Run it, paste the style code, then select a frame.

The plugin reads layer values and changes them only when you fix (fills, strokes, corner radius, font size, auto layout padding and gap). It makes no network requests.

---

Figma 에서 프레임을 고르면 킬른 스타일과 얼마나 맞는지 점수, 칸별 비율(색, 모서리, 글자 크기, 간격), 다른 값을 보여 줍니다. 줄을 누르면 그 값을 쓰는 레이어를 선택하고, 「내 값으로」로 가장 가까운 내 스타일 값으로 바꿉니다. 「모두 고치기」는 칸 하나를 한 번에 고칩니다. ⌘Z 한 번으로 되돌리고, 변수나 글자 스타일에 묶인 값은 그대로 둡니다.

1. 킬른 앱 스타일 탭에서 「Figma 플러그인용 스타일 코드」를 복사합니다.
2. `pnpm figma:build` 로 `figma-plugin/dist/` 를 만듭니다.
3. Figma 데스크톱 앱에서 Plugins > Development > Import plugin from manifest 로 `figma-plugin/manifest.json` 을 고릅니다.
4. 실행해 스타일 코드를 붙여 넣고 프레임을 고릅니다.

레이어 값(칠, 선, 모서리, 글자 크기, 오토 레이아웃 여백과 간격)을 읽고 고치기를 누를 때만 바꾸며, 네트워크 요청은 하지 않습니다.
