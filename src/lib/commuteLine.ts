// 출퇴근 열차 — 화면(홈 카드)과 서버(/api/commute, /api/notify-commute)가 같이 쓰는 순수 값·계산.
// 파이어베이스·리액트를 들이지 않는다(서버 크론이 그대로 부른다). 화면용 훅은 lib/commute.ts.
//  · 역 이름은 코드(공개 저장소)에 적지 않고 설정(userPrefs/kkomi.commute)에만 둔다. 노선 역 순서는 공개 정보라 여기 둔다.
//  · 시간표도 코드엔 없다 — userPrefs/kkomi.commuteTimetable(코레일 평일 시각표, 원본 art/commute/timetable-weekday-*.json).
import { kstParts } from './kst';
import { holidayName } from './holidays';

// 경춘선 역 순서(청량리 → 춘천). 짧게 끊기는 열차 거르기·도착 짐작에만 쓴다.
export const GYEONGCHUN_ORDER = [
  '청량리', '회기', '중랑', '상봉', '망우', '신내', '갈매', '별내', '퇴계원', '사릉', '금곡', '평내호평',
  '천마산', '마석', '대성리', '청평', '상천', '가평', '굴봉산', '백양리', '강촌', '김유정', '남춘천', '춘천',
];
/**
 * 이웃 역 사이 달리는 분(GYEONGCHUN_ORDER[i] ↔ [i+1], 앞 역 출발 → 다음 역 도착). 두 방향이 같다.
 * 코레일 평일 시각표(2026.9.1) 경춘선 일반 열차 전부의 중앙값(art/commute/korail-weekday-20260901.xlsx).
 * 듀엣 12/24: 정거장 × 3분은 춘천 쪽 구간(5~6분)에서 늘 짧게 틀린다 → 잠금화면 꼼TX 「약 n분 뒤」는 이 표로 센다.
 */
export const GYEONGCHUN_RUN_MIN = [3, 2.5, 2, 1.5, 2.5, 3, 1.5, 2, 3, 3, 3.5, 3.5, 2, 5.5, 6, 4, 5.5, 4, 3, 4.5, 5.5, 5, 3] as const;
/** 역마다 서 있는 분(시각표 대부분 30초) */
export const GYEONGCHUN_DWELL_MIN = 0.5;
// 한 정거장에 걸리는 대략의 분 — 시간표가 없을 때만 쓴다. 코레일 평일 시각표(2026.9.1)로 맞춰 봄:
// 8정거장 일반 24분(=3)·ITX 18분(=2.25).
export const LOCAL_MIN_PER_STOP = 3;
/** 평소 아침 열차가 떠난 뒤 「놓쳤으면 다음 열차」를 보여 주는 분 */
export const MISSED_MIN = 40;
export const ITX_MIN_PER_STOP = 2.25;

export interface LiveTrain {
  dest: string;
  kind: 'local' | 'itx';
  stopsAway: number | null;
  etaSec: number | null;
}
export interface LiveResp {
  configured: boolean;
  ok: boolean;
  ageSec?: number;
  trains: LiveTrain[];
}

// ─── 시각 ───────────────────────────────────────────────────────────
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const HMS = /^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/;
const pad = (n: number) => String(n).padStart(2, '0');
/** 'HH:MM' · 'HH:MM:SS' → 분(초는 소수) */
export function toMinSec(t: string): number {
  const m = t.match(HMS);
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]) + (m[4] ? Number(m[4]) / 60 : 0);
}
export const toMin = (t: string) => toMinSec(t);
/** 분 → 「7:05」 (앞 0 없음). 초가 있는 시각(7:20:30)은 내려서 7:20 */
export const fmtMin = (min: number) => {
  const w = ((Math.floor(min + 1e-6) % 1440) + 1440) % 1440;
  return `${Math.floor(w / 60)}:${pad(w % 60)}`;
};

// ─── 설정 ───────────────────────────────────────────────────────────
export interface CommuteSettings {
  enabled: boolean;
  morningTrains: string[]; // 'HH:MM' 오름차순 — 집 앞역에서 평소 타는 열차
  driveMin: number;
  bufferMin: number;
  eveningFrom: string; // '17:30'
  eveningTo: string; // '21:00'
  homeStation?: string; // 집 앞역(「역」 뺀 이름)
  eveningStation?: string; // 저녁에 타는 역(갈아타는 역)
  /** 꼼이 폰 열차 알림(우댕 12/22 「꼼이가 출근기차 타는 7:30~7:50 사이, 퇴근하는 6:00~6:30 사이」) */
  pushOn: boolean;
  pushMorningFrom: string;
  pushMorningTo: string;
  pushEveningFrom: string;
  pushEveningTo: string;
  /** 연착·파업 소식 알림 */
  newsOn: boolean;
  /** 아침 탈 열차 3분 전 알림(우댕 12/22 「열차 도착시간 3분전에는 타이머 가능?」). 저녁은 카드 단추로 열차마다 맞춘다. */
  preAlertOn: boolean;
}

export const COMMUTE_DEFAULT: CommuteSettings = {
  enabled: true,
  morningTrains: [],
  driveMin: 10,
  bufferMin: 5,
  eveningFrom: '17:30',
  eveningTo: '21:00',
  homeStation: '',
  eveningStation: '',
  pushOn: true,
  pushMorningFrom: '07:30',
  pushMorningTo: '07:50',
  pushEveningFrom: '18:00',
  pushEveningTo: '18:30',
  newsOn: true,
  preAlertOn: true,
};

export function parseCommute(raw: unknown): CommuteSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<CommuteSettings>;
  const num = (v: unknown, d: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d;
  const time = (v: unknown, d: string) => (typeof v === 'string' && TIME_RE.test(v) ? v : d);
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  const st = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, '').replace(/역$/, '').slice(0, 12) : '');
  const D = COMMUTE_DEFAULT;
  return {
    enabled: bool(r.enabled, true),
    morningTrains: Array.isArray(r.morningTrains)
      ? Array.from(new Set(r.morningTrains.filter((t): t is string => typeof t === 'string' && TIME_RE.test(t)))).sort().slice(0, 12)
      : [],
    driveMin: num(r.driveMin, D.driveMin, 1, 40),
    bufferMin: num(r.bufferMin, D.bufferMin, 0, 20),
    eveningFrom: time(r.eveningFrom, D.eveningFrom),
    eveningTo: time(r.eveningTo, D.eveningTo),
    homeStation: st(r.homeStation),
    eveningStation: st(r.eveningStation),
    pushOn: bool(r.pushOn, D.pushOn),
    pushMorningFrom: time(r.pushMorningFrom, D.pushMorningFrom),
    pushMorningTo: time(r.pushMorningTo, D.pushMorningTo),
    pushEveningFrom: time(r.pushEveningFrom, D.pushEveningFrom),
    pushEveningTo: time(r.pushEveningTo, D.pushEveningTo),
    newsOn: bool(r.newsOn, D.newsOn),
    preAlertOn: bool(r.preAlertOn, D.preAlertOn),
  };
}

