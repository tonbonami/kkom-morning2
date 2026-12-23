// 서울시 「실시간 도착정보」(data.seoul.go.kr OA-12764)에서 경춘선만 골라 오기 — /api/commute(화면)와 /api/notify-commute(알림 크론)가 같이 쓴다.
//  · 키: SEOUL_SUBWAY_KEY (Vercel env, 우댕이 넣음). 없으면 configured:false.
//  · 하루 1,000번 한도 → 같은 역은 30초 동안 데이터 캐시로 한 번만 부른다(두 폰·크론이 같이 봐도 한 번).
//  · 서울 밖 역은 이 데이터에 안 나온다(공식 안내).
//  · dir 'down' = 하행(춘천 방향, 집 앞역 전에 끊기는 열차는 뺌), 'up' = 상행(서울 방향, 아침 지연 보기용).
import { GYEONGCHUN_ORDER, type LiveResp, type LiveTrain } from '@/lib/commuteLine';
import { approachingTrains, type PosResp, type PosTrain, type StripStatus } from '@/lib/commuteStrip';
import type { ArrTrain } from '@/lib/commuteTrainLive';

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

/** 키 — 붙여 넣을 때 딸려 온 앞뒤 공백·줄바꿈·따옴표는 떼어 낸다. */
function subwayKey(): string | undefined {
  const k = (process.env.SEOUL_SUBWAY_KEY ?? '').trim().replace(/^["']+|["']+$/g, '');
  return k || undefined;
}

/** 키가 안 맞을 때(INFO-100)만 기록에 덧붙일 말 — 키 값은 절대 남기지 않고 길이·공백 섞임만. */
function keyHint(code: string): string {
  if (code !== 'INFO-100') return '';
  const raw = process.env.SEOUL_SUBWAY_KEY ?? '';
  return ` (키 길이 ${subwayKey()?.length ?? 0}${raw !== raw.trim() ? ', 앞뒤 공백 있었음' : ''})`;
}

function ageSecOf(recptn: string): number | undefined {
  // recptnDt 「2026-12-22 18:05:30」(KST)
  const m = recptn.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return undefined;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +m[6]);
  return Math.max(0, Math.round((Date.now() - t) / 1000));
}

export async function fetchCommuteLive(st: string, home: string, dir: 'down' | 'up' = 'down'): Promise<LiveResp> {
  const key = subwayKey();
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
      console.error('[commute] 실시간 실패', code + keyHint(code));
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

/**
 * 한 역의 실시간 도착에서 한 노선(subwayId)만 — 잠금화면 「갈아탈 열차」 칸(lib/commuteTrainLive.server syncTransferLive)용.
 * 역 이름은 설정의 갈아타기 칸에서 받는다. 30초 데이터 캐시(같은 역은 두 폰·크론이 같이 봐도 한 번).
 */
export async function fetchLineArrivals(st: string, subwayId: string): Promise<{ configured: boolean; ok: boolean; trains: ArrTrain[] }> {
  const key = subwayKey();
  if (!key) return { configured: false, ok: false, trains: [] };
  if (!STATION_RE.test(st)) return { configured: true, ok: false, trains: [] };
  try {
    const url = `http://swopenapi.seoul.go.kr/api/subway/${encodeURIComponent(key)}/json/realtimeStationArrival/0/40/${encodeURIComponent(st)}`;
    const res = await fetch(url, { next: { revalidate: 30 }, signal: AbortSignal.timeout(8000) });
    const j = (await res.json()) as Raw;
    const err = (j.errorMessage ?? {}) as Raw;
    const code = str(err.code) || str(j.code);
    const list = Array.isArray(j.realtimeArrivalList) ? (j.realtimeArrivalList as Raw[]) : [];
    if (!list.length && code && code !== 'INFO-000' && code !== 'INFO-200') {
      console.error('[commute] 갈아타기 실시간 실패', code + keyHint(code));
      return { configured: true, ok: false, trains: [] };
    }
    const trains: ArrTrain[] = [];
    for (const r of list) {
      if (str(r.subwayId) !== subwayId) continue;
      const eta = Number(str(r.barvlDt));
      trains.push({
        trainNo: str(r.btrainNo),
        updn: str(r.updnLine),
        cd: str(r.arvlCd),
        stops: stopsAwayOf(r),
        at: str(r.arvlMsg3).replace(/역$/, '').trim(),
        etaSec: Number.isFinite(eta) && eta > 0 ? eta : null,
        ageSec: ageSecOf(str(r.recptnDt)),
        dest: str(r.bstatnNm).replace(/행$/, '').trim() || undefined,
      });
    }
    return { configured: true, ok: true, trains };
  } catch (e) {
    console.error('[commute] 갈아타기 실시간 오류', e instanceof Error ? e.name : 'unknown');
    return { configured: true, ok: false, trains: [] };
  }
}

/**
 * 경춘선 「열차 위치」(realtimePosition) — 꼼TX 띠(열차가 들어오는 모습)용. 내 역으로 오는 가장 가까운 열차 하나만 돌려준다.
 *  · 노선 전체를 한 번에 받는다(역마다 부르지 않음) → 20초 데이터 캐시로 두 폰·크론이 같이 봐도 한 번.
 *  · trainSttus 0 진입 · 1 도착 · 2 출발 · 3 전역 출발(→ 그 역으로 오는 중, 진입처럼). updnLine 0 상행 · 1 하행. directAt 1 급행.
 */
export async function fetchCommutePosition(home: string, towardSeoul: boolean, express: boolean | 'only' = false): Promise<PosResp> {
  const key = subwayKey();
  if (!key) return { configured: false, ok: false, train: null };
  if (!STATION_RE.test(home)) return { configured: true, ok: false, train: null };
  try {
    const url = `http://swopenapi.seoul.go.kr/api/subway/${encodeURIComponent(key)}/json/realtimePosition/0/60/${encodeURIComponent('경춘선')}`;
    const res = await fetch(url, { next: { revalidate: 20 }, signal: AbortSignal.timeout(8000) });
    const j = (await res.json()) as Raw;
    const err = (j.errorMessage ?? {}) as Raw;
    const code = str(err.code) || str(j.code);
    const list = Array.isArray(j.realtimePositionList) ? (j.realtimePositionList as Raw[]) : [];
    if (!list.length && code && code !== 'INFO-000' && code !== 'INFO-200') {
      console.error('[commute] 열차 위치 실패', code + keyHint(code));
      return { configured: true, ok: false, train: null };
    }
    const trains: PosTrain[] = [];
    for (const r of list) {
      const s = str(r.trainSttus);
      const status: StripStatus = s === '1' ? 1 : s === '2' ? 2 : 0;
      const a = ageSecOf(str(r.recptnDt));
      const t: PosTrain = {
        trainNo: str(r.trainNo),
        at: str(r.statnNm).replace(/역$/, ''),
        status,
        towardSeoul: str(r.updnLine) === '0',
        dest: str(r.statnTnm).replace(/역$/, ''),
        express: str(r.directAt) === '1',
        ...(s === '3' ? { prevDep: true } : {}),
        ...(a !== undefined ? { ageSec: a } : {}),
      };
      trains.push(t);
    }
    const coming = approachingTrains(trains, home, towardSeoul, express);
    const train = coming[0] ?? null;
    return { configured: true, ok: true, ageSec: train?.ageSec, train, trains: coming.slice(0, 8) };
  } catch (e) {
    console.error('[commute] 열차 위치 호출 오류', e instanceof Error ? e.name : 'unknown');
    return { configured: true, ok: false, train: null };
  }
}
