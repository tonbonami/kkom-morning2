// 출퇴근 카드 저녁 실시간 — 경춘선 하행만(lib/commuteLive.server.ts). 역 이름은 요청에서 받는다(설정 userPrefs/kkomi.commute) — 코드엔 안 적는다.
//  · 키가 없으면 configured:false → 카드는 시간표(있으면)나 「준비 중」 한 줄.
import { NextResponse } from 'next/server';
import { fetchCommuteLive, STATION_RE } from '@/lib/commuteLive.server';
import type { LiveResp } from '@/lib/commuteLine';

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const st = (sp.get('st') ?? '').trim().replace(/역$/, '');
  const home = (sp.get('home') ?? '').trim().replace(/역$/, '');
  const out = (body: LiveResp, status = 200) =>
    NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!STATION_RE.test(st)) return out({ configured: true, ok: false, trains: [] }, 400);
  return out(await fetchCommuteLive(st, home, 'down'));
}