// ─── 시간표 ─────────────────────────────────────────────────────────
export interface TtRow { dep: string; arr: string }
/** 시간표(코레일 평일 시각표). 역 이름은 안 담는다 — 설정의 두 역 기준 값. */
export interface CommuteTimetable {
  basis: string; // 화면에 보이는 한 줄(예: 코레일 평일 시각표 · 2026.9.1부터)
  morning: TtRow[]; // 집 앞역 서울 방향 출발 → 저녁 역(갈아타는 역) 도착, 일반
  morningItx: TtRow[]; // 같은 방향 ITX 중 저녁 역에 서는 것
  evening: TtRow[]; // 저녁 역 출발 → 집 앞역 도착(일반)
  itx: TtRow[]; // 저녁 역에 서는 ITX 출발 → 집 앞역 도착
  /** 출근 갈아타기 — 경춘선에서 내린 뒤 회사까지(12/23 우댕 「지금은 다음 열차가 아니라 갈아탈 열차가 나와야」).
   *  첫 칸 from = 아침 경춘선(morning)의 도착역. 역 이름은 Firestore 에만. */
  morningLegs: TtLeg[];
  /** 퇴근 갈아타기 — 회사에서 나와 경춘선 타는 역(저녁 역)까지. 마지막 칸 to = 저녁 역(12/23 우댕 「퇴근길 갈아타기도 진행해」) */
  eveningLegs: TtLeg[];
  /** 저녁 역에서 내려 경춘선 타기까지(분) */
  eveningTransferMin?: number;
}
/** 갈아타는 한 구간. runs(시간표)가 있으면 그 시각, 없으면 waitMin(기다림)+rideMin(타는 시간) 짐작(「약」). transferMin = 내려서 갈아타기까지 */
export interface TtLeg { line: string; from: string; to: string; runs: TtRow[]; rideMin?: number; waitMin?: number; transferMin?: number }

export function parseTimetable(raw: unknown): CommuteTimetable | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const rows = (v: unknown): TtRow[] =>
    Array.isArray(v)
      ? v
          .filter((x): x is TtRow =>
            !!x && typeof x === 'object' && HMS.test(String((x as Record<string, unknown>).dep)) && HMS.test(String((x as Record<string, unknown>).arr)))
          .map((x) => ({ dep: x.dep, arr: x.arr }))
          .sort((a, b) => toMinSec(a.dep) - toMinSec(b.dep))
          .slice(0, 120)
      : [];
  const tt: CommuteTimetable = {
    basis: typeof r.basis === 'string' ? r.basis.slice(0, 80) : '',
    morning: rows(r.morning),
    morningItx: rows(r.morningItx),
    // eveningAll = 첫차~막차 전부(12/22 밤 우댕 「엑셀도 받아」, 코레일 평일 시각표 xlsx). 옛 앱(새로 안 켠 폰)은 evening(17~21:30)만 읽어
    // 꼼TX 가 밤에 늦은 열차를 말하지 않게 칸을 따로 둔다.
    evening: rows(Array.isArray(r.eveningAll) && r.eveningAll.length ? r.eveningAll : r.evening),
    itx: rows(r.itx),
    morningLegs: legsOf(r.morningLegs, rows),
    eveningLegs: legsOf(r.eveningLegs, rows),
    eveningTransferMin: typeof r.eveningTransferMin === 'number' && r.eveningTransferMin >= 0 && r.eveningTransferMin <= 30 ? r.eveningTransferMin : undefined,
  };
  return tt.morning.length || tt.evening.length ? tt : null;
}

function legsOf(v: unknown, rows: (v: unknown) => TtRow[]): TtLeg[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 4).flatMap((x): TtLeg[] => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>;
    const str = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim().slice(0, 13) : '');
    const num = (k: string) => {
      const n = o[k];
      return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 90 ? n : undefined;
    };
    const runs = rows(o.runs);
    const rideMin = num('rideMin');
    if (!str('from') || !str('to') || (!runs.length && rideMin === undefined)) return [];
    return [{ line: str('line'), from: str('from'), to: str('to'), runs, rideMin, waitMin: num('waitMin'), transferMin: num('transferMin') }];
  });
}

export type Run = { dep: number; arr: number };
// 막차처럼 자정 넘어 닿는 열차(23시대 출발 → 0시대 도착)는 도착에 하루(1440분)를 더한다 — fmtMin 이 0:xx 로 다시 보여 준다.
export const runsOf = (list: TtRow[] = []): Run[] =>
  list.map((x) => {
    const dep = toMinSec(x.dep);
    const arr0 = toMinSec(x.arr);
    return { dep, arr: arr0 < dep ? arr0 + 1440 : arr0 };
  }).filter((x) => x.arr > x.dep && x.arr - x.dep < 180);
export const median = (xs: number[]) => {
  if (!xs.length) return null;
  const v = [...xs].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)];
};

/** 시간표 아침 열차 → 설정 칩용 'HH:MM'(초는 내림). ITX 도 넣는다(칩에 「ITX」 표시 — morningItxTimes). */
export function morningChoices(tt: CommuteTimetable | null): string[] {
  if (!tt) return [];
  return Array.from(new Set([...tt.morning, ...tt.morningItx].map((t) => t.dep.slice(0, 5)))).sort();
}
export function morningItxTimes(tt: CommuteTimetable | null): string[] {
  return tt ? tt.morningItx.map((t) => t.dep.slice(0, 5)) : [];
}

/**
 * 실시간 열차가 시간표의 어느 열차인지 맞춰 늦은 분을 잰다.
 * arriveHere(이 역에 닿는 짐작 시각, 분)보다 1분 늦은 것까지 중 가장 늦은 시간표 열차(30분 안).
 * key: 'dep' = 시간표 출발(저녁 역에서 타는 쪽), 'arr' = 시간표 도착(아침 열차가 저녁 역에 닿는 쪽).
 */
export function matchDelay(arriveHere: number, runs: Run[], key: 'dep' | 'arr'): { run: Run; delayMin: number } | null {
  const run = [...runs].sort((a, b) => a[key] - b[key]).reverse()
    .find((x) => x[key] <= arriveHere + 1 && x[key] >= arriveHere - 30);
  return run ? { run, delayMin: Math.round(arriveHere - run[key]) } : null;
}

const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];

// ─── 쉬는 날 (12/22 우댕 「쉬기 넣어」 — 연차·재택 날 그날 열차 알림 끄기) ─────────
/** userPrefs/kkomi.commuteOff — 기차 안 타는 날 'YYYY-MM-DD' 목록. 그날 하루 열차 알림(아침·저녁·3분 전·연착)을 쉬고, 날이 지나면 저절로 끝. */
export function parseOffDays(raw: unknown): string[] {
  return Array.isArray(raw)
    ? Array.from(new Set(raw.filter((x): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)))).sort().slice(-14)
    : [];
}
/**
 * 「쉬기」가 가리키는 출근날 — 오늘 퇴근 무렵(eveningTo)이 아직 안 끝난 평일이면 오늘, 그 뒤 밤·주말이면 다음 출근날.
 * (연차 날 아침 7:30 알림에 안 깨려면 전날 밤에 「내일 쉬기」를 눌러야 해서)
 */
