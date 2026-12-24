// 매일 07:05 KST cron — 방해 금지 시간(22-07)에 미뤄 둔 편지(pendingNotify=true)를 받는 사람별로 묶어 한 번에 알린다.
//   그 사이 앱에서 이미 연 편지는 알리지 않는다. 보내면 표시를 지우고, 못 보내면 다음 날 다시(이틀 지난 것은 접는다).
// 2026-12-25: 웹 알림만 보내던 것을 앱 알림(APNs)까지 — lib/notifyPartner.server.ts.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { promotePendingLetters } from '@/lib/promoteLetters';
import { subjectName } from '@/lib/emoticons';
import { isPartnerName, notifyPartner, type PartnerName } from '@/lib/notifyPartner.server';
import {
  collection, query, where, getDocs, updateDoc, deleteField, type DocumentReference,
} from 'firebase/firestore';

const CRON_SECRET = process.env.CRON_SECRET || '';
const GIVE_UP_MS = 48 * 3600_000;

function authorized(req: NextRequest): boolean {
  const h = req.headers.get('authorization') || '';
  if (CRON_SECRET && h === `Bearer ${CRON_SECRET}`) return true;
  const key = new URL(req.url).searchParams.get('key');
  return !!(key && CRON_SECRET && key === CRON_SECRET);
}

type Pending = { from: PartnerName; hasVoice: boolean; ref: DocumentReference; old: boolean };

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  await ensureServerFirebaseAuth();

  // 예약편지 봉인 해제 + 도착 알림 백스톱(주 경로는 */5 크론)
  const letterPromo = await promotePendingLetters().catch(() => null);

  const snap = await getDocs(query(collection(db, 'letters'), where('pendingNotify', '==', true)));
  if (snap.empty) return NextResponse.json({ sent: 0, reason: 'no pending letters', letterPromo });

  const clear = (ref: DocumentReference) => updateDoc(ref, { pendingNotify: deleteField() }).catch(() => {});
  const byTo = new Map<PartnerName, Pending[]>();
  let opened = 0;
  for (const d of snap.docs) {
    const x = d.data() as { to?: unknown; from?: unknown; voice?: { data?: unknown }; firstOpenedAt?: unknown; createdAt?: { toMillis?: () => number } };
    if (!isPartnerName(x.to) || !isPartnerName(x.from) || x.firstOpenedAt) { opened++; await clear(d.ref); continue; }
    const at = x.createdAt?.toMillis?.() ?? Date.now();
    byTo.set(x.to, [...(byTo.get(x.to) ?? []), { from: x.from, hasVoice: !!x.voice?.data, ref: d.ref, old: Date.now() - at > GIVE_UP_MS }]);
  }

  const results = await Promise.all([...byTo].map(async ([to, letters]) => {
    const from = letters[0].from;
    const emoji = letters.some((l) => l.hasVoice) ? '🎙' : '💌';
    const r = await notifyPartner(to, {
      title: letters.length === 1 ? `${emoji} ${subjectName(from)} 편지 보냈어` : `${emoji} 자는 사이 ${subjectName(from)} ${letters.length}통 보냈어`,
      body: '꼼모닝에서 열어봐 💚', url: '/letters', threadId: 'letters', sender: from,
    });
    await Promise.all(letters.filter((l) => r.ok || l.old).map((l) => clear(l.ref)));
    return { to, count: letters.length, ...r };
  }));
  return NextResponse.json({ sent: results.filter((r) => r.ok).length, total: snap.size, opened, results, letterPromo });
}
