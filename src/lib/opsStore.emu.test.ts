// 고장 알림을 실시간DB 에뮬레이터에 붙여 본다 — scripts/emu.sh "npx vitest run src/lib/opsStore.emu.test.ts" (평소 시험에선 건너뜀)
import { generateKeyPairSync } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const sent: string[] = [], mails: string[] = [];
let pushWorks = true;
vi.mock('./apns', () => ({ sendApns: async (who: string, title: string, body: string) => { if (!pushWorks) return false; sent.push(`${who}|${title}|${body}`); return true; } }));
vi.mock('./mail', () => ({ sendMail: async (m: { subject: string }) => { mails.push(m.subject); return true; } }));

const kst = (s: string) => Date.parse(`${s}+09:00`);
describe.skipIf(!process.env.FIREBASE_DATABASE_EMULATOR_HOST)('고장 알림(에뮬레이터)', () => {
  let ops: typeof import('./opsStore.server'), db: import('firebase-admin/database').Database;
  beforeAll(async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'kkom-morning');
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_B64', Buffer.from(JSON.stringify({ type: 'service_account', project_id: 'kkom-morning', client_email: 'a@b.c', private_key: privateKey })).toString('base64'));
    ops = await import('./opsStore.server'); db = (await import('./firebaseAdmin')).adminRtdb()!;
    vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  beforeEach(async () => { sent.length = 0; mails.length = 0; pushWorks = true; await db.ref('ops').remove(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(kst('2026-12-28T10:07:00')); });
  afterAll(async () => { vi.useRealTimers(); await db.ref('ops').remove(); await db.app.delete(); });

  it('자주 도는 작업은 세 번 이어서, 하루 한 번짜리는 바로 — 우댕에게만', async () => {
    await ops.recordCron('notify-commute', false, 5, '펑'); await ops.recordCron('notify-commute', false, 5, '펑'); expect(sent).toEqual([]);
    await ops.recordCron('notify-commute', false, 5, '펑'); expect(sent).toHaveLength(1); expect(sent[0]).toMatch(/^udaeng\|고장: 열차 알림\|3번 이어서/);
    await ops.recordCron('notify-commute', false, 5, '펑'); expect(sent).toHaveLength(1);   // 같은 고장은 12시간에 한 번
    await ops.recordCron('notify-morning', false, 5, '꼼이 폰에 안 갔어요.'); expect(sent[1]).toContain('아침 날씨 알림');
    await ops.recordCron('notify-commute', true, 5, null); expect((await db.ref('ops/cron/notify-commute').get()).val().fails).toBe(0);
  });
  it('제때 안 돈 것을 찾는다 — 처음 켤 땐 조용', async () => {
    await ops.checkCrons(); expect(sent).toEqual([]); expect((await db.ref('ops/since').get()).val()).toBeGreaterThan(0);
    const at = kst('2026-12-28T10:05:00'); await db.ref('ops/since').set(kst('2026-12-26T00:00:00'));
    await db.ref('ops/cron').set(Object.fromEntries(ops.CRONS.map((c) => [c.name.replace(/\//g, '_'), { at, fails: 0 }])));
    await ops.checkCrons(); expect(sent).toEqual([]);
    await db.ref('ops/cron/notify-morning/at').set(kst('2026-12-25T07:10:00')); await ops.checkCrons(); await ops.checkCrons();
    expect(sent).toEqual(['udaeng|고장: 아침 날씨 알림|07시 10분에 돌았어야 하는데 안 돌았어요.']);
    await db.ref('ops/cron').remove(); await ops.checkCrons(); expect(sent[1]).toContain('정기 알림이 멈췄어요'); expect(sent).toHaveLength(2);
  });
  it('밤에 난 고장은 모아 뒀다 아침에 한 번', async () => {
    vi.setSystemTime(kst('2026-12-28T03:00:00')); await db.ref('ops/since').set(kst('2026-12-28T02:59:00'));
    await ops.opsAlert('a', '고장: 하나', 'ㄱ'); await ops.opsAlert('b', '고장: 둘', 'ㄴ'); expect(sent).toEqual([]);
    vi.setSystemTime(kst('2026-12-28T08:01:00')); await db.ref('ops/cron').set(Object.fromEntries(ops.CRONS.map((c) => [c.name.replace(/\//g, '_'), { at: kst('2026-12-28T08:00:00') }])));
    await Promise.all([ops.checkCrons(), ops.checkCrons()]); await ops.checkCrons();
    expect(sent).toEqual(['udaeng|밤사이 고장 2가지|하나 · 둘']);
  });
  it('푸시가 안 되면 메일로, 하루 여덟 번까지만', async () => {
    pushWorks = false; await ops.opsAlert('x', '고장: 푸시', 'b'); expect(mails).toEqual(['[꼼모닝] 고장: 푸시']);
    pushWorks = true; for (let i = 0; i < 12; i++) await ops.opsAlert(`y${i}`, `고장 ${i}`, 'b'); expect(sent).toHaveLength(7);
  });
  it('폰에 세 번 이어서 못 닿으면 — 잘 되면 다시 0', async () => {
    for (let i = 0; i < 2; i++) await ops.noteApns('kkomi', false, '410'); await ops.noteApns('kkomi', true, '200'); await ops.noteApns('kkomi', false, '410'); expect(sent).toEqual([]);
    await ops.noteApns('kkomi', false, '410'); await ops.noteApns('kkomi', false, '410'); await ops.noteApns('kkomi', false, '410');
    expect(sent).toHaveLength(1); expect(sent[0]).toContain('꼼이 폰에 알림이 안 가요');
  });
  it('요청을 세고, 폰 오류를 묶는다', async () => {
    await Promise.all([ops.countCaller('live-activity/ping', 'ok'), ops.countCaller('live-activity/ping', 'ok')]);
    expect((await db.ref('ops/callers/2026-12-28/live-activity_ping/ok').get()).val()).toBe(2);
    expect(await ops.noteClient('error_abc', { msg: 'x' }, 'kkomi')).toBe(1); expect(await ops.noteClient('error_abc', { msg: 'x' }, 'udaeng')).toBe(2);
  });
});