export function commuteDayAhead(s: CommuteSettings, now: Date): { ymd: string; label: string } | null {
  const t = kstToday(now);
  if (isWorkday(t.y, t.m, t.d) && t.min < toMin(s.eveningTo)) return { ymd: t.ymd, label: '오늘' };
  for (let i = 1; i <= 14; i++) {
    const d = new Date(Date.UTC(t.y, t.m - 1, t.d + i));
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
    if (isWorkday(y, m, dd)) {
      return { ymd: `${y}-${pad(m)}-${pad(dd)}`, label: i === 1 ? '내일' : i <= 6 ? `${DOW_KO[d.getUTCDay()]}요일` : `${m}/${dd}` };
    }
  }
  return null;
}

// ─── 홈 「꼼TX」 입구 카드 한 줄 (12/22 우댕 「입구가 없잖아 … 꼼tx 카드 만들어」) ─────
// 위쪽 출퇴근 카드는 정해진 시간에만 뜬다. 꼼TX 카드는 늘 있고, 지금 기준 다음 할 일 한 줄 + 알림 상태 한 줄.
export function commuteEntryLines(s: CommuteSettings, tt: CommuteTimetable | null, now: Date, offDays: string[] = [], left: number | null = null): { main: string; sub: string } {
  const sub = s.pushOn
    ? `꼼이 폰 기차 알림 켬 · 아침 ${fmtMin(toMin(s.pushMorningFrom))} · 저녁 ${fmtMin(toMin(s.pushEveningFrom))}`
    : '꼼이 폰 기차 알림 꺼짐';
  if (!s.homeStation || !s.eveningStation) return { main: '역과 평소 열차를 먼저 정해요', sub: '누르면 설정이 열려요' };
  const ahead = commuteDayAhead(s, now);
  if (ahead && offDays.includes(ahead.ymd)) {
    return { main: `${ahead.label}은 쉬어요 · 기차 알림 꺼 둠`, sub: ahead.label === '오늘' ? '자정이 지나면 다시 켜져요' : '그날 하루만 쉬어요 · 누르면 다시 켤 수 있어요' };
  }
  const t = kstToday(now);
  const lead = s.driveMin + s.bufferMin;
  const trains = s.morningTrains.map(toMin).sort((a, b) => a - b);
  const morningOf = (prefix: string) =>
    trains.length ? `${prefix}${fmtMin(trains[0] - lead)}에 나가요 · ${fmtMin(trains[0])} 열차` : `${prefix}아침 열차를 골라 주세요`;
  const nextWorkday = () => {
    for (let i = 1; i <= 14; i++) {
      const d = new Date(Date.UTC(t.y, t.m - 1, t.d + i));
      if (isWorkday(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())) return { i, dow: d.getUTCDay() };
    }
    return null;
  };
  if (!isWorkday(t.y, t.m, t.d)) {
    const nw = nextWorkday();
    if (!nw) return { main: '오늘은 출퇴근 없는 날이에요', sub };
    const when = nw.i === 1 ? '내일' : `${DOW_KO[nw.dow]}요일`;
    return { main: `오늘은 쉬는 날 · ${when} ${trains.length ? `${fmtMin(trains[0])} 열차` : '출근'}`, sub };
  }
  // 아침 — 아직 안 떠난 평소 열차가 있으면(나갈 시각이 지났으면 몇 분 남았는지)
  const target = trains.find((x) => x - lead >= t.min) ?? trains.find((x) => x > t.min);
  if (target !== undefined) {
    if (target - lead >= t.min) return { main: `${fmtMin(target - lead)}에 나가요 · ${fmtMin(target)} 열차`, sub };
    const left = Math.floor(target - t.min + 1e-6);
    return { main: left <= 1 ? `${fmtMin(target)} 열차 곧 출발해요` : `${fmtMin(target)} 열차 · ${left}분 뒤 출발`, sub };
  }
  // 평소 열차가 떠난 뒤 — 갈아타기 칸이 있으면 회사 도착까지(12/23), 없으면 놓쳤을 때 다음 열차(피클·듀엣 12/22 「7:50 놓치면 다음 열차가 앱에 없다」)
  const ride = trains.length ? morningRide(s, tt, trains[trains.length - 1]) : null;
  if (ride && t.min < ride.end) {
    const last = ride.steps[ride.steps.length - 1];
    return { main: `출근 중 · ${last.to} 도착 ${last.approx ? '약 ' : ''}${fmtMin(ride.end)}`, sub };
  }
  if (trains.length && t.min <= trains[trains.length - 1] + MISSED_MIN) {
    const nx = runsOf(tt?.morning).find((x) => x.dep >= t.min);
    const arrSt = tt?.morningLegs?.[0]?.from || s.eveningStation;
    if (nx) return { main: `${fmtMin(trains[trains.length - 1])} 놓쳤으면 ${fmtMin(nx.dep)} · ${arrSt} ${fmtMin(nx.arr)} 도착`, sub };
  }
  // 아침 열차를 아직 안 골랐으면 오전엔 고르라고만(퇴근 열차를 아침부터 보여 주지 않게)
  if (!trains.length && t.min < 12 * 60) return { main: '아침 탈 열차를 골라 주세요', sub: '누르면 설정이 열려요' };
  // 저녁 — 시간표의 다음 집 가는 열차(퇴근 알림 시작 전이면 그 시각부터). 퇴근 무렵(eveningTo, 기본 21:00)까지만.
  // 퇴근 카드가 펼쳐진 뒤(eveningFrom~)엔 위쪽 카드와 같은 「지금 다음 열차」, 그 전엔 퇴근 알림 시각부터
  // 퇴근 갈아타기 칸이 있으면(12/23) — 나섰으면 집 도착, 아직이면 「몇 시까지 나서면 어느 열차」. 집에 닿은 뒤엔 밤 줄로.
  let homeDone = false;
  if (t.min < toMin(s.eveningTo) && tt?.eveningLegs?.length) {
    const r = left !== null ? eveningRide(s, tt, left) : null;
    if (r && t.min < r.end) return { main: `퇴근 중 · ${s.homeStation} ${fmtMin(r.end)} 도착`, sub };
    if (r) homeDone = true;
    else {
      const before = t.min < toMin(s.eveningFrom);
      const hp = homePlan(s, tt, before ? Math.max(t.min, toMin(s.pushOn ? s.pushEveningFrom : s.eveningFrom)) : t.min);
      if (hp) {
        const g = hp.ride.steps[hp.ride.steps.length - 1];
        return { main: before
          ? `퇴근 ${fmtMin(hp.ride.steps[0].dep - (tt.eveningLegs[0].transferMin ?? 1) - (tt.eveningLegs[0].waitMin ?? 3))}에 나서면 ${fmtMin(g.dep)} 열차 · 집 ${fmtMin(hp.ride.end)}`
          : `${fmtMin(hp.deadline)}까지 나서면 ${fmtMin(g.dep)} 열차 · 집 ${fmtMin(hp.ride.end)}`, sub };
      }
    }
  }
  if (!homeDone && t.min < toMin(s.eveningTo)) {
    const evRuns = runsOf(tt?.evening);
    const from = t.min >= toMin(s.eveningFrom) ? t.min : Math.max(t.min, toMin(s.pushOn ? s.pushEveningFrom : s.eveningFrom));
    const run = evRuns.find((x) => x.dep >= from);
    if (run) return { main: `${t.min < from ? '퇴근 ' : ''}${fmtMin(run.dep)} 열차 · ${s.homeStation} ${fmtMin(run.arr)} 도착`, sub };
  }
  // 퇴근 무렵이 끝난 밤엔 내일 줄 — 위쪽 카드와 같이 넘어간다(이미 퇴근한 밤에 늦은 열차 얘기를 하지 않게 — 우댕 12/22 「이미 퇴근했는데도?」).
  // 늦은 열차(막차까지, 12/22 코레일 시각표 엑셀로 채움)는 위쪽 카드 「늦은 열차」를 눌러야 보인다.
  const tm = new Date(Date.UTC(t.y, t.m - 1, t.d + 1));
  if (isWorkday(tm.getUTCFullYear(), tm.getUTCMonth() + 1, tm.getUTCDate())) return { main: morningOf('내일 '), sub };
  return { main: tt ? '내일은 쉬는 날이에요' : '퇴근 무렵 열차를 알려 드려요', sub };
}

