// 아침·저녁 브리핑 데이터 받아 오기 — 기상청(/api/weather)·에어코리아(/api/air).
// ⚠️ 11/30 첫 아침 알림이 「⛅ 호평동 / 오늘은 비 소식 없어요」만 갔다 — 7:10 정각엔 두 곳이 빈 값을 줄 때가 있다.
//    그래서 빈 값이면 12초 쉬고 다시(최대 4번). 끝까지 비면 있는 것만으로 보낸다(아예 안 보내는 것보다 낫다).
import { briefDataReady, type WeatherLite, type AirLite } from './morningBrief';

export type Place = { nx: number; ny: number; station: string; region: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function once(origin: string, p: Place): Promise<{ w: WeatherLite; air: AirLite }> {
  const [w, air] = await Promise.all([
    fetch(`${origin}/api/weather?nx=${p.nx}&ny=${p.ny}`, { cache: 'no-store' }).then((r) => r.json() as Promise<WeatherLite>).catch(() => ({} as WeatherLite)),
    fetch(`${origin}/api/air?station=${encodeURIComponent(p.station)}&region=${encodeURIComponent(p.region)}`, { cache: 'no-store' })
      .then((r) => r.json() as Promise<AirLite>).catch(() => ({ grade: '정보 없음' } as AirLite)),
  ]);
  return { w: w ?? {}, air: { grade: air?.grade ?? '정보 없음', pm10: air?.pm10 ?? null, pm25: air?.pm25 ?? null } };
}

export async function fetchBriefData(origin: string, p: Place, now: number, tries = 4): Promise<{ w: WeatherLite; air: AirLite; attempts: number }> {
  let best = await once(origin, p);
  let attempts = 1;
  for (; attempts < tries; attempts++) {
    const ok = briefDataReady(best.w, best.air, now);
    if (ok.weather && ok.air) break;
    await sleep(12_000);
    const next = await once(origin, p);
    const nOk = briefDataReady(next.w, next.air, now);
    // 둘 중 하나만 살아도 그 쪽은 바꿔 끼운다
    best = { w: nOk.weather || !ok.weather ? next.w : best.w, air: nOk.air || !ok.air ? next.air : best.air };
  }
  return { ...best, attempts };
}
