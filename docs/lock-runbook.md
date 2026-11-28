# 둘만의 데이터 잠금 배포 순서

운영 규칙은 열쇠가 두 폰·위젯·워치에 도착한 것을 확인한 뒤에만 잠근다.

1. Vercel 서버 환경 변수에 `KKOM_LOGIN_CODE_UDAENG`, `KKOM_LOGIN_CODE_KKOMI`를 넣고 새 버전을 배포한다.
2. 우댕·꼼이 두 폰에서 새 앱을 설치하거나 웹뷰를 완전히 종료 후 다시 연다. 새 코드로 한 번 로그인한다.
3. Firebase Console의 Authentication → Users에서 UID `udaeng`, `kkomi` 사용자가 실제 로그인한 것을 확인한다.
4. 두 폰의 홈·꼼톡·편지·사진 업로드, 위젯 하트, 잠금화면 답장, 워치의 접속·하트·기분을 확인한다.
5. 아래 명령으로 별도 잠금 config를 배포한다. 기본 `firebase.json`과 열린 규칙 파일은 바꾸지 않는다.

```sh
firebase deploy --config firebase.locked.json --only firestore:rules,storage,database
```

6. 같은 기능을 다시 확인하고 Firebase 로그에서 `permission-denied`가 없는지 본다.

문제가 생기면 운영 저장소의 열린 규칙 파일은 그대로 있으므로 즉시 아래처럼 되돌린다.

```sh
firebase deploy --only firestore:rules,storage,database
```

되돌린 뒤 실패한 기기·기능과 시각을 적고, 잠금 규칙은 원인을 고친 다음 다시 시험한다.

로컬 규칙 시험은 진짜 프로젝트에 닿지 않는 `demo-kkom`만 쓴다.

```sh
PATH="/opt/homebrew/opt/openjdk/bin:$PATH" firebase emulators:exec \
  --config firebase.rules-test.json --project demo-kkom \
  --only firestore,database,storage \
  "node tests/rules/locked-rules-check.mjs"
```
