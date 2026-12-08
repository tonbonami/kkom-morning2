// 매일 KST 09:00 — 날짜를 붙인 「나만 보는 노트」를 적은 본인에게만 D-7 알림을 보낸다.
// 사이담 api/notify-notes(7975039·05221d3)를 꼼모닝으로 가져옴(12/8). 꼼모닝은 둘뿐이라 notes/{udaeng|kkomi}/items 두 곳만 본다.
//
// ⚠️ 노트 제목·본문은 읽지도, 알림·로그에 싣지도 않는다. 잠금화면을 다른 사람이 볼 수 있어서
//    알림에는 붙인 날 이름(occasion.label) 하나와 정해진 문구만 쓴다. 잠근 노트는 날 이름도 안 싣는다.
// ⚠️ notes 는 규칙으로 본인만 읽혀서(firestore.rules) 서버는 firebase-admin 으로만 읽는다.
import { NextResponse, type NextRequest } from 'next/server';
import webpush from 'web-push';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebaseAdmin';
import { sendApns } from '@/lib/apns';
import { kstDaysBetween } from '@/lib/noteReminder';

export const maxDuration = 60;

const CRON_SECRET = process.env.CRON_SECRET || '';
const CLAIM_MS = 15 * 60_000;
const OWNERS = [['udaeng', '우댕'], ['kkomi', '꼼이']] as const;

function authorized(req: NextRequest): boolean {
  const h = req.headers.get('authorization') || '';
  if (CRON_SECRET && h === `Bearer ${CRON_SECRET}`) return true;
  const key = new URL(req.url).searchParams.get('key');
  return !!(key && CRON_SECRET && key === CRON_SECRET);
}

