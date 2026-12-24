// 상대가 꼼이어리를 쓰면 알림(→ 다른 사람 폰). vercel.json */5 크론.
//   우댕 2026-12-24 「상대방이 일기쓰면 알람 안와? 오게 해줘.」 — 언제 보낼지는 lib/diaryWritten.ts.
//   표지(diaryPages)의 날짜·주인·판 번호·고친 때만 읽는다(글은 안 읽는다).
//   보낸 기록은 실시간DB pushMeta/{받는 사람}/diaryWritten/{장 id} — 트랜잭션으로 찍어 크론이 겹쳐도 두 번 안 간다.
//   ?dry=1 이면 보내지도 찍지도 않고 무엇을 보낼지만 돌려준다(점검용, key 필요).
import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { collection, getDocs, query, where, Timestamp, doc, getDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { adminRtdb } from '@/lib/firebaseAdmin';
import { sendApns, keyForName } from '@/lib/apns';
import { decideDiaryWritten, diaryWrittenLine, DIARY_WRITTEN_WINDOW_MS, type WrittenKind, type WrittenSeen } from '@/lib/diaryWritten';

const CRON_SECRET = process.env.CRON_SECRET || '';
function authorized(req: NextRequest): boolean {
  if ((req.headers.get('authorization') || '') === `Bearer ${CRON_SECRET}`) return true;
  const key = new URL(req.url).searchParams.get('key');
  return !!(key && CRON_SECRET && key === CRON_SECRET);
}

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY!;
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:nobody@example.com';
webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);

const PEOPLE = ['우댕', '꼼이'] as const;
const other = (p: string) => (p === '우댕' ? '꼼이' : '우댕');
const kstYmd = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);

async function send(to: string, from: string, line: string, url: string): Promise<{ apns: boolean; web: unknown }> {
  const apns = await sendApns(keyForName(to), from, line, { sender: from, threadId: 'diary', url }).catch(() => false);
  let web: unknown = 'no sub';
  try {
    const sub = await getDoc(doc(db, 'pushSubscriptions', to));
    if (sub.exists()) {
      try {
        await webpush.sendNotification(sub.data() as never, JSON.stringify({ title: `📔 ${from}`, body: line, url }));
        web = true;
      } catch (e: unknown) {
        const st = (e as { statusCode?: number })?.statusCode;
        if (st === 404 || st === 410) await deleteDoc(sub.ref).catch(() => {});
        web = st ?? false;
      }
    }
  } catch { web = false; }
  return { apns, web };
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const dry = new URL(req.url).searchParams.get('dry') === '1';
  const rtdb = adminRtdb();
  if (!rtdb && !dry) return NextResponse.json({ error: 'no rtdb' }, { status: 500 });   // 찍을 곳이 없으면 5분마다 또 갈 수 있어 보내지 않는다
  await ensureServerFirebaseAuth();

  const now = Date.now();
  const today = kstYmd(now);
  const snap = await getDocs(query(collection(db, 'diaryPages'), where('updatedAt', '>=', Timestamp.fromMillis(now - DIARY_WRITTEN_WINDOW_MS))));
  const out: { id: string; to: string; kind: WrittenKind; sent?: unknown }[] = [];
  const seenPages: { id: string; owner: string; minAgo: number; empty: boolean; revision: number }[] = [];   // 점검용(글 없이)

  for (const s of snap.docs) {
    const d = s.data() as { date?: unknown; owner?: unknown; empty?: unknown; revision?: unknown; updatedAt?: { toMillis?: () => number } };
    const owner = typeof d.owner === 'string' && (PEOPLE as readonly string[]).includes(d.owner) ? d.owner : null;
    if (!owner || typeof d.date !== 'string') continue;
    const page = { date: d.date, updatedAt: d.updatedAt?.toMillis?.() ?? NaN, empty: d.empty === true, revision: typeof d.revision === 'number' ? d.revision : 0 };
    const to = other(owner);
    const path = `pushMeta/${keyForName(to)}/diaryWritten/${s.id}`;

    if (dry || !rtdb) {
      seenPages.push({ id: s.id, owner, minAgo: Math.round((now - page.updatedAt) / 60_000), empty: page.empty, revision: page.revision });
      const seen = (rtdb ? (await rtdb.ref(path).get()).val() ?? null : null) as WrittenSeen | null;
      const kind = decideDiaryWritten(page, seen, now, today);
      if (kind) out.push({ id: s.id, to, kind });
      continue;
    }

    // 트랜잭션 함수는 서버 값이 다르면 다시 불린다 — 마지막으로 정한 것을 쓴다.
    const pick: { kind: WrittenKind | null } = { kind: null };
    const tx = await rtdb.ref(path).transaction((cur: WrittenSeen | null) => {
      pick.kind = decideDiaryWritten(page, cur ?? null, now, today);
      return pick.kind ? { rev: page.revision, at: now, kind: pick.kind } : undefined;   // undefined = 그대로 두기(안 보냄)
    });
    const kind = pick.kind;
    if (!tx.committed || !kind) continue;
    const url = `/diary?date=${page.date}&who=${keyForName(owner)}`;
    const sent = await send(to, owner, diaryWrittenLine(kind, page.date, today), url);
    out.push({ id: s.id, to, kind, sent });
  }
  return NextResponse.json({ ok: true, dry, rtdb: !!rtdb, checked: snap.size, sent: out, ...(dry ? { pages: seenPages } : {}) });
}
