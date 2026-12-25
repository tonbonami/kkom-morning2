import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const calls: { cron: unknown[][]; burst: unknown[][]; count: unknown[][]; check: number } = { cron: [], burst: [], count: [], check: 0 };
vi.mock('./firebaseAdmin', () => ({ adminAuth: () => ({ verifyIdToken: async (t: string) => { if (!t.startsWith('ok:')) throw new Error('bad'); return { uid: t.slice(3) }; } }) }));
vi.mock('./opsStore.server', () => ({
  later: (f: () => Promise<unknown>) => { void f(); },
  recordCron: async (...a: unknown[]) => { calls.cron.push(a); },
  noteBurst: async (...a: unknown[]) => { calls.burst.push(a); },
  countCaller: async (...a: unknown[]) => { calls.count.push(a); },
  checkCrons: async () => { calls.check++; },
}));
import { cronAuthorized, withCron, withMember } from './apiGuard.server';

const post = (body: unknown, key?: string) => new Request('https://x.app/api/t', { method: 'POST', body: JSON.stringify(body), headers: key ? { authorization: `Bearer ${key}` } : {} }) as unknown as NextRequest;
const get = (q = '', key?: string) => new Request(`https://x.app/api/c${q}`, { headers: key != null ? { authorization: `Bearer ${key}` } : {} }) as unknown as NextRequest;
const echo = async (req: NextRequest) => Response.json({ ok: true, got: await req.json() });

beforeEach(() => { calls.cron = []; calls.burst = []; calls.count = []; calls.check = 0; vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('두 사람만 쓰는 길', () => {
  it('지금은 세기만 하고 다 들여보낸다 — 몸도 그대로 넘어간다', async () => {
    const run = withMember('t', echo);
    for (const [key, from, kind] of [['ok:kkomi', '꼼이', 'ok'], ['ok:kkomi', '우댕', 'mismatch'], ['zzz', '꼼이', 'badkey'], ['ok:someone', '꼼이', 'badkey'], [undefined, '꼼이', 'nokey']] as const) {
      const res = await run(post({ from }, key));
      expect(res.status).toBe(200); expect((await res.json()).got).toEqual({ from }); expect(calls.count.at(-1)).toEqual(['t', kind]);
    }
  });
  it('잠그면 열쇠 없는 것·남의 이름으로 온 것을 막는다', async () => {
    vi.stubEnv('API_AUTH_REQUIRED', '1');
    const run = withMember('t', echo);
    expect((await run(post({ from: '꼼이' }, 'ok:kkomi'))).status).toBe(200);
    expect((await run(post({}, 'ok:udaeng'))).status).toBe(200);
    const none = await run(post({ from: '꼼이' })); expect(none.status).toBe(401); expect(none.headers.get('x-kk-auth')).toBe('1');
    expect((await run(post({ from: '우댕' }, 'ok:kkomi'))).status).toBe(403);
    expect((await withMember('save-link', echo, { open: true })(post({ from: '꼼이' }))).status).toBe(200);
  });
  it('터지면 500 으로 답하고 적어 둔다', async () => {
    const res = await withMember('t', async () => { throw new Error('펑'); })(post({}, 'ok:kkomi'));
    expect(res.status).toBe(500); expect(calls.burst).toHaveLength(1); expect(String(calls.burst[0][4])).toContain('펑');
  });
});

describe('정기 작업', () => {
  const bare = async () => Response.json({ ok: true });
  it('열쇠가 안 정해져 있으면 빈 열쇠로 못 들어온다', () => {
    vi.stubEnv('CRON_SECRET', '');
    expect(cronAuthorized(get('', ''))).toBe(false); expect(cronAuthorized(get('?key='))).toBe(false);
  });
  it('진짜로 돈 것만 적는다', async () => {
    vi.stubEnv('CRON_SECRET', 's');
    await withCron('a', bare)(get('', 's')); expect(calls.cron[0].slice(0, 2)).toEqual(['a', true]);
    await withCron('a', bare)(get('?dry=1', 's')); await withCron('a', bare)(get('')); expect(calls.cron).toHaveLength(1);
    await withCron('notify-errands', bare)(get('?key=s')); expect(calls.check).toBe(1);
  });
  it('200 이어도 못 한 일이면 실패로, 터지면 이유와 함께', async () => {
    vi.stubEnv('CRON_SECRET', 's');
    await withCron('a', bare, () => '꼼이 폰에 안 갔어요.')(get('', 's')); expect(calls.cron.at(-1)).toEqual(['a', false, expect.any(Number), '꼼이 폰에 안 갔어요.']);
    expect((await withCron('a', async () => { throw new Error('펑'); })(get('', 's'))).status).toBe(500); expect(calls.cron.at(-1)?.[3]).toBe('펑');
    await withCron('a', async () => Response.json({ error: 'no rtdb' }, { status: 500 }))(get('', 's')); expect(calls.cron.at(-1)?.[3]).toBe('500 no rtdb');
  });
});
