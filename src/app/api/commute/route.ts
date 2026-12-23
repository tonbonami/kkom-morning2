// 출퇴근 카드 실시간 — 경춘선만(lib/commuteLive.server.ts). 역 이름은 요청에서 받는다(설정 userPrefs/kkomi.commute) — 코드엔 안 적는다.
//  · ?st=역&home=집역 → 저녁 역 하행 도착(LiveResp)
//  · ?pos=up|down&home=집역 → 꼼TX 띠: 집 앞역으로 오는 가장 가까운 열차 위치(PosResp)
//  · 키가 없으면 configured:false → 카드는 시간표(있으면)나 「준비 중」 한 줄, 띠는 안 띄움.
import { NextResponse } from 'next/server';
import { fetchCommuteLive, fetchCommutePosition, STATION_RE } from '@/lib/commuteLive.server';
import type { LiveResp } from '@/lib/commuteLine';
import type { PosResp } from '@/lib/commuteStrip';

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const st = (sp.get('st') ?? '').trim().replace(/역$/, '');
  const home = (sp.get('home') ?? '').trim().replace(/역$/, '');
  const out = (body: LiveResp | PosResp, status = 200) =>
    NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const pos = sp.get('pos');
  if (pos === 'up' || pos === 'down') {
    if (!STATION_RE.test(home)) return out({ configured: true, ok: false, train: null }, 400);
    const { trains: _all, ...r } = await fetchCommutePosition(home, pos === 'up'); // 화면은 가장 가까운 열차 하나만
    return out(r);
  }
  if (!STATION_RE.test(st)) return out({ configured: true, ok: false, trains: [] }, 400);
  return out(await fetchCommuteLive(st, home, 'down'));
}