// ─── 지금 무엇을 보여 줄지 ───────────────────────────────────────────
export type CommutePlan =
  | { kind: 'hidden' }
  /** 접힌 한 줄. expandable 이면 「보기」(action 이 있으면 그 글)로 저녁 실시간·시간표를 펼친다 */
  | { kind: 'line'; text: string; expandable: boolean; action?: string }
  /** 쉬는 날(commuteOff) — 「다시 켜기」 한 줄 */
  | { kind: 'off'; text: string; ymd: string }
  /** 설정이 덜 됐다는 한 줄(누르면 설정) */
  | { kind: 'setup'; text: string }
  | { kind: 'morning'; leaveAt: string | null; target: string; later: string | null; missed?: string }
  /** 평소 아침 열차가 떠난 뒤 — 탔다고 보고 갈아탈 열차·회사 도착(시간표). 놓쳤을 때의 다음 열차는 작은 줄 */
  | { kind: 'ride'; ride: MorningRide; train: string; missedNext: string | null }
  | { kind: 'evening' };

export function kstToday(now: Date) {
  const p = kstParts(now);
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  return { min: p.hour * 60 + p.minute, dow, ymd: `${p.year}-${pad(p.month)}-${pad(p.day)}`, y: p.year, m: p.month, d: p.day };
}

export function isWorkday(y: number, m: number, d: number): boolean {
  const t = new Date(Date.UTC(y, m - 1, d));
  const dow = t.getUTCDay();
  const ymd = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
  return dow >= 1 && dow <= 5 && !holidayName(ymd);
}

export function commuteDayKey(now: Date): string {
  return kstToday(now).ymd;
}

// ─── 출근 갈아타기 ─────────────────────────────────────────────────
export interface RideStep { line: string; from: string; to: string; dep: number; arr: number; approx: boolean; /** 놓치면 다음 출발 */ alt?: number }
export interface MorningRide { steps: RideStep[]; end: number }
/** 평소 아침 열차(trainMin, 설정의 「07:50」)를 탔다고 보고 회사까지의 시간표 — 갈아타기 칸이 없으면 null */
export function morningRide(s: CommuteSettings, tt: CommuteTimetable | null | undefined, trainMin: number): MorningRide | null {
  if (!tt?.morningLegs?.length) return null;
  const first = runsOf(tt.morning).find((x) => Math.floor(x.dep + 1e-6) === Math.floor(trainMin + 1e-6));
  if (!first) return null;
  const steps: RideStep[] = [{ line: '경춘선', from: s.homeStation ?? '', to: tt.morningLegs[0].from, dep: first.dep, arr: first.arr, approx: false }];
  // 아침은 짐작 칸 뒤의 시간표 칸도 짐작으로(회사 앞 마지막 칸이라 「약」이 맞다)
  const c = chainLegs(tt.morningLegs, first.arr, true);
  return c ? { steps: [...steps, ...c.steps], end: c.at } : null;
}

/** 갈아타는 칸들을 at(분)부터 차례로. carryApprox 면 짐작 칸 뒤의 시간표 칸도 짐작으로 */
export function chainLegs(legs: TtLeg[], start: number, carryApprox: boolean): { steps: RideStep[]; at: number } | null {
  const steps: RideStep[] = [];
  let at = start;
  let approx = false;
  for (const leg of legs) {
    const gap = leg.transferMin ?? 1;
    if (leg.runs.length && !(carryApprox && approx)) {
      const rs = runsOf(leg.runs);
      const i = rs.findIndex((x) => x.dep >= at + gap - 1e-6);
      if (i < 0) return null;
      steps.push({ line: leg.line, from: leg.from, to: leg.to, dep: rs[i].dep, arr: rs[i].arr, approx: false, alt: rs[i + 1]?.dep });
      at = rs[i].arr;
    } else {
      const dep = at + gap + (leg.waitMin ?? 3);
      const arr = dep + (leg.rideMin ?? 10);
      steps.push({ line: leg.line, from: leg.from, to: leg.to, dep, arr, approx: true });
      at = arr;
      approx = true;
    }
  }
  return { steps, at };
}

// ─── 퇴근 갈아타기 ─────────────────────────────────────────────────
/** 회사에서 leaveMin 에 나서면 — 갈아탈 열차들과 저녁 역 경춘선, 집 도착. 갈아타기 칸이 없으면 null */
export function eveningRide(s: CommuteSettings, tt: CommuteTimetable | null | undefined, leaveMin: number): MorningRide | null {
  if (!tt?.eveningLegs?.length) return null;
  // 저녁은 첫 칸(회사→지하철)만 짐작이고 그 뒤는 시간표 그대로 — 어느 열차를 타는지가 이 카드의 일이라서
  const c = chainLegs(tt.eveningLegs, leaveMin, false);
  if (!c) return null;
  const rs = runsOf(tt.evening);
  const i = rs.findIndex((x) => x.dep >= c.at + (tt.eveningTransferMin ?? 3) - 1e-6);
  if (i < 0) return null;
  const last = tt.eveningLegs[tt.eveningLegs.length - 1];
  c.steps.push({ line: '경춘선', from: s.eveningStation || last.to, to: s.homeStation ?? '', dep: rs[i].dep, arr: rs[i].arr, approx: false, alt: rs[i + 1]?.dep });
  return { steps: c.steps, end: rs[i].arr };
}
/** 퇴근 판단 — 지금(leaveMin) 나서면 탈 경춘선, 그 열차를 타려면 몇 시까지 나서야 하는지(deadline), 늦으면 다음 */
export interface HomePlan { ride: MorningRide; deadline: number; next: MorningRide | null }
export function homePlan(s: CommuteSettings, tt: CommuteTimetable | null | undefined, leaveMin: number): HomePlan | null {
  const L = Math.ceil(leaveMin - 1e-6);
  const ride = eveningRide(s, tt, L);
  if (!ride) return null;
  const train = ride.steps[ride.steps.length - 1].dep;
  let deadline = L;
  for (let k = 1; k <= 90; k++) {
    const r = eveningRide(s, tt, L + k);
    if (!r || r.steps[r.steps.length - 1].dep !== train) break;
    deadline = L + k;
  }
  return { ride, deadline, next: eveningRide(s, tt, deadline + 1) };
}

