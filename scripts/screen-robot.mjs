// 화면 점검 로봇 — 모든 화면을 우댕·꼼이로 한 번씩 열어 보고 고장 흔적을 모은다(진짜 데이터·진짜 폰엔 닿지 않는다).
//   쓰는 법: npm run build && scripts/emu.sh "node scripts/screen-robot.mjs"          잠긴 가짜 창고(에뮬레이터) + 두 사람 꼼톡 왕복
//            npm run build && node scripts/screen-robot.mjs demo                       시연 모드로만(에뮬레이터 없이)
//   잡는 것: 권한 거절 · 화면 오류 · 빈 화면 · 옆으로 넘침 · 안 열리는 파일 · 진짜 Firebase 로 새는 요청 · 느린 화면
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const WebSocket = createRequire(import.meta.url)('next/dist/compiled/ws');
const MODE = process.argv[2] === 'demo' ? 'demo' : 'emu';
const CHAT = process.argv[3] === 'chat';   // 꼼톡 왕복만
const ONLY = CHAT ? '' : process.argv[3];
const OUT = process.env.ROBOT_OUT || path.join(os.tmpdir(), 'kkom-robot');
fs.mkdirSync(OUT, { recursive: true });
const PORT = MODE === 'demo' ? 3101 : 3100, BASE = `http://localhost:${PORT}`, CDP = PORT + 6233;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const routes = execSync('git ls-files src/app', { encoding: 'utf8' }).split('\n')
  .filter((f) => /page\.tsx$/.test(f)).map((f) => f.replace('src/app', '').replace(/\/page\.tsx$/, '') || '/')
  .filter((r) => !/test|\[|^\/login$/.test(r)).filter((r) => !CHAT && (!ONLY || ONLY.split(',').includes(r)));

const server = spawn('npx', ['next', 'start', '-p', String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', (d) => { serverLog += d; }); server.stderr.on('data', (d) => { serverLog += d; });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kkom-robot-chrome-'));   // 우댕 크롬과 완전히 따로인 빈 프로필
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', '--disable-gpu',
  // ⚠️ 가장 중요한 안전장치(2026-12-25 사고): 이 맥 밖 주소는 전부 못 찾게 한다. 시험 모드가 안 켜진 탭이 생겨도 진짜 Firebase·폰에 닿을 길이 없다.
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1', 'about:blank'], { stdio: 'ignore' });
const stop = () => { server.kill(); chrome.kill(); };
process.on('exit', stop);
for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/manifest.webmanifest`)).ok) break; } catch { /* 아직 */ } await sleep(500); if (i === 59) { console.error('앱 서버가 안 떠요\n', serverLog); process.exit(2); } }
let ver; for (let i = 0; i < 40 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json(); } catch { await sleep(250); } }

const ws = new WebSocket(ver.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 1 << 28 });
await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
let seq = 0; const waits = new Map(); const listeners = new Map();
ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.id) { const w = waits.get(m.id); waits.delete(m.id); if (m.error) w?.[1](new Error(m.error.message)); else w?.[0](m.result); }
  else if (m.sessionId) listeners.get(m.sessionId)?.(m.method, m.params);
});
const send = (method, params = {}, sessionId) => new Promise((r, j) => { const id = ++seq; waits.set(id, [r, j]); ws.send(JSON.stringify({ id, method, params, sessionId })); });

const LOCAL = /^(localhost|127\.0\.0\.1)$/;
const REAL = /(firestore|identitytoolkit|securetoken)\.googleapis\.com$|firebasedatabase\.app$|firebaseio\.com$/;   // 사진 주소(firebasestorage)는 예시 데이터에도 있어 막히기만 하고 넘어간다
const API_GET = new Set(['/api/air', '/api/weather', '/api/weather-now', '/api/og-preview', '/api/ig-thumb']);
// 진짜 쪽으로 가려는 기척이 하나라도 있으면 그 자리에서 끝낸다(길은 이미 막혀 있다).
function leak(what) { if (MODE === 'demo') { results.push({ who: '시연', where: '연결', items: [`밖으로 나가려 함: ${what}`] }); return; } console.error(`\n🚨 진짜 창고·서버로 가려 해서 멈춤: ${what}`); stop(); process.exit(3); }
const clean = (u) => String(u).split('?')[0].slice(0, 140);   // 주소의 열쇠·토큰은 기록에 남기지 않는다
const TABS = Number(process.env.ROBOT_TABS || 4);   // 사람마다 동시에 여는 탭 수
async function person(name) {
  // 탭마다 브라우저 공간을 따로 — 에뮬레이터는 HTTP/1.1 이라, 같은 공간의 탭끼리는 연결 6개를 나눠 쓰다 서로 막힌다.
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const p = { name, log: [], bytes: 0, reqs: new Map() };
  const S = (m, q) => send(m, q, sessionId);
  listeners.set(sessionId, (method, q) => {
    if (method === 'Fetch.requestPaused') {
      const u = new URL(q.request.url);
      const ok = !/^localhost$/.test(u.hostname) || !u.pathname.startsWith('/api/') || (q.request.method === 'GET' && API_GET.has(u.pathname));
      if (!ok) { p.log.push(['막은 서버 요청', `${q.request.method} ${u.pathname}`]); if (q.request.method !== 'GET') leak(`${name} ${q.request.method} ${u.pathname}`); }
      S(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId: q.requestId } : { requestId: q.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
      return;
    }
    if (method === 'Network.webSocketCreated') { const h = new URL(q.url).hostname; if (!LOCAL.test(h)) leak(`${name} 실시간 연결 ${h}`); }
    if (method === 'Runtime.exceptionThrown') p.log.push(['오류', (q.exceptionDetails.exception?.description || q.exceptionDetails.text || '').split('\n').slice(0, 2).join(' ')]);
    if (method === 'Runtime.consoleAPICalled' && (q.type === 'error' || q.type === 'warning')) {
      const t = q.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 260);
      if (/permission|insufficient|PERMISSION_DENIED|unauthorized/i.test(t)) p.log.push(['권한 거절', t]);
      else if (q.type === 'error') { if (!/ERR_NAME_NOT_RESOLVED|BLOCKED_BY_CLIENT/.test(t)) p.log.push(['콘솔 오류', t]); }
    }
    if (method === 'Network.requestWillBeSent') {
      p.reqs.set(q.requestId, q.request.url);
const h = new URL(q.request.url).hostname;
      if (REAL.test(h)) leak(`${name} ${h}`);
    }
    if (method === 'Network.responseReceived' && q.response.status >= 400) p.log.push(['안 열림', `${q.response.status} ${clean(q.response.url)}`]);
    if (method === 'Network.loadingFinished') p.bytes += q.encodedDataLength;
    if (method === 'Network.loadingFailed' && !q.canceled) { const u = p.reqs.get(q.requestId) || ''; if (u.startsWith(BASE) && !/BLOCKED/i.test(q.errorText)) p.log.push(['요청 실패', `${q.errorText} ${clean(u)}`]); }
  });
  await S('Page.enable'); await S('Runtime.enable'); await S('Network.enable'); await S('Emulation.setFocusEmulationEnabled', { enabled: true });
  await S('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] });
  await S('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true });
  await S('Emulation.setTouchEmulationEnabled', { enabled: true });
  p.S = S;
  p.close = () => send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  p.js = async (code) => { const r = await S('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  p.go = async (url, wait = 2600) => { p.log.length = 0; p.bytes = 0; await S('Page.navigate', { url: BASE + url + (MODE === 'emu' && !/[?&]emu=/.test(url) ? `${url.includes('?') ? '&' : '?'}emu=1` : '') }); await sleep(wait); };
  p.until = async (code, label, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = await p.js(code); if (v) return v; } catch { /* 넘어가는 중 */ } await sleep(200); } throw new Error(`${label} — ${ms / 1000}초 안에 안 됨`); };
  p.shot = async (file) => fs.writeFileSync(path.join(OUT, file), Buffer.from((await S('Page.captureScreenshot', { format: 'jpeg', quality: 70 })).data, 'base64'));
  if (MODE === 'emu') { await p.go('/login?emu=1', 300); await p.until(`return location.pathname === '/login' && document.readyState === 'complete' && sessionStorage.getItem('kk-emu') === '1'`, '시험 모드 켜기', 15000); await p.js(`localStorage.setItem('kkom-user', JSON.stringify({ 로그인코드: 'emu', name: ${JSON.stringify(name)}, 이름: ${JSON.stringify(name === '꼼이' ? '꼼✌️' : name)} }))`); }
  return p;
}

// 원래 그런 것 — 세지 않는다. 바깥 길을 막아서 나는 실패, 잠긴 화면이 돌려보내는 것.
const EXPECTED = [
  (w, r, i) => /^콘솔 오류: (API error|데이터 로드 실패|소설 데이터 로드 실패): TypeError: Failed to fetch/.test(i),
  (w, r, i) => i === '다른 화면으로: /skin' && r.startsWith('/skin/'),
  (w, r, i) => i === '다른 화면으로: /' && r === '/quick/bump',
  (w, r, i) => i === '다른 화면으로: /settings' && r === '/settings/chat-fx' && w === '꼼이',
];
const results = []; let fails = 0;
const note = (who, where, items) => { const uniq = [...new Set(items.map((x) => x.join(': ')))].filter((i) => !EXPECTED.some((f) => f(who, where, i))); if (uniq.length) { fails += uniq.length; results.push({ who, where, items: uniq }); } };
const step = async (label, fn) => { const t = Date.now(); try { await fn(); console.log('  ✓', label, `${((Date.now() - t) / 1000).toFixed(1)}초`); } catch (e) { fails++; results.push({ who: '둘', where: label, items: [e.message] }); console.log('  ✗', label, '—', e.message); } };

async function visit(p, r) {
  const q = MODE === 'demo' ? `?demo=1&as=${encodeURIComponent(p.name)}` : '';
  await p.go(r + q, Number(process.env.ROBOT_WAIT || 3200));
  const v = await p.js(`return { text: document.body.innerText.trim().length, imgs: document.images.length, over: document.documentElement.scrollWidth - innerWidth, path: location.pathname, bad: [...document.images].filter(i => i.complete && !i.naturalWidth && i.src && i.src.startsWith(location.origin) && getComputedStyle(i).display !== 'none').map(i => i.getAttribute('src')).slice(0, 4), crash: /Application error|client-side exception/.test(document.body.innerText) }`).catch((e) => ({ err: e.message }));
  const items = [...p.log];
  if (v.err) items.push(['화면 읽기 실패', v.err]);
  if (v.crash) items.push(['화면 멈춤', '오류 화면']);
  if (!v.err && v.text < 5 && v.imgs < 1) items.push(['빈 화면', `글자 ${v.text}`]);
  if (v.over > 1) items.push(['옆으로 넘침', `${v.over}px`]);
  if (v.path && v.path !== r) items.push(['다른 화면으로', v.path]);
  for (const x of v.bad ?? []) items.push(['깨진 그림', String(x).slice(0, 120)]);
  note(p.name, r, items);
  await p.shot(`${MODE}-${p.name}-${r === '/' ? 'home' : r.slice(1).replace(/\//g, '_')}.jpg`).catch(() => {});
  process.stdout.write(items.length ? '✗' : '·');
}

// 시작 전 자가 확인 — 이 브라우저가 정말 밖으로 못 나가는지. 나가지면 아무 화면도 열지 않고 끝낸다.
{
  const { targetId } = await send('Target.createTarget', { url: `${BASE}/manifest.webmanifest` });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await sleep(500);
  const r = await send('Runtime.evaluate', { expression: `Promise.all(['https://www.gstatic.com/generate_204','https://example.com/'].map(u => fetch(u, { mode: 'no-cors', cache: 'no-store' }).then(() => 'open', () => 'shut'))).then(a => a.join())`, awaitPromise: true, returnByValue: true }, sessionId);
  await send('Target.closeTarget', { targetId });
  if (r.result.value !== 'shut,shut') { console.error('🚨 브라우저가 밖으로 나갈 수 있어서 시작하지 않아요:', r.result.value); stop(); process.exit(3); }
  console.log('안전 확인: 이 브라우저는 맥 밖으로 못 나감');
}

const t0 = Date.now(); let people = [await person('우댕'), await person('꼼이')];
if (MODE === 'emu') {
  const [p] = people;
  await p.go('/settings?emuseed=1', 1000);
  const n = await p.until('return document.documentElement.dataset.emuSeed', '예시 데이터 붓기', 30000).catch((e) => { note('우댕', '예시 데이터', [['실패', e.message], ...p.log]); return 0; });
  console.log('예시 문서', n);
}
await Promise.all(people.map(async (first) => {
  const queue = [...routes];
  const tabs = [first]; while (tabs.length < Math.min(TABS, queue.length)) tabs.push(await person(first.name));
  await Promise.all(tabs.map(async (p) => { for (let r = queue.shift(); r; r = queue.shift()) await visit(p, r).catch((e) => note(p.name, r, [['점검 실패', e.message]])); if (p !== first) await p.close(); }));
}));
console.log(` 화면 ${routes.length}개 × 두 사람, ${Math.round((Date.now() - t0) / 1000)}초`);

if (MODE === 'emu' && !ONLY) {
  // 화면을 돌던 탭은 닫고 새로 연다 — 오래 쓴 탭은 에뮬레이터 연결이 막혀 있을 수 있다.
  for (const p of people) await p.close();
  people = [await person('우댕'), await person('꼼이')];
  const [u, k] = people; const mark = Date.now().toString(36);
  const openChat = async (p) => { await p.go('/', 1500); await p.until(`const b = document.querySelector('button[aria-label="꼼톡"]'); b?.click(); return !!b`, '꼼톡 단추', 15000); await p.until(`return !!document.querySelector('textarea')`, '꼼톡 열기'); };
  const type = async (p, t) => { await p.js(`document.querySelector('textarea').focus()`); await p.S('Input.insertText', { text: t }); await sleep(250); };
  const press = (p) => p.js(`[...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === '보내기').click()`);
  const sees = (p, t) => p.until(`return document.body.innerText.includes(${JSON.stringify(t)})`, `「${t}」 보이기`, 20000);
  console.log('두 사람 꼼톡');
  await step('둘 다 꼼톡 열기', async () => { await openChat(u); await openChat(k); });
  await step('우댕 → 꼼이 톡', async () => { await type(u, `안녕 ${mark}`); await press(u); await sees(k, `안녕 ${mark}`); });
  await step('꼼이 → 우댕 톡', async () => { await type(k, `응 ${mark}`); await press(k); await sees(u, `응 ${mark}`); });
  await step('껐다 켜도 톡이 남아 있음', async () => { await openChat(k); await sees(k, `안녕 ${mark}`); await sees(k, `응 ${mark}`); });
  // 못 보낸 톡 보관함 — 앱이 꺼진 사이 남은 톡이 한 번만 가고, 이미 간 톡은 안 덮고, 가기 전에 지운 톡은 안 가야 한다.
  const BOX = 'kk-chat-outbox-v1';
  const leave = (p, items) => p.js(`localStorage.setItem('${BOX}', ${JSON.stringify(JSON.stringify(items))})`);
  const boxEmpty = (p) => p.until(`return !localStorage.getItem('${BOX}')`, '보관함 비기', 15000);
  const count = (p, t) => p.js(`return document.body.innerText.split(${JSON.stringify(t)}).length - 1`);
  const mine = (id, text, extra = {}) => ({ id: `${id}${mark}`, from: '우댕', payload: { from: '우댕', text, ...(extra.deliverAt ? { capsule: true } : {}) }, pushText: extra.deliverAt ? '' : text, at: Date.now(), ...extra });
  const stored = async () => ((await (await fetch('http://127.0.0.1:8686/v1/projects/kkom-morning/databases/(default)/documents/messages?pageSize=300&orderBy=createdAt%20desc', { headers: { Authorization: 'Bearer owner' } })).json()).documents ?? []).map((d) => d.fields.text?.stringValue);
  const offline = (p, on) => p.S('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await step('꺼진 사이 남은 톡은 다시 켜면 간다', async () => { await leave(u, [mine('left', `남은톡 ${mark}`)]); await openChat(u); await sees(k, `남은톡 ${mark}`); await boxEmpty(u); });
  await step('이미 간 톡은 덮지 않고 두 번 가지 않는다', async () => {
    await leave(u, [mine('left', `덮은톡 ${mark}`)]); await openChat(u); await boxEmpty(u); await sleep(1200);
    if (await count(k, `덮은톡 ${mark}`)) throw new Error('이미 간 톡을 덮었어요');
    const n = (await stored()).filter((t) => t === `남은톡 ${mark}`).length;   // 화면엔 홈 미리보기도 있어 창고 문서로 센다
    if (n !== 1) throw new Error(`같은 톡이 ${n}개 들어갔어요`);
  });
  await step('가기 전에 지운 톡은 가지 않는다', async () => {
    await offline(u, true); await type(u, `지울톡 ${mark}`); await press(u); await sees(u, `지울톡 ${mark}`);
    await u.js(`const el = [...document.querySelectorAll('div,span,p')].filter(e => e.innerText?.trim() === ${JSON.stringify(`지울톡 ${mark}`)}).pop(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
    await u.until(`return [...document.querySelectorAll('button')].some(b => b.innerText.trim() === '삭제')`, '삭제 단추');
    await u.js(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '삭제').click()`);
    await boxEmpty(u); await offline(u, false); await openChat(u); await sleep(2500);
    if (await count(k, `지울톡 ${mark}`) || await count(u, `지울톡 ${mark}`)) throw new Error('지운 톡이 보여요');
  });
  await step('타임캡슐을 심어 둬도 새 톡 점이 켜진다', async () => {
    await leave(u, [mine('cap', `캡슐 ${mark}`, { deliverAt: Date.now() + 864e5 })]); await openChat(u); await sees(u, `캡슐 ${mark}`); await boxEmpty(u);
    if (await count(k, `캡슐 ${mark}`)) throw new Error('캡슐이 미리 보여요');
    await k.go('/', 3500); await openChat(k); await k.go('/', 3500);
    await type(u, `점켜 ${mark}`); await press(u);
    await k.until(`return !!document.querySelector('button[aria-label="꼼톡"] .bg-rose-500')`, '새 톡 점', 12000);
  });
  note('우댕', '꼼톡 왕복', u.log); note('꼼이', '꼼톡 왕복', k.log);
}

console.log(`\n== 찾은 것 ${fails}가지`);
const by = new Map(); for (const r of results) for (const i of r.items) by.set(i, [...(by.get(i) ?? []), `${r.who} ${r.where}`]);
for (const [i, w] of [...by].sort((a, b) => b[1].length - a[1].length)) console.log(`- ${i}\n    ${w.length > 6 ? w.slice(0, 6).join(', ') + ` 외 ${w.length - 6}` : w.join(', ')}`);
fs.writeFileSync(path.join(OUT, `${MODE}.json`), JSON.stringify(results, null, 1));
console.log('사진·기록:', OUT);
stop(); process.exit(fails ? 1 : 0);
