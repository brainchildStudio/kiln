# Kiln for Figma (coming soon)

Not released yet. You can build and try it from this repo.

Select a frame and see how well it matches your Kiln style: a score, a ratio per section (color, corners, type size, spacing) and the values that are off. Click a row to select its layers. "Use mine" changes them to the nearest value in your style, and "Fix all" fixes a whole section. One undo (⌘Z) reverts a fix. Values bound to variables or text styles stay as they are.

1. In the Kiln app, open the Style tab and copy "Style code for the Figma plugin".
2. `pnpm figma:build` (writes `figma-plugin/dist/`).
3. Figma desktop: Plugins > Development > Import plugin from manifest, pick `figma-plugin/manifest.json`.
4. Run it, paste the style code, then select a frame.

The plugin reads layer values and changes them only when you fix. It makes no network requests.

---

아직 출시 전입니다(준비 중). 이 레포에서 직접 빌드해 써 볼 수 있습니다.

프레임을 고르면 킬른 스타일과 얼마나 맞는지 점수, 칸별 비율(색, 모서리, 글자 크기, 간격), 다른 값을 보여 줍니다. 줄을 누르면 그 값을 쓰는 레이어가 선택되고, 「내 값으로」는 가장 가까운 내 스타일 값으로 바꿉니다. 「모두 수정」은 칸 하나를 한 번에 고칩니다. ⌘Z 한 번으로 되돌리며, 변수나 글자 스타일에 묶인 값은 그대로 둡니다.

1. 킬른 앱의 스타일 탭에서 「Figma 플러그인용 스타일 코드」를 복사합니다.
2. `pnpm figma:build` 로 `figma-plugin/dist/` 를 만듭니다.
3. Figma 데스크톱 앱에서 Plugins > Development > Import plugin from manifest 로 `figma-plugin/manifest.json` 을 고릅니다.
4. 플러그인을 실행해 스타일 코드를 붙여넣고 프레임을 고릅니다.

레이어 값을 읽고 고칠 때만 바꿉니다. 네트워크 요청은 하지 않습니다.
