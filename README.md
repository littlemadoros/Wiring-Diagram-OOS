# 장비 배선도 (Wiring Diagram)

<img src="build/thefinesoft-logo.png" alt="TheFineSoft" width="300">

장비 사이의 신호 연결을 그리고, 케이블 목록·장비 목록·랙 구성도·PDF/DXF 도면을 뽑는 **오프라인 데스크톱 프로그램**입니다. 서버나 인터넷이 필요 없어 폐쇄망 현장(카지노·AV·방송·관제실)에서 그대로 씁니다.

제작: **TheFineSoft** · 기획: **Littlemadoros** · 문의: [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)

**[사용 설명서](docs/manual/README.md)** · [변경 이력](CHANGELOG.md) · [English](#english) · [라이선스](#라이선스)

## 주요 기능

- **배선도 편집**: 장비를 끌어다 놓고 포트끼리 연결. 신호 종류(HDMI·SDI·LAN·전원 등)별 색, 방향·신호 검사, 케이블 번호 자동
- **여러 페이지**: 페이지 사이 케이블은 연결 기호로, 구역·주석 도형·기호
- **랙 구성도**: 랙 높이(U)에 장비 배치, 빈 자리 찾기
- **장비 라이브러리**: 기종 규격 등록·버전 관리, CSV 주고받기, 묶음 파일(.wdlib)
- **커넥터 핀맵·단자대·선 번호**
- **점검**: 전원 합계, 빈 포트, 겹친 번호, 신호 경로 추적
- **도면 보관함 (SQLite)**: 버전 기록, 리비전 발행, **프로젝트** 단위 관리 (프로젝트 전체에서 케이블 번호가 겹치지 않게)
- **배경**: 이미지·**PDF 도면**을 깔고 축척을 맞춰 **케이블 길이 추정**
- **내보내기**: PDF, PNG, SVG, **DXF(AutoCAD)**, CSV
- **한국어 / English** 화면 (언어 추가 가능, [번역하기](CONTRIBUTING.md#번역))
- Windows · Linux

> 3D 설치도는 상용 **Pro판** 기능입니다. 이 공개판은 Pro판에서 만든 도면의 3D 데이터를 해석하지 않고 그대로 보존합니다 (열고 저장해도 사라지지 않음).

## 사용 설명서

화면 그림과 함께 모든 기능을 설명합니다: **[docs/manual](docs/manual/README.md)** · English: [docs/manual/en](docs/manual/en/README.md)

프로그램 안에서도 **도움말 → 사용 설명서**(F1)로 같은 설명서를 인터넷 없이 봅니다.

## 설치·실행

```bash
npm install
npm run dev:desktop    # 개발 모드 (코드 수정 즉시 반영)
npm run start:desktop  # 빌드 후 실행
npm run dist:win       # Windows 설치본 + 포터블 → release/
npm run dist:linux     # Linux deb + AppImage → release/
npm run build:single   # 브라우저용 한 파일 (dist/index.html)
```

Node.js 22 이상이 필요합니다.

## 테스트

```bash
npm test               # 단위 테스트 (몇 초)
npm run test:e2e       # 화면 테스트: 실제 프로그램을 띄워 확인 (Linux는 xvfb-run 필요)
```

화면 테스트 폴더 하나 = 프로그램 한 번 실행. `index.cjs`가 프로그램을 띄우고 단추를 눌러 확인한 뒤 `result.txt`에 PASS/FAIL을 적습니다.

## 구조

```
electron/            메인 프로세스: 창·메뉴·파일 대화상자·도면 보관함(SQLite)
src/
  App.tsx            편집 화면 (상태를 갖고 app/의 기능 묶음을 이어 붙임)
  app/               편집 화면 기능 묶음 (파일·내보내기·랙·라이브러리·리비전…)
  components/        창·패널
  nodes/ notes/      배선도 장비 노드, 주석 도형
  background/        PDF 배경, 축척 맞추기
  lib/               계산 (저장 형식, 케이블 번호, 점검, PDF·SVG·DXF, CSV, 프로젝트…)
  i18n/              번역 카탈로그 (키 = 한국어 원문)
tests/               단위 테스트, e2e/ 화면 테스트
tools/i18n-keys.cjs  번역 키 점검·CSV 주고받기
```

도면 1개 = `.wdg` 파일 1개 (JSON).

## 기여

이슈와 풀 리퀘스트를 환영합니다. [CONTRIBUTING.md](CONTRIBUTING.md)를 먼저 읽어 주세요. 보안 문제는 [SECURITY.md](SECURITY.md)대로 비공개로 알려 주세요.

## 라이선스

- **소스 코드**: [Mozilla Public License 2.0](LICENSE) (MPL-2.0)
  - 자유롭게 쓰고, 고치고, 상용 제품에 넣을 수 있습니다.
  - 이 저장소의 **파일을 고쳐서 배포하면 그 파일의 소스는 MPL-2.0으로 공개**해야 합니다. 새로 만든 별도 파일은 원하는 라이선스로 둘 수 있습니다.
- **이름·로고**: "TheFineSoft" 이름과 로고, 프로그램 아이콘은 **MPL-2.0에 포함되지 않습니다**. [TRADEMARKS.md](TRADEMARKS.md)를 보세요.
- **함께 쓰는 오픈소스**: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

Copyright © 2026 TheFineSoft

---

## English

**Wiring Diagram** is an offline desktop app (Electron + React + React Flow) for drawing signal connections between devices and producing cable schedules, device lists, rack elevations and PDF/DXF drawings. It needs no server or internet, so it works on closed networks.

Made by **TheFineSoft** · Planning: **Littlemadoros** · Contact: [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)

**Features**: diagram editor with signal-type checks and automatic cable numbers; multi-page drawings; rack elevations; device library with versioned specs, CSV and bundle files; connector pinouts, terminal blocks and wire numbers; checks (power totals, open ports, duplicate numbers, signal tracing); a SQLite drawing vault with versions, revisions and projects (cable numbers unique across a project); image/PDF backgrounds with scale calibration and cable-length estimates; export to PDF, PNG, SVG, DXF and CSV; Korean and English UI; Windows and Linux.

**User manual**: [English](docs/manual/en/README.md) · [한국어](docs/manual/README.md). The same manual opens inside the program with **Help → User manual** (F1), no internet needed.

The 3D installation view is part of the commercial **Pro** edition. This open edition keeps 3D data from Pro files intact when it opens and saves them.

```bash
npm install
npm run dev:desktop    # development
npm run dist:win       # Windows installer + portable
npm run dist:linux     # Linux deb + AppImage
npm test               # unit tests
npm run test:e2e       # end-to-end tests (xvfb-run on Linux)
```

**License**: source code under the [Mozilla Public License 2.0](LICENSE). The TheFineSoft name, logo and app icon are **not** covered by the MPL; see [TRADEMARKS.md](TRADEMARKS.md). Third-party components: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Copyright © 2026 TheFineSoft
