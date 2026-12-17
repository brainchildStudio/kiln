# Kiln

AI drafts it. Kiln finishes it.

Kiln is a browser workbench for designers who use AI. Paste a screen made by AI, and Kiln lists what to fix against your style and fixes the safe ones with one button. When nothing is left to fix, fire (finalize) the version and export it.

- Landing: https://kiln.brainchild.studio
- App: https://app.kiln.brainchild.studio
- No sign-in. Your AI key is stored only in your browser, and data stays on your device.

> The CLI, MCP server, and PR check moved to [Fettle](https://fettle.brainchild.studio) ([GitHub](https://github.com/brainchildStudio/harness)). Kiln is now frozen: the web app and landing page stay as they are, and no new features are planned.

## Run locally

```bash
pnpm install
pnpm dev     # dev server
pnpm test    # tests (vitest)
pnpm build   # type check and production build
```

## Layout

- `src/` the app (React, TypeScript, Vite)
  - `agent/` AI adapters (Anthropic, OpenAI)
  - `fire/` firing a version and the export bundle
  - `lint/vendor/` the style checker, copied from a sibling project (see its README). The rules are frozen at the 12-04 harness version. For the latest rules, use Fettle
  - `profile/`, `store/`, `i18n/`, `app/`, `design/`, `wire/`
- `landing/` the static landing page
- `docs/` decisions and screenshots
- `LICENSES/` font licenses

## License

MIT, see `LICENSE`. The landing page bundles Pretendard and Plus Jakarta Sans, both under the SIL Open Font License 1.1 (`LICENSES/`). The app uses the npm package `pretendard`, which ships its own license inside the package.

---

# 킬른 (Kiln)

AI가 초안을 쓰고, 킬른이 마무리합니다.

킬른은 AI를 쓰는 디자이너를 위한 브라우저 작업대입니다. AI가 만든 화면을 붙여넣으면 내 스타일과 다른 곳을 찾아 알려 주고, 안전한 곳은 버튼 하나로 고칩니다. 고칠 곳이 없으면 그 버전을 굽고(확정) 내보냅니다.

- 소개 페이지: https://kiln.brainchild.studio
- 앱: https://app.kiln.brainchild.studio
- 로그인이 없습니다. AI 키는 이 브라우저에만 저장하고, 데이터도 기기에 남습니다.

> CLI·MCP·PR 검사는 [Fettle](https://fettle.brainchild.studio)로 옮겼어요([GitHub](https://github.com/brainchildStudio/harness)). 킬른은 지금 동결 상태예요. 웹 앱과 소개 페이지는 그대로 두고, 새 기능은 넣지 않아요.

## 로컬 실행

```bash
pnpm install
pnpm dev     # 개발 서버
pnpm test    # 테스트(vitest)
pnpm build   # 타입 검사와 빌드
```

## 폴더

- `src/` 앱 본체(React, TypeScript, Vite)
  - `agent/` AI 연결(Anthropic, OpenAI)
  - `fire/` 버전 굽기와 내보내기 묶음
  - `lint/vendor/` 스타일 검사기. 같은 작성자의 다른 프로젝트에서 복사함(폴더 안 README 참고). 점검 규칙은 12-04 하네스 판에 멈춰 있어요. 최신 규칙은 Fettle
  - `profile/`, `store/`, `i18n/`, `app/`, `design/`, `wire/`
- `landing/` 정적 소개 페이지
- `docs/` 결정 기록과 화면 이미지
- `LICENSES/` 글꼴 라이선스

## 라이선스

MIT, `LICENSE` 참고. 소개 페이지에는 Pretendard와 Plus Jakarta Sans를 함께 담았고, 둘 다 SIL Open Font License 1.1입니다(`LICENSES/`). 앱은 npm 패키지 `pretendard`를 쓰며, 그 라이선스는 패키지 안에 들어 있습니다.
