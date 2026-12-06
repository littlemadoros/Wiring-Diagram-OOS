# 장비 배선도 사용 설명서

<!-- repo-only -->
**English manual: [en/README.md](en/README.md)**
<!-- /repo-only -->

<img src="../../build/thefinesoft-logo.png" alt="TheFineSoft" width="240">

장비 배선도는 장비 사이의 신호 연결(HDMI, SDI, LAN, 전원 등)을 그리고, 케이블 목록·장비 목록·랙 구성도·PDF/DXF 도면을 함께 만드는 데스크톱 프로그램입니다. 서버와 인터넷이 필요 없어 폐쇄망 PC에서도 그대로 씁니다.

이 설명서는 **v1.32** 기준입니다. 고친 내용은 [변경 이력](../../CHANGELOG.md)에 있습니다.

프로그램 안에서는 **도움말 → 사용 설명서**(F1)로 같은 설명서를 인터넷 없이 볼 수 있습니다. 오른쪽 위에서 한국어/English를 바꿉니다.

![장비 배선도 첫 화면](images/01-main.png)

## 목차

1. [설치와 시작](01-install.md) — 받기, 설치, 처음 실행, 데이터 위치
2. [화면 구성](02-screen.md) — 도구 막대, 장비 목록, 속성, 하단 목록, 바 접기
3. [배선도 그리기](03-drawing.md) — 장비 놓기, 케이블 잇기, 편집, 여러 페이지
4. [장비와 커넥터](04-devices.md) — 장비 라이브러리, 장비 등록, 포트 상세, 커넥터·핀맵, 하네스, 단자대, 선 번호, 실물 포트 배치
5. [점검과 신호 추적](05-checks.md) — 신호 경로, 전원·점검, 패치베이, 핀 경로
6. [배치와 꾸미기](06-layout.md) — 랙 구성도, 구역, 주석, 배경·축척, 장비 표시 크기, 배치 도구
7. [도면 보관함과 프로젝트](07-vault.md) — 저장과 버전, 자동 백업·되살리기, 프로젝트, 리비전 발행
8. [가져오기와 내보내기](08-import-export.md) — CSV로 도면 만들기, PDF, PNG, SVG, DXF, 파일 주고받기
9. [환경설정과 언어](09-settings.md) — 장비 목록 관리, 새 도면 기본값, 테마, 자동 백업, 한국어/English
10. [참고](10-reference.md) — 단축키, 신호 종류, 파일 형식, 문제 해결

## 5분 따라 하기

1. 프로그램을 켜면 예제 도면 "메인홀 비디오월 배선도"가 열립니다. 둘러본 뒤 **새 도면**(Ctrl+N)을 누릅니다.
2. 왼쪽 장비 목록에서 "미디어 플레이어"와 "매트릭스 스위처 4×4"를 도면으로 끌어 놓습니다.
3. 미디어 플레이어의 **오른쪽 HDMI OUT 점**을 끌어 매트릭스의 **왼쪽 HDMI IN 점**에 놓습니다. 케이블 `C-001`이 생깁니다.
4. 케이블을 누르고 오른쪽에서 길이(예: 5)를 적습니다. 아래 케이블 목록에 바로 나옵니다.
5. **저장**(Ctrl+S)하면 도면 보관함에 버전 1로 들어갑니다.
6. **PDF 출력**(Ctrl+P)으로 표제란·케이블 목록이 붙은 도면을 만듭니다.

## 공개판과 Pro판

<!-- pro-only
Pro판은 공개판의 모든 기능에 **3D 설치도**를 더한 판입니다. 3D 설치도는 [11장](11-3d.pro.md)을 보세요. 공개판에서 만든 도면을 그대로 열고, Pro판에서 만든 도면을 공개판으로 열어도 3D 데이터는 지워지지 않습니다.
-->
<!-- standard-only -->
공개판에는 3D 설치도를 뺀 모든 기능이 들어 있습니다. 3D 설치도는 상용 Pro판 기능입니다. Pro판에서 만든 도면을 공개판으로 열면 위쪽에 "3D 설치도 n · Pro"가 표시되고, 공개판에서 고쳐 저장해도 3D 데이터는 그대로 남습니다.
<!-- /standard-only -->

## 문의와 기여

<!-- standard-only -->
- 버그·제안: GitHub [Issues](https://github.com/littlemadoros/Wiring-Diagram-OOS/issues)
<!-- /standard-only -->
- 문의: [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)
<!-- repo-only -->
- 설명서도 고쳐 주실 수 있습니다. [기여 안내](../../CONTRIBUTING.md)를 보세요. 그림은 `tools/manual-shots`로 다시 찍습니다 ([참고](10-reference.md#설명서-그림-다시-찍기)).
<!-- /repo-only -->

<!-- standard-only -->
제작 TheFineSoft · 기획 Littlemadoros · Copyright © 2026 TheFineSoft · 소스 코드 [MPL-2.0](../../LICENSE)
<!-- /standard-only -->
<!-- pro-only
제작 TheFineSoft · 기획 Littlemadoros · Copyright © 2026 TheFineSoft
-->
