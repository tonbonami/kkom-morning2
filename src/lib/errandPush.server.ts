// 슈퍼 꿀됑 미션 알림 보내기(서버 전용) — /api/errand-push · /api/notify-errands 가 같이 쓴다.
import webpush from 'web-push';
import { sendApns, sendApnsWatch, keyForName } from '@/lib/apns';
import { db } from '@/lib/firebase';
import { doc, getDoc, deleteDoc } from 'firebase/firestore';

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY!;
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:nobody@example.com';
webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);

/** 받는 사람에게 알림 하나(앱 APNs + 워치 + 웹푸시). 앱을 보고 있으면 건너뛴다. */
export async function pushTo(
  to: string, title: string, body: string,
  opts: { skipPhone?: boolean; url?: string; threadId?: string; evenIfOpen?: boolean } = {},   // 잠금화면 칸(Live Activity)이 이미 알렸으면 폰 글 알림은 뺀다(lib/errandLive.server.ts)
): Promise<{ skipped?: string; apns?: boolean }> {
  // evenIfOpen — 앱을 보고 있어도 보낸다(출퇴근 코레일 소식처럼 앱 안에 따로 안 뜨는 알림)
  if (!opts.evenIfOpen) try {
    const p = (await getDoc(doc(db, 'presence', to))).data() as { active?: boolean; lastSeenAt?: { toDate?: () => Date } } | undefined;
    const seen = p?.lastSeenAt?.toDate?.().getTime();
    if (p?.active === true && seen && Date.now() - seen < 90_000) return { skipped: 'recipient foreground' };
  } catch { /* 못 읽으면 보낸다 */ }
  const key = keyForName(to);
  const [apns] = await Promise.all([
    opts.skipPhone ? Promise.resolve(false) : sendApns(key, title, body, { threadId: opts.threadId ?? 'super-errand', url: opts.url }).catch(() => false),
    sendApnsWatch(key, title, body).catch(() => false),
  ]);
  try {
    const sub = await getDoc(doc(db, 'pushSubscriptions', to));
    if (sub.exists()) {
      try {
        await webpush.sendNotification(sub.data() as unknown as webpush.PushSubscription, JSON.stringify({ title, body, url: opts.url || '/' }));
      } catch (e: unknown) {
        const st = (e as { statusCode?: number })?.statusCode;
        if (st === 404 || st === 410) await deleteDoc(sub.ref).catch(() => {});
      }
    }
  } catch { /* 웹푸시는 덤 */ }
  return { apns };
}

