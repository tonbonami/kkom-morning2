// 매시 15분(에어코리아 갱신 직후) — 미세먼지가 갑자기 나빠지면 그때 바로 알림.
// 2026-11-29 우댕 「할래」(업그레이드 2탄). 아침 07:00·퇴근 17:50 정해진 알림 사이를 메운다.
//
// 규칙
//  - 서울 중구·호평동(금곡동 측정소) 두 곳을 본다. 지난번(한 시간 전) 등급이 좋음/보통 → 지금 나쁨/매우 나쁨,
//    또는 나쁨 → 매우 나쁨이면 「급변」.
//  - 둘 다에게(APNs + 웹푸시) 보낸다. 하루 최대 2번, 밤(22~07시)엔 안 보냄.
//  - 07시·18시 대는 정해진 알림(07:00·17:50)이 방금 등급을 알려 줬으니 상태만 갱신하고 안 보냄.
//  - 상태는 Firestore airWatch/state 한 문서 { day, sent, last: { 측정소: 등급 } }.
//
// 수동: ?key=CRON_SECRET (실제 동작) · 개발 서버에선 ?dry=1 로 보내지도 쓰지도 않고 판단만 본다.

import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { sendApns } from '@/lib/apns';
import { AIR_RANK as RANK, isAirSpike as isSpike } from '@/lib/airSpike';

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY!;
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:nobody@example.com';
const CRON_SECRET = process.env.CRON_SECRET || '';

const PLACES = [
  { station: '중구',   region: '서울',     label: '서울 중구' },
  { station: '금곡동', region: '경기북부', label: '호평동' },
] as const;

const MAX_PER_DAY = 2;

function authorized(req: NextRequest): boolean {
  const h = req.headers.get('authorization') || '';
  if (h === `Bearer ${CRON_SECRET}`) return true;
  const key = new URL(req.url).searchParams.get('key');
  return !!(key && CRON_SECRET && key === CRON_SECRET);
}

function kstNow() {
  const k = new Date(Date.now() + 9 * 3600 * 1000);
  return { day: k.toISOString().slice(0, 10), hour: k.getUTCHours() };
}

export async function GET(req: NextRequest) {
  await ensureServerFirebaseAuth();
  const url = new URL(req.url);
  const dry = url.searchParams.get('dry') === '1' && process.env.NODE_ENV !== 'production';
  if (!dry && !authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { day, hour } = kstNow();
  const ref = doc(db, 'airWatch', 'state');
  const snap = await getDoc(ref).catch(() => null);
  const state = (snap?.exists() ? snap.data() : {}) as { day?: string; sent?: number; last?: Record<string, string> };
  const sentToday = state.day === day ? state.sent ?? 0 : 0;
  const last = state.last ?? {};

  const now: Record<string, { grade: string; pm25: number | null }> = {};
  await Promise.all(PLACES.map(async (p) => {
    try {
      const j = await (await fetch(`${url.origin}/api/air?station=${encodeURIComponent(p.station)}&region=${encodeURIComponent(p.region)}`, { cache: 'no-store' })).json();
      now[p.station] = { grade: j?.grade ?? '정보 없음', pm25: j?.pm25 ?? null };
    } catch { now[p.station] = { grade: '정보 없음', pm25: null }; }
  }));

  const spikes = PLACES.filter((p) => isSpike(last[p.station], now[p.station]?.grade));
  const quiet = hour < 8 || hour >= 22 || hour === 18;   // 밤 + 정해진 알림 직후(07시대·17:50 다음 18시대)
  const willSend = spikes.length > 0 && !quiet && sentToday < MAX_PER_DAY;

  // 다음 비교용 등급 — '정보 없음'이면 지난 값 유지(측정소 점검 때 「보통→정보 없음→나쁨」을 놓치지 않게).
  const nextLast: Record<string, string> = { ...last };
  for (const p of PLACES) if (now[p.station]?.grade in RANK) nextLast[p.station] = now[p.station].grade;

  let payload: { title: string; body: string; url: string } | null = null;
  if (spikes.length) {
    const worst = spikes.reduce((a, b) => (RANK[now[b.station].grade] > RANK[now[a.station].grade] ? b : a));
    const g = now[worst.station].grade;
    const pm = now[worst.station].pm25;
    const others = spikes.filter((p) => p !== worst).map((p) => `${p.label}도 ${now[p.station].grade}`);
    payload = {
      title: `${g === '매우 나쁨' ? '🚨' : '😷'} ${worst.label} 미세먼지 방금 나빠졌어`,
      body: [`${last[worst.station]} → ${g}${pm != null ? ` (초미세 ${pm})` : ''}`, ...others, g === '매우 나쁨' ? '밖에 있으면 KF94 꼭!' : '마스크 챙겨!'].join(' · '),
      url: '/',
    };
  }

  if (dry) {
    return NextResponse.json({ dry: true, day, hour, sentToday, last, now, spikes: spikes.map((p) => p.label), quiet, willSend, payload });
  }

  const apns: Record<string, boolean> = {};
  const web: { name: string; ok: boolean; status?: number }[] = [];
  if (willSend && payload) {
    const p = payload;
    await Promise.all((['udaeng', 'kkomi'] as const).map(async (k) => {
      apns[k] = await sendApns(k, p.title, p.body).catch(() => false);
    }));
    if (PUBLIC_KEY && PRIVATE_KEY) {
      webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);
      const subs = await getDocs(collection(db, 'pushSubscriptions'));
      await Promise.all(subs.docs.map(async (d) => {
        const s = d.data() as { name: string; endpoint: string; keys: { p256dh: string; auth: string } };
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys } as never, JSON.stringify(p));
          web.push({ name: s.name, ok: true });
        } catch (e: unknown) {
          const status = (e as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) { try { await deleteDoc(d.ref); } catch {} }
          web.push({ name: s.name, ok: false, status });
        }
      }));
    }
  }

  await setDoc(ref, { day, sent: sentToday + (willSend ? 1 : 0), last: nextLast, checkedAt: Date.now() }).catch(() => null);

  return NextResponse.json({ day, hour, spikes: spikes.map((p) => p.label), quiet, sent: willSend, now, apns, web });
}
