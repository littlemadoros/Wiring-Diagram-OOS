# 상표 정책 / Trademark Policy

## 한국어

이 저장소의 소스 코드는 [Mozilla Public License 2.0](LICENSE)으로 공개되어 있습니다. 다만 MPL-2.0은 상표권을 허락하지 않습니다 (MPL-2.0 제2.3조). 아래 항목은 **TheFineSoft의 상표·저작물로, MPL-2.0에 포함되지 않습니다**.

### 대상

- 이름: **TheFineSoft**
- 로고·아이콘 그림 파일:
  - `build/thefinesoft-logo.png`
  - `build/icon.png`
  - `electron/logo.png`
  - `src/assets/logo.png`, `src/assets/logo-dark.png`

### 허락하는 것

- 이 프로그램을 **고치지 않고** 그대로 배포할 때 이름·로고를 그대로 두는 것
- 이 프로그램을 설명하거나 출처를 밝힐 때 이름을 사실대로 쓰는 것 (예: "TheFineSoft의 장비 배선도를 바탕으로 만듦")
- 고친 판에서도 **정보 창·크레딧의 원작자 표시**("제작: TheFineSoft, 기획: Littlemadoros")를 그대로 두는 것. 원작자 표시는 지우지 말아 주세요.

### 허락이 필요한 것

- **고친 판을 배포할 때** 로고·아이콘을 그대로 쓰는 것 → 다른 로고·아이콘으로 바꿔 주세요.
- 고친 판의 프로그램 이름·회사 이름으로 "TheFineSoft"를 쓰거나, TheFineSoft가 만들었거나 보증한 것처럼 보이게 하는 것
- 이름·로고를 다른 제품·서비스·도메인에 쓰는 것

문의: [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)

### 고친 판을 배포할 때 바꿀 곳

| 바꿀 것 | 위치 |
|---|---|
| 로고·아이콘 | 위 그림 파일 |
| 프로그램 정보 | `package.json`의 `build.appId`, `build.productName`, `build.win.legalTrademarks`, `build.linux.vendor`·`maintainer` |
| 화면 이름 | `src/about.ts`의 `name` |

원작자 표시(`src/about.ts`의 `company`·`planner`, `electron/main.cjs`의 정보 창)는 그대로 두고, 그 아래에 고친 사람을 덧붙이면 됩니다.

---

## English

The source code in this repository is licensed under the [Mozilla Public License 2.0](LICENSE). The MPL-2.0 does not grant trademark rights (MPL-2.0 §2.3). The following are **trademarks and works of TheFineSoft and are not licensed under the MPL-2.0**:

- The name **TheFineSoft**
- Logo and icon files: `build/thefinesoft-logo.png`, `build/icon.png`, `electron/logo.png`, `src/assets/logo.png`, `src/assets/logo-dark.png`

**You may**

- redistribute the **unmodified** program with the name and logo intact;
- refer to the name truthfully to describe or credit the program (for example, "based on Wiring Diagram by TheFineSoft");
- keep the original author credit ("By TheFineSoft, planning by Littlemadoros") in the About dialog and credits of a modified version. Please do not remove it.

**You need permission to**

- ship the logo or icons with a **modified** version. Replace them with your own;
- use "TheFineSoft" as the name of a modified program or company, or imply that TheFineSoft made or endorses it;
- use the name or logo for other products, services or domains.

To make a modified distribution, replace the files above and the identity fields in `package.json` (`build.appId`, `build.productName`, `build.win.legalTrademarks`, `build.linux.vendor`/`maintainer`) and `src/about.ts` (`name`). Keep the original credit and add your own below it.

Contact: [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)
