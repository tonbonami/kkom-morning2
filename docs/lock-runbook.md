# 둘만의 데이터 잠금 배포 순서

> ⚠️ `--project kkom-morning` 을 꼭 붙인다. 이 폴더의 firebase 도구가 사이담 프로젝트(dandul-app)를 가리키고 있던 적이 있다(2026-12-25). 빼먹으면 꼼모닝 규칙이 사이담 운영에 올라간다.

운영 규칙은 열쇠가 두 폰·위젯·워치에 도착한 것을 확인한 뒤에만 잠근다.

1. Vercel 서버 환경 변수에 `KKOM_LOGIN_CODE_UDAENG`, `KKOM_LOGIN_CODE_KKOMI`를 넣고 새 버전을 배포한다.
2. 우댕·꼼이 두 폰에서 새 앱을 설치하거나 웹뷰를 완전히 종료 후 다시 연다. 새 코드로 한 번 로그인한다.
3. Firebase Console의 Authentication → Users에서 UID `udaeng`, `kkomi` 사용자가 실제 로그인한 것을 확인한다.
4. 두 폰의 홈·꼼톡·편지·사진 업로드, 위젯 하트, 잠금화면 답장, 워치의 접속·하트·기분을 확인한다.
   ⚠️ 규칙이 열려 있는 동안엔 열쇠가 없어도 위젯·워치가 잘 된다 — 이 확인만으로는 열쇠가 갔는지 모른다. 워치는 `presenceWatch/{이름}` 의 `authed` 가 true 인지 본다(그 값을 적는 앱 빌드가 깔린 뒤).
5. Vercel 환경 변수에 `NEXT_PUBLIC_AUTH_REQUIRED=1` 을 넣고 새로 배포한다(열쇠가 없으면 앱이 빈 화면 대신 기다렸다 다시 해 보게 된다). 두 폰 앱을 완전히 껐다 켠다. 되돌릴 땐 이 값을 지우고 다시 배포한다.
6. 아래 명령으로 별도 잠금 config를 배포한다. 기본 `firebase.json`과 열린 규칙 파일은 바꾸지 않는다.

```sh
firebase deploy --project kkom-morning --config firebase.locked.json --only firestore:rules,storage,database
```

7. 같은 기능을 다시 확인하고 Firebase 로그에서 `permission-denied`가 없는지 본다.

문제가 생기면 운영 저장소의 열린 규칙 파일은 그대로 있으므로 즉시 아래처럼 되돌린다.

```sh
firebase deploy --project kkom-morning --only firestore:rules,storage,database
```

되돌린 뒤 실패한 기기·기능과 시각을 적고, 잠금 규칙은 원인을 고친 다음 다시 시험한다.

로컬 규칙 시험은 진짜 프로젝트에 닿지 않는 `demo-kkom`만 쓴다.

```sh
PATH="/opt/homebrew/opt/openjdk/bin:$PATH" firebase emulators:exec \
  --config firebase.rules-test.json --project demo-kkom \
  --only firestore,database,storage \
  "node tests/rules/locked-rules-check.mjs"
```

칸마다 자세히(코드가 쓰는 Firestore 묶음 전부·낙서장·토큰·사진 폴더): `scripts/emu.sh "node tests/rules/members-check.mjs"`

## 켜기 전 준비 확인(2026-12-25 추가)

1. 규칙 시험 + 화면 점검: `npm run build && scripts/emu.sh "node tests/rules/members-check.mjs && RULES=locked node tests/rules/notes-rules-check.mjs && node scripts/screen-robot.mjs"` — 모든 화면을 두 사람으로 열고 꼼톡을 주고받아 본다. 「권한 거절」이 하나라도 나오면 켜지 않는다.
2. 두 폰 로그인: `presence/{이름}` 의 `authed` 가 둘 다 true 이고 `authedAt` 이 최근인지.
3. 켠 뒤: 열쇠 없이 읽기가 403 인지, 두 폰에서 꼼톡 한 번씩, 위젯·워치 한 번.
4. 워치·위젯·잠금화면 답장은 빌드 94부터 열쇠를 제대로 들고 간다 — 두 폰이 94로 올라간 뒤 한 번 열고, 워치 앱도 한 번 연다.

## 서버로 보내는 쓰기(/api, 2026-12-25 추가)

- 앱이 보내는 요청에 로그인 열쇠가 실린다(`lib/apiFetch.ts`). 서버는 지금은 세기만 한다(`lib/apiGuard.server.ts`).
- 센 숫자: `firebase database:get /ops/callers --project kkom-morning`. 날짜마다 `nokey` 가 며칠 동안 거의 0이면 Vercel 환경 변수 `API_AUTH_REQUIRED=1` 을 넣고 새로 배포한다. 되돌릴 땐 지우고 다시 배포한다.
- 고장 기록도 같은 자리(`/ops/cron`, `/ops/alerts`, `/ops/client`).

## 앱이 먼저 열리는 것과 잠금(2026-12-25 추가)

- 지난번에 로그인된 폰은 확인을 기다리지 않고 홈부터 연다(`AuthGate`, 폰에 남긴 표시 `kk-authed`). 저장소는 확인이 끝날 때까지 스스로 기다렸다 읽으므로 잠근 뒤에도 「권한 거절」이 나지 않는다(잠긴 규칙 에뮬레이터에서 34화면 × 두 사람 확인).
- 저장된 열쇠가 사라진 폰은 새로 받은 뒤 한 번만 새로 열린다.

화면 점검 로봇은 이 맥 밖으로 못 나가게 막아 둔 브라우저로만 돈다. 그 장치(`--host-resolver-rules`, 자가 확인)를 빼지 말 것.
