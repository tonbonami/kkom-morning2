// 지금 실제 날씨 — 기상청 초단기실황(매시 관측, 정시+40분 뒤 나옴) + 초단기예보(앞으로 몇 시간, 30분마다).
// 우댕 12/10 「지금 호평동에 눈 엄청 많이 와」 — 그때 /api/weather(단기예보, 3시간마다 나오는 예보)는 「비」라 눈이 꺼져 있었다.
// 눈 층(lib/snowNow)이 이걸 먼저 본다.
import { NextRequest, NextResponse } from 'next/server';

const KEY = process.env.KMA_SERVICE_KEY || process.env.AIRKOREA_SERVICE_KEY;
const NCST = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst';
const FCST = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtFcst';

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
const kst = (offsetMs = 0) => new Date(Date.now() + 9 * 3600 * 1000 + offsetMs);
const ymd = (d: Date) => `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
const num = (v: unknown) => { const n = Number(v); return v == null || v === '' || !Number.isFinite(n) ? null : n; };

/** 실황: 정시 관측이 40분쯤 뒤에 나온다 → 45분 전 시각의 정시. 예보: 매시 30분 발표가 45분쯤 뒤 → 45분 전 시각의 30분. */
function ncstBase() { const d = kst(-45 * 60 * 1000); return { date: ymd(d), time: `${pad2(d.getUTCHours())}00` }; }
function fcstBase() { const d = kst(-45 * 60 * 1000); return { date: ymd(d), time: `${pad2(d.getUTCHours())}30` }; }

async function items(base: string, nx: number, ny: number, b: { date: string; time: string }) {
  const url = `${base}?serviceKey=${KEY}&numOfRows=200&pageNo=1&dataType=JSON&base_date=${b.date}&base_time=${b.time}&nx=${nx}&ny=${ny}`;
  const res = await fetch(url, { next: { revalidate: 300 } });   // 5분 캐시
  const data = await res.json().catch(() => null);
  return (data?.response?.body?.items?.item ?? []) as { category: string; obsrValue?: string; fcstValue?: string; fcstDate?: string; fcstTime?: string }[];
}

export async function GET(req: NextRequest) {
  const u = new URL(req.url);
  const nx = Number(u.searchParams.get('nx')) || 64;
  const ny = Number(u.searchParams.get('ny')) || 128;
  if (!KEY) return NextResponse.json({ now: null, next: [], error: 'KMA 키 미설정' });
  try {
    const nb = ncstBase(); const fb = fcstBase();
    const [obs, fc] = await Promise.all([items(NCST, nx, ny, nb), items(FCST, nx, ny, fb)]);
    const pick = (c: string) => obs.find((i) => i.category === c)?.obsrValue ?? null;
    const now = obs.length ? { pty: pick('PTY'), temp: num(pick('T1H')), rain1h: num(pick('RN1')), base: `${nb.date} ${nb.time}` } : null;
    // 앞으로 몇 시간의 강수형태·기온(시각순)
    const slots = new Map<string, { time: string; pty: string | null; temp: number | null }>();
    for (const it of fc) {
      if (!it.fcstDate || !it.fcstTime) continue;
      const k = `${it.fcstDate}${it.fcstTime}`;
      const s = slots.get(k) ?? { time: `${it.fcstDate.slice(0, 4)}-${it.fcstDate.slice(4, 6)}-${it.fcstDate.slice(6, 8)}T${it.fcstTime.slice(0, 2)}:${it.fcstTime.slice(2, 4)}:00+09:00`, pty: null, temp: null };
      if (it.category === 'PTY') s.pty = it.fcstValue ?? null;
      if (it.category === 'T1H') s.temp = num(it.fcstValue);
      slots.set(k, s);
    }
    const next = [...slots.values()].sort((a, b) => a.time.localeCompare(b.time));
    return NextResponse.json({ now, next });
  } catch (e) {
    return NextResponse.json({ now: null, next: [], error: String(e) });
  }
}
