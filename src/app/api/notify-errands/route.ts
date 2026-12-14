// 슈퍼 꿀됑 미션 — 「몇 시까지」 미션의 마감 1시간 전 알림(→ 우댕). vercel.json */5 크론.
//   「오늘 안에」「내일까지」「기한 없음」엔 알림 없음(GPT 상의: 알림 피로). 한 번만: reminderSentAt 도장.
//   꼼이가 기한을 고치면 updateErrand 가 reminderSentAt 을 비워 다시 알린다.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { collection, getDocs, query, where, doc, runTransaction, Timestamp } from 'firebase/firestore';
import { pushTo } from '@/lib/errandPush.server';
import { formatKstTime } from '@/lib/kst';

const CRON_SECRET = process.env.CRON_SECRET || '';
function authorized(req: NextRequest): boolean {
  if ((req.headers.get('authorization') || '') === `Bearer ${CRON_SECRET}`) return true;
  const key = new URL(req.url).searchParams.get('key');
  return !!(key && CRON_SECRET && key === CRON_SECRET);
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  await ensureServerFirebaseAuth();
  const now = Date.now();
  const snap = await getDocs(query(collection(db, 'errands'), where('status', '==', 'open')));
  const sent: string[] = [];
  for (const d of snap.docs) {
    const x = d.data() as Record<string, unknown>;
    if (x.deadlineType !== 'time' || !(x.dueAt instanceof Timestamp) || x.reminderSentAt) continue;
    const due = x.dueAt.toMillis();
    // 마감 60분 전 ~ 마감 사이(5분마다 돌므로 놓치지 않게). 맡기거나 고친 지 얼마 안 돼 이미 1시간 안쪽이면 안 보냄(방금 받았으니).
    if (due - now > 60 * 60_000 || due <= now) continue;
    const created = x.createdAt instanceof Timestamp ? x.createdAt.toMillis() : 0;
    const updated = x.updatedAt instanceof Timestamp ? x.updatedAt.toMillis() : created;
    if (due - Math.max(created, updated) < 75 * 60_000) continue;
    const ok = await runTransaction(db, async (tx) => {
      const s = await tx.get(doc(db, 'errands', d.id));
      const y = s.data() as Record<string, unknown> | undefined;
      if (!y || y.status !== 'open' || y.reminderSentAt) return false;
      tx.update(s.ref, { reminderSentAt: Timestamp.now() });
      return true;
    }).catch(() => false);
    if (!ok) continue;
    const title = String(x.title ?? '');
    await pushTo(String(x.assignee ?? '우댕'), '슈퍼 꿀됑, 마감 1시간 전! ⏰', `"${title}" · ${formatKstTime(new Date(due))}까지`);
    sent.push(d.id);
  }
  return NextResponse.json({ ok: true, open: snap.size, sent: sent.length });
}
