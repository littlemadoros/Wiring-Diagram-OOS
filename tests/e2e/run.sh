#!/bin/bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.
# 화면 테스트 (실제 Electron 앱을 띄워서 확인)
#   bash tests/e2e/run.sh
# 결과: $E2E_OUT/<테스트>-out/result.txt (기본 /tmp/wd-e2e), 화면은 같은 폴더의 png
# 필요: xvfb-run (화면 없는 PC), npm install 완료
set -u
cd "$(dirname "$0")/../.."
E=tests/e2e
export E2E_OUT=${E2E_OUT:-/tmp/wd-e2e}
mkdir -p "$E2E_OUT"
FAILS=0

run() { timeout 300 xvfb-run -a -s "-screen 0 1920x1200x24" npx electron --no-sandbox "$@" >/dev/null 2>&1; }
report() { # 이름 [표시]
  local f="$E2E_OUT/$1-out/result.txt"
  [ "$1" = e2e3 ] && f="$E2E_OUT/e2e3.log"
  if [ ! -f "$f" ]; then echo "$2: 결과 없음 (실행 실패)"; FAILS=$((FAILS + 1)); return; fi
  local p n
  p=$(grep -c ^PASS "$f"); n=$(grep -c ^FAIL "$f")
  echo "$2: $p pass / $n fail"
  grep ^FAIL "$f"
  FAILS=$((FAILS + n))
}

npx vite build >/dev/null 2>&1 || { echo "빌드 실패"; exit 1; }
rm -rf "$E2E_OUT"/*-out "$E2E_OUT"/e2e3.log
run $E/e2e; run $E/e2e3; run $E/e2e4
run $E/e2e5 $E/fixtures/game-cabinet.wdg; run $E/e2e6 $E/fixtures/game-cabinet.wdg
run $E/e2e7 $E/e2e7/term.wdg; run $E/e2e8 $E/e2e8/term.wdg; run $E/e2e9 $E/e2e9/term.wdg
run $E/e2e10; run $E/e2e11; run $E/e2e12 $E/e2e12/term.wdg
run $E/e2e13 $E/e2e13/casino-kvm.wdg; run $E/e2e14 $E/e2e14/casino-kvm.wdg; run $E/e2e15
run $E/e2e19 $E/e2e19/pro-made.wdg; run $E/e2e24; run $E/e2e25; run $E/e2e26; run $E/e2e27; run $E/e2e28; run $E/e2e29; run $E/e2e30; run $E/e2e31; run $E/e2e32; run $E/e2e33
for d in e2e e2e3 e2e4 e2e5 e2e6 e2e7 e2e8 e2e9 e2e10 e2e11 e2e12 e2e13 e2e14 e2e15; do report $d $d; done
report e2e19 "e2e19(Pro판 3D 데이터 보존)"
report e2e24 "e2e24(리비전 기록)"
report e2e25 "e2e25(라이브러리 묶음)"
report e2e26 "e2e26(장비 라이브러리)"
report e2e27 "e2e27(좌·우·하단 바 접기)"
report e2e28 "e2e28(프로젝트)"
report e2e29 "e2e29(영어판·언어 바꾸기)"
report e2e30 "e2e30(DXF 내보내기)"
report e2e31 "e2e31(PDF 배경·축척·길이 추정)"
report e2e32 "e2e32(보관함 자동 백업)"
report e2e33 "e2e33(프로그램 안 사용 설명서)"

echo "== 실패 $FAILS"
[ "$FAILS" -eq 0 ]
