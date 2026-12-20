// 꼼트리스 알림 — 둘이 이어 쌓기에서 판을 넘겼을 때(→ 이제 차례인 사람) · 10줄 성공했을 때(→ 마지막에 놓지 않은 사람).
//   lib/kkomtris/store.ts 가 저장한 뒤 부른다. 보낸 쪽 말을 믿지 않고 kkomtris/relay 의 지금 상태가 맞을 때만, rev 마다 한 번만(pushedRev).
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { doc, runTransaction } from 'firebase/firestore';
import { pushTo } from '@/lib/errandPush.server';

const NAME = { u: '우댕', k: '꼼이' } as const;
const SUBJ = { u: '우댕이', k: '꼼이가' } as const;

export async function POST(req: NextRequest) {
  await ensureServerFirebaseAuth();
  let body: { event?: string; rev?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }
  const ev = body.event;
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
