// 매일 KST 08:00 — 캘린더 일정 알림 배치.
// remindDaysBefore(예: [1,7])에 맞춰 '1일 전 / 1주일 전' 일정을 양쪽에게 push.
// 즉 오늘로부터 D일 뒤(D ∈ remindDaysBefore)에 시작하는 일정을 알림.
// Vercel cron: 매일 23:00 UTC = KST 08:00.

import { NextRequest, NextResponse } from 'next/server';
import { calendarHref } from '@/lib/calendarLink';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { collection, getDocs } from 'firebase/firestore';
import { promotePendingLetters } from '@/lib/promoteLetters';
import { notifyPartner } from '@/lib/notifyPartner.server';

const CRON_SECRET = process.env.CRON_SECRET || '';

function authorized(req: NextRequest): boolean {
  const h = req.headers.get('authorization') || '';
  if (CRON_SECRET && h === `Bearer ${CRON_SECRET}`) return true;
  const key = new URL(req.url).searchParams.get('key');
  return !!(key && CRON_SECRET && key === CRON_SECRET);
}

// KST 오늘 'YYYY-MM-DD'
function kstToday(): string {
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(2, '0')}-${String(kst.getUTCDate()).padStart(2, '0')}`;
}
function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}
const OWNER_LABEL: Record<string, string> = { kkomi: '꼼이', udaeng: '우댕', together: '함께' };

export async function POST(req: NextRequest) { return run(req); }
export async function GET(req: NextRequest) { return run(req); }

async function run(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  await ensureServerFirebaseAuth();

  // 예약편지 봉인 해제 + 도착 알림도 이 크론에 얹음 (하루 4윈도우 커버 — Hobby 무료 유지).
  await promotePendingLetters().catch(() => null);

  const today = kstToday();
  const snap = await getDocs(collection(db, 'calendarEvents'));

  // 오늘로부터 1일 뒤 / 7일 뒤에 시작하는 일정 찾기
  const targets: { id: string; startDate: string; title: string; owner: string; when: string; daysBefore: number }[] = [];
  snap.forEach((docSnap) => {
    const e = docSnap.data() as { title?: string; owner?: string; startDate?: string; remindDaysBefore?: number[] };
    if (!e.startDate || !Array.isArray(e.remindDaysBefore)) return;
    for (const d of e.remindDaysBefore) {
      if (addDays(today, d) === e.startDate) {
        targets.push({ id: docSnap.id, startDate: e.startDate, title: e.title || '일정', owner: e.owner || 'together', when: d === 1 ? '내일' : `${d}일 뒤`, daysBefore: d });
      }
    }
  });

  if (targets.length === 0) return NextResponse.json({ ok: true, sent: 0 });

  // 둘 다에게 — 앱 알림(APNs) 먼저, 웹 알림은 구독이 있을 때만(lib/notifyPartner.server.ts).
  //   2026-12-25까지 웹 알림뿐이라 고른 「1일 전·1주일 전」이 폰에 한 번도 안 떴다.
  const results = await Promise.all((['우댕', '꼼이'] as const).flatMap((to) => targets.map(async (t) => ({
    to, id: t.id, ...(await notifyPartner(to, {
      title: `🔔 ${t.when} 일정 있어`,
      body: [OWNER_LABEL[t.owner], t.title].filter(Boolean).join(' · '),
      url: calendarHref(t.startDate, t.id), threadId: 'calendar',
    })),
  }))));
  return NextResponse.json({ ok: true, sent: results.filter((r) => r.ok).length, results });
}
