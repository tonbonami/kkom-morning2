'use client';
// 지금 눈 오나 — 눈 오는 날엔 앱 모든 화면에 눈이 내리게(우댕 12/10 「꼼모닝에 눈 오게 해줘」 → 「모든 화면에 내리게 해줘」).
// 호평동(우댕 집)·서울 중구(꼼이 일터) 둘 중 한 곳이라도 지금 또는 한 시간 안에 눈이면 true.
// 기상청 강수형태(PTY): 2 비/눈 · 3 눈 · 6 빗방울눈날림 · 7 눈날림. 미리보기는 주소 끝에 ?snow=1.
// 크리스마스(한국 시각 12/24·25)는 날씨와 상관없이 늘 눈(우댕 12/10).
// 기상청이 「비」라고 해도 우리가 꼼톡에 「눈 와」「눈 엄청 많이 와」라고 하면 그 말을 믿고 세 시간 동안 내린다
//   (12/10 호평동 함박눈인데 단기예보·초단기실황 둘 다 「비 3.9도」였다). 지금 날씨는 /api/weather-now(관측) 먼저.

import { useEffect, useState } from 'react';
import { isDemo } from './demo';

const PLACES = [
  { nx: 64, ny: 128 },   // 호평동
  { nx: 60, ny: 127 },   // 서울 중구
];
const SNOW_PTY = new Set(['2', '3', '6', '7']);
const TTL_MS = 10 * 60 * 1000;

type Hourly = { time?: string; pty?: string | null };
type Weather = { current?: { pty?: string | null } | null; hourly?: Hourly[] | null };

export function isSnowWeather(w: Weather | null | undefined, now = Date.now()): boolean {
  if (!w) return false;
  if (w.current?.pty && SNOW_PTY.has(w.current.pty)) return true;
  return (w.hourly ?? []).some((h) => {
    const t = h.time ? Date.parse(h.time) : NaN;
    return Number.isFinite(t) && t >= now - 60 * 60 * 1000 && t <= now + 60 * 60 * 1000 && !!h.pty && SNOW_PTY.has(h.pty);
  });
}

type Nowcast = { now?: { pty?: string | null; temp?: number | null } | null; next?: { time?: string; pty?: string | null; temp?: number | null }[] | null };
const WET = new Set(['1', '4', '5']);   // 비·소나기·빗방울

/** 초단기실황·예보로 본 지금 눈 — 눈 계열이거나, 비라도 1.5도 이하면 눈으로 본다(진눈깨비·함박눈이 비로 잡히는 일). */
export function isSnowNowcast(w: Nowcast | null | undefined, now = Date.now()): boolean {
  if (!w) return false;
  const snowy = (pty?: string | null, temp?: number | null) =>
    !!pty && (SNOW_PTY.has(pty) || (WET.has(pty) && temp != null && temp <= 1.5));
  if (w.now && snowy(w.now.pty, w.now.temp)) return true;
  return (w.next ?? []).some((h) => {
    const t = h.time ? Date.parse(h.time) : NaN;
    return Number.isFinite(t) && t <= now + 60 * 60 * 1000 && snowy(h.pty, h.temp);
  });
}

/** 「지금 눈 온다」는 말인가 — 「눈 와」「눈 엄청 많이 와」「함박눈」「첫눈」. 눈(얼굴) 이야기는 뺀다. */
export function saysSnowing(text: string | null | undefined): boolean {
  const t = (text ?? '').trim();
  if (!t) return false;
  if (/눈[^.?!\n]{0,8}(아파|아프|부었|부어|따가|가려|충혈|감아|떠|뜨|마주|마사지|화장|렌즈)/.test(t)) return false;
  return /첫눈|함박눈|폭설|눈보라|진눈깨비|❄️|☃️|눈이(다|야|네)|눈[^.?!\n]{0,8}?(와|왔|온다|오네|오고|오는 ?중|내린|내려|내리|쌓)/.test(t);
}

const SAID_KEY = 'kkom-snow-said-until';
const SAID_MS = 3 * 60 * 60 * 1000;
const listeners = new Set<() => void>();
function saidUntil(): number {
  try { return Number(localStorage.getItem(SAID_KEY) || 0) || 0; } catch { return 0; }
}
/** 꼼톡에 「눈 와」가 올라온 시각 — 그로부터 세 시간 동안 모든 화면에 눈. */
export function noteSnowSaid(atMs: number): void {
  const until = atMs + SAID_MS;
  if (until <= Date.now() || until <= saidUntil()) return;
  try { localStorage.setItem(SAID_KEY, String(until)); } catch {}
  listeners.forEach((fn) => fn());
}

/** 한국 시각으로 12월 24·25일이면 true — 화이트 크리스마스. */
export function isChristmasSnow(now = Date.now()): boolean {
  const kst = new Date(now + 9 * 60 * 60 * 1000);
  return kst.getUTCMonth() === 11 && (kst.getUTCDate() === 24 || kst.getUTCDate() === 25);
}

let cache: { at: number; snow: boolean } | null = null;
let inflight: Promise<boolean> | null = null;

async function loadSnow(): Promise<boolean> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.snow;
  if (!inflight) {
    const get = (path: string) => fetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    inflight = Promise.all(PLACES.map(async (p) => {
      const nc = await get(`/api/weather-now?nx=${p.nx}&ny=${p.ny}`);
      if (isSnowNowcast(nc)) return true;
      if (nc?.now) return false;                       // 관측이 있으면 그걸 믿는다
      return isSnowWeather(await get(`/api/weather?nx=${p.nx}&ny=${p.ny}`));
    }))
      .then((ws) => {
        const snow = ws.some(Boolean);
        cache = { at: Date.now(), snow };
        return snow;
      })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

function previewOn(): boolean {
  try { return new URLSearchParams(window.location.search).get('snow') === '1'; } catch { return false; }
}

/** 지금 눈 내릴 때인가 — 켜져 있는 동안 10분마다, 앱으로 돌아올 때마다 다시 본다(날씨는 10분 기억). */
export function useSnowNow(active: boolean): boolean {
  const [snow, setSnow] = useState(false);
  const [said, setSaid] = useState(false);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const checkSaid = () => setSaid(Date.now() < saidUntil());
    const check = () => {
      checkSaid();
      if (previewOn() || isChristmasSnow()) { setSnow(true); return; }
      if (isDemo()) { setSnow(false); return; }
      if (document.hidden) return;
      loadSnow().then((s) => { if (alive) setSnow(s); });
    };
    check();
    listeners.add(checkSaid);
    const id = window.setInterval(check, TTL_MS);
    const saidTick = window.setInterval(checkSaid, 60 * 1000);   // 세 시간이 지나면 멈추게
    const onVis = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false; listeners.delete(checkSaid);
      window.clearInterval(id); window.clearInterval(saidTick);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [active]);
  return active && (snow || said);
}
