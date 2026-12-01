# 기여 안내 / Contributing

기여해 주셔서 고맙습니다. Thank you for contributing.

## 시작

```bash
npm install
npm run dev:desktop
```

## 풀 리퀘스트 전에

1. `npx tsc -b` — 타입 검사
2. `npm test` — 단위 테스트
3. 화면을 바꿨다면 `npm run test:e2e` (Linux는 `xvfb-run` 필요), 새 기능에는 테스트를 붙여 주세요
4. 화면에 보이는 글을 추가했다면 `tr('한국어 원문')`으로 감싸고 `src/i18n/en.json`에 영어를 넣어 주세요 (`node tools/i18n-keys.cjs`로 빠진 번역 확인)

한 풀 리퀘스트에는 한 가지 변경만 담아 주세요.

## 라이선스와 서명 (DCO)

기여한 코드는 이 프로젝트와 같은 [MPL-2.0](LICENSE)으로 공개됩니다. 커밋마다 [Developer Certificate of Origin](https://developercertificate.org/)에 동의한다는 서명을 붙여 주세요:

```bash
git commit -s -m "고친 내용"
# → Signed-off-by: 이름 <메일>
```

새 소스 파일 맨 위에는 MPL 머리말을 넣어 주세요:

```ts
/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
```

로고·아이콘·"TheFineSoft" 이름은 MPL에 포함되지 않습니다 ([TRADEMARKS.md](TRADEMARKS.md)).

## 번역

번역 키는 한국어 원문입니다. 새 언어를 추가하려면:

```bash
node tools/i18n-keys.cjs csv en > ja.csv       # 원문·번역 두 칸짜리 CSV (영어를 참고로)
# ja.csv의 번역 칸을 일본어로 바꾼 뒤
echo '{}' > src/i18n/ja.json
node tools/i18n-keys.cjs import ja ja.csv
```

그다음 `src/i18n/index.ts`의 `LANGS`와 카탈로그 목록에 언어를 추가합니다. `{0}` 같은 자리표시자는 그대로 두어야 합니다 (테스트가 확인합니다).

---

## English

- Run `npx tsc -b`, `npm test` and, for UI changes, `npm run test:e2e` before opening a pull request. Add tests for new features.
- Wrap user-visible text in `tr('Korean source')` and add the English to `src/i18n/en.json`.
- Contributions are licensed under the [MPL-2.0](LICENSE). Sign off every commit (`git commit -s`) to certify the [Developer Certificate of Origin](https://developercertificate.org/).
- Add the MPL header to new source files.
- The TheFineSoft name, logo and icons are not covered by the MPL ([TRADEMARKS.md](TRADEMARKS.md)).
- To add a language, export a CSV with `node tools/i18n-keys.cjs csv en`, translate it, import it with `node tools/i18n-keys.cjs import <lang> <file>`, and register the language in `src/i18n/index.ts`.