// 「회사에서 나왔어요」(12/23) — 그날 나선 시각. 누르면 퇴근길 카드가 그 시각부터 「지금쯤」을 짚는다. userPrefs/kkomi.commuteLeft
export interface CommuteLeft { day: string; at: string }
export function parseLeft(raw: unknown): CommuteLeft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.day) || typeof r.at !== 'string' || !HMS.test(r.at)) return null;
  return { day: r.day, at: r.at };
}
/** 오늘 나선 시각(분) — 다른 날 것이면 null */
export function leftToday(l: CommuteLeft | null | undefined, now: Date): number | null {
  return l && l.day === kstToday(now).ymd ? toMinSec(l.at) : null;
}

// 출퇴근 몰리는 때 — 꼼TX 를 홈 꼼이Now 바로 아래로 올리고, 그 밖엔 아래 「칭찬」 카드 위 꼼TX 자리에 둔다.
// 우댕 12/23 「아침 출근시간 7:20~8:00, 저녁 퇴근 시간 6:00~7:00 까지는 꼼tx 가 최우선이라서, 꼼이나우 바로 밑에 위치해야해. 그시간에는. 평소에는 칭찬 위에.」
// 평일(공휴일 빼고)이고 그날 「오늘 열차 쉬기」가 아닐 때만.
export const COMMUTE_RUSH: ReadonlyArray<readonly [number, number]> = [[7 * 60 + 20, 8 * 60], [18 * 60, 19 * 60]];
export function isCommuteRush(s: CommuteSettings, now: Date, offDays: string[] = []): boolean {
  if (!s.enabled) return false;
  const t = kstToday(now);
  if (!isWorkday(t.y, t.m, t.d) || offDays.includes(t.ymd)) return false;
  return COMMUTE_RUSH.some(([a, b]) => t.min >= a && t.min < b);
}

/**
 * holdDep — 잠금화면 칸이 따라가는 열차가 아직 집 앞역을 안 떠났으면 그 출발(분). 시간표 시각이 지나도 그 열차를 「아직 탈 열차」로 둔다
 * (12/24 우댕 — 열차가 아직 안 왔는데 홈엔 갈아탈 열차 안내가 먼저 나왔다, 3분 늦은 날).
 */
export function planCommute(s: CommuteSettings, now: Date, tt?: CommuteTimetable | null, offDays: string[] = [], holdDep: number | null = null): CommutePlan {
  if (!s.enabled) return { kind: 'hidden' };
  const t = kstToday(now);
  if (!isWorkday(t.y, t.m, t.d)) return { kind: 'hidden' };

  const lead = s.driveMin + s.bufferMin;
  const trains = s.morningTrains.map(toMin).sort((a, b) => a - b);
  const hasEveningStation = Boolean(s.eveningStation);
  const evFrom = toMin(s.eveningFrom);
  const evTo = toMin(s.eveningTo);

  // 오늘 쉬는 날 — 퇴근 무렵이 끝날 때까지 한 줄(누르면 다시 켜기). 그 뒤 밤은 아래 내일 줄.
  if (t.min < evTo && offDays.includes(t.ymd)) return { kind: 'off', text: '오늘은 쉬어요 · 기차 알림 꺼 둠', ymd: t.ymd };

  // 아침 창: 가장 이른 「나갈 시각」 2시간 전 ~ 마지막 열차 시각. 열차를 안 넣었으면 05:30~09:30 동안 설정 안내.
  const mStart = trains.length ? Math.max(240, trains[0] - lead - 120) : 330;
  const missedRuns = trains.length ? runsOf(tt?.morning).filter((x) => x.dep > trains[trains.length - 1] + 0.5) : [];
  // 평소 열차를 탔다고 보고 회사 도착까지(갈아타기 칸이 있을 때) — 그동안은 「놓쳤으면 다음 열차」 대신 갈아탈 열차
  const lastTrain = trains.length ? trains[trains.length - 1] : null;
  const ride = lastTrain !== null ? morningRide(s, tt, lastTrain) : null;
  const mEnd = Math.max(
    trains.length ? trains[trains.length - 1] + (missedRuns.length ? MISSED_MIN : 0) : 570,
    ride ? Math.ceil(ride.end) : 0,
  );

  if (t.min >= mStart && t.min < mEnd) {
    if (!trains.length) return { kind: 'setup', text: '평소 타는 아침 열차를 넣으면 나갈 시각을 알려 드려요' };
    const catchable = trains.find((x) => x - lead >= t.min); // 아직 나갈 시각이 안 지난 열차
    const held = holdDep !== null ? Math.floor(holdDep + 1e-6) : null;
    // 나갈 시각은 지났지만 아직 안 떠난 열차 — 시간표 분이 지금 분과 같으면(예: 7:42:30 열차면 7:42:00~7:42:59) 아직 안 떠남, 실시간으로 안 떠난 열차도
    const pending = catchable ?? trains.find((x) => x >= t.min || x === held);
    if (pending === undefined && ride && lastTrain !== null && t.min < ride.end) {
      const nx = missedRuns.find((x) => x.dep >= t.min);
      return { kind: 'ride', ride, train: fmtMin(ride.steps[0].dep), missedNext: nx ? fmtMin(nx.dep) : null };
    }
    if (pending === undefined) {
      // 평소 열차를 다 놓친 40분 — 시간표의 다음 열차
      const i = missedRuns.findIndex((x) => x.dep >= t.min);
      if (i < 0) return { kind: 'line', text: '퇴근 무렵에 다시 펼쳐져요', expandable: hasEveningStation };
      return { kind: 'morning', leaveAt: null, target: fmtMin(missedRuns[i].dep), later: missedRuns[i + 1] ? fmtMin(missedRuns[i + 1].dep) : null, missed: fmtMin(trains[trains.length - 1]) };
    }
    const target = pending;
    const later = trains.find((x) => x > target) ?? null;
    return {
      kind: 'morning',
      leaveAt: catchable !== undefined ? fmtMin(target - lead) : null,
      target: fmtMin(target),
      later: later !== null ? fmtMin(later) : null,
    };
  }

  if (t.min >= evFrom && t.min < evTo) {
    if (!hasEveningStation) return { kind: 'setup', text: '퇴근길 경춘선 타는 역을 넣으면 집 가는 열차를 보여 드려요' };
    return { kind: 'evening' };
  }

  if (t.min < mStart) {
    if (!trains.length) return { kind: 'hidden' };
    return { kind: 'line', text: `오늘 첫 열차 ${fmtMin(trains[0])} · ${fmtMin(trains[0] - lead)}에 나가면 돼요`, expandable: false };
  }
  if (t.min < evFrom) return { kind: 'line', text: '퇴근 무렵에 다시 펼쳐져요', expandable: hasEveningStation };

  // 저녁 창이 끝난 밤 — 내일이 출근날이면 내일 아침 한 줄. 「늦은 열차」로 막차까지 펼친다(시간표가 있으면 남은 열차가 있을 때만).
  const late = hasEveningStation && (!tt || runsOf(tt.evening).some((x) => x.dep >= t.min));
  const lateLine = (text: string): CommutePlan => ({ kind: 'line', text, expandable: late, action: late ? '남은 열차' : undefined });
  const tm = new Date(Date.UTC(t.y, t.m - 1, t.d + 1));
  const tmYmd = `${tm.getUTCFullYear()}-${pad(tm.getUTCMonth() + 1)}-${pad(tm.getUTCDate())}`;
  if (!trains.length) return late ? lateLine('늦은 퇴근이면 열어 보세요') : { kind: 'hidden' };
  if (!isWorkday(tm.getUTCFullYear(), tm.getUTCMonth() + 1, tm.getUTCDate())) return late ? lateLine('내일은 쉬는 날이에요') : { kind: 'hidden' };
  if (offDays.includes(tmYmd)) return lateLine('내일은 쉬어요 · 기차 알림 꺼 둠');
  return lateLine(`내일 ${fmtMin(trains[0] - lead)}에 나가요 · ${fmtMin(trains[0])} 열차`) // 「첫 열차」는 그날 첫차로 읽혀서(12/23 듀엣), 꼼TX 카드와 같은 말로;
}

