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
// 한 정거장에 걸리는 대략의 분 — 시간표가 없을 때만 쓴다. 코레일 평일 시각표(2026.9.1)로 맞춰 봄:
// 8정거장 일반 24분(=3)·ITX 18분(=2.25).
export const LOCAL_MIN_PER_STOP = 3;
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
}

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
    evening: rows(r.evening),
    itx: rows(r.itx),
  };
  return tt.morning.length || tt.evening.length ? tt : null;
}

export type Run = { dep: number; arr: number };
export const runsOf = (list: TtRow[] = []): Run[] =>
  list.map((x) => ({ dep: toMinSec(x.dep), arr: toMinSec(x.arr) })).filter((x) => x.arr > x.dep);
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

// ─── 홈 「꼼TX」 입구 카드 한 줄 (12/22 우댕 「입구가 없잖아 … 꼼tx 카드 만들어」) ─────
// 위쪽 출퇴근 카드는 정해진 시간에만 뜬다. 꼼TX 카드는 늘 있고, 지금 기준 다음 할 일 한 줄 + 알림 상태 한 줄.
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
export function commuteEntryLines(s: CommuteSettings, tt: CommuteTimetable | null, now: Date): { main: string; sub: string } {
  const sub = s.pushOn
    ? `꼼이 폰 기차 알림 켬 · 아침 ${fmtMin(toMin(s.pushMorningFrom))} · 저녁 ${fmtMin(toMin(s.pushEveningFrom))}`
    : '꼼이 폰 기차 알림 꺼짐';
  if (!s.homeStation || !s.eveningStation) return { main: '역과 평소 열차를 먼저 정해요', sub: '누르면 설정이 열려요' };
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
  // 아침 — 아직 안 떠난 평소 열차가 있으면
  const target = trains.find((x) => x - lead >= t.min) ?? trains.find((x) => x > t.min);
  if (target !== undefined) {
    return target - lead >= t.min
      ? { main: `${fmtMin(target - lead)}에 나가요 · ${fmtMin(target)} 열차`, sub }
      : { main: `${fmtMin(target)} 열차 곧 출발해요`, sub };
  }
  // 아침 열차를 아직 안 골랐으면 오전엔 고르라고만(퇴근 열차를 아침부터 보여 주지 않게)
  if (!trains.length && t.min < 12 * 60) return { main: '아침 탈 열차를 골라 주세요', sub: '누르면 설정이 열려요' };
  // 저녁 — 시간표의 다음 집 가는 열차(퇴근 알림 시작 전이면 그 시각부터)
  const from = Math.max(t.min, toMin(s.pushOn ? s.pushEveningFrom : s.eveningFrom));
  const run = runsOf(tt?.evening).find((x) => x.dep >= from);
  if (run) return { main: `${t.min < from ? '퇴근 ' : ''}${fmtMin(run.dep)} 열차 · 집 ${fmtMin(run.arr)} 도착`, sub };
  const tm = new Date(Date.UTC(t.y, t.m - 1, t.d + 1));
  if (isWorkday(tm.getUTCFullYear(), tm.getUTCMonth() + 1, tm.getUTCDate())) return { main: morningOf('내일 '), sub };
  return { main: tt ? '오늘 열차는 끝났어요' : '퇴근 무렵 열차를 알려 드려요', sub };
}

// ─── 지금 무엇을 보여 줄지 ───────────────────────────────────────────
export type CommutePlan =
  | { kind: 'hidden' }
  /** 접힌 한 줄. expandable 이면 「보기」로 저녁 실시간을 펼친다 */
  | { kind: 'line'; text: string; expandable: boolean }
  /** 설정이 덜 됐다는 한 줄(누르면 설정) */
  | { kind: 'setup'; text: string }
  | { kind: 'morning'; leaveAt: string | null; target: string; later: string | null }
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

