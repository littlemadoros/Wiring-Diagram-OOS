# 1. 설치와 시작

<!-- repo-only -->
[← 목차](README.md) · [다음: 화면 구성 →](02-screen.md)
<!-- /repo-only -->

## 지원 환경

<!-- standard-only -->
| 운영체제 | 파일 |
|---|---|
| Windows 10·11 (64비트) | `WiringDiagram-<버전>-portable.exe` (설치 없이 실행), `WiringDiagram-Setup-<버전>.exe` (설치본) |
| Ubuntu 22.04 이상 (64비트) | `wiring-diagram_<버전>_amd64.deb`, `WiringDiagram-<버전>-x86_64.AppImage` |

실행 파일은 GitHub의 [Releases](https://github.com/littlemadoros/Wiring-Diagram-OOS/releases)에서 받거나, 아래 [소스에서 만들기](#소스에서-만들기)로 직접 만듭니다. 한 번 받으면 인터넷 없이 씁니다.
<!-- /standard-only -->
<!-- pro-only
| 운영체제 | 파일 |
|---|---|
| Windows 10·11 (64비트) | `WiringDiagram-Pro-<버전>-portable.exe` (설치 없이 실행), `WiringDiagram-Pro-Setup-<버전>.exe` (설치본) |
| Ubuntu 22.04 이상 (64비트) | `wiring-diagram-pro_<버전>_amd64.deb`, `WiringDiagram-Pro-<버전>-x86_64.AppImage` |

실행 파일은 공급처에서 받습니다. 한 번 받으면 인터넷 없이 씁니다. 공개판과 같은 데이터 폴더를 쓰므로, 공개판에서 쓰던 도면 보관함과 장비 라이브러리를 그대로 이어 씁니다.
-->

## Windows

**포터블**: `…-portable.exe`를 더블클릭하면 바로 실행됩니다. 실행할 때마다 압축을 풀기 때문에 시작에 몇 초 걸립니다. USB에 넣어 다녀도 됩니다.

**설치본**: `…-Setup-….exe`로 설치하면 시작 메뉴에 등록되고, `.wdg` 파일을 더블클릭해 열 수 있습니다.

처음 실행할 때 "Windows의 PC 보호" 경고(SmartScreen)가 뜨면 **추가 정보 → 실행**을 누릅니다. 실행 파일에 코드 서명이 없어서 나오는 경고입니다.

## Ubuntu

<!-- standard-only -->
```bash
sudo apt install ./wiring-diagram_<버전>_amd64.deb
```

앱 메뉴의 "장비 배선도" 또는 터미널에서 `wiring-diagram`으로 실행합니다. 지우려면 `sudo apt remove wiring-diagram`입니다.
<!-- /standard-only -->
<!-- pro-only
```bash
sudo apt install ./wiring-diagram-pro_<버전>_amd64.deb
```

앱 메뉴의 "장비 배선도 Pro" 또는 터미널에서 `wiring-diagram-pro`로 실행합니다. 공개판이 설치되어 있으면 Pro판으로 바뀝니다. 지우려면 `sudo apt remove wiring-diagram-pro`입니다.
-->

AppImage는 실행 권한을 주고(`chmod +x`) 실행합니다. 한글이 네모(□)로 보이면 `sudo apt install fonts-noto-cjk`로 한글 글꼴을 설치합니다.

## 처음 실행

처음 켜면 예제 도면 <strong>"메인홀 비디오월 배선도"</strong>가 열립니다. 장비 9대와 케이블 18개, 페이지 2장, 랙 2개가 들어 있어 기능을 둘러보기 좋습니다. 언제든 메뉴 **파일 → 샘플 도면 열기**로 다시 열 수 있습니다.

화면 언어는 처음에 한국어입니다. 영어로 바꾸려면 [환경설정 → 일반 → 언어](09-settings.md#언어-바꾸기)를 보세요.

## 데이터가 저장되는 곳

도면 보관함, 장비 라이브러리, 환경설정은 PC의 사용자 데이터 폴더("장비 배선도")에 저장됩니다. 정확한 위치는 **환경설정 → 정보** 탭에 나오고 "폴더 열기"로 열 수 있습니다.

| OS | 위치 (보통) |
|---|---|
| Windows | `%APPDATA%\장비 배선도` |
| Ubuntu | `~/.config/장비 배선도` |

도면 보관함은 자동으로 백업됩니다 (기본: 데이터 폴더의 `backups`). USB나 NAS 폴더로 바꾸는 방법은 [보관함 백업](07-vault.md#백업)을 보세요. 다른 PC로 장비 목록을 옮길 때는 [장비 라이브러리 묶음](04-devices.md#장비-라이브러리-묶음-wdlib)을 씁니다.

<!-- standard-only -->
## 소스에서 만들기

Node.js 22 이상이 필요합니다.

```bash
git clone https://github.com/littlemadoros/Wiring-Diagram-OOS.git
cd Wiring-Diagram-OOS
npm install
npm run dev:desktop    # 개발 모드 (코드를 고치면 바로 반영)
npm run dist:win       # Windows 설치본 + 포터블 → release/
npm run dist:linux     # Ubuntu deb + AppImage → release/
```

빌드할 때만 인터넷이 필요합니다. 만든 실행 파일은 폐쇄망 PC에 복사해 씁니다.

`npm run build:single`은 브라우저로 여는 한 파일(`dist/index.html`)을 만듭니다. 화면 확인용이며, 도면 보관함·PDF 저장 등 파일 기능은 데스크톱 프로그램에서만 됩니다.
<!-- /standard-only -->
