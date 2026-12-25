// 매일 KST 17:50 — 저녁 미세먼지 알림 (퇴근/외출 전)
// 평일(월~금): 서울 중구 (직장 근처)
// 주말(토·일): 금곡동 (집)
//
// 좋음~매우 나쁨 매일 발송(B안). 수동 테스트는 ?key=CRON_SECRET&force=1
// 2026-11-29 우댕 「할래」: 웹푸시만 가던 걸 APNs(앱·워치)도 태움 + 평일엔 집(호평동) 한 줄 덧붙임.
// 2026-11-29 저녁 우댕 「저녁 5:50은 꼼이에게 중구 기준으로 기온과 미세먼지 똑같이 알림 해주면 돼. 비오면 비예보까지.」
//   → 평일은 **꼼이에게만** 서울 중구 날씨 브리핑(lib/morningBrief.ts eveningBrief — 지금→밤 기온·비 올 때만 비 예보·공기).
//   주말은 아래 옛 흐름 그대로(금곡동 공기만, 둘 다). ?dry=1 = 보내지 않고 평일 글만 돌려준다(공개 날씨·공기뿐).

import { AIR_LEVELS, airFamily } from '@/lib/airGrade';
import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { collection, getDocs, deleteDoc } from 'firebase/firestore';
import { sendApns } from '@/lib/apns';
import { promotePendingLetters } from '@/lib/promoteLetters';
import { eveningBrief, weatherCard } from '@/lib/morningBrief';
import { fetchBriefData } from '@/lib/briefFetch';
import { deliverWeatherCard } from '@/lib/briefLive';
import { selfOrigin } from '@/lib/selfOrigin';
import { cronAuthorized, withCron } from '@/lib/apiGuard.server';

export const maxDuration = 60;

const WORK = { nx: 60, ny: 127, station: '중구', region: '서울' };   // 서울 중구 — 홈 화면 위치와 같은 값

async function eveningWorkBrief(origin: string, at = Date.now(), tries = 4) {
  const { w, air } = await fetchBriefData(origin, WORK, at, tries);
  return { msg: eveningBrief(w, air, at), card: weatherCard('서울 중구', w, air, at, 'evening'), noTemp: !w.hourly?.length };
}

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY!;
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:nobody@example.com';

webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);


// 평일/주말 → 측정소/권역
function pickLocation(): { station: string; region: string; label: string; isWeekend: boolean } {
  // KST 기준 요일 (UTC + 9h)
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  const day = kst.getUTCDay(); // 0=일, 1=월, ..., 6=토
  const isWeekend = day === 0 || day === 6;
  if (isWeekend) {
    return { station: '금곡동', region: '경기북부', label: '금곡동', isWeekend: true };
  }
  return { station: '중구', region: '서울', label: '서울 중구', isWeekend: false };
}

function makePayload(grade: string, locationLabel: string, isWeekend: boolean) {
  let emoji: string;
  let tip: string;
  // 12/1부터 WHO 8단계 — 한마디는 색과 같은 네 묶음으로(lib/airGrade.ts airFamily).
  switch (airFamily(grade)) {
    case '매우 나쁨':
      emoji = '🚨';
      tip = isWeekend ? '외출 줄이고 KF94 꼭!' : '퇴근길 외출 줄이고 KF94 꼭!';
      break;
    case '나쁨':
      emoji = '😷';
      tip = isWeekend ? '저녁 외출하면 마스크 꼭 챙겨!' : '퇴근길 마스크 꼭 챙겨!';
      break;
    case '보통':
      emoji = '🌤';
      tip = isWeekend ? '평소대로 외출 OK 👌' : '퇴근길 무난해 👌';
      break;
    case '좋음':
      emoji = '🌿';
      tip = isWeekend ? '공기 깨끗해 ☘️ 산책하기 좋아' : '퇴근길 공기 깨끗해 ☘️';
      break;
    default:
      emoji = '🌤';
      tip = '';
  }
  return {
    title: `${emoji} ${locationLabel} 미세먼지 ${grade}`,
    body: tip,
    url: '/',
  };
}