// ─── 실시간 ─────────────────────────────────────────────────────────
/** 실시간 열차 → 남은 분. 도착 초가 안 오면 정거장 수로 짐작(approx). */
export function etaMinOf(t: LiveTrain): { min: number; approx: boolean } | null {
  if (t.etaSec !== null && t.etaSec > 0) return { min: Math.max(0, Math.round(t.etaSec / 60)), approx: false };
  if (t.stopsAway !== null) return { min: Math.max(0, Math.round(t.stopsAway * 2.5)), approx: true };
  return null;
}

/** 저녁 역 → 집 앞역 정거장 수(둘 다 경춘선 순서에 있고 집이 더 춘천 쪽일 때만) */
export function ridingStops(from?: string, to?: string): number | null {
  if (!from || !to) return null;
  const a = GYEONGCHUN_ORDER.indexOf(from);
  const b = GYEONGCHUN_ORDER.indexOf(to);
  if (a < 0 || b < 0 || b <= a) return null;
  return b - a;
}

// ─── 꼼이 폰 알림 글 (/api/notify-commute) ──────────────────────────
// 우댕 12/22: 「꼼이가 출근기차 타는 7:30~7:50사이, 퇴근하는 6:00~6:30 사이에는 꼼이 폰에 기차 푸시 알림」
//            「연착이나, 파업뉴스 같은것은 알림으로」 · 우댕은 기차를 안 타서 우댕 폰엔 안 보낸다.
export interface PushMsg { title: string; body: string; /** 이 알림이 말하는 열차(같은 열차 3분 전과 겹치지 않게) */ dep?: number }

/** at 시각에 「탈 열차」 — 카드와 같은 계산: 고른 열차 중 아직 나갈 시각이 안 지난 것 → 안 떠난 것 → 그 뒤 첫 일반 열차 */
export function morningPick(s: CommuteSettings, tt: CommuteTimetable, at: number): (Run & { itx?: boolean }) | null {
  const lead = s.driveMin + s.bufferMin;
  const all = [...runsOf(tt.morning), ...runsOf(tt.morningItx).map((x) => ({ ...x, itx: true }))];
  const chosen = s.morningTrains.map(toMin).sort((a, b) => a - b)
    .map((c) => all.find((x) => Math.floor(x.dep) === c)).filter((x): x is Run & { itx?: boolean } => Boolean(x));
  return chosen.find((x) => x.dep - lead >= at - 0.5) ?? chosen.find((x) => x.dep >= at)
    ?? runsOf(tt.morning).find((x) => x.dep >= at) ?? null;
}
/** 아침 「3분 전」이 맡는 열차 = 아침 알림 시작 때의 탈 열차(12/22 피클 P8: 7:33 ITX 를 넣으면 7:50 의 3분 전이 사라지던 것) */
export function morningTarget(s: CommuteSettings, tt: CommuteTimetable): (Run & { itx?: boolean }) | null {
  return morningPick(s, tt, toMin(s.pushMorningFrom));
}

/** 아침 — 알림 창 시작 때 한 번. 탈 열차(morningTarget, 이미 떠났으면 지금 다음 열차) + 저녁 역 도착 + 다음 열차 + ITX */
export function morningPush(s: CommuteSettings, tt: CommuteTimetable, nowMin: number): PushMsg | null {
  const locals = runsOf(tt.morning).filter((x) => x.dep >= nowMin);
  if (!locals.length) return null;
  const to = toMin(s.pushMorningTo);
  const lead = s.driveMin + s.bufferMin;
  // 카드와 같은 계산(듀엣 12/22 「알림과 카드가 다른 열차」)
  const target: Run & { itx?: boolean } = morningPick(s, tt, nowMin) ?? locals[0];
  const next = locals.find((x) => x.dep > target.dep + 0.5);
  // ITX 는 지금 나가도 탈 수 있을 때만(피클·듀엣 「7:30에 ITX 7:33은 못 탄다」)
  const itx = target.itx ? undefined : runsOf(tt.morningItx).find((x) => x.dep - lead >= nowMin && x.dep <= to + 10 && Math.abs(x.dep - target.dep) > 0.5);
  const leaveAt = target.dep - lead;
  const left = Math.max(0, Math.floor(target.dep - nowMin + 1e-6));
  const name = `${target.itx ? 'ITX ' : ''}${fmtMin(target.dep)}`;
  const body = [
    leaveAt >= nowMin - 0.5 ? null : left <= 0 ? '곧 출발' : `${left}분 뒤 출발`,
    (tt.morningLegs?.[0]?.from || s.eveningStation) ? `${tt.morningLegs?.[0]?.from || s.eveningStation} ${fmtMin(target.arr)} 도착` : null,
    next ? `놓치면 다음 ${fmtMin(next.dep)}` : null,
    itx ? `ITX ${fmtMin(itx.dep)}도 있어요` : null,
    '시간표 기준',
  ].filter(Boolean).join(' · ');
  return {
    title: leaveAt >= nowMin - 0.5 ? `🚆 ${fmtMin(leaveAt)}에 나가요 · ${name} 열차` : `🚆 출근 열차 ${name}`,
    body, dep: target.dep,
  };
}

