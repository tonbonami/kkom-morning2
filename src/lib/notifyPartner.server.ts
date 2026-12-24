// 상대에게 알림 하나 — 앱(APNs) 먼저, 웹 알림은 구독이 있을 때만 덤으로. 서버 전용.
//   2026-12-25 점검: 편지·칭찬(조르기·답글)·시·레시피·일정 미리 알림이 웹 알림으로만 나가고 있었다.
//   둘 다 iOS 앱을 쓰고 웹 구독은 0개라 한 번도 폰에 뜨지 않았다 → 알림 보내는 길을 여기 하나로 모은다.
import webpush from 'web-push';
import { deleteDoc, doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { keyForName, sendApns } from './apns';
import { subjectName } from './emoticons';

export type PartnerName = '우댕' | '꼼이';
export const isPartnerName = (v: unknown): v is PartnerName => v === '우댕' || v === '꼼이';

/** 요청에 적힌 보낸 사람·받는 사람이 둘이 맞고 서로 다른가 */
export function partnerPair(from: unknown, to: unknown): { from: PartnerName; to: PartnerName } | null {
  return isPartnerName(from) && isPartnerName(to) && from !== to ? { from, to } : null;
}

/** 「우댕이가」「꼼이가」 */
export const nameGa = subjectName;

/** 알림 한 줄에 맞게 자른다(글자 가운데를 끊지 않게 문자 단위) */
export function clipLine(text: string, max: number, fallback = ''): string {
  const chars = [...text.trim()];
  if (!chars.length) return fallback;
  return chars.length > max ? `${chars.slice(0, max).join('')}...` : chars.join('');
}

let vapidReady = false;
function ensureVapid(): boolean {
  if (vapidReady) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  try { webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:nobody@example.com', pub, priv); vapidReady = true; } catch { /* 웹 알림만 못 쓴다 */ }
  return vapidReady;
}

async function sendWeb(to: PartnerName, title: string, body: string, url: string): Promise<boolean> {
  try {
    const sub = await getDoc(doc(db, 'pushSubscriptions', to));
    if (!sub.exists() || !ensureVapid()) return false;
    try {
      await webpush.sendNotification(sub.data() as unknown as webpush.PushSubscription, JSON.stringify({ title, body, url }));
      return true;
    } catch (e: unknown) {
      const st = (e as { statusCode?: number })?.statusCode;
      if (st === 404 || st === 410) await deleteDoc(sub.ref).catch(() => {});
      return false;
    }
  } catch { return false; }
}

export async function notifyPartner(
  to: PartnerName,
  msg: { title: string; body: string; url: string; threadId: string; sender?: PartnerName },
): Promise<{ ok: boolean; apns: boolean; web: boolean }> {
  const [apns, web] = await Promise.all([
    sendApns(keyForName(to), msg.title, msg.body, { sender: msg.sender, threadId: msg.threadId, url: msg.url }).catch(() => false),
    sendWeb(to, msg.title, msg.body, msg.url),
  ]);
  return { ok: apns || web, apns, web };
}
