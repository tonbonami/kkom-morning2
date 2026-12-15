// 슈퍼 꿀됑 미션 알림(→ 우댕 폰에만). vercel.json */5 크론.
//   ① 「몇 시까지」 미션: 마감 1시간 전 한 번(reminderSentAt 도장). 꼼이가 기한을 고치면 updateErrand 가 도장을 비워 다시 알린다.
//   ② 「오늘 안에」 미션이 저녁 8시(~10시59분)까지 남아 있으면 하루 한 번 묶어서(eveningNudgeDay 도장). 맡긴 지 1시간 안 된 건 뺀다.
//   ③ 기한이 어제까지였던 미션이 남아 있으면 다음 날 아침 9시(~11시59분)에 하루 한 번 묶어서(overdueNudgeDay 도장).
//   ④ 우댕 잠금화면 미션 칸(빌드 92~): 위 알림은 칸이 같이 울리고(alertUdaengMission), 알림이 없을 때도
//      칸 내용이 바뀌었으면(마감이 지나 「기한 지남」, 자정에 「오늘 안에」→ 날짜) 조용히 고친다(syncMissionLive onlyIfChanged).
//   「기한 없음」은 독촉하지 않는다. 우댕 12/15 「꿀됑이는 깜빡하면 안되니까」 → GPT 상의(scratchpad lock-consult) C안.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { collection, getDocs, query, where, doc, runTransaction, Timestamp } from 'firebase/firestore';
import { pushTo } from '@/lib/errandPush.server';
import { alertUdaengMission, syncMissionLive } from '@/lib/errandLive.server';
import { formatKstTime } from '@/lib/kst';

const CRON_SECRET = process.env.CRON_SECRET || '';
function authorized(req: NextRequest): boolean {
  if ((req.headers.get('authorization') || '') === `Bearer ${CRON_SECRET}`) return true;
  const key = new URL(req.url).searchParams.get('key');
  return !!(key && CRON_SECRET && key === CRON_SECRET);
}

const kstYmd = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
const kstHour = (ms: number) => new Date(ms + 9 * 3600_000).getUTCHours();

/** 하루 한 번 도장 찍고(트랜잭션) 찍힌 것만 돌려준다 — 크론이 겹쳐 돌아도 두 번 안 간다. */
async function stampOnce(ids: string[], field: 'eveningNudgeDay' | 'overdueNudgeDay', day: string): Promise<string[]> {
  const got: string[] = [];
  for (const id of ids) {
    const ok = await runTransaction(db, async (tx) => {
      const s = await tx.get(doc(db, 'errands', id));
      const y = s.data() as Record<string, unknown> | undefined;
      if (!y || y.status !== 'open' || y[field] === day) return false;
      tx.update(s.ref, { [field]: day });
      return true;
    }).catch(() => false);
    if (ok) got.push(id);
  }
  return got;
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
    const to = String(x.assignee ?? '우댕');
    const t = '슈퍼 꿀됑, 마감 1시간 전! ⏰', b = `"${title}" · ${formatKstTime(new Date(due))}까지`;
    if (to === '우댕') await alertUdaengMission(t, b); else await pushTo(to, t, b);
    sent.push(d.id);
  }

  // ②·③ 묶음 알림 — 우댕이 맡은 열린 미션만(꼼이 폰엔 안 감)
  const today = kstYmd(now);
  const hour = kstHour(now);
  const startOfToday = Date.parse(`${today}T00:00:00+09:00`);
  const mine = snap.docs.filter((d) => d.data().assignee === '우댕');
  const titleOf = (id: string) => String(mine.find((d) => d.id === id)?.data().title ?? '');
  const sumUp = (ids: string[]) => `"${titleOf(ids[0])}"${ids.length > 1 ? ` 외 ${ids.length - 1}개` : ''}`;
  let evening = 0, overdue = 0;
  if (hour >= 20 && hour <= 22) {
    const cand = mine.filter((d) => {
      const x = d.data();
      if (x.deadlineType !== 'day' || x.dueDay !== today || x.eveningNudgeDay === today) return false;
      const created = x.createdAt instanceof Timestamp ? x.createdAt.toMillis() : 0;
      return now - created >= 60 * 60_000;
    }).map((d) => d.id);
    const ids = await stampOnce(cand, 'eveningNudgeDay', today);
    if (ids.length) {
      await alertUdaengMission(`슈퍼 꿀됑, 오늘의 미션 ${ids.length}개 남았어요 ⏰`, `${sumUp(ids)} · 오늘 안에`);
      evening = ids.length;
    }
  }
  if (hour >= 9 && hour <= 11) {
    const cand = mine.filter((d) => {
      const x = d.data();
      if (x.overdueNudgeDay === today) return false;
      if (x.deadlineType === 'day') return typeof x.dueDay === 'string' && x.dueDay < today;
      if (x.deadlineType === 'time') return x.dueAt instanceof Timestamp && x.dueAt.toMillis() < startOfToday;
      return false;
    }).map((d) => d.id);
    const ids = await stampOnce(cand, 'overdueNudgeDay', today);
    if (ids.length) {
      await alertUdaengMission(`슈퍼 꿀됑, 기한 지난 미션 ${ids.length}개 있어요`, `${sumUp(ids)} · 꼼이가 기다려요`);
      overdue = ids.length;
    }
  }
  // ④ 알림이 없던 차례 — 칸 내용이 바뀌었으면 조용히 고친다(같으면 아무것도 안 함)
  let live: unknown = null;
  if (!sent.length && !evening && !overdue) live = await syncMissionLive({ onlyIfChanged: true }).catch(() => null);
  return NextResponse.json({ ok: true, open: snap.size, sent: sent.length, evening, overdue, live });
}