let vapidReady = false;
function ensureVapid() {
  if (vapidReady) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return;
  try { webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:nobody@example.com', pub, priv); vapidReady = true; } catch { /* noop */ }
}

// 남은 날 수 — 7일 안에 붙이면 D-7 이 아니라 D-3 같은 실제 값을 쓴다.
const daysLeft = (ymd: unknown, at: Date): number =>
  typeof ymd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? kstDaysBetween(at, new Date(`${ymd}T00:00:00+09:00`)) : 0;
const dTitle = (label: string, n: number) => `${label} D-${n}이에요`;
const message = (locked: boolean, label: string, left: number) => locked
  ? { title: '꼼모닝', body: '적어 둔 노트 알림이 있어요' }
  : { title: dTitle(label, left), body: '적어 둔 노트가 있어요' };

export async function GET(req: NextRequest) { return run(req); }
export async function POST(req: NextRequest) { return run(req); }

async function run(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = adminDb();
  if (!db) return NextResponse.json({ ok: false, error: 'no-admin' }, { status: 500 });

  const dry = new URL(req.url).searchParams.get('dry') === '1';
  const now = Timestamp.now();

  type Due = { owner: 'udaeng' | 'kkomi'; name: '우댕' | '꼼이'; doc: FirebaseFirestore.QueryDocumentSnapshot };
  const due: Due[] = [];
  try {
    for (const [owner, name] of OWNERS) {
      const snap = await db.collection('notes').doc(owner).collection('items')
        .where('remindAt', '<=', now).orderBy('remindAt', 'asc').limit(200).get();
      for (const d of snap.docs) {
        const x = d.data();
        if (!x.remindedAt && typeof x.occasion?.label === 'string' && x.occasion.label.trim()) due.push({ owner, name, doc: d });
      }
    }
  } catch (e) {
    console.error('[notify-notes] 조회 실패:', e);
    return NextResponse.json({ ok: false, error: 'query-failed' }, { status: 500 });
  }

  if (dry) {
    const previews = due.map(({ name, doc: d }) => ({
      to: name,
      ...message(d.data().locked === true, String(d.data().occasion.label).trim().slice(0, 24), daysLeft(d.data().occasion.ymd, now.toDate())),
    }));
    return NextResponse.json({ ok: true, dry: true, targets: due.length, previews });
  }

  let sent = 0, failed = 0, skipped = 0;
  type Claim = { retryAt: Timestamp; claimUntil: Timestamp; label: string; left: number; locked: boolean };

  async function finish(ref: FirebaseFirestore.DocumentReference, claim: Claim, success: boolean): Promise<void> {
    await db!.runTransaction(async (tx) => {
      const fresh = await tx.get(ref);
      const x = fresh.data();
      const current = x?.remindAt as Timestamp | undefined;
      // 예약 뒤 사용자가 날짜를 바꿨다면 새 알림 시각은 절대 덮지 않는다.
      if (!fresh.exists || x?.remindedAt || !current?.isEqual(claim.claimUntil)) return;
      tx.update(ref, success
        ? { remindedAt: FieldValue.serverTimestamp(), remindAt: null }
        // 못 보냈으면 다음 날 아침 다시(오늘 크론이 또 잡지 않게 하루 미룬다). 그 날이 되면 아래에서 접힌다.
        : { remindAt: Timestamp.fromMillis(Math.max(claim.retryAt.toMillis(), Date.now()) + 86_400_000 - CLAIM_MS) });
    });
  }

  for (const { owner, name, doc: d } of due) {
    let claim: Claim | null = null;
    try {
      // remindAt 을 15분 뒤로 잠깐 미뤄 크론과 수동 실행이 겹쳐도 같은 건을 두 번 보내지 않는다.
      claim = await db.runTransaction(async (tx) => {
        const fresh = await tx.get(d.ref);
        const x = fresh.data();
        const remindAt = x?.remindAt as Timestamp | undefined;
        const label = typeof x?.occasion?.label === 'string' ? x.occasion.label.trim().slice(0, 24) : '';
        const claimedAt = Timestamp.now();
        if (!fresh.exists || x?.remindedAt || !remindAt || !label || remindAt.toMillis() > claimedAt.toMillis()) return null;
        // 그 날이 됐거나 지났으면 보내지 않고 접는다 — 지난 날 「D-7」이 가지 않게.
        const left = daysLeft(x?.occasion?.ymd, claimedAt.toDate());
        if (left <= 0) { tx.update(d.ref, { remindAt: null }); return null; }
        const claimUntil = Timestamp.fromMillis(claimedAt.toMillis() + CLAIM_MS);
        tx.update(d.ref, { remindAt: claimUntil });
        return { retryAt: remindAt, claimUntil, label, left, locked: x?.locked === true };
      });
      if (!claim) { skipped++; continue; }

      const { title, body } = message(claim.locked, claim.label, claim.left);
      const url = `/notes?open=${encodeURIComponent(d.id)}`;
      let ok = false;
      // 1) 앱(APNs) — 빌드 86부터 누르면 그 노트가 열린다(옛 앱은 앱만 열림).
      try { ok = await sendApns(owner, title, body, { threadId: 'notes', url }); } catch { /* 다음 길로 */ }
      // 2) 웹푸시 — 구독이 있을 때만 같이.
      try {
        ensureVapid();
        const sub = await db.collection('pushSubscriptions').doc(name).get();
        if (vapidReady && sub.exists) {
          await webpush.sendNotification(sub.data() as webpush.PushSubscription, JSON.stringify({ title, body, url }));
          ok = true;
        }
      } catch (e) {
        const st = (e as { statusCode?: number })?.statusCode;
        if (st === 404 || st === 410) await db.collection('pushSubscriptions').doc(name).delete().catch(() => {});
      }

      if (ok) { sent++; await finish(d.ref, claim, true).catch((e) => console.error('[notify-notes] 보낸 표시 실패:', e)); }
      else { failed++; await finish(d.ref, claim, false).catch((e) => console.error('[notify-notes] 예약 되돌리기 실패:', e)); }
    } catch (e) {
      failed++;
      console.error('[notify-notes] 보내기 실패:', e);
      if (claim) await finish(d.ref, claim, false).catch(() => {});
    }
  }

  console.log(`[notify-notes] 대상 ${due.length}건 · 보냄 ${sent} · 건너뜀 ${skipped} · 못 보냄 ${failed}`);
  return NextResponse.json({ ok: true, targets: due.length, sent, skipped, failed });
}
