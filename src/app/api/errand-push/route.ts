// 슈퍼 꿀됑 미션 알림 — 맡김(→ 우댕) · 완료(→ 꼼이) · 취소(→ 우댕) · 고침(알림 없음). lib/errands.ts 가 저장한 뒤 부른다.
//   우댕이 맡은 미션이면 우댕 잠금화면 칸(Live Activity, 빌드 92~)도 같이 고친다 — lib/errandLive.server.ts.
//   ⚠️ 보낸 쪽 말을 믿지 않고 errands/{id} 의 지금 상태가 그 일과 맞을 때만 보낸다(취소된 일에 완료 알림 X).
//   한 번만: pushed.{event} 도장. 받는 사람이 지금 앱을 보고 있으면(active + 90초) 잠금화면 알림은 건너뛴다(/api/message 와 같음).
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { doc, getDoc, runTransaction, Timestamp } from 'firebase/firestore';
import { pushTo } from '@/lib/errandPush.server';
import { alertUdaengMission, syncMissionLive } from '@/lib/errandLive.server';
import { deadlineLabel, eulReul, type DeadlineType } from '@/lib/errands';
import { withMember } from '@/lib/apiGuard.server';

type Ev = 'assigned' | 'done' | 'cancelled';
const NEED: Record<Ev, string> = { assigned: 'open', done: 'done', cancelled: 'cancelled' };

async function run(req: NextRequest) {
  await ensureServerFirebaseAuth();
  let body: { errandId?: string; event?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }
  const id = typeof body.errandId === 'string' ? body.errandId : '';
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const ref = doc(db, 'errands', id);

  // 고침(제목·기한) — 알림은 없고 잠금화면 칸만 새 값으로. 여러 번 고칠 수 있어 도장을 찍지 않는다.
  if (body.event === 'edited') {
    const s = await getDoc(ref).catch(() => null);
    const x = s?.data() as Record<string, unknown> | undefined;
    if (!x || x.status !== 'open' || x.assignee !== '우댕') return NextResponse.json({ ok: true, skipped: 'state' });
    const live = await syncMissionLive().catch(() => null);
    return NextResponse.json({ ok: true, live });
  }

  const ev = body.event as Ev;
  if (!(ev in NEED)) return NextResponse.json({ error: 'bad request' }, { status: 400 });

  // 상태 확인 + 한 번만 도장(동시에 두 번 불려도 하나만 통과)
  const claim = await runTransaction(db, async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists()) return null;
    const x = s.data() as Record<string, unknown>;
    if (x.status !== NEED[ev]) return null;
    const pushed = (x.pushed ?? {}) as Record<string, unknown>;
    if (pushed[ev]) return null;
    tx.update(ref, { [`pushed.${ev}`]: Timestamp.now() });
    return x;
  }).catch(() => null);
  if (!claim) return NextResponse.json({ ok: true, skipped: 'state' });

  const title = String(claim.title ?? '');
  const requester = String(claim.requester ?? '꼼이');
  const assignee = String(claim.assignee ?? '우댕');
  const dl = deadlineLabel({
    deadlineType: (claim.deadlineType as DeadlineType) ?? 'day',
    dueDay: typeof claim.dueDay === 'string' ? claim.dueDay : null,
    dueAt: claim.dueAt instanceof Timestamp ? claim.dueAt.toDate() : null,
    status: 'open',
  }, new Date());

  const forUdaeng = assignee === '우댕';   // 잠금화면 칸은 우댕 폰에만
  let res;
  let live: unknown = null;
  if (ev === 'assigned') {
    const t = `${requester}가 슈퍼 꿀됑을 불렀어요 🦸`, b = `새 미션 · ${title} (${dl})`;
    if (forUdaeng) { const r = await alertUdaengMission(t, b); live = r.live; res = r.push; }
    else res = await pushTo(assignee, t, b);
  } else if (ev === 'done') {
    res = await pushTo(requester, '슈퍼 꿀됑 미션 완료! ✨', `슈퍼 꿀됑이 "${title}"${eulReul(title)} 완료했어요`);
    if (forUdaeng) live = await syncMissionLive().catch(() => null);
  } else {
    res = await pushTo(assignee, `${requester}가 미션을 취소했어요`, `"${title}" 미션은 안 해도 돼요`);
    if (forUdaeng) live = await syncMissionLive().catch(() => null);
  }
  return NextResponse.json({ ok: true, ...(res as object), live });
}

export const POST = withMember('errand-push', run);
