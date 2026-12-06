# Kiln

AI drafts it. Kiln finishes it.

Kiln is a browser workbench for designers who use AI. You hand a screen to Claude or GPT, Kiln checks every draft against your style guide, and anything that is off goes back to be fixed. When no violations are left, you fire the version and export it.

- Landing: https://kiln.brainchild.studio
- App: https://app.kiln.brainchild.studio
- No sign-in. Your API key is stored only in your browser (bring your own key), and data stays on your device.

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
  - `lint/vendor/` the style checker, copied from a sibling project (see its README)
  - `profile/`, `store/`, `i18n/`, `app/`, `design/`, `wire/`
- `landing/` the static landing page
- `docs/` decisions and screenshots
- `LICENSES/` font licenses

## License

MIT, see `LICENSE`. The landing page bundles Pretendard and Plus Jakarta Sans, both under the SIL Open Font License 1.1 (`LICENSES/`). The app uses the npm package `pretendard`, which ships its own license inside the package.

---

# 킬른 (Kiln)

AI가 초안을 쓰고, 킬른이 마무리합니다.

킬른은 AI를 쓰는 디자이너를 위한 브라우저 작업대입니다. 화면을 Claude나 GPT에 맡기면 킬른이 초안마다 스타일 가이드에 맞는지 검사하고, 어긋난 곳은 다시 고치도록 돌려보냅니다. 위반이 남지 않으면 그 판을 굽고 내보냅니다.

- 소개 페이지: https://kiln.brainchild.studio
- 앱: https://app.kiln.brainchild.studio
- 로그인이 없습니다. API 키는 이 브라우저에만 저장하고(직접 가져온 키를 씀), 데이터도 기기에 남습니다.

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
  - `fire/` 판 굽기와 내보내기 묶음
  - `lint/vendor/` 스타일 검사기. 같은 작성자의 다른 프로젝트에서 복사함(폴더 안 README 참고)
  - `profile/`, `store/`, `i18n/`, `app/`, `design/`, `wire/`
- `landing/` 정적 소개 페이지
- `docs/` 결정 기록과 화면 캡처
- `LICENSES/` 글꼴 라이선스

## 라이선스

MIT, `LICENSE` 참고. 소개 페이지에는 Pretendard와 Plus Jakarta Sans를 함께 담았고, 둘 다 SIL Open Font License 1.1입니다(`LICENSES/`). 앱은 npm 패키지 `pretendard`를 쓰며, 그 라이선스는 패키지 안에 들어 있습니다.
