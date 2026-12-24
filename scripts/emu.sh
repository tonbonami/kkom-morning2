#!/bin/bash
# 로컬 시험용 가짜 Firebase — 2단계 잠금 규칙으로 넷(Firestore·Storage·실시간DB·로그인)을 띄운다. 진짜 데이터엔 닿지 않는다.
#   scripts/emu.sh                → 켜 두기(Ctrl+C 로 끔), 앱은 http://localhost:3000/?emu=1
#   scripts/emu.sh "명령"         → 켜고 명령 한 번 돌린 뒤 끔
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d /opt/homebrew/opt/openjdk/bin ] && export PATH="/opt/homebrew/opt/openjdk/bin:$PATH"
ARGS=(--project kkom-morning --config firebase.emu.json --only firestore,storage,database,auth)
if [ $# -gt 0 ]; then exec firebase emulators:exec "${ARGS[@]}" "$1"; else exec firebase emulators:start "${ARGS[@]}"; fi
