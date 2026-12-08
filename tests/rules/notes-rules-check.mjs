// 나만 보는 노트 잠금 시험 — 에뮬레이터에서만 돈다(진짜 데이터 X).
//   운영 규칙: firebase emulators:exec --config firebase.notes-test.json --project demo-kkom --only firestore "RULES=open node tests/rules/notes-rules-check.mjs"
//   2단계 규칙: firebase emulators:exec --config firebase.rules-test.json --project demo-kkom --only firestore "RULES=locked node tests/rules/notes-rules-check.mjs"
//   (PATH 에 /opt/homebrew/opt/openjdk/bin)
import assert from 'node:assert/strict';

const project = process.env.GCLOUD_PROJECT || 'demo-kkom';
const host = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8088';
const mode = process.env.RULES === 'locked' ? 'locked' : 'open';
const now = Math.floor(Date.now() / 1000);
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const token = (uid) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
  aud: project, auth_time: now, exp: now + 3600, iat: now,
  firebase: { sign_in_provider: 'custom', identities: {} },
  iss: `https://securetoken.google.com/${project}`, sub: uid, user_id: uid,
})}.`;
const base = `http://${host}/v1/projects/${project}/databases/(default)/documents`;
const auth = (uid) => (uid ? { Authorization: `Bearer ${token(uid)}` } : {});

const noteFields = (extra = {}) => ({
  title: { stringValue: '장보기' },
  body: { stringValue: '우유, 계란' },
  pinned: { booleanValue: false },
  createdAt: { timestampValue: new Date().toISOString() },
  updatedAt: { timestampValue: new Date().toISOString() },
  schemaVersion: { integerValue: '1' },
  ...extra,
});
const write = (path, uid, fields = noteFields()) => fetch(`${base}/${path}`, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json', ...auth(uid) }, body: JSON.stringify({ fields }),
});
const read = (path, uid) => fetch(`${base}/${path}`, { headers: auth(uid) });
const remove = (path, uid) => fetch(`${base}/${path}`, { method: 'DELETE', headers: auth(uid) });

const ok = (r, label) => assert.ok(r.ok, `${label}: ${r.status}`);
const no = (r, label) => assert.ok(r.status === 401 || r.status === 403, `${label}: ${r.status}`);

ok(await write('notes/udaeng/items/n1', 'udaeng'), '우댕이 우댕 노트 쓰기');
ok(await write('notes/kkomi/items/k1', 'kkomi'), '꼼이가 꼼이 노트 쓰기');
ok(await read('notes/udaeng/items/n1', 'udaeng'), '우댕이 우댕 노트 읽기');
ok(await read('notes/udaeng/items', 'udaeng'), '우댕이 우댕 노트 목록');

no(await read('notes/udaeng/items/n1', 'kkomi'), '꼼이가 우댕 노트 읽기 거절');
no(await read('notes/kkomi/items/k1', 'udaeng'), '우댕이 꼼이 노트 읽기 거절');
no(await read('notes/udaeng/items', 'kkomi'), '꼼이가 우댕 노트 목록 거절');
no(await read('notes/udaeng/items/n1', null), '열쇠 없이 읽기 거절');
no(await read('notes/udaeng/items/n1', 'server'), 'server 열쇠로 읽기 거절');
no(await write('notes/udaeng/items/x', 'kkomi'), '꼼이가 우댕 노트 쓰기 거절');
no(await write('notes/udaeng/items/x', null), '열쇠 없이 쓰기 거절');
no(await remove('notes/udaeng/items/n1', 'kkomi'), '꼼이가 우댕 노트 지우기 거절');
no(await write('notes/udaeng', 'udaeng', { a: { booleanValue: true } }), 'notes/{uid} 문서 자체는 막힘');
no(await write('notes/udaeng/items/bad1', 'udaeng', noteFields({ by: { stringValue: '꼼이' } })), '모르는 칸 거절');
no(await write('notes/udaeng/items/bad2', 'udaeng', noteFields({ body: { stringValue: 'a'.repeat(50_001) } })), '본문 5만 자 넘으면 거절');
ok(await write('notes/udaeng/items/n1', 'udaeng', noteFields({ pinned: { booleanValue: true } })), '우댕이 고정 켜기');

// 12/8 사람·날짜·잠금 칸
const occasion = (extra = {}) => ({ mapValue: { fields: {
  label: { stringValue: '꼼이 생일' }, ymd: { stringValue: '2027-09-28' }, source: { stringValue: 'anniv' }, ...extra,
} } });
const linked = (extra = {}) => noteFields({
  personUid: { stringValue: 'kkomi' }, occasion: occasion(),
  remindAt: { timestampValue: new Date(Date.now() + 86_400_000).toISOString() }, remindedAt: { nullValue: null },
  schemaVersion: { integerValue: '2' }, ...extra,
});
ok(await write('notes/udaeng/items/l1', 'udaeng', linked()), '사람·날짜 붙인 노트 쓰기');
ok(await write('notes/udaeng/items/l1', 'udaeng', linked({ locked: { booleanValue: true } })), '노트 잠그기');
no(await write('notes/udaeng/items/l2', 'udaeng', linked({ personUid: { stringValue: 'someone' } })), '모르는 사람 거절');
no(await write('notes/udaeng/items/l3', 'udaeng', linked({ occasion: occasion({ ymd: { stringValue: '9월 28일' } }) })), '날짜 모양 틀리면 거절');
no(await write('notes/udaeng/items/l4', 'udaeng', linked({ occasion: occasion({ spaceId: { stringValue: 'x' } }) })), '붙인 날 안에 모르는 칸 거절');
no(await write('notes/udaeng/items/l5', 'udaeng', noteFields({ remindAt: { timestampValue: new Date().toISOString() } })), '날짜 없이 알림 시각만 거절');
no(await write('notes/udaeng/items/l6', 'udaeng', linked({ locked: { stringValue: 'yes' } })), '잠금이 참거짓 아니면 거절');
no(await read('notes/udaeng/items/l1', 'kkomi'), '꼼이가 우댕의 붙인 노트 읽기 거절');
ok(await remove('notes/udaeng/items/l1', 'udaeng'), '붙인 노트 지우기');
ok(await remove('notes/udaeng/items/n1', 'udaeng'), '우댕이 우댕 노트 지우기');

// 다른 컬렉션은 이번에 안 바뀐다 — 운영은 열린 채, 2단계는 멤버만.
const msg = { text: { stringValue: 'hi' } };
if (mode === 'open') {
  ok(await write('messages/open-check', null, msg), '운영: 다른 컬렉션은 예전처럼 열림');
  no(await write('skin/blocked', null, msg), '운영: skin 은 그대로 막힘');
} else {
  no(await write('messages/locked-check', null, msg), '2단계: 열쇠 없으면 거절');
  ok(await write('messages/locked-check', 'kkomi', msg), '2단계: 멤버 허용');
}

console.log(`노트 잠금 시험 통과(${mode}): 본인만 읽기·쓰기, 상대·무열쇠·server 거절, 다른 컬렉션 그대로`);