/** 저녁 — 알림 창 시작 때 한 번. 실시간이 오면 실시간, 아니면 시간표. */
/** keepDep: 꼼이가 카드에서 「3분 전 알림」을 누른 열차 — 곧 떠나도 그 열차를 말한다(역에 있다는 뜻) */
export function eveningPush(s: CommuteSettings, tt: CommuteTimetable | null, nowMin: number, live: LiveResp | null, keepDep?: number, left: number | null = null): PushMsg | null {
  const home = s.homeStation;
  // 퇴근 갈아타기 칸이 있으면(12/23) — 회사에서 나서는 때라 저녁 역 다음 열차가 아니라 「몇 시까지 나서면 어느 열차」
  if (tt?.eveningLegs?.length) {
    const homeName = home || '집';
    const via = (r: MorningRide) => r.steps.slice(1).map((x) => `${x.from} ${fmtMin(x.dep)} ${x.line}`).join(' → ');
    if (left !== null) {
      const r = eveningRide(s, tt, left);
      if (!r || nowMin >= r.end) return null;
      return { title: `🚆 퇴근길 · ${homeName} ${fmtMin(r.end)} 도착`, body: via(r), dep: r.steps[r.steps.length - 1].dep };
    }
    const hp = homePlan(s, tt, nowMin);
    if (hp) {
      const g = hp.ride.steps[hp.ride.steps.length - 1];
      const ng = hp.next ? hp.next.steps[hp.next.steps.length - 1] : null;
      const body = [
        via(hp.ride),
        `${homeName} ${fmtMin(hp.ride.end)} 도착`,
        hp.next && ng ? `늦으면 ${fmtMin(ng.dep)} 열차(${homeName} ${fmtMin(hp.next.end)})` : null,
      ].filter(Boolean).join(' · ');
      return { title: `🚆 ${fmtMin(hp.deadline)}까지 나서면 ${fmtMin(g.dep)} 열차`, body, dep: g.dep };
    }
  }
  const ttLocals = runsOf(tt?.evening);
  const ttItx = runsOf(tt?.itx);
  const locals = live?.ok ? live.trains.filter((t) => t.kind === 'local') : [];
  const first = locals[0];
  const fe = first ? etaMinOf(first) : null;
  if (first && fe) {
    const here = nowMin + fe.min;
    const m = matchDelay(here, ttLocals, 'dep');
    const ride = m ? m.run.arr - m.run.dep : median(ttLocals.map((x) => x.arr - x.dep));
    const homeAt = ride !== null ? here + ride : null;
    const second = locals[1] ? etaMinOf(locals[1]) : null;
    const itx = homeAt !== null ? ttItx.find((x) => x.dep >= nowMin + 1) : undefined;
    const faster = itx && homeAt !== null ? Math.round(homeAt - itx.arr) : 0;
    const body = [
      fe.min <= 0 ? '곧 도착' : `${fe.approx ? '약 ' : ''}${fe.min}분 뒤 도착`,
      m && !fe.approx && m.delayMin >= 3 && m.delayMin <= 30 ? `시간표보다 ${m.delayMin}분 늦어요` : null,
      second ? `다음 ${fmtMin(nowMin + second.min)}` : null,
      itx && faster >= 10 ? `ITX ${fmtMin(itx.dep)}이 ${faster}분 빨리 도착` : null,
      homeAt !== null && home ? `${home} 도착 약 ${fmtMin(homeAt)}` : null,
    ].filter(Boolean).join(' · ');
    return { title: `🚆 퇴근 열차 ${fmtMin(here)}`, body, dep: m ? m.run.dep : here };
  }
  const all = ttLocals.filter((x) => x.dep >= nowMin);
  if (!all.length) return null;
  // 5분 안에 떠나는 열차는 역에 있지 않으면 못 탄다(피클·듀엣 12/22 「18:00에 18:03을 권함」)
  const kept = keepDep !== undefined && Math.abs(all[0].dep - keepDep) < 0.6;
  const soon = all.length > 1 && all[0].dep - nowMin < 5 && !kept ? all[0] : null;
  const next = soon ? all.slice(1) : all;
  const t = next[0];
  const itx = ttItx.find((x) => x.dep >= nowMin);
  const faster = itx ? Math.round(t.arr - itx.arr) : 0;
  const minsLeft = Math.max(0, Math.floor(t.dep - nowMin + 1e-6));
  const body = [
    `${minsLeft <= 0 ? '곧' : `${minsLeft}분 뒤`} 출발(시간표)`,
    soon ? `역이면 ${fmtMin(soon.dep)}도 있어요` : null,
    !soon && next[1] ? `다음 ${fmtMin(next[1].dep)}` : null,
    itx && faster >= 10 ? `ITX ${fmtMin(itx.dep)}이 ${faster}분 빨리 도착` : null,
    home ? `${home} 도착 ${fmtMin(t.arr)}` : null,
  ].filter(Boolean).join(' · ');
  return { title: `🚆 퇴근 열차 ${fmtMin(t.dep)}`, body, dep: t.dep };
}

/** 연착 — 실시간이 시간표보다 늦을 때(5분부터). 아침은 저녁 역에 닿는 서울 방향 열차로 노선이 밀리는지 본다. */
export function delayFrom(live: LiveResp | null, runs: Run[], key: 'dep' | 'arr', nowMin: number):
  { delayMin: number; sched: number; here: number } | null {
  if (!live?.ok) return null;
  let worst: { delayMin: number; sched: number; here: number } | null = null;
  for (const t of live.trains.filter((x) => x.kind === 'local').slice(0, 3)) {
    const e = etaMinOf(t);
    if (!e || e.approx) continue; // 정거장 수로 짐작한 분은 늦음을 말하지 않는다
    const here = nowMin + e.min;
    const m = matchDelay(here, runs, key);
    if (m && m.delayMin >= 5 && m.delayMin <= 40 && (!worst || m.delayMin > worst.delayMin)) {
      worst = { delayMin: m.delayMin, sched: m.run[key], here };
    }
  }
  return worst;
}

export function delayPush(kind: 'morning' | 'evening', d: { delayMin: number; sched: number; here: number }): PushMsg {
  return kind === 'morning'
    ? { title: '⚠️ 경춘선 서울 방향 지연', body: `지금 열차가 시간표보다 약 ${d.delayMin}분 늦게 다녀요 · 집 앞역 출발도 늦을 수 있어요` }
    : { title: '⚠️ 퇴근 열차 지연', body: `${fmtMin(d.sched)} 열차가 약 ${d.delayMin}분 늦게 와요 · ${fmtMin(d.here)}쯤 도착` };
}

