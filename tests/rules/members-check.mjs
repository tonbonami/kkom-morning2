// 잠금 2단계에서 「두 사람이 하던 일은 그대로 되고, 남은 못 한다」를 칸마다 확인한다. scripts/emu.sh "node tests/rules/members-check.mjs"
//   Firestore 묶음은 src 코드에서 직접 뽑아 오므로, 새 묶음을 만들면 저절로 시험에 들어온다.
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

const project = process.env.GCLOUD_PROJECT || 'demo-kkom';
for (const k of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_DATABASE_EMULATOR_HOST', 'FIREBASE_STORAGE_EMULATOR_HOST']) assert.match(process.env[k] || '', /^(127\.0\.0\.1|localhost):\d+$/, `${k} 가 에뮬레이터가 아님 — scripts/emu.sh 로 돌릴 것`);
const now = Math.floor(Date.now() / 1000);
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const token = (uid) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ aud: project, auth_time: now, exp: now + 3600, firebase: { sign_in_provider: 'custom', identities: {} }, iat: now, iss: `https://securetoken.google.com/${project}`, sub: uid, user_id: uid })}.`;
const FS = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents`;
const DB = `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}`;
const ST = `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${project}.appspot.com/o`;
const head = (uid) => (uid ? { Authorization: `Bearer ${token(uid)}` } : {});
let n = 0; const bad = [];
const check = (label, res, want) => { n++; const got = res.ok ? 'ok' : (res.status === 401 || res.status === 403) ? 'no' : `?${res.status}`; if (got !== want) bad.push(`${label}: 기대 ${want}, 실제 ${got}(${res.status})`); };

const fsWrite = (path, uid) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...head(uid) }, body: JSON.stringify({ fields: { ok: { booleanValue: true } } }) });
const fsGet = (path, uid) => fetch(`${FS}/${path}`, { headers: head(uid) });
const fsDel = (path, uid) => fetch(`${FS}/${path}`, { method: 'DELETE', headers: head(uid) });

const names = execSync(`grep -rhoE "(collection|doc)\\((db|firestore|fdb)[^,]*, *'[a-zA-Z_]+'" src --include='*.ts' --include='*.tsx' | grep -oE "'[a-zA-Z_]+'" | tr -d "'" | sort -u`, { encoding: 'utf8' }).trim().split('\n').filter((c) => c !== 'notes' && c !== 'skin');
assert.ok(names.length > 30, `묶음 이름을 못 뽑음(${names.length})`);
for (const c of names) {
  for (const [uid, want] of [['udaeng', 'ok'], ['kkomi', 'ok'], ['server', 'ok'], [null, 'no'], ['someone', 'no']]) {
    const id = c === 'widgetPhoto' ? encodeURIComponent('꼼이') : 'x';
    check(`${c} 쓰기 ${uid}`, await fsWrite(`${c}/${id}`, uid), want);
    check(`${c} 읽기 ${uid}`, await fsGet(`${c}/${id}`, uid), want);
    if (c !== 'widgetPhoto') {
      check(`${c} 목록 ${uid}`, await fsGet(`${c}?pageSize=1`, uid), want);
      check(`${c} 하위 ${uid}`, await fsWrite(`${c}/x/sub/y`, uid), want);
    }
    if (c !== 'widgetPhoto') check(`${c} 지우기 ${uid}`, await fsDel(`${c}/x/sub/y`, uid), want);
  }
}
for (const uid of ['udaeng', 'kkomi', 'server', null]) check(`skin 읽기 ${uid}`, await fsGet('skin/x', uid), 'no');

