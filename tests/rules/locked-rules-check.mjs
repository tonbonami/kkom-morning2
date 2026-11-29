import assert from 'node:assert/strict';

const project = process.env.GCLOUD_PROJECT || 'demo-kkom';
const now = Math.floor(Date.now() / 1000);
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = (uid) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
  aud: project,
  auth_time: now,
  exp: now + 3600,
  firebase: { sign_in_provider: 'custom', identities: {} },
  iat: now,
  iss: `https://securetoken.google.com/${project}`,
  sub: uid,
  user_id: uid,
})}.`;

const firestore = `http://127.0.0.1:8088/v1/projects/${project}/databases/(default)/documents`;
const rtdb = 'http://127.0.0.1:9008';
const storage = `http://127.0.0.1:9198/v0/b/${project}.appspot.com/o`;

async function firestoreWrite(path, uid) {
  return fetch(`${firestore}/${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(uid ? { Authorization: `Bearer ${token(uid)}` } : {}),
    },
    body: JSON.stringify({ fields: { ok: { booleanValue: true } } }),
  });
}

async function storageWrite(path, uid) {
  return fetch(`${storage}?uploadType=media&name=${encodeURIComponent(path)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain',
      ...(uid ? { Authorization: `Bearer ${token(uid)}` } : {}),
    },
    body: 'locked-rules-test',
  });
}

async function rtdbWrite(path, uid, value) {
  // ⚠️ ns 를 안 주면 에뮬레이터가 규칙 없는 기본 이름공간에 써서 무열쇠도 200 이 났다(Claude 2026-11-29).
  const auth = uid ? `&auth=${encodeURIComponent(token(uid))}` : '';
  return fetch(`${rtdb}/${path}.json?ns=${project}-default-rtdb${auth}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
}

function allowed(response, label) {
  assert.ok(response.ok, `${label}: ${response.status}`);
}
function denied(response, label) {
  assert.ok(response.status === 401 || response.status === 403, `${label}: ${response.status}`);
}

denied(await firestoreWrite('messages/no-auth'), 'Firestore 무열쇠 거절');
allowed(await firestoreWrite('messages/udaeng', 'udaeng'), 'Firestore 우댕 허용');
allowed(await firestoreWrite('messages/kkomi', 'kkomi'), 'Firestore 꼼이 허용');
allowed(await firestoreWrite('messages/server', 'server'), 'Firestore server 허용');
denied(await firestoreWrite('skin/blocked', 'udaeng'), 'Firestore skin 우댕 거절');
denied(await firestoreWrite('skin/blocked-server', 'server'), 'Firestore skin server 클라이언트 거절');
allowed(await firestoreWrite(`widgetPhoto/${encodeURIComponent('꼼이')}`, 'udaeng'), 'Firestore 위젯 사진 우댕→꼼이 허용');
allowed(await firestoreWrite(`widgetPhoto/${encodeURIComponent('우댕')}`, 'kkomi'), 'Firestore 위젯 사진 꼼이→우댕 허용');

denied(await storageWrite('chat/no-auth.txt'), 'Storage 무열쇠 거절');
allowed(await storageWrite('chat/udaeng.txt', 'udaeng'), 'Storage 우댕 허용');
allowed(await storageWrite('chat/kkomi.txt', 'kkomi'), 'Storage 꼼이 허용');
allowed(await storageWrite('chat/server.txt', 'server'), 'Storage server 허용');
denied(await storageWrite('skin/blocked.txt', 'udaeng'), 'Storage skin 거절');
allowed(await storageWrite(`widgetPhotos/${'꼼이'}/photo.jpg`, 'udaeng'), 'Storage 위젯 사진 우댕→꼼이 허용');
allowed(await storageWrite(`widgetPhotos/${'우댕'}/photo.jpg`, 'kkomi'), 'Storage 위젯 사진 꼼이→우댕 허용');

denied(await rtdbWrite('canvas/book/currentPage', null, 'main'), 'RTDB 무열쇠 거절');
allowed(await rtdbWrite('canvas/book/currentPage', 'udaeng', 'main'), 'RTDB 우댕 허용');
allowed(await rtdbWrite('canvas/book/currentPage', 'kkomi', 'main'), 'RTDB 꼼이 허용');
allowed(await rtdbWrite('canvas/book/currentPage', 'server', 'main'), 'RTDB server 허용');
denied(await rtdbWrite('chatTyping/kkomi', 'udaeng', true), 'RTDB 다른 사용자 경로 쓰기 거절');
allowed(await rtdbWrite('chatTyping/udaeng', 'udaeng', true), 'RTDB 본인 경로 쓰기 허용');

console.log('잠금 규칙 시험 통과: 무열쇠 거절, 두 사람·server·위젯 사진 허용, skin 거절');
