// 서울시 「실시간 도착정보」(data.seoul.go.kr OA-12764)에서 경춘선만 골라 오기 — /api/commute(화면)와 /api/notify-commute(알림 크론)가 같이 쓴다.
//  · 키: SEOUL_SUBWAY_KEY (Vercel env, 우댕이 넣음). 없으면 configured:false.
//  · 하루 1,000번 한도 → 같은 역은 30초 동안 데이터 캐시로 한 번만 부른다(두 폰·크론이 같이 봐도 한 번).
//  · 서울 밖 역은 이 데이터에 안 나온다(공식 안내).
//  · dir 'down' = 하행(춘천 방향, 집 앞역 전에 끊기는 열차는 뺌), 'up' = 상행(서울 방향, 아침 지연 보기용).
import { GYEONGCHUN_ORDER, type LiveResp, type LiveTrain } from '@/lib/commuteLine';

const GYEONGCHUN_ID = '1067';
export const STATION_RE = /^[가-힣0-9]{1,12}$/;

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

function stopsAwayOf(r: Raw): number | null {
  // ordkey: 상하행(1) 순번(1) 남은 정거장(3) 목적지 급행(1) — 예 「11003춘천0」
  const ok = str(r.ordkey);
  if (/^\d{5}/.test(ok)) return parseInt(ok.slice(2, 5), 10);
  const msg = str(r.arvlMsg2);
  const m = msg.match(/\[?(\d+)\]?번째 전역/);
  if (m) return parseInt(m[1], 10);
  if (/전역/.test(msg)) return 1;
  if (/당역|진입|도착/.test(msg)) return 0;
  return null;
}

function ageSecOf(recptn: string): number | undefined {
  // recptnDt 「2026-12-22 18:05:30」(KST)
  const m = recptn.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return undefined;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +m[6]);
  return Math.max(0, Math.round((Date.now() - t) / 1000));
}

export async function fetchCommuteLive(st: string, home: string, dir: 'down' | 'up' = 'down'): Promise<LiveResp> {
  const key = process.env.SEOUL_SUBWAY_KEY;
  if (!key) return { configured: false, ok: false, trains: [] };
  if (!STATION_RE.test(st)) return { configured: true, ok: false, trains: [] };
  const want = dir === 'down' ? '하행' : '상행';
  try {
    const url = `http://swopenapi.seoul.go.kr/api/subway/${encodeURIComponent(key)}/json/realtimeStationArrival/0/30/${encodeURIComponent(st)}`;
    const res = await fetch(url, { next: { revalidate: 30 }, signal: AbortSignal.timeout(8000) });
    const j = (await res.json()) as Raw;
    const err = (j.errorMessage ?? {}) as Raw;
    const code = str(err.code) || str(j.code);
    const list = Array.isArray(j.realtimeArrivalList) ? (j.realtimeArrivalList as Raw[]) : [];
    // INFO-200 = 들어오는 열차 없음(정상). 그 밖의 ERROR-·INFO-100(키 문제)은 실패로.
    if (!list.length && code && code !== 'INFO-000' && code !== 'INFO-200') {
      console.error('[commute] 실시간 실패', code);
      return { configured: true, ok: false, trains: [] };
    }

    const homeIdx = GYEONGCHUN_ORDER.indexOf(home);
    let ageSec: number | undefined;
    const trains: LiveTrain[] = [];
    for (const r of list) {
      if (str(r.subwayId) !== GYEONGCHUN_ID || str(r.updnLine) !== want) continue;
      // arvlCd 2 = 이 역을 이미 출발한 열차(0 진입·1 도착·3~5 전역·99 운행 중)
      if (str(r.arvlCd) === '2') continue;
      const dest = str(r.bstatnNm).replace(/행$/, '');
      // 하행 — 집 앞역 전에 끊기는 열차는 뺀다
      const destIdx = GYEONGCHUN_ORDER.indexOf(dest);
      if (dir === 'down' && homeIdx >= 0 && destIdx >= 0 && destIdx < homeIdx) continue;
      const status = `${str(r.btrainSttus)} ${str(r.trainLineNm)}`;
      const eta = Number(str(r.barvlDt));
      trains.push({
        dest,
        kind: /ITX/i.test(status) ? 'itx' : 'local',
        stopsAway: stopsAwayOf(r),
        etaSec: Number.isFinite(eta) && eta > 0 ? eta : null,
      });
      const a = ageSecOf(str(r.recptnDt));
      if (a !== undefined) ageSec = ageSec === undefined ? a : Math.min(ageSec, a);
    }
    const rank = (t: LiveTrain) => t.etaSec ?? (t.stopsAway ?? 99) * 150;
    trains.sort((a, b) => rank(a) - rank(b));
    return { configured: true, ok: true, ageSec, trains: trains.slice(0, 4) };
  } catch (e) {
    console.error('[commute] 실시간 호출 오류', e instanceof Error ? e.name : 'unknown');
    return { configured: true, ok: false, trains: [] };
  }
}
