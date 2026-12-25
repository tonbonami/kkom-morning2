// 꼼이 출퇴근 열차 카드 — 설정·계산 (2026-12-22, 우댕 「판단 도우미형으로 해」)
//  · 아침: 집 앞역은 서울 밖이라 실시간이 안 나온다 → 설정의 「평소 타는 열차」로 나갈 시각을 계산(시간표 기준).
//  · 저녁: 설정의 「저녁에 타는 역」 경춘선 하행 실시간(/api/commute, 서울시 실시간 도착 — 서버 env SEOUL_SUBWAY_KEY).
//  · 역 이름은 코드(공개 저장소)에 적지 않고 설정(userPrefs/kkomi.commute)에만 둔다. 노선 역 순서는 공개 정보라 여기 둔다.
//  · 설정은 꼼이 출퇴근 하나 — 우댕·꼼이 둘 다 같은 값을 보고 고친다.
//  · 시간표는 따로 userPrefs/kkomi.commuteTimetable(코레일 평일 시각표, 원본 art/commute/timetable-weekday-*.json).
//    있으면 아침 열차를 눌러 고르고, 저녁은 실시간이 없거나 끊겨도 시간표로 보여 주고, ITX·도착 시각도 시간표로.
//  · 꼼이 폰 열차 알림·연착·코레일 소식은 /api/notify-commute(5분 크론) — 글은 commuteLine.ts morningPush 등.
//  · 기획: art/commute/gpt-answer.md(평일만·출퇴근 무렵만 펼침·ITX 는 10분 넘게 빠를 때만), 시안 art/commute/DESIGN_ROUTE.md
import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteField, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isDemo, settleDemoWrite } from './demo';
import { isPractice } from './practice';
import { settleWithin } from './slowWrite';
import { commuteDayKey, parseCommute, parseLeft, parseMissed, parseOffDays, parseTimer, parseTimetable, COMMUTE_DEFAULT, type CommuteLeft, type CommuteMissed, type CommuteSettings, type CommuteTimer, type CommuteTimetable } from './commuteLine';

// 계산·설정 모양은 서버 크론과 같이 쓰려고 commuteLine.ts(순수)에 있다.
export * from './commuteLine';

// ─── 설정 읽고 쓰기 (userPrefs/kkomi.commute) ──────────────────────
const PREF_DOC = 'kkomi';
const CACHE_KEY = 'kkom-commute-settings';
const TT_CACHE_KEY = 'kkom-commute-timetable';

function readCache(): { s: CommuteSettings; tt: CommuteTimetable | null } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const tt = localStorage.getItem(TT_CACHE_KEY);
    return { s: parseCommute(JSON.parse(raw)), tt: tt ? parseTimetable(JSON.parse(tt)) : null };
  } catch {
    return null;
  }
}

