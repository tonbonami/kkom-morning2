// 서버 길의 문단속 — 정기 작업(withCron)과 두 사람만 쓰는 길(withMember).
//   withMember: 앱이 실어 보낸 로그인 열쇠(ID 토큰)로 우댕·꼼이인지 본다.
//     지금은 세기만 하고 막지 않는다. 두 폰·위젯·워치가 모두 열쇠를 싣는 걸 숫자로 본 뒤 API_AUTH_REQUIRED=1 로 막는다.
//   둘 다: 실패하면 우댕 폰에 알린다(opsStore.server.ts).
import { NextResponse, type NextRequest } from 'next/server';
import { adminAuth } from './firebaseAdmin';
import { checkCrons, countCaller, later, noteBurst, recordCron } from './opsStore.server';

export type Member = { uid: 'udaeng' | 'kkomi'; name: '우댕' | '꼼이' };
type Handler = (req: NextRequest) => Promise<Response>;

/** 정기 작업·손으로 시험할 때의 열쇠. 열쇠가 안 정해져 있으면 아무도 못 들어온다. */
export function cronAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET || '';
  if (!secret) return false;
  return req.headers.get('authorization') === `Bearer ${secret}` || new URL(req.url).searchParams.get('key') === secret;
}

export async function requestMember(req: Request): Promise<Member | null> {
  const m = /^Bearer (.+)$/.exec(req.headers.get('authorization') || '');
  const auth = adminAuth();
  if (!m || !auth) return null;
  try {
    const { uid } = await auth.verifyIdToken(m[1]);
    if (uid === 'udaeng') return { uid, name: '우댕' };
    if (uid === 'kkomi') return { uid, name: '꼼이' };
  } catch { /* 만료·위조 */ }
  return null;
}

const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

/** bad: 답은 200 인데 사실은 못 한 일이면 이유를 돌려준다 */
export function withCron(name: string, run: Handler, bad?: (json: Record<string, unknown>) => string | null): Handler {
  return async (req) => {
    const t0 = Date.now(), q = new URL(req.url).searchParams;
    const real = cronAuthorized(req) && !q.get('dry') && !q.get('fake');
    try {
      const res = await run(req);
      if (real) {
        const json = (await res.clone().json().catch(() => null)) as Record<string, unknown> | null;
        const err = res.status >= 400 ? `${res.status} ${json?.error ?? ''}` : json?.ok === false ? String(json.error ?? 'ok:false') : (json && bad?.(json)) || null;
        await recordCron(name, !err, Date.now() - t0, err).catch(() => {});
        if (name === 'notify-errands') await checkCrons().catch(() => {});   // 5분마다 — 다른 작업들이 제때 돌았나
      }
      return res;
    } catch (e) {
      console.error(`[cron] ${name} 실패`, e);
      if (real) await recordCron(name, false, Date.now() - t0, short(e)).catch(() => {});
      return NextResponse.json({ ok: false, error: 'failed' }, { status: 500 });
    }
  };
}

/** open: 열쇠를 실을 수 없는 길(아이폰 「공유」 창 — 앱과 보관함을 같이 못 쓴다)은 잠근 뒤에도 세기만 한다 */
export function withMember(name: string, run: Handler, opts?: { open?: boolean }): Handler {
  return async (req) => {
    const who = await requestMember(req);
    const from = who ? await req.clone().json().then((b) => (b as { from?: unknown })?.from, () => null) : null;
    const wrong = !!who && (from === '우댕' || from === '꼼이') && from !== who.name;
    const kind = who ? (wrong ? 'mismatch' : 'ok') : req.headers.get('authorization') ? 'badkey' : 'nokey';
    later(() => countCaller(name, kind));
    if (kind !== 'ok' && !opts?.open && process.env.API_AUTH_REQUIRED === '1') {
      return NextResponse.json({ error: 'member' }, { status: wrong ? 403 : 401, headers: { 'x-kk-auth': '1' } });
    }
    const fail = (why: string) => later(() => noteBurst(`api_${name}`, 3, 3600_000, '고장: 서버가 일을 못 하고 있어요', `${name} — 한 시간에 세 번 실패했어요. ${why}`));
    try {
      const res = await run(req);
      if (res.status >= 500) fail(String(res.status));
      return res;
    } catch (e) {
      console.error(`[api] ${name} 실패`, e);
      fail(short(e));
      return NextResponse.json({ ok: false, error: 'failed' }, { status: 500 });
    }
  };
}