// ─── 코레일 소식(파업·운행 중지·지연) ──────────────────────────────
// 코레일 보도자료·공지 제목만 본다(빈칸·하이픈은 지우고 비교).
//  · 철도 파업·쟁의 → strike, 그게 풀림(유보·철회·타결·합의·정상 운행) → resolved
//  · 버스·다른 회사 파업, 예매·할인 공지는 뺀다(12/22 피클·듀엣 검수: 버스 파업 3건·ITX 예발매일 3건이 헛울림, 「쟁의행위」 2건 놓침)
//  · 경춘선·ITX-청춘 또는 경춘선 역 이름(GYEONGCHUN_ORDER) + 운행 문제 → line
const NEWS_STRIKE = /파업|쟁의|준법투쟁|안전운행투쟁|태업|비상수송/;
const NEWS_RESOLVED = /유보|철회|타결|잠정합의|합의|정상운행|정상화/;
const NEWS_RAIL_LABOR = /철도노조|철도노동조합|코레일노사|노사|노조|파업|쟁의/;
const NEWS_OTHER = /버스|서울교통공사|네트웍스|화물연대|택시/;
const NEWS_SKIP = /예발매|발매일|예약|판매|할인|특가|이벤트|행사|셀프체크인|워크숍|채용/;
const NEWS_LINE = new RegExp(['경춘선', 'ITX청춘', ...GYEONGCHUN_ORDER].join('|'));
const NEWS_TROUBLE = /지연|중지|중단|운휴|조정|사고|장애|재개|감축|혼잡|통제|차질|단전|궤도이탈|탈선|운행시각변경|시각변경|운행변경/;
export type CommuteNewsKind = 'strike' | 'resolved' | 'line';
export function commuteNewsKind(title: string): CommuteNewsKind | null {
  const t = title.replace(/[\s\-‐–]/g, '');
  if (NEWS_RAIL_LABOR.test(t) && NEWS_RESOLVED.test(t) && !/결렬|돌입|예고|대비/.test(t) && /운행|열차|파업|쟁의|협약|교섭/.test(t)) return 'resolved';
  if (NEWS_STRIKE.test(t)) return NEWS_OTHER.test(t) ? null : 'strike';
  if (NEWS_SKIP.test(t)) return null;
  if (NEWS_LINE.test(t) && NEWS_TROUBLE.test(t)) return 'line';
  return null;
}
export function isCommuteNews(title: string): boolean {
  return commuteNewsKind(title) !== null;
}
/** 소식 알림 제목 — 잠금화면에서 무슨 소식인지 먼저 보이게(피클·듀엣 12/22) */
export const NEWS_PUSH_TITLE: Record<CommuteNewsKind, string> = {
  strike: '📢 철도 파업 소식',
  resolved: '✅ 철도 파업이 풀렸어요',
  line: '📢 경춘선 운행 소식',
};

// ─── 3분 전 알림(타이머) ──────────────────────────────────────────────
export const PRE_MIN = 3;
/** 카드 「3분 전 알림」 단추로 맞춘 열차 — userPrefs/kkomi.commuteTimer. dep = 시간표(없으면 짐작) 출발 'HH:MM:SS' */
// 「열차 놓쳤어요」(우댕 12/23 「7:50 열차 놓칠 때가 있어. 놓침 버튼 누르면 그다음 열차 순차적으로 … 확인 창 띄우고, 되돌리기도」)
// 그날만 평소 아침 열차 대신 탈 열차 — 놓칠 때마다 하나씩 쌓이고, 되돌리기는 하나씩 뺀다. userPrefs/kkomi.commuteMissed
// 카드·꼼TX 입구·크론(3분 전 자동 알림)이 모두 withMissed 로 바꾼 설정을 본다(설정 시트에 저장되는 평소 열차는 그대로).
/** from = 처음 놓친 열차 'HH:MM', deps = 바꾼 열차들 'HH:MM:SS'(마지막이 지금 탈 열차) */
export interface CommuteMissed { day: string; from: string; deps: string[] }
export function parseMissed(raw: unknown): CommuteMissed | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.day) || !Array.isArray(r.deps)) return null;
  const deps = r.deps.filter((x): x is string => typeof x === 'string' && HMS.test(x)).slice(-8);
  const from = typeof r.from === 'string' && /^\d{1,2}:\d{2}$/.test(r.from) ? r.from : '';
  return deps.length && from ? { day: r.day, from, deps } : null;
}
/** 오늘 놓친 게 있으면 아침 열차를 마지막으로 바꾼 열차 하나로 */
export function withMissed(s: CommuteSettings, m: CommuteMissed | null | undefined, now: Date): CommuteSettings {
  if (!m || !m.deps.length || m.day !== kstToday(now).ymd) return s;
  return { ...s, morningTrains: [m.deps[m.deps.length - 1].slice(0, 5)] };
}
/** 탈 열차(분, 초는 소수) 다음 시간표 열차 — 「놓쳤어요」를 누르면 바꿀 열차 */
export function nextMorningRun(tt: CommuteTimetable | null | undefined, depMin: number): Run | null {
  return runsOf(tt?.morning).find((x) => Math.floor(x.dep + 1e-6) > Math.floor(depMin + 1e-6)) ?? null;
}

export interface CommuteTimer { day: string; kind: 'morning' | 'evening'; dep: string; fired?: boolean }
export function parseTimer(raw: unknown): CommuteTimer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.day)) return null;
  if (r.kind !== 'morning' && r.kind !== 'evening') return null;
  if (typeof r.dep !== 'string' || !HMS.test(r.dep)) return null;
  return { day: r.day, kind: r.kind, dep: r.dep, fired: r.fired === true };
}
/** 분 → 'HH:MM:SS' (타이머 저장용) */
export const toHms = (min: number) => {
  const w = ((min % 1440) + 1440) % 1440;
  const sec = Math.round(w * 60);
  return `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
};

/** 「⏱ 7:50 열차 3분 전」 — live 면 실제로 n분 남았다는 글 */
export function preAlertPush(kind: 'morning' | 'evening', dep: number, minsLeft: number, opts: { live?: boolean; delayMin?: number; next?: number | null; itx?: boolean } = {}): PushMsg {
  const left = Math.max(1, Math.floor(minsLeft + 1e-6)); // 7:50:30 열차를 7:47에 알리면 「3분 전」
  return {
    title: `⏱ ${opts.itx ? 'ITX ' : ''}${fmtMin(dep)} 열차 ${left}분 전`,
    body: [
      opts.live ? `실시간으로 ${left}분 뒤 도착해요` : kind === 'morning' ? '이제 타는 곳으로 가요' : '시간표로 곧 출발해요',
      opts.delayMin && opts.delayMin >= 3 ? `시간표보다 ${opts.delayMin}분 늦게 와요` : null,
      opts.next ? `놓치면 다음 ${fmtMin(opts.next)}` : null,
    ].filter(Boolean).join(' · '),
  };
}
