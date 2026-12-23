// 출퇴근 카드 실시간 — 경춘선만(lib/commuteLive.server.ts). 역 이름은 요청에서 받는다(설정 userPrefs/kkomi.commute) — 코드엔 안 적는다.
//  · ?st=역&home=집역 → 저녁 역 하행 도착(LiveResp)
//  · ?pos=up|down&home=집역 → 꼼TX 띠: 집 앞역으로 오는 가장 가까운 열차 위치(PosResp)
//  · 키가 없으면 configured:false → 카드는 시간표(있으면)나 「준비 중」 한 줄, 띠는 안 띄움.
import { NextResponse } from 'next/server';
import { adminRtdb } from '@/lib/firebaseAdmin';
import { fetchCommuteLive, fetchCommutePosition, STATION_RE } from '@/lib/commuteLive.server';
import { kstToday, type LiveResp } from '@/lib/commuteLine';
import type { PosResp, PosTrack } from '@/lib/commuteStrip';

/** 오늘 잠금화면 칸이 따라가는 아침 열차 — 없거나 어제 것이면 null. 열차 번호·떠난 시각·닫힘만 넘긴다. */
async function readTrainTrack(): Promise<PosTrack | null> {
  const root = adminRtdb();
  if (!root) return null;
  try {
    const v = (await root.ref('pushMeta/kkomi/trTrack').get()).val() as Record<string, unknown> | null;
    if (!v || v.day !== kstToday(new Date()).ymd || typeof v.dep !== 'number') return null;
    return {
      day: String(v.day),
      dep: v.dep,
      trainNo: typeof v.trainNo === 'string' ? v.trainNo : null,
      departedAt: typeof v.departedAt === 'number' ? v.departedAt : null,
      done: v.done === true,
    };
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const st = (sp.get('st') ?? '').trim().replace(/역$/, '');
  const home = (sp.get('home') ?? '').trim().replace(/역$/, '');
  const out = (body: LiveResp | PosResp, status = 200) =>
    NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const pos = sp.get('pos');
  if (pos === 'up' || pos === 'down') {
    if (!STATION_RE.test(home)) return out({ configured: true, ok: false, train: null }, 400);
    const r = await fetchCommutePosition(home, pos === 'up');
    // 잠금화면 칸이 따라가는 열차(pushMeta/kkomi/trTrack) — 홈 카드도 같은 열차를 같은 말로 보이고,
    // 그 열차가 집 앞역을 떠나기 전엔 「갈아탈 열차」로 넘어가지 않는다(12/24 우댕 — 열차가 아직 안 왔는데 홈만 갈아탈 열차 안내로 넘어감).
    const track = pos === 'up' ? await readTrainTrack() : null;
    return out({ ...r, track } as PosResp);
  }
  if (!STATION_RE.test(st)) return out({ configured: true, ok: false, trains: [] }, 400);
  return out(await fetchCommuteLive(st, home, 'down'));
}
