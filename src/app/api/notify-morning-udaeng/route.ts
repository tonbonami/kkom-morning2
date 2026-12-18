// 우댕 12/18 「가짜 알림을 보내서 내가 캡쳐하게 할 수 있어?」 — 공모전 영상(1:38 아침 알림 장면)에 쓸 캡처용.
// 평일 아침 7:10 칸(notify-morning)과 똑같은 글·칸을 **우댕 폰에만** 한 번 더 보낸다. 꼼이에겐 안 감.
// vercel.json 에 한 번만 도는 크론으로 걸고(크론만 CRON_SECRET 을 갖고 있다), 캡처가 끝나면 크론 줄을 지운다.
import { NextRequest, NextResponse } from 'next/server';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { sendApns } from '@/lib/apns';
import { morningBrief, weatherCard } from '@/lib/morningBrief';
import { fetchBriefData } from '@/lib/briefFetch';
import { deliverWeatherCard } from '@/lib/briefLive';
import { selfOrigin } from '@/lib/selfOrigin';

export const maxDuration = 60;

const CRON_SECRET = process.env.CRON_SECRET || '';
const HOME = { nx: 64, ny: 128, station: '금곡동', region: '경기북부' };   // notify-morning 과 같은 값(호평동)

export async function GET(req: NextRequest) {
  if (!CRON_SECRET || req.headers.get('authorization') !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const now = Date.now();
  const { w, air, attempts } = await fetchBriefData(selfOrigin(req.url), HOME, now, 4);
  const msg = morningBrief(w, air, now);
  const card = weatherCard('호평동', w, air, now, 'morning');
  await ensureServerFirebaseAuth();
  const lock = await deliverWeatherCard('udaeng', card, msg).catch(() => 'failed');
  const apns = lock !== 'card' ? await sendApns('udaeng', msg.title, msg.body).catch(() => false) : null;
  return NextResponse.json({ ...msg, attempts, lock, apns });
}
