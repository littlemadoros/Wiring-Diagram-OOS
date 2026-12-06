# 10. 참고

<!-- repo-only -->
[← 환경설정과 언어](09-settings.md) · [목차](README.md)
<!-- /repo-only -->

## 단축키

| 단축키 | 동작 |
|---|---|
| Ctrl+N | 새 도면 |
| Ctrl+O | 도면 보관함 |
| Ctrl+Shift+O | 파일 열기(.wdg) |
| Ctrl+S | 저장 (보관함에 새 버전) |
| Ctrl+Alt+S | 메모를 남기고 버전 저장 |
| Ctrl+Shift+S | 파일로 내보내기(.wdg) |
| Ctrl+H | 버전 기록 |
| Ctrl+Shift+R | 리비전 발행·기록 |
| Ctrl+P | PDF로 내보내기 |
| Ctrl+E | PNG로 내보내기 |
| F1 | 사용 설명서 (프로그램 안, 인터넷 없이) |
| Ctrl+, | 환경설정 |
| Ctrl+Z / Ctrl+Y | 실행 취소 / 다시 실행 |
| Ctrl+C / Ctrl+X / Ctrl+V | 복사 / 잘라내기 / 붙여넣기 |
| Ctrl+D | 복제 |
| Ctrl+A | 지금 페이지 모두 선택 |
| Delete | 고른 것 삭제 |
| Ctrl+K, 빈 곳 더블클릭 | 장비 빠른 추가 |
| Ctrl+Shift+L | 자동 정렬 |
| Ctrl+1 / Ctrl+2 | 배선도 / 랙 구성도 |
| Ctrl+PageDown / Ctrl+PageUp | 다음 / 이전 페이지 |
| Ctrl+L | 하단 목록 접기/펴기 |
| Ctrl+Shift+[ / Ctrl+Shift+] | 왼쪽 / 오른쪽 바 접기/펴기 |
| Ctrl+Shift+\ | 모두 접기/펴기 |
| Shift+클릭, Shift+끌기 | 여러 개 선택 |


## 신호 종류

| 묶음 | 신호 |
|---|---|
| 영상 | HDMI, DP, DVI, VGA, SDI, HDBaseT, LVDS, eDP |
| 데이터·제어 | LAN, 광, USB, RS-232, RS-485, IR, Wiegand, I/O 하네스, 스위치, 접점·DI/DO, 아날로그(4-20mA·0-10V) |
| 오디오 | 오디오, S/PDIF |
| 전원·기타 | 전원, DC 전원, LED·조명, 단자, RF 동축, 접지 |

LAN·RS-232·IR·전원처럼 영상과 구분할 신호는 점선으로 그려집니다. 범례에는 도면에 쓰인 신호만 보입니다.

## 파일 형식

`.wdg`는 JSON 텍스트 파일입니다. 지금 형식 버전은 **8**입니다.

| 형식 | 프로그램 | 더해진 것 |
|---|---|---|
| 8 | v1.16 | 3D 설치도(scenes, Pro판) |
| 7 | v1.10 | 장비 규격 사본(specs), 장비의 규격 연결 |
| 6 | v1.9 | 주석(notes) |
| 5 | v1.4 | 구역 상자(zones) |
| 4 | v1.3 | 여러 페이지 |
| 3 | v1.2 | 랙, 자산 정보 |
| 2 | v1.1 | 케이블 사양, 도면 정보 |
| 1 | v1.0 | 처음 형식 |

예전 형식은 열 때 자동으로 바뀝니다. 새 형식 파일은 예전 프로그램에서 열리지 않으므로, 같은 도면을 쓰는 PC는 프로그램 버전을 맞춰 주세요.

## 문제 해결

| 증상 | 해결 |
|---|---|
| Windows에서 보안 경고가 뜨고 실행이 안 됨 | 코드 서명이 없어서입니다. **추가 정보 → 실행** |
| Ubuntu에서 한글이 네모(□)로 보임 | `sudo apt install fonts-noto-cjk` |
| Ubuntu에서 AppImage나 개발 모드가 "sandbox" 오류로 안 뜸 | `.deb`로 설치하면 자동 처리됩니다. 개발 모드는 `ELECTRON_DISABLE_SANDBOX=1 npm run dev:desktop` |
| "지원하지 않는 파일 버전" | 더 새 프로그램에서 저장한 파일입니다. 프로그램을 최신으로 바꿉니다 |
| 케이블이 이어지지 않음 | 신호가 다르거나 입력 포트에 이미 케이블이 있습니다. 다른 신호를 이으려면 범례의 **다른 신호 연결 허용**을 켭니다 |
| 배경 위에서 장비가 안 놓임 | 배경이 잠기지 않았습니다. **배경 ▾ → 잠금** |
| 브라우저판에서 보관함·PDF가 안 됨 | 파일 기능은 데스크톱 프로그램에서만 됩니다 |
| 프로그램이 갑자기 꺼졌음 | 다시 켜면 마지막 작업 상태가 복구됩니다. 보관함의 버전 기록도 확인하세요 |
| 보관함이 깨졌거나 도면을 잘못 지웠음 | 파일 → <strong>백업에서 되살리기...</strong>로 자동 백업을 고릅니다. 지금 보관함은 바꾸기 전에 따로 남습니다 |
| "자동 백업 실패" 알림 | 백업 폴더(USB·NAS)가 연결되어 있는지 확인합니다. 환경설정 → 백업 탭에 이유가 나옵니다 |

<!-- standard-only -->
해결되지 않으면 [Issues](https://github.com/littlemadoros/Wiring-Diagram-OOS/issues)에 증상과 버전(도움말 → 정보)을 적어 주세요. 현장 정보는 지우고 올려 주세요.
<!-- /standard-only -->
<!-- pro-only
해결되지 않으면 [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)으로 증상과 버전(도움말 → 정보)을 보내 주세요.
-->

<!-- repo-only -->
## 설명서 그림 다시 찍기

설명서 그림(`docs/manual/images`)은 스크립트로 찍습니다. 화면이 바뀌면 다시 찍어 주세요.

```bash
npx vite build
xvfb-run -a -s "-screen 0 1920x1200x24" npx electron --no-sandbox tools/manual-shots                  # 한국어 → docs/manual/images
SHOTS_LANG=en xvfb-run -a -s "-screen 0 1920x1200x24" npx electron --no-sandbox tools/manual-shots    # 영어 → docs/manual/en/images
```

Windows에서는 `xvfb-run …` 없이 `npx electron tools/manual-shots`입니다 (영어는 `SHOTS_LANG=en`). `pdfpage-*.png`는 스크립트가 PDF를 내보내 `pdftoppm`(poppler-utils)으로 바꾼 그림이고, `24-english.png`는 화면 테스트 `tests/e2e/e2e29`가 찍은 그림입니다.

프로그램 안 설명서(도움말 → 사용 설명서)는 빌드할 때 `tools/manual.mjs`가 이 마크다운으로 만듭니다. `repo-only` 주석으로 감싼 글은 GitHub에서만 보입니다. 두 언어의 장 구성이 같아야 하고, 깨진 링크·앵커·그림이 있으면 빌드가 멈춥니다. 영어 설명서는 [`en/`](en/README.md)에 있습니다.
<!-- /repo-only -->