export function planCommute(s: CommuteSettings, now: Date): CommutePlan {
  if (!s.enabled) return { kind: 'hidden' };
  const t = kstToday(now);
  if (!isWorkday(t.y, t.m, t.d)) return { kind: 'hidden' };

  const lead = s.driveMin + s.bufferMin;
  const trains = s.morningTrains.map(toMin).sort((a, b) => a - b);
  const hasEveningStation = Boolean(s.eveningStation);
  const evFrom = toMin(s.eveningFrom);
  const evTo = toMin(s.eveningTo);

  // 아침 창: 가장 이른 「나갈 시각」 2시간 전 ~ 마지막 열차 시각. 열차를 안 넣었으면 05:30~09:30 동안 설정 안내.
  const mStart = trains.length ? Math.max(240, trains[0] - lead - 120) : 330;
  const mEnd = trains.length ? trains[trains.length - 1] : 570;

  if (t.min >= mStart && t.min < mEnd) {
    if (!trains.length) return { kind: 'setup', text: '평소 타는 아침 열차를 넣으면 나갈 시각을 알려 드려요' };
    const catchable = trains.find((x) => x - lead >= t.min); // 아직 나갈 시각이 안 지난 열차
    const target = catchable ?? trains.find((x) => x > t.min)!; // 나갈 시각은 지났지만 아직 안 떠난 열차
    const later = trains.find((x) => x > target) ?? null;
    return {
      kind: 'morning',
      leaveAt: catchable !== undefined ? fmtMin(target - lead) : null,
      target: fmtMin(target),
      later: later !== null ? fmtMin(later) : null,
    };
  }

  if (t.min >= evFrom && t.min < evTo) {
    if (!hasEveningStation) return { kind: 'setup', text: '저녁에 타는 역을 넣으면 집 가는 열차를 실시간으로 보여 드려요' };
    return { kind: 'evening' };
  }

  if (t.min < mStart) {
    if (!trains.length) return { kind: 'hidden' };
    return { kind: 'line', text: `오늘 첫 열차 ${fmtMin(trains[0])} · ${fmtMin(trains[0] - lead)}에 나가면 돼요`, expandable: false };
  }
  if (t.min < evFrom) return { kind: 'line', text: '퇴근 무렵에 다시 펼쳐져요', expandable: hasEveningStation };

  // 저녁 창이 끝난 밤 — 내일이 출근날이면 내일 아침 한 줄
  const tm = new Date(Date.UTC(t.y, t.m - 1, t.d + 1));
  if (!trains.length || !isWorkday(tm.getUTCFullYear(), tm.getUTCMonth() + 1, tm.getUTCDate())) {
    return hasEveningStation ? { kind: 'line', text: '늦은 퇴근이면 열어 보세요', expandable: true } : { kind: 'hidden' };
  }
  return { kind: 'line', text: `내일 첫 열차 ${fmtMin(trains[0])} · ${fmtMin(trains[0] - lead)}에 나가면 돼요`, expandable: hasEveningStation };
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
export interface PushMsg { title: string; body: string }

/** 아침 알림 창의 「탈 열차」 — 설정에서 고른 열차 중 창 안(5분 전~끝 15분 뒤) 첫 것, 없으면 창 시작 뒤 첫 일반 열차 */
export function morningTarget(s: CommuteSettings, tt: CommuteTimetable): (Run & { itx?: boolean }) | null {
  const from = toMin(s.pushMorningFrom), to = toMin(s.pushMorningTo);
  const locals = runsOf(tt.morning);
  const itxs = runsOf(tt.morningItx).map((x) => ({ ...x, itx: true }));
  const chosen = s.morningTrains.map(toMin).filter((m) => m >= from - 5 && m <= to + 15);
  for (const c of chosen) {
    const r = locals.find((x) => Math.floor(x.dep) === c) ?? itxs.find((x) => Math.floor(x.dep) === c);
    if (r) return r;
  }
  return locals.find((x) => x.dep >= from) ?? null;
}

/** 아침 — 알림 창 시작 때 한 번. 탈 열차(morningTarget, 이미 떠났으면 지금 다음 열차) + 저녁 역 도착 + 다음 열차 + ITX */
export function morningPush(s: CommuteSettings, tt: CommuteTimetable, nowMin: number): PushMsg | null {
  const locals = runsOf(tt.morning).filter((x) => x.dep >= nowMin);
  if (!locals.length) return null;
  const to = toMin(s.pushMorningTo);
  const mt = morningTarget(s, tt);
  const target: Run & { itx?: boolean } = mt && mt.dep >= nowMin ? mt : locals[0];
  const next = locals.find((x) => x.dep > target.dep);
  const itx = target.itx ? undefined : runsOf(tt.morningItx).find((x) => x.dep >= nowMin && x.dep <= to + 10);
  const left = Math.max(0, Math.floor(target.dep - nowMin + 1e-6));
  const body = [
    left <= 0 ? '곧 출발' : `${left}분 뒤 출발`,
    s.eveningStation ? `${s.eveningStation} ${fmtMin(target.arr)} 도착` : null,
    next ? `다음 ${fmtMin(next.dep)}` : null,
    itx ? `ITX ${fmtMin(itx.dep)}` : null,
  ].filter(Boolean).join(' · ');
  return { title: `🚆 출근 열차 ${target.itx ? 'ITX ' : ''}${fmtMin(target.dep)}`, body };
}

/** 저녁 — 알림 창 시작 때 한 번. 실시간이 오면 실시간, 아니면 시간표. */
export function eveningPush(s: CommuteSettings, tt: CommuteTimetable | null, nowMin: number, live: LiveResp | null): PushMsg | null {
  const home = s.homeStation;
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
    return { title: `🚆 퇴근 열차 ${fmtMin(here)}`, body };
  }
  const next = ttLocals.filter((x) => x.dep >= nowMin);
  if (!next.length) return null;
  const t = next[0];
  const itx = ttItx.find((x) => x.dep >= nowMin);
  const faster = itx ? Math.round(t.arr - itx.arr) : 0;
  const left = Math.max(0, Math.floor(t.dep - nowMin + 1e-6));
  const body = [
    `${left <= 0 ? '곧' : `${left}분 뒤`} 출발(시간표)`,
    next[1] ? `다음 ${fmtMin(next[1].dep)}` : null,
    itx && faster >= 10 ? `ITX ${fmtMin(itx.dep)}이 ${faster}분 빨리 도착` : null,
    home ? `${home} 도착 ${fmtMin(t.arr)}` : null,
  ].filter(Boolean).join(' · ');
  return { title: `🚆 퇴근 열차 ${fmtMin(t.dep)}`, body };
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
// 코레일 보도자료·공지 제목만 본다. 파업 쪽은 노선과 상관없이, 그 밖엔 경춘선·ITX-청춘이 제목에 있을 때만.
const NEWS_STRIKE = /파업|준법\s*투쟁|태업|비상\s*수송/;
const NEWS_LINE = /경춘선|ITX-?\s?청춘/;
const NEWS_TROUBLE = /지연|중지|중단|운휴|조정|사고|장애|재개|변경|감축|혼잡|통제/;
export function isCommuteNews(title: string): boolean {
  return NEWS_STRIKE.test(title) || (NEWS_LINE.test(title) && NEWS_TROUBLE.test(title));
}

// ─── 3분 전 알림(타이머) ──────────────────────────────────────────────
export const PRE_MIN = 3;
/** 카드 「3분 전 알림」 단추로 맞춘 열차 — userPrefs/kkomi.commuteTimer. dep = 시간표(없으면 짐작) 출발 'HH:MM:SS' */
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
