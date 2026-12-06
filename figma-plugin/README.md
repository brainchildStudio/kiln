# Kiln for Figma (development)

Select a frame in Figma and see how well it matches your Kiln style: a score, a ratio for color, corners, type size and spacing, and the values that are off. Click a row to select the layers that use that value.

1. In the Kiln app, open the Style tab and copy "Style code for the Figma plugin".
2. `pnpm figma:build` (writes `figma-plugin/dist/`).
3. Figma desktop: Plugins > Development > Import plugin from manifest, pick `figma-plugin/manifest.json`.
4. Run it, paste the style code, then select a frame.

The plugin reads layer values only (fills, strokes, corner radius, font size, auto layout padding and gap). It makes no network requests.

---

Figma 에서 프레임을 고르면 킬른 스타일과 얼마나 맞는지 점수, 칸별 비율(색, 모서리, 글자 크기, 간격), 다른 값을 보여 줍니다. 줄을 누르면 그 값을 쓰는 레이어를 선택합니다.

1. 킬른 앱 스타일 탭에서 「Figma 플러그인용 스타일 코드」를 복사합니다.
2. `pnpm figma:build` 로 `figma-plugin/dist/` 를 만듭니다.
3. Figma 데스크톱 앱에서 Plugins > Development > Import plugin from manifest 로 `figma-plugin/manifest.json` 을 고릅니다.
4. 실행해 스타일 코드를 붙여 넣고 프레임을 고릅니다.

레이어 값(칠, 선, 모서리, 글자 크기, 오토 레이아웃 여백과 간격)만 읽고, 네트워크 요청은 하지 않습니다.
