'use client';
// 지금 눈 오나 — 눈 오는 날엔 앱 모든 화면에 눈이 내리게(우댕 12/10 「꼼모닝에 눈 오게 해줘」 → 「모든 화면에 내리게 해줘」).
// 호평동(우댕 집)·서울 중구(꼼이 일터) 둘 중 한 곳이라도 지금 또는 한 시간 안에 눈이면 true.
// 기상청 강수형태(PTY): 2 비/눈 · 3 눈 · 6 빗방울눈날림 · 7 눈날림. 미리보기는 주소 끝에 ?snow=1.
// 크리스마스(한국 시각 12/24·25)는 날씨와 상관없이 늘 눈(우댕 12/10).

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
    inflight = Promise.all(PLACES.map((p) =>
      fetch(`/api/weather?nx=${p.nx}&ny=${p.ny}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ))
      .then((ws) => {
        const snow = ws.some((w) => isSnowWeather(w));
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
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const check = () => {
      if (previewOn() || isChristmasSnow()) { setSnow(true); return; }
      if (isDemo()) { setSnow(false); return; }
      if (document.hidden) return;
      loadSnow().then((s) => { if (alive) setSnow(s); });
    };
    check();
    const id = window.setInterval(check, TTL_MS);
    const onVis = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [active]);
  return active && snow;
}
