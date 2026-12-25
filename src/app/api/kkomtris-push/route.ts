// 꼼트리스 알림 — 이어 쌓기 넘김·성공과 하루 한 판 완료.
//   보낸 쪽 말을 믿지 않고 저장 문서를 다시 읽으며, relay는 rev마다, daily는 사람마다 한 번만 보낸다.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { doc, runTransaction } from 'firebase/firestore';
import { pushTo } from '@/lib/errandPush.server';
import { withMember } from '@/lib/apiGuard.server';

const NAME = { u: '우댕', k: '꼼이' } as const;
const SUBJ = { u: '우댕이', k: '꼼이가' } as const;

async function run(req: NextRequest) {
  await ensureServerFirebaseAuth();
  let body: { event?: string; rev?: number; ymd?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }
  const ev = body.event;
  if (ev === 'daily') {
    const ymd = body.ymd;
    if (typeof ymd !== 'string' || !/^\d{8}$/.test(ymd)) return NextResponse.json({ error: 'bad request' }, { status: 400 });
    const ref = doc(db, 'kkomtrisDaily', ymd);
    const claim = await runTransaction(db, async (tx) => {
      const s = await tx.get(ref);
      const x = s.data() as Record<string, unknown> | undefined;
      if (!x) return null;
      // 둘 다 아직 안 보냈으면 방금 끝낸 사람(at 이 늦은 쪽)부터 — 예전 요청이 빠졌을 때 엉뚱한 사람 알림이 가지 않게
      const atOf = (w: 'u' | 'k') => { const v = x[w === 'u' ? 'udaeng' : 'kkomi'] as { at?: { toMillis?: () => number } } | undefined; return v?.at?.toMillis?.() ?? 0; };
      for (const from of (atOf('k') > atOf('u') ? ['k', 'u'] : ['u', 'k']) as ('u' | 'k')[]) {
        const uid = from === 'u' ? 'udaeng' : 'kkomi';
        const toUid = from === 'u' ? 'kkomi' : 'udaeng';
        const saved = x[uid] as { grid?: unknown } | undefined;
        if (typeof saved?.grid !== 'string' || x[`pushed_${uid}`] === true) continue;
        tx.set(ref, { [`pushed_${uid}`]: true }, { merge: true });
        const other = x[toUid] as { grid?: unknown } | undefined;
        return { from, otherDone: typeof other?.grid === 'string' };
      }
      return null;
    }).catch(() => null);
    if (!claim) return NextResponse.json({ ok: true, skipped: 'state' });
    const to = claim.from === 'u' ? 'k' : 'u';
    const text = claim.otherDone
      ? `${NAME[claim.from]}도 오늘 판 끝! 두 판을 합쳐 봐요`
      : `${SUBJ[claim.from]} 오늘 14개를 다 쌓았어요 · 같은 14개가 기다려요`;
    const res = await pushTo(NAME[to], '꼼트리스 · 하루 한 판', text, { url: '/kkomtris?m=daily' });
    return NextResponse.json({ ok: true, res });
  }
  const rev = body.rev;
  if ((ev !== 'pass' && ev !== 'won') || typeof rev !== 'number') return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const ref = doc(db, 'kkomtris', 'relay');

  const claim = await runTransaction(db, async (tx) => {
    const s = await tx.get(ref);
    const x = s.data() as Record<string, unknown> | undefined;
    if (!x || x.rev !== rev || x.pushedRev === rev) return null;
    if (ev === 'pass' && x.status !== 'playing') return null;
    if (ev === 'won' && x.status !== 'won') return null;
    tx.update(ref, { pushedRev: rev });
    return x;
  }).catch(() => null);
  if (!claim) return NextResponse.json({ ok: true, skipped: 'state' });

  const lastBy = claim.lastBy === 'k' ? 'k' : 'u';
  const to = lastBy === 'k' ? 'u' : 'k';
  const team = typeof claim.team === 'number' ? Math.min(10, claim.team) : 0;
  let res;
  if (ev === 'pass') {
    const gift = (claim.lastGift as { kind?: string } | undefined)?.kind;
    const giftText = gift === 'honey' ? '꿀방울을 보냈어요' : gift === 'cloud' ? '장난 구름을 놓았어요' : '';
    res = await pushTo(NAME[to], `꼼트리스 · 이제 ${NAME[to]} 차례`, `${SUBJ[lastBy]} 8개 쌓고 판을 넘겼어요${giftText ? ` — ${giftText}` : ''} · 함께 지운 줄 ${team}/10`);
  } else {
    res = await pushTo(NAME[to], '꼼트리스 · 둘이 퇴근 열차 탔어요!', `${SUBJ[lastBy]} 마지막 줄을 지웠어요. 함께 10줄 성공!`);
  }
  return NextResponse.json({ ok: true, res });
}

export const POST = withMember('kkomtris-push', run);