async function run(req: NextRequest) {
  const url0 = new URL(req.url);
  if (url0.searchParams.get('dry') === '1') {
    const atMs = Date.parse(url0.searchParams.get('at') ?? '');   // 시험: 그 시각에 보낸다고 치고
    const { msg, card } = await eveningWorkBrief(url0.origin, Number.isFinite(atMs) ? atMs : Date.now(), 1);
    return NextResponse.json({ dry: true, to: 'kkomi', ...msg, card });
  }
  if (!cronAuthorized(req)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  await ensureServerFirebaseAuth();
  // 예약편지 봉인 해제 + 도착 알림도 이 크론에 얹음 (하루 4윈도우 커버 — Hobby 무료 유지).
  await promotePendingLetters().catch(() => null);
  const url = new URL(req.url);
  const origin = selfOrigin(req.url);   // 배포별 주소는 보호돼 있어 자기 API 를 못 부른다(lib/selfOrigin.ts)
  const force = url.searchParams.get('force') === '1';

  const { station, region, label, isWeekend } = pickLocation();

  // 평일 — 꼼이에게만, 서울 중구 날씨 브리핑. 우댕 11/30 「이대로 하자」: 잠금화면 칸으로(못 띄우면 글 알림). 웹푸시 구독은 꼼이 것만.
  if (!isWeekend) {
    const { msg, card, noTemp } = await eveningWorkBrief(origin);
    const lock = await deliverWeatherCard('kkomi', card, msg).catch(() => 'failed');
    const kkomi = lock === 'card' ? null : await sendApns('kkomi', msg.title, msg.body).catch(() => false);
    const snap = await getDocs(collection(db, 'pushSubscriptions'));
    let web = 0;
    await Promise.all(snap.docs.map(async (d) => {
      const s = d.data() as { name: string; endpoint: string; keys: { p256dh: string; auth: string } };
      if (s.name !== '꼼이') return;
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys } as never, JSON.stringify({ ...msg, url: '/' })); web++; }
      catch (e: unknown) {
        const status = (e as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) await deleteDoc(d.ref).catch(() => {});
      }
    }));
    return NextResponse.json({ weekday: true, to: 'kkomi', ...msg, noTemp, lock: { kkomi: lock }, apns: { kkomi }, web });
  }

  // /api/air 에 station/region 넘겨서 호출
  const airRes = await fetch(
    `${origin}/api/air?station=${encodeURIComponent(station)}&region=${encodeURIComponent(region)}`,
    { cache: 'no-store' }
  );
  const air = await airRes.json();
  const grade = air?.grade as string | undefined;

  // B안: 좋음/보통도 매일 발송.
  const validGrades: readonly string[] = AIR_LEVELS;
  const shouldSend = force || (!!grade && validGrades.includes(grade));
  if (!shouldSend) {
    return NextResponse.json({ sent: 0, reason: 'no valid grade', station: label, grade });
  }

  const payload = makePayload(grade || '나쁨', label, isWeekend);
  // 평일엔 퇴근해서 도착할 집(호평동) 공기도 한 줄 — 아침 브리핑의 「상대 지역 한 줄」과 같은 꼴.
  if (!isWeekend) {
    try {
      const h = await (await fetch(`${origin}/api/air?station=${encodeURIComponent('금곡동')}&region=${encodeURIComponent('경기북부')}`, { cache: 'no-store' })).json();
      if (h?.grade && validGrades.includes(h.grade)) {
        const e = makePayload(h.grade, '', true).title.split(' ')[0];
        payload.body = [payload.body, `호평동 ${h.grade}${e}`].filter(Boolean).join(' · ');
      }
    } catch {}
  }
  const payloadStr = JSON.stringify(payload);

  // ── APNs (네이티브 앱 · 애플워치) — 웹푸시 구독이 없는 앱 폰에도 가게 ──
  const apns: Record<string, boolean> = {};
  await Promise.all(
    (['udaeng', 'kkomi'] as const).map(async (k) => {
      apns[k] = await sendApns(k, payload.title, payload.body).catch(() => false);
    })
  );

  const snap = await getDocs(collection(db, 'pushSubscriptions'));
  const results: { name: string; ok: boolean; status?: number; err?: string }[] = [];

  await Promise.all(
    snap.docs.map(async (d) => {
      const s = d.data() as { name: string; endpoint: string; keys: { p256dh: string; auth: string } };
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: s.keys } as any,
          payloadStr
        );
        results.push({ name: s.name, ok: true });
      } catch (e: any) {
        const status = e?.statusCode;
        if (status === 404 || status === 410) {
          try { await deleteDoc(d.ref); } catch {}
        }
        results.push({ name: s.name, ok: false, status, err: String(e?.body || e) });
      }
    })
  );

  return NextResponse.json({
    sent: results.filter((r) => r.ok).length,
    total: results.length,
    station: label,
    grade,
    force,
    apns,
    results,
  });
}

export const GET = withCron('notify-air-commute', run, (j) => {
  if (!j.weekday) return j.reason === 'no valid grade' ? '공기 값을 못 받아서 안 보냈어요.' : null;
  if (j.noTemp) return '기온을 못 받아서 빈칸으로 나갔어요.';
  const lock = (j.lock as { kkomi?: string } | undefined)?.kkomi, apns = (j.apns as { kkomi?: boolean | null } | undefined)?.kkomi;
  return lock !== 'card' && apns !== true ? '꼼이 폰에 안 갔어요.' : null;
});