export function useCommuteSettings(off = false): {
  settings: CommuteSettings;
  timetable: CommuteTimetable | null;
  timer: CommuteTimer | null;
  loaded: boolean;
  /** 'queued' = 인터넷이 끊겨 연결되면 저장된다 */
  save: (next: CommuteSettings) => Promise<'saved' | 'queued' | 'failed'>;
  /** 카드 「3분 전 알림」 — 열차 하나 맞추기(null 이면 끄기). 크론(/api/notify-commute)이 보고 알린다. */
  setTimer: (t: CommuteTimer | null) => Promise<boolean>;
  /** 쉬는 날 'YYYY-MM-DD' 목록(userPrefs/kkomi.commuteOff) — 그날 열차 알림을 크론이 안 보낸다 */
  offDays: string[];
  setDayOff: (ymd: string, on: boolean) => Promise<boolean>;
  /** 「열차 놓쳤어요」 — 그날 바꾼 아침 열차(userPrefs/kkomi.commuteMissed, null 이면 지우기) */
  missed: CommuteMissed | null;
  setMissed: (m: CommuteMissed | null) => Promise<boolean>;
  /** 「회사에서 나왔어요」 — 그날 나선 시각(userPrefs/kkomi.commuteLeft, null 이면 지우기) */
  left: CommuteLeft | null;
  setLeft: (l: CommuteLeft | null) => Promise<boolean>;
} {
  const [settings, setSettings] = useState<CommuteSettings>(COMMUTE_DEFAULT);
  const [timetable, setTimetable] = useState<CommuteTimetable | null>(null);
  const [timer, setTimerState] = useState<CommuteTimer | null>(null);
  const [offDays, setOffDays] = useState<string[]>([]);
  const [missed, setMissedState] = useState<CommuteMissed | null>(null);
  const [left, setLeftState] = useState<CommuteLeft | null>(null);
  const offRef = useRef<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (off) return;
    const cached = readCache();
    if (cached) {
      setSettings(cached.s);
      setTimetable(cached.tt);
      setLoaded(true);
    }
    return onSnapshot(
      doc(db, 'userPrefs', PREF_DOC),
      (snap) => {
        const next = parseCommute(snap.data()?.commute);
        const tt = parseTimetable(snap.data()?.commuteTimetable);
        setSettings(next);
        setTimetable(tt);
        setTimerState(parseTimer(snap.data()?.commuteTimer));
        const od = parseOffDays(snap.data()?.commuteOff);
        offRef.current = od;
        setOffDays(od);
        setMissedState(parseMissed(snap.data()?.commuteMissed));
        setLeftState(parseLeft(snap.data()?.commuteLeft));
        setLoaded(true);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(next));
          if (tt) localStorage.setItem(TT_CACHE_KEY, JSON.stringify(tt));
          else localStorage.removeItem(TT_CACHE_KEY);
        } catch {}
      },
      () => setLoaded(true),
    );
  }, [off]);

  const save = useCallback(async (next: CommuteSettings) => {
    const clean = parseCommute(next);
    setSettings(clean);
    if (off || isPractice()) return 'saved'; // 연습 모드는 화면에서만 바뀐다
    if (!isDemo()) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(clean)); } catch {} }
    try {
      return await settleWithin(settleDemoWrite(setDoc(doc(db, 'userPrefs', PREF_DOC), { commute: clean }, { merge: true })));
    } catch {
      return 'failed';
    }
  }, [off]);

  const setTimer = useCallback(async (t: CommuteTimer | null) => {
    setTimerState(t);
    if (off || isPractice()) return true; // 연습 모드는 화면에서만
    try {
      await settleDemoWrite(setDoc(doc(db, 'userPrefs', PREF_DOC), { commuteTimer: t ?? deleteField() }, { merge: true }));
      return true;
    } catch {
      return false;
    }
  }, [off]);

  // 「오늘 쉬기」·「내일 쉬기」(우댕 12/22 「쉬기 넣어」). 지난 날은 쓸 때 같이 지운다.
  const setDayOff = useCallback(async (ymd: string, on: boolean) => {
    const today = commuteDayKey(new Date());
    const next = Array.from(new Set([...offRef.current.filter((d) => d >= today && d !== ymd), ...(on ? [ymd] : [])])).sort();
    offRef.current = next;
    setOffDays(next);
    if (off || isPractice()) return true; // 연습 모드는 화면에서만
    try {
      await settleDemoWrite(setDoc(doc(db, 'userPrefs', PREF_DOC), { commuteOff: next }, { merge: true }));
      return true;
    } catch {
      return false;
    }
  }, [off]);

  const setMissed = useCallback(async (m: CommuteMissed | null) => {
    setMissedState(m);
    if (off || isPractice()) return true; // 연습 모드는 화면에서만
    try {
      await settleDemoWrite(setDoc(doc(db, 'userPrefs', PREF_DOC), { commuteMissed: m ?? deleteField() }, { merge: true }));
      return true;
    } catch {
      return false;
    }
  }, [off]);

  const setLeft = useCallback(async (l: CommuteLeft | null) => {
    setLeftState(l);
    if (off || isPractice()) return true; // 연습 모드는 화면에서만
    try {
      await settleDemoWrite(setDoc(doc(db, 'userPrefs', PREF_DOC), { commuteLeft: l ?? deleteField() }, { merge: true }));
      return true;
    } catch {
      return false;
    }
  }, [off]);

  return { settings, timetable, timer, loaded, save, setTimer, offDays, setDayOff, missed, setMissed, left, setLeft };
}