const db = (method, path, uid, value) => fetch(`${DB}/${path}.json?ns=${project}-default-rtdb${uid ? `&auth=${encodeURIComponent(token(uid))}` : ''}`, { method, headers: { 'Content-Type': 'application/json' }, ...(value === undefined ? {} : { body: JSON.stringify(value) }) });
const stroke = { color: '#000000', size: 4, points: [{ x: 1, y: 1 }, { x: 2, y: 2 }], by: '우댕', t: now };
for (const [me, you] of [['udaeng', 'kkomi'], ['kkomi', 'udaeng']]) {
  const T = [
    ['낙서장 책 열기', 'PATCH', 'canvas/book', { currentPage: 'main', 'pages/main': { t: 0 } }],
    ['낙서 획 그리기', 'PUT', `canvas/main/strokes/${me}/a`, stroke],
    ['낙서 획 읽기', 'GET', 'canvas/main/strokes'],
    ['내 획 지우기', 'DELETE', `canvas/main/strokes/${me}/a`],
    ['지문 붙이기', 'PATCH', 'canvas/main/meta', { passageUrl: 'https://firebasestorage.googleapis.com/a.jpg' }],
    ['지문 떼기', 'DELETE', 'canvas/main/meta/passageUrl'],
    ['하트', 'PUT', `canvas/main/react/likes/${me}`, true],
    ['댓글', 'PUT', 'canvas/main/react/comments/c1', { by: me === 'udaeng' ? '우댕' : '꼼이', text: '안녕', t: now }],
    ['댓글 지우기', 'DELETE', 'canvas/main/react/comments/c1'],
    ['연필 획', 'PUT', `canvas/main/strokes/${me}/p`, { ...stroke, b: 'pencil', sd: 7 }],
    ['그리는 중 보내기', 'PUT', `canvas/main/live/${me}`, { id: 'a', color: '#000000', size: 4, points: stroke.points, b: 'crayon', sd: 7 }],
    ['상대 그리는 중 보기', 'GET', `canvas/main/live/${you}`],
    ['입력 중', 'PUT', `chatTyping/${me}`, true],
    ['상대 입력 중 보기', 'GET', `chatTyping/${you}`],
    ['푸시 토큰', 'PUT', `pushTokens/${me}`, { token: 'ab', platform: 'ios', t: now }],
    ['잠금화면 칸 토큰', 'PUT', `liveActivityTokens/${me}`, { token: 'ab', t: now }],
    ['잠금화면 칸 시작 토큰', 'PUT', `liveActivityStartTokens/${me}`, { token: 'ab', t: now }],
    ['워치 토큰', 'PUT', `watchTokens/${me}`, { token: 'ab', platform: 'ios', t: now }],
  ];
  for (const [label, method, path, value] of T) {
    const open = await db(method, path, me, value);
    check(`${label} ${me}`, open, 'ok');
    check(`${label} 열쇠 없음`, await db(method, path, null, value), 'no');
    check(`${label} 남`, await db(method, path, 'someone', value), 'no');
  }
  // 상대 획 지우기·페이지 비우기·페이지 지우기
  await db('PUT', `canvas/main/strokes/${you}/b`, you, stroke);
  check(`상대 획 지우개 ${me}`, await db('DELETE', `canvas/main/strokes/${you}/b`, me), 'ok');
  check(`상대 이름으로 그리기 ${me}`, await db('PUT', `canvas/main/strokes/${you}/c`, me, stroke), 'no');
  await db('PUT', `canvas/main/strokes/${you}/b`, you, stroke); await db('PUT', `canvas/main/strokes/${me}/b`, me, stroke);
  check(`페이지 비우기 열쇠 없음`, await db('DELETE', 'canvas/main/strokes', null), 'no');
  check(`페이지 비우기 ${me}`, await db('DELETE', 'canvas/main/strokes', me), 'ok');
  await db('PUT', `canvas/p2/strokes/${me}/b`, me, stroke);
  check(`페이지 지우기 ${me}`, await db('PATCH', '', me, { 'canvas/book/pages/p2': null, 'canvas/book/currentPage': 'main', 'canvas/p2': null }), 'ok');
  check(`상대 입력 중 꾸미기 ${me}`, await db('PUT', `chatTyping/${you}`, me, true), 'no');
}
const put = (path, uid) => fetch(`${ST}?uploadType=media&name=${encodeURIComponent(path)}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', ...head(uid) }, body: 'x' });
for (const top of ['chat', 'chat-video', 'chat-audio', 'voices', 'poems', 'recipes', 'wishlist', 'canvas', 'diary', 'library', 'widgetPhotos/꼼이']) {
  for (const [uid, want] of [['udaeng', 'ok'], ['kkomi', 'ok'], [null, 'no'], ['someone', 'no']]) check(`사진 올리기 ${top} ${uid}`, await put(`${top}/a.jpg`, uid), want);
}
check('피부 사진 우댕', await put('skin/a.jpg', 'udaeng'), 'no');
// 시험 문서를 비운다 — 안 비우면 바로 뒤에 도는 화면 점검 로봇이 빈 껍데기 문서를 읽는다(에뮬레이터 전용 주소라 진짜 창고엔 없는 길).
await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: 'DELETE' });
console.log(`Firestore 묶음 ${names.length}개 포함 ${n}가지 확인, 어긋남 ${bad.length}`);
bad.forEach((b) => console.log(' ✗', b));
process.exit(bad.length ? 1 : 0);
