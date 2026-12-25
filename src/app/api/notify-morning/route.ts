// 평일(월~금) 아침 KST 07:10 브리핑 — 호평동 기온·비/눈 예보·미세먼지를 우댕·꼼이 잠금화면 칸(Live Activity)으로.
// 11/30 우댕 시안 「이대로 하자」: 칸(lib/briefLive.ts)을 먼저, 칸을 못 띄우는 폰만 글 알림(sendApns).
// 우댕 11/29 「월화수목금 아침 7:10 … 그날 기온, 강수 예보, 미세먼지 브리핑」「둘다 호평동이야. 아침은 꼼이가 호평동에 있어.」
// 주말 아침은 원래대로 /api/notify-air(07:00 미세먼지만)가 간다(vercel.json 요일로 나눔).
// ?dry=1 = 보내지 않고 글만 돌려준다(공개 날씨·공기뿐이라 인증 없이 — 시험용). 보내기는 CRON_SECRET.
import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { collection, getDocs, deleteDoc } from 'firebase/firestore';
import { sendApns, keyForName } from '@/lib/apns';
import { promotePendingLetters } from '@/lib/promoteLetters';
import { morningBrief, weatherCard } from '@/lib/morningBrief';
import { fetchBriefData } from '@/lib/briefFetch';
import { deliverWeatherCard } from '@/lib/briefLive';
import { selfOrigin } from '@/lib/selfOrigin';
import { cronAuthorized, withCron } from '@/lib/apiGuard.server';

export const maxDuration = 60;   // 빈 값이면 12초 쉬고 다시 받아서(briefFetch) 넉넉히

const HOME = { nx: 64, ny: 128, station: '금곡동', region: '경기북부' };   // 호평동(남양주) — 홈 화면 위치와 같은 값


async function run(req: NextRequest) {
  const url = new URL(req.url);
  const dry = url.searchParams.get('dry') === '1';
  if (!dry && !cronAuthorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const origin = selfOrigin(req.url);   // 배포별 주소는 보호돼 있어 자기 API 를 못 부른다(lib/selfOrigin.ts)

  // 시험: ?dry=1&at=2026-12-01T07:10:00%2B09:00 — 그 시각에 보낸다고 치고 글을 만든다(보내기엔 안 씀)
  const atMs = dry ? Date.parse(url.searchParams.get('at') ?? '') : NaN;
  const now = Number.isFinite(atMs) ? atMs : Date.now();
  const { w, air, attempts } = await fetchBriefData(origin, HOME, now, dry ? 1 : 4);
  const msg = morningBrief(w, air, now);
  const card = weatherCard('호평동', w, air, now, 'morning');
  if (dry) return NextResponse.json({ dry: true, ...msg, card });

  await ensureServerFirebaseAuth();
  // 예약편지 봉인 해제 백스톱(원래 07:00 크론이 하던 일 — 주경로는 */5 크론)
  await promotePendingLetters().catch(() => null);

  // 우댕 11/30 「이대로 하자」: 글 알림 대신 잠금화면 칸(화면이 켜지며 한 번 울림). 칸을 못 띄우는 폰만 글 알림.
  const lock: Record<string, string> = {};
  const apns: Record<string, boolean> = {};
  await Promise.all((['udaeng', 'kkomi'] as const).map(async (k) => {
    lock[k] = await deliverWeatherCard(k, card, msg).catch(() => 'failed');
    if (lock[k] !== 'card') apns[k] = await sendApns(k, msg.title, msg.body).catch(() => false);
  }));

  // 웹푸시(PWA 구독이 남아 있으면) — 같은 글
  const snap = await getDocs(collection(db, 'pushSubscriptions'));
  const web: { name: string; ok: boolean }[] = [];
  await Promise.all(snap.docs.map(async (d) => {
    const s = d.data() as { name: string; endpoint: string; keys: { p256dh: string; auth: string } };
    if (!['udaeng', 'kkomi'].includes(keyForName(s.name))) return;
    try {
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:nobody@example.com', process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys } as never, JSON.stringify({ ...msg, url: '/' }));
      web.push({ name: s.name, ok: true });
    } catch (e: unknown) {
      const status = (e as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) await deleteDoc(d.ref).catch(() => {});
      web.push({ name: s.name, ok: false });
    }
  }));

  return NextResponse.json({ ...msg, attempts, noTemp: w.today?.high == null && !w.hourly?.length, lock, apns, web: { sent: web.filter((r) => r.ok).length, total: web.length } });
}

export const GET = withCron('notify-morning', run, (j) => {
  if (j.noTemp) return '기온을 못 받아서 빈칸으로 나갔어요.';
  const lock = (j.lock ?? {}) as Record<string, string>, apns = (j.apns ?? {}) as Record<string, boolean>;
  const missed = (['udaeng', 'kkomi'] as const).filter((k) => lock[k] !== 'card' && apns[k] !== true);
  return missed.length ? `${missed.map((k) => (k === 'kkomi' ? '꼼이' : '우댕')).join('·')} 폰에 안 갔어요.` : null;
});
