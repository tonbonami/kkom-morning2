// 꼼이 출퇴근 열차 카드 — 설정·계산 (2026-12-22, 우댕 「판단 도우미형으로 해. 퇴근은 상봉 맞아」)
//  · 아침: 집 앞역은 서울 밖이라 실시간이 안 나온다 → 설정의 「평소 타는 열차」로 나갈 시각을 계산(시간표 기준).
//  · 저녁: 설정의 「저녁에 타는 역」 경춘선 하행 실시간(/api/commute, 서울시 실시간 도착 — 서버 env SEOUL_SUBWAY_KEY).
//  · 역 이름은 코드(공개 저장소)에 적지 않고 설정(userPrefs/kkomi.commute)에만 둔다. 노선 역 순서는 공개 정보라 여기 둔다.
//  · 설정은 꼼이 출퇴근 하나 — 우댕·꼼이 둘 다 같은 값을 보고 고친다.
//  · 기획: art/commute/gpt-answer.md(평일만·출퇴근 무렵만 펼침·ITX 는 10분 넘게 빠를 때만), 시안 art/commute/DESIGN_ROUTE.md
import { useCallback, useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { kstParts } from './kst';
import { holidayName } from './holidays';
import { isDemo, settleDemoWrite } from './demo';
import { isPractice } from './practice';

export interface CommuteSettings {
  enabled: boolean;
  morningTrains: string[]; // 'HH:MM' 오름차순 — 집 앞역에서 평소 타는 열차
  driveMin: number;
  bufferMin: number;
  eveningFrom: string; // '17:30'
  eveningTo: string; // '21:00'
  homeStation?: string; // 집 앞역(「역」 뺀 이름)
  eveningStation?: string; // 저녁에 타는 역(갈아타는 역)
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
};

export { GYEONGCHUN_ORDER, LOCAL_MIN_PER_STOP, ITX_MIN_PER_STOP } from './commuteLine';
import { GYEONGCHUN_ORDER } from './commuteLine';
import type { LiveTrain } from './commuteLine';
export type { LiveTrain, LiveResp } from './commuteLine';

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const pad = (n: number) => String(n).padStart(2, '0');
export const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
/** 분 → 「7:05」 (앞 0 없음) */
export const fmtMin = (min: number) => {
  const w = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${Math.floor(w / 60)}:${pad(w % 60)}`;
};

export function parseCommute(raw: unknown): CommuteSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<CommuteSettings>;
  const num = (v: unknown, d: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d;
  const time = (v: unknown, d: string) => (typeof v === 'string' && TIME_RE.test(v) ? v : d);
  const st = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, '').replace(/역$/, '').slice(0, 12) : '');
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
    morningTrains: Array.isArray(r.morningTrains)
      ? Array.from(new Set(r.morningTrains.filter((t): t is string => typeof t === 'string' && TIME_RE.test(t)))).sort().slice(0, 12)
      : [],
    driveMin: num(r.driveMin, COMMUTE_DEFAULT.driveMin, 1, 40),
    bufferMin: num(r.bufferMin, COMMUTE_DEFAULT.bufferMin, 0, 20),
    eveningFrom: time(r.eveningFrom, COMMUTE_DEFAULT.eveningFrom),
    eveningTo: time(r.eveningTo, COMMUTE_DEFAULT.eveningTo),
    homeStation: st(r.homeStation),
    eveningStation: st(r.eveningStation),
  };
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

function kstToday(now: Date) {
  const p = kstParts(now);
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  return { min: p.hour * 60 + p.minute, dow, ymd: `${p.year}-${pad(p.month)}-${pad(p.day)}`, y: p.year, m: p.month, d: p.day };
}

function isWorkday(y: number, m: number, d: number): boolean {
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

// ─── 저녁 실시간 ────────────────────────────────────────────────────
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

// ─── 설정 읽고 쓰기 (userPrefs/kkomi.commute) ──────────────────────
const PREF_DOC = 'kkomi';
const CACHE_KEY = 'kkom-commute-settings';

function readCache(): CommuteSettings | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? parseCommute(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function useCommuteSettings(off = false): {
  settings: CommuteSettings;
  loaded: boolean;
  save: (next: CommuteSettings) => Promise<boolean>;
} {
  const [settings, setSettings] = useState<CommuteSettings>(COMMUTE_DEFAULT);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (off) return;
    const cached = readCache();
    if (cached) {
      setSettings(cached);
      setLoaded(true);
    }
    return onSnapshot(
      doc(db, 'userPrefs', PREF_DOC),
      (snap) => {
        const next = parseCommute(snap.data()?.commute);
        setSettings(next);
        setLoaded(true);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(next));
        } catch {}
      },
      () => setLoaded(true),
    );
  }, [off]);

  const save = useCallback(async (next: CommuteSettings) => {
    const clean = parseCommute(next);
    setSettings(clean);
    if (off || isPractice()) return true; // 연습 모드는 화면에서만 바뀐다
    try {
      await settleDemoWrite(setDoc(doc(db, 'userPrefs', PREF_DOC), { commute: clean }, { merge: true }));
      if (!isDemo()) localStorage.setItem(CACHE_KEY, JSON.stringify(clean));
      return true;
    } catch {
      return false;
    }
  }, [off]);

  return { settings, loaded, save };
}
