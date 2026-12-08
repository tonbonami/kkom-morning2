#!/usr/bin/env node
// TestFlight 「테스트할 항목(What to Test)」 읽기·쓰기 — App Store Connect API(배포와 같은 API 키).
// 우댕 12/8 「업뎃해도 뭐가 바뀌는지 모르는데, 내용은 넣을 수 없는거야?」 → 빌드마다 달라진 걸 적어 둔다.
//
// 사용법(키 값은 scripts/.deploy-env 에서 읽는다 — 화면에 찍지 않음):
//   node scripts/tf-notes.mjs 85                 → 85번 빌드에 지금 적힌 글 보기
//   node scripts/tf-notes.mjs 85 notes.txt       → 85번 빌드에 글 넣기(ko·en-US 둘 다 같은 글)
//   node scripts/tf-notes.mjs 86 notes.txt --wait → 빌드가 처리돼 나타날 때까지(최대 25분) 기다렸다 넣기(deploy.sh 가 씀)
import { readFileSync, existsSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUNDLE_ID = 'com.tonbonami.kkommorning';
const [buildNo, notesFile, ...flags] = process.argv.slice(2);
if (!buildNo) { console.error('빌드 번호를 주세요. 예: node scripts/tf-notes.mjs 85'); process.exit(1); }

// .deploy-env 에서 ASC_KEY_ID·ASC_ISSUER_ID 만 꺼낸다.
const env = {};
for (const line of readFileSync(join(ROOT, 'scripts/.deploy-env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*(?:export\s+)?(ASC_KEY_ID|ASC_ISSUER_ID)\s*=\s*["']?([^"'\s#]+)/);
  if (m) env[m[1]] = m[2];
}
const keyPath = join(homedir(), '.appstoreconnect/private_keys', `AuthKey_${env.ASC_KEY_ID}.p8`);
if (!env.ASC_KEY_ID || !env.ASC_ISSUER_ID || !existsSync(keyPath)) { console.error('API 키 설정을 못 찾았어요(scripts/.deploy-env·AuthKey).'); process.exit(1); }

const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' });
  const body = b64({ iss: env.ASC_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' });
  const s = createSign('SHA256').update(`${head}.${body}`).sign({ key: readFileSync(keyPath), dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${s.toString('base64url')}`;
}
async function api(path, init = {}) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${r.status} ${path} ${JSON.stringify(j.errors?.[0]?.detail || j).slice(0, 300)}`);
  return j;
}

const app = (await api(`/v1/apps?filter[bundleId]=${BUNDLE_ID}&limit=1`)).data?.[0];
if (!app) { console.error('앱을 못 찾았어요'); process.exit(1); }

async function findBuild() {
  return (await api(`/v1/builds?filter[app]=${app.id}&filter[version]=${buildNo}&limit=1`)).data?.[0];
}
let build = await findBuild();
if (!build && flags.includes('--wait')) {
  for (let i = 0; i < 50 && !build; i++) { await new Promise((r) => setTimeout(r, 30000)); build = await findBuild(); }
}
if (!build) { console.error(`${buildNo}번 빌드가 아직 없어요(처리 중일 수 있어요).`); process.exit(2); }

const locs = (await api(`/v1/builds/${build.id}/betaBuildLocalizations?limit=50`)).data || [];
if (!notesFile) {
  console.log(`${buildNo}번 빌드(${build.attributes.processingState}) 테스트할 항목:`);
  if (!locs.length) console.log('  (비어 있음)');
  for (const l of locs) console.log(`  [${l.attributes.locale}] ${l.attributes.whatsNew || '(비어 있음)'}`);
  process.exit(0);
}

// 애플이 이모지를 받지 않는다(409 「whatsNew contains invalid characters:'[💚]'」, 빌드 88) → 그림 글자는 빼고 넣는다.
const whatsNew = readFileSync(notesFile, 'utf8')
  .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
  .replace(/[ \t]{2,}/g, ' ')
  .trim()
  .slice(0, 4000);
for (const locale of ['ko', 'en-US']) {
  const have = locs.find((l) => l.attributes.locale === locale);
  if (have) {
    await api(`/v1/betaBuildLocalizations/${have.id}`, { method: 'PATCH', body: JSON.stringify({ data: { type: 'betaBuildLocalizations', id: have.id, attributes: { whatsNew } } }) });
  } else {
    await api('/v1/betaBuildLocalizations', { method: 'POST', body: JSON.stringify({ data: { type: 'betaBuildLocalizations', attributes: { locale, whatsNew }, relationships: { build: { data: { type: 'builds', id: build.id } } } } }) });
  }
}
console.log(`✅ ${buildNo}번 빌드에 테스트할 항목을 넣었어요(ko·en-US).`);
