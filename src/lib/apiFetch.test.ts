import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let user: { getIdToken: (fresh?: boolean) => Promise<string> } | null = null;
vi.mock('./auth', () => ({ getClientAuth: () => ({ currentUser: user, authStateReady: async () => {} }) }));
vi.mock('./demo', () => ({ isDemo: () => false }));
vi.mock('./emu', () => ({ usingEmulator: false }));

type Sent = { url: string; key: string | null; body: unknown; type: string | null };
let sent: Sent[] = [], answer: (n: number) => Response;
const win = () => (globalThis as unknown as { window: { fetch: typeof fetch } }).window;
beforeEach(async () => {
  sent = []; answer = () => new Response('{}'); user = { getIdToken: async (f) => (f ? 'new' : 'old') };
  vi.stubGlobal('window', { location: new URL('https://x.app/chat'), fetch: async (u: string, i?: RequestInit) => { const h = new Headers(i?.headers); sent.push({ url: u, key: h.get('authorization'), body: i?.body, type: h.get('content-type') }); return answer(sent.length); } });
  vi.resetModules(); (await import('./apiFetch')).installApiFetch();
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const post = (u: string, h: Record<string, string> = { 'Content-Type': 'application/json' }) => win().fetch(u, { method: 'POST', headers: h, body: '{"a":1}' });

describe('서버로 보내는 쓰기에 열쇠 싣기', () => {
  it('우리 서버 쓰기에만 — 몸과 머리글은 그대로', async () => {
    await post('/api/bump'); expect(sent[0]).toEqual({ url: '/api/bump', key: 'Bearer old', body: '{"a":1}', type: 'application/json' });
    await post('/api/auth/login'); await post('https://other.app/api/bump'); await win().fetch('/api/weather'); await post('/api/skin/log', { authorization: 'Bearer mine' });
    expect(sent.slice(1).map((s) => s.key)).toEqual([null, null, null, 'Bearer mine']);
  });
  it('열쇠가 없거나 늦으면 그냥 보낸다', async () => {
    user = null; await post('/api/bump'); expect(sent[0].key).toBeNull();
    vi.useFakeTimers(); user = { getIdToken: () => new Promise(() => {}) };
    const p = post('/api/bump'); await vi.advanceTimersByTimeAsync(2600); await p; expect(sent[1].key).toBeNull();
  });
  it('문단속에 걸린 401 이면 열쇠를 새로 받아 한 번만 더', async () => {
    answer = () => new Response('{}', { status: 401, headers: { 'x-kk-auth': '1' } });
    expect((await post('/api/bump')).status).toBe(401); expect(sent.map((s) => s.key)).toEqual(['Bearer old', 'Bearer new']);
    answer = () => new Response('{}', { status: 401 }); await post('/api/skin/log'); expect(sent).toHaveLength(3);
  });
});
