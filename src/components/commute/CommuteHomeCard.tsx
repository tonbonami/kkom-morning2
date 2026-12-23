'use client';
// 홈 「출퇴근 열차」 카드 — 계산은 lib/commute.ts, 그림은 CommuteCards(제미나이 시안 C 판단 도우미형).
//  · 꼼이: 아침엔 「7:43에 나가요」 카드, 저녁엔 갈아타는 역 실시간, 그 밖의 평일엔 한 줄, 주말·공휴일엔 없음.
//  · 우댕: 아침엔 「7:43에 출발하면 돼요 · 목표 7:58」 한 줄(누르면 카드), 저녁엔 같은 카드, 나머진 안 보임.
//  · 설정 시트는 body 로 portal(홈은 main.z-10 안이라 안 그러면 이모티콘 바 z-40 에 가린다).
//  · 설정 화면 「출퇴근 열차」 → /?commuteSettings=1 로 시트를 연다(카드를 꺼 둬도 다시 켤 수 있게).
//  · 시간표(userPrefs/kkomi.commuteTimetable)가 있으면 저녁은 실시간이 없거나 끊겨도 시간표로 다음 열차·ITX·집 도착을 보여 주고,
//    실시간이 오면 시간표와 맞춰 「시간표보다 n분 늦게 와요」를 붙인다.
//  · 「3분 전 알림」 단추(꼼이 화면만): 그 열차 하나를 userPrefs/kkomi.commuteTimer 에 맞추고, 1분 크론이 3분 전에 꼼이 폰으로 보낸다.
//    아침 탈 열차는 설정 「3분 전 알림」이 켜져 있으면 자동이라 단추를 안 띄운다.
//  · 미리보기: ?commute=morning|evening|itx|fail|setup|line|table|tableitx|delay (+ &commuteAs=kkomi 면 꼼이 화면, &commuteAt=ISO 면 그 시각,
//    &commuteOff=1 이면 쉬는 날로 시작) — 가짜 값, Firestore·실시간 안 부름.
//  · 「오늘 쉬기」(우댕 12/22 「쉬기 넣어」): 아침 카드 단추·설정 시트 맨 위(밤엔 「내일 쉬기」) → userPrefs/kkomi.commuteOff.
//    그날은 위쪽 카드가 「오늘은 쉬어요 · 다시 켜기」 한 줄, 크론은 그날 열차 알림을 안 보낸다(소식·직접 맞춘 3분 전은 감).
//  · 자리(우댕 12/23): 출퇴근 몰리는 때(평일 7:20~8:00·18:00~19:00, isCommuteRush)엔 꼼이Now 바로 아래(place="top"),
//    그 밖엔 아래 「칭찬」 위 꼼TX 칸(place="grid") — 꼼TX 입구 카드 + 그때 펼쳐진 아침·저녁 카드. 몰리는 때엔 아래 칸은 비운다.
//    설정 시트·「꼼TX」 누르기·?commuteSettings=1 은 늘 있는 위쪽(top) 하나가 맡는다.
//    미리보기 주소는 예전처럼 위에 카드 + 아래 입구(둘 다), &commutePlace=1 을 붙이면 실제 자리 규칙대로.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Settings2, TrainFront, ChevronRight } from 'lucide-react';
import { CommuteCardHelper, LeftButton, UdaengDriveLine, UndoRow, type CommuteCardProps, type SwapInfo } from './CommuteCards';
import { CommuteSettingsSheet } from './CommuteSettingsSheet';
import { CommuteRideCard } from './CommuteRideCard';
import KkomTxCard, { COMMUTE_SETTINGS_EVENT } from './KkomTxCard';
import { PREVIEWS, PREVIEW_SETTINGS, previewNowOf, previewTtOf, type Preview } from './commutePreview';
import {
  commuteDayAhead, commuteDayKey, etaMinOf, isCommuteRush, fmtMin, matchDelay, median, morningChoices, morningItxTimes, morningTarget, planCommute, ridingStops, runsOf,
  eveningRide, homePlan, leftToday, nextMorningRun, toHms, toMin, toMinSec, useCommuteSettings, withMissed,
  COMMUTE_DEFAULT, LOCAL_MIN_PER_STOP, ITX_MIN_PER_STOP,
  type CommuteLeft, type CommuteMissed, type CommuteSettings, type CommuteTimer, type CommuteTimetable, type LiveResp, type LiveTrain,
} from '@/lib/commute';
import { CommuteMissedConfirm } from './CommuteMissedConfirm';
import { isDemo } from '@/lib/demo';
import { kstParts } from '@/lib/kst';
import { stripDemoSteps, stripStations } from '@/lib/commuteStrip';
import { LiveLineStrip } from './LiveLineStrip';

const FOLD_KEY = 'kkom-commute-fold';
const ITX_URL = 'https://www.korail.com/';
const POLL_MS = 30_000;
const STALE_SEC = 180;

const PREVIEW_LIVE: Partial<Record<Preview, LiveResp>> = {
  evening: { configured: true, ok: true, ageSec: 20, trains: [
    { dest: '춘천', kind: 'local', stopsAway: 3, etaSec: 540 },
    { dest: '춘천', kind: 'local', stopsAway: 9, etaSec: null },
  ] },
  itx: { configured: true, ok: true, ageSec: 20, trains: [
    { dest: '춘천', kind: 'itx', stopsAway: 2, etaSec: 360 },
    { dest: '춘천', kind: 'local', stopsAway: 8, etaSec: 1620 },
  ] },
  fail: { configured: true, ok: false, trains: [] },
  table: { configured: false, ok: false, trains: [] },
  tableitx: { configured: false, ok: false, trains: [] },
  delay: { configured: true, ok: true, ageSec: 20, trains: [
    { dest: '춘천', kind: 'local', stopsAway: 4, etaSec: 900 },
    { dest: '춘천', kind: 'local', stopsAway: 10, etaSec: null },
  ] },
};

type Live = { resp: LiveResp; at: number } | null;

const kstMin = (d: Date) => {
  const p = kstParts(d);
  return p.hour * 60 + p.minute;
};

/** 시간표만으로 저녁 카드 값 — 다음 일반 열차·그다음·ITX(집에 더 일찍 닿을 때)·집 도착 */
function timetableEvening(s: CommuteSettings, tt: CommuteTimetable | null, nowMin: number) {
  if (!tt) return null;
  const locals = runsOf(tt.evening).filter((x) => x.dep >= nowMin);
  const next = locals[0];
  if (!next) return null;
  const itxRun = runsOf(tt.itx).find((x) => x.dep >= nowMin);
  const props: Partial<CommuteCardProps> & { depMin: number } = {
    depMin: next.dep,
    target: { time: fmtMin(next.dep), kind: 'local', minutesLeft: Math.max(0, Math.floor(next.dep - nowMin + 1e-6)) },
    later: locals[1] ? [{ time: fmtMin(locals[1].dep), kind: 'local' }] : [],
    itx: itxRun ? { time: fmtMin(itxRun.dep), fasterByMin: Math.round(next.arr - itxRun.arr) } : null,
    homeArrive: s.homeStation ? `${s.homeStation} 도착 ${fmtMin(next.arr)}` : undefined,
  };
  return props;
}

/** 실시간(+시간표) → 카드 값. 카드 대신 한 줄이면 { line } */
type EveningProps = Partial<CommuteCardProps> & { depMin?: number };
function eveningView(s: CommuteSettings, live: Live, now: Date, tt: CommuteTimetable | null):
  { props: EveningProps } | { line: string } {
  const nowMin = kstMin(now);
  const table = timetableEvening(s, tt, nowMin);
  const tableCard = table ? { props: { ...table, source: 'timetable' as const } } : null;

  if (!live) return tableCard ?? { line: '집 가는 열차를 불러오는 중이에요' };
  const r = live.resp;
  if (!r.configured) return tableCard ?? { line: '저녁 실시간은 준비 중이에요' };
  const ageSec = r.ageSec ?? Math.round((Date.now() - live.at) / 1000);
  // 끊김·늦음 — 시간표가 있으면 「시간표로 보면 …」과 다음 시간표 열차를 같이
  const broken = (state: 'fail' | 'stale') => ({
    props: { liveState: state, updatedAgoSec: ageSec, target: table?.target, later: table?.later ?? [], depMin: table?.depMin },
  });
  if (!r.ok) return broken('fail');
  const locals = r.trains.filter((t) => t.kind === 'local');
  const itxs = r.trains.filter((t) => t.kind === 'itx');
  const target: LiveTrain | undefined = locals[0] ?? r.trains[0];
  const te = target ? etaMinOf(target) : null;
  if (!target || !te) return tableCard ?? { line: '지금 들어오는 열차 정보가 없어요' };
  if (ageSec > STALE_SEC) return broken('stale');

  const nextLocal = locals[1] ? etaMinOf(locals[1]) : null;
  const stops = ridingStops(s.eveningStation, s.homeStation);
  const arriveHere = nowMin + te.min; // 이 역에 닿는 짐작 시각(분)

  // 시간표와 맞추기 — 이 역 도착 짐작보다 1분 늦은 것까지 중 가장 늦은 시간표 열차(30분 안). 짐작 분(approx)이면 늦음은 안 말한다.
  const ttLocals = tt ? runsOf(tt.evening) : [];
  const m = matchDelay(arriveHere, ttLocals, 'dep');
  const matched = m?.run;
  const delayMin = m && !te.approx ? m.delayMin : 0;
  const ride = matched ? matched.arr - matched.dep
    : median(ttLocals.map((x) => x.arr - x.dep)) ?? (stops ? stops * LOCAL_MIN_PER_STOP : null);
  const homeAt = ride !== null ? arriveHere + ride : null;

  // ITX — 실시간에 있으면 그 열차, 없으면 시간표에서 아직 탈 수 있는 첫 ITX. 집 도착끼리 비교한다.
  let itx: CommuteCardProps['itx'] = null;
  const it = itxs[0];
  const ie = it ? etaMinOf(it) : null;
  const itxRide = median(tt ? runsOf(tt.itx).map((x) => x.arr - x.dep) : []) ?? (stops ? stops * ITX_MIN_PER_STOP : null);
  if (target.kind === 'local' && homeAt !== null) {
    if (ie && itxRide !== null) {
      itx = { time: fmtMin(nowMin + ie.min), fasterByMin: Math.round(homeAt - (nowMin + ie.min + itxRide)) };
    } else if (tt) {
      const ti = runsOf(tt.itx).find((x) => x.dep >= nowMin + 1);
      if (ti) itx = { time: fmtMin(ti.dep), fasterByMin: Math.round(homeAt - ti.arr) };
    }
  }
  return {
    props: {
      depMin: matched?.dep ?? arriveHere,
      liveState: 'ok',
      updatedAgoSec: ageSec,
      target: { time: fmtMin(arriveHere), kind: target.kind, minutesLeft: te.min, approx: te.approx, stopsAway: target.stopsAway ?? undefined },
      later: nextLocal ? [{ time: fmtMin(nowMin + nextLocal.min), kind: 'local' }] : [],
      itx,
      delayMin: delayMin >= 3 && delayMin <= 30 ? delayMin : undefined,
      homeArrive: homeAt !== null && s.homeStation ? `${s.homeStation} 도착 약 ${fmtMin(homeAt)}` : undefined,
    },
  };
}

/**
 * 「열차가 들어오는 띠」 시연(?commute=live) — 가짜 열차가 띠 첫 역에서 내 역까지 2.2초마다 한 칸씩, 도착하면 잠깐 쉬고 다시.
 * &strip=delay 면 「3분 늦어요」, &strip=stale 면 끊김 모습. 실시간 키가 오면 이 자리에 realtimePosition 값을 넣는다.
 */
function StripDemo({ home, target }: { home: string; target: string }) {
  const win = stripStations(home, true);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<'ok' | 'delay' | 'stale'>('ok');
  const steps = win ? stripDemoSteps(win.stations, win.myIndex) : [];
  const n = steps.length;
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('strip');
    if (q === 'delay' || q === 'stale') setMode(q);
  }, []);
  useEffect(() => {
    if (!n || mode === 'stale') return;
    // 도착한 뒤 한 박자 쉬고 처음부터(한 바퀴 약 20초 — 12/23 피클: 도착에 6.6초 머물러 24초였음)
    const id = window.setInterval(() => setStep((s) => (s + 1) % (n + 1)), 2200);
    return () => window.clearInterval(id);
  }, [n, mode]);
  if (!win || !n) return null;
  const train = steps[Math.min(step, n - 1)];
  return (
    <LiveLineStrip
      stations={win.stations}
      myIndex={win.myIndex}
      train={mode === 'stale' ? steps[Math.max(0, n - 4)] : train}
      // 도착한 뒤엔 「오는 중」이 「도착했어요」와 반대말(12/23 듀엣)
      caption={`꼼TX · ${target} 열차 · ${home}역${mode !== 'stale' && train.at === home && train.status === 1 ? '에 서 있어요' : '으로 오는 중'}`}
      basis="시연 화면"
      delayMin={mode === 'delay' ? 3 : undefined}
      stale={mode === 'stale'}
    />
  );
}

/** 접힌 한 줄·설정 안내 한 줄 — 시안의 접힌 줄과 같은 모양 */
function OneLine({ text, action, onClick, icon = 'train' }: { text: string; action?: string; onClick?: () => void; icon?: 'train' | 'settings' }) {
  const Icon = icon === 'settings' ? Settings2 : TrainFront;
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-[14px] font-medium text-[var(--sd-muted)]">
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
        <span className="truncate">{text}</span>
      </span>
      {action && (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-medium text-[var(--sd-muted)]">
          {action}
          <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
        </span>
      )}
    </>
  );
  const cls = 'flex min-h-[52px] w-full items-center justify-between gap-2 rounded-[26px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] px-4 py-3 text-left shadow-[var(--sd-shadow-card)]';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} transition-colors active:bg-[var(--sd-surface-2)]`}>{body}</button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export default function CommuteHomeCard({ me: realMe, place = 'top' }: { me: '우댕' | '꼼이'; place?: 'top' | 'grid' }) {
  const [asKkomi, setAsKkomi] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [demo, setDemo] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fold, setFold] = useState<string | null>(null);
  const [openEvening, setOpenEvening] = useState(false);
  const [udaengOpen, setUdaengOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [live, setLive] = useState<Live>(null);
  const [previewSettings, setPreviewSettings] = useState<CommuteSettings>(PREVIEW_SETTINGS);
  // 미리보기 쉬는 날 — &commuteOff=1 이면 그때 「쉬기」가 가리키는 날을 쉬는 날로 시작
  const [previewOff, setPreviewOff] = useState<string[] | null>(null);
  // 「열차 놓쳤어요」 — 미리보기는 화면에서만, 확인 창은 누른 열차·바꿀 열차를 들고 뜬다
  const [previewMissed, setPreviewMissed] = useState<CommuteMissed | null>(null);
  const [askMissed, setAskMissed] = useState<{ from: string; to: string; dep: string } | null>(null);
  const [previewLeft, setPreviewLeft] = useState<CommuteLeft | null>(null);
  const [previewOffFlag, setPreviewOffFlag] = useState(false);
  const [obeyPlace, setObeyPlace] = useState(true);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const q = sp.get('commute');
    const pv = (PREVIEWS as readonly string[]).includes(q ?? '') ? (q as Preview) : null;
    setPreview(pv);
    setAsKkomi(Boolean(pv) && sp.get('commuteAs') === 'kkomi');
    setPreviewOffFlag(Boolean(pv) && sp.get('commuteOff') === '1');
    setObeyPlace(!pv || sp.get('commutePlace') === '1');
    setDemo(isDemo());
    try { setFold(localStorage.getItem(FOLD_KEY)); } catch {}
    if (place === 'top' && sp.get('commuteSettings') === '1') {
      setSheetOpen(true);
      sp.delete('commuteSettings');
      const qs = sp.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    }
    setMounted(true);
    const id = window.setInterval(() => setNow(new Date()), POLL_MS);
    // 홈 아래 「꼼TX」 카드(KkomTxCard)를 누르면 이 시트를 연다
    const openSheet = () => setSheetOpen(true);
    if (place === 'top') window.addEventListener(COMMUTE_SETTINGS_EVENT, openSheet);
    return () => { window.clearInterval(id); window.removeEventListener(COMMUTE_SETTINGS_EVENT, openSheet); };
  }, [place]);

  const me = asKkomi ? '꼼이' : realMe;
  const off = !mounted || demo || preview !== null;
  const { settings: saved, timetable: savedTt, timer: savedTimer, loaded, save, setTimer, offDays: savedOff, setDayOff, missed: savedMissed, setMissed, left: savedLeft, setLeft } = useCommuteSettings(off);
  const [previewTimer, setPreviewTimer] = useState<CommuteTimer | null>(null);
  const effNow = useMemo(() => (preview ? previewNowOf(preview) : now), [preview, now]);
  // 설정 시트엔 평소 열차(baseSettings), 카드·자리 계산엔 오늘 「놓쳤어요」로 바꾼 열차(settings)
  const baseSettings = preview === 'setup' ? { ...previewSettings, morningTrains: [] } : preview ? previewSettings : saved;
  const missedNow = preview ? previewMissed : savedMissed;
  const settings = withMissed(baseSettings, missedNow, effNow);
  const swappedToday = Boolean(missedNow && missedNow.day === commuteDayKey(effNow));
  const timetable = preview ? previewTtOf(preview) : savedTt;
  // 「회사에서 나왔어요」 누른 시각(오늘, 분) — 퇴근길 카드가 그때부터 「지금쯤」을 짚는다
  const leftMin = leftToday(preview ? previewLeft : savedLeft, effNow);
  const ekp = kstParts(effNow);
  const effMin = ekp.hour * 60 + ekp.minute + effNow.getUTCSeconds() / 60;
  const homeRide = leftMin !== null ? eveningRide(settings, timetable, leftMin) : null;
  const homeRiding = Boolean(homeRide && effMin < homeRide.end);
  const hasHomeLegs = Boolean(timetable?.eveningLegs?.length && settings.homeStation);
  const dayAhead = commuteDayAhead(settings, effNow);
  const offDays = preview ? (previewOff ?? (previewOffFlag && dayAhead ? [dayAhead.ymd] : [])) : savedOff;
  const toggleOff = (ymd: string, on: boolean) => {
    if (preview) setPreviewOff(on ? Array.from(new Set([...offDays, ymd])) : offDays.filter((d) => d !== ymd));
    else {
      void setDayOff(ymd, on);
      // 그날 맞춰 둔 「3분 전 알림」도 같이 끈다(쉬는 날엔 크론이 직접 맞춘 알림만 보내므로)
      if (on && savedTimer && savedTimer.day === ymd && !savedTimer.fired) void setTimer(null);
    }
  };
  const plan = planCommute(settings, effNow, timetable, offDays);
  const dayKey = commuteDayKey(effNow);
  const kind = openEvening ? 'evening' : plan.kind;
  const foldKey = `${dayKey}:${kind}`;
  const folded = (kind === 'morning' || kind === 'evening' || kind === 'ride') && !openEvening && fold === foldKey;
  // 자리 — 몰리는 때면 위, 아니면 아래 꼼TX 칸(미리보기는 &commutePlace=1 일 때만 규칙대로, 아니면 위에 카드 + 아래 입구)
  const rush = isCommuteRush(settings, effNow, offDays);
  // 출근 중(갈아타기)과 「놓쳤어요」로 바꾼 열차를 기다리는 동안도 위(우댕 12/23 「위에 둬」)
  const onTop = rush || plan.kind === 'ride' || (swappedToday && plan.kind === 'morning') || (plan.kind === 'evening' && homeRiding);
  const topHasCard = obeyPlace ? onTop : true;
  const gridShown = obeyPlace ? !onTop : true;
  // 아래 칸엔 펼쳐진 아침·저녁 카드만(한 줄 안내는 꼼TX 입구 카드 아래 줄이 같은 말을 한다)
  const cardKind = kind === 'morning' || kind === 'evening' || kind === 'ride';
  const showsHere = place === 'top' ? topHasCard : !topHasCard && cardKind;
  // 퇴근 갈아타기 칸이 있으면 저녁 역 실시간은 아직 안 부른다(꼼TX 2차에서 경춘선 칸에 붙임)
  const wantLive = kind === 'evening' && !folded && showsHere && !hasHomeLegs;
  const st = settings.eveningStation ?? '';
  const home = settings.homeStation ?? '';

  // 저녁 실시간 — 화면이 보일 때만 30초마다(하루 1,000번 한도, 서버도 30초 캐시)
  useEffect(() => {
    if (!wantLive) return;
    if (preview) { setLive({ resp: PREVIEW_LIVE[preview] ?? PREVIEW_LIVE.evening!, at: Date.now() }); return; }
    if (demo || !st) return;
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(`/api/commute?st=${encodeURIComponent(st)}&home=${encodeURIComponent(home)}`, { cache: 'no-store' });
        const j = (await r.json()) as LiveResp;
        if (!stop) setLive({ resp: j, at: Date.now() });
      } catch {
        if (!stop) setLive({ resp: { configured: true, ok: false, trains: [] }, at: Date.now() });
      }
    };
    void load();
    const id = window.setInterval(load, POLL_MS);
    const onVis = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [wantLive, preview, demo, st, home]);

  const setFolded = (v: boolean) => {
    const next = v ? foldKey : null;
    setFold(next);
    try { if (next) localStorage.setItem(FOLD_KEY, next); else localStorage.removeItem(FOLD_KEY); } catch {}
  };

  const sheet = mounted && place === 'top'
    ? createPortal(
        <CommuteSettingsSheet
          open={sheetOpen}
          value={baseSettings}
          choices={morningChoices(timetable)}
          itxChoices={morningItxTimes(timetable)}
          choicesNote={timetable?.basis}
          dayOff={dayAhead ? {
            label: dayAhead.label,
            on: offDays.includes(dayAhead.ymd),
            onToggle: () => toggleOff(dayAhead.ymd, !offDays.includes(dayAhead.ymd)),
          } : undefined}
          saving={saving}
          onClose={() => setSheetOpen(false)}
          onSave={async (next) => {
            if (preview) { setPreviewSettings(next); setSheetOpen(false); return; }
            setSaving(true);
            const ok = await save(next);
            setSaving(false);
            if (ok) setSheetOpen(false);
          }}
        />,
        document.body,
      )
    : null;

  // 시연 모드엔 안 띄움(미리보기 주소만 예외). 설정을 아직 못 읽었으면 잠깐 비워 둔다(설정 안내가 번쩍이지 않게).
  if (place === 'grid') {
    if (mounted && demo && !preview) return <KkomTxCard />;
    if (!mounted || (!preview && !loaded) || !gridShown) return null; // 비면 칸째 숨김(홈 empty:hidden)
  } else if (!mounted || (demo && !preview) || (!preview && !loaded) || !topHasCard) return sheet;

  const openSettings = () => setSheetOpen(true);
  // 「3분 전 알림」 — 꼼이 화면, 열차 알림이 켜져 있을 때만
  const timer = preview ? previewTimer : savedTimer;
  const timerFor = (kind: CommuteTimer['kind'], depMin: number | undefined): Pick<CommuteCardProps, 'timerState' | 'onTimer'> => {
    if (me !== '꼼이' || !settings.pushOn || depMin === undefined || !Number.isFinite(depMin)) return {};
    const same = timer && timer.day === dayKey && Math.abs(toMinSec(timer.dep) - depMin) < 0.6;
    return {
      timerState: same ? (timer.fired ? 'sent' : 'on') : 'off',
      onTimer: () => {
        const next: CommuteTimer | null = same ? null : { day: dayKey, kind, dep: toHms(depMin) };
        if (preview) setPreviewTimer(next);
        else void setTimer(next);
      },
    };
  };
  const toggle = () => {
    if (openEvening) { setOpenEvening(false); return; }
    setFolded(true);
  };
  // 「열차 놓쳤어요」 — 꼼이 화면만. 지금 탈 열차(시간표 초까지)의 다음 열차가 있을 때만 단추.
  const writeLeft = (l: CommuteLeft | null) => {
    if (preview) setPreviewLeft(l);
    else void setLeft(l);
  };
  const writeMissed = (m: CommuteMissed | null) => {
    if (preview) setPreviewMissed(m);
    else void setMissed(m);
  };
  const missedFor = (train: string): Pick<CommuteCardProps, 'onMissed' | 'swap'> => {
    const out: Pick<CommuteCardProps, 'onMissed' | 'swap'> = {};
    if (me !== '꼼이' || !timetable) return out;
    const tm = toMin(train.padStart(5, '0'));
    const dep = runsOf(timetable.morning).find((x) => Math.floor(x.dep) === tm)?.dep ?? tm;
    const nx = nextMorningRun(timetable, dep);
    if (nx) out.onMissed = () => setAskMissed({ from: fmtMin(dep), to: fmtMin(nx.dep), dep: toHms(nx.dep) });
    if (swappedToday && missedNow) {
      const m = missedNow;
      out.swap = {
        from: m.from,
        to: fmtMin(toMinSec(m.deps[m.deps.length - 1])),
        // 하나씩 되돌린다(8:02 → 8:21 로 두 번 바꿨으면 8:02 로)
        onUndo: () => writeMissed(m.deps.length > 1 ? { ...m, deps: m.deps.slice(0, -1) } : null),
      } satisfies SwapInfo;
    }
    return out;
  };
  const confirmMissed = askMissed ? (
    <CommuteMissedConfirm
      from={askMissed.from}
      to={askMissed.to}
      onCancel={() => setAskMissed(null)}
      onConfirm={() => {
        const keep = swappedToday && missedNow ? missedNow : null;
        writeMissed({ day: dayKey, from: keep?.from ?? askMissed.from, deps: [...(keep?.deps ?? []), askMissed.dep] });
        setAskMissed(null);
      }}
    />
  ) : null;

  let content: React.ReactNode = null;
  if (kind === 'setup' && plan.kind === 'setup') {
    content = <OneLine text={plan.text} action="설정" icon="settings" onClick={openSettings} />;
  } else if (folded) {
    content = me === '꼼이' || kind === 'evening'
      ? <OneLine text="열차 안내를 접어 뒀어요" action="보기" onClick={() => setFolded(false)} />
      : null;
  } else if (kind === 'morning' && plan.kind === 'morning') {
    const props: CommuteCardProps = {
      phase: 'morning', source: 'timetable',
      stationName: settings.homeStation || '집 앞역', directionLabel: '서울 방향',
      leaveAt: plan.leaveAt ?? undefined, missed: plan.missed, driveMin: settings.driveMin, bufferMin: settings.bufferMin,
      target: { time: plan.target, kind: 'local' },
      later: plan.later ? [{ time: plan.later, kind: 'local' }] : [],
      onToggle: me === '우댕' ? () => setUdaengOpen(false) : toggle,
      onOpenSettings: openSettings,
      // 「오늘 쉬기」 — 꼼이 화면만(연차·재택 날 그날 열차 알림 끄기, 자정 지나면 저절로 다시 켜짐)
      onDayOff: me === '꼼이' && dayAhead?.label === '오늘' ? () => toggleOff(dayAhead.ymd, true) : undefined,
      ...missedFor(plan.target),
    };
    // 시간표에서 그 열차의 정확한 출발(초까지). 설정 「3분 전 알림」이 그 열차를 이미 자동으로 맡으면 단추는 안 띄운다.
    const tm = toMin(plan.target.padStart(5, '0'));
    const run = timetable ? runsOf([...timetable.morning, ...timetable.morningItx]).find((x) => Math.floor(x.dep) === tm) : undefined;
    const dep = run?.dep ?? tm;
    const auto = settings.preAlertOn && timetable ? morningTarget(settings, timetable) : null;
    if (!(auto && Math.abs(auto.dep - dep) < 0.6)) Object.assign(props, timerFor('morning', dep));
    content = me === '우댕' && plan.leaveAt && !udaengOpen
      ? <UdaengDriveLine departAt={plan.leaveAt} targetTime={plan.target} onOpen={() => setUdaengOpen(true)} />
      : <CommuteCardHelper {...props} />;
    // 「열차가 들어오는 띠」 시연 — 아침 카드 바로 아래(우댕 12/23 「2안으로」)
    if (preview === 'live' && settings.homeStation) {
      content = (
        <div className="flex flex-col gap-3">
          {content}
          <StripDemo home={settings.homeStation} target={plan.target} />
        </div>
      );
    }
  } else if (kind === 'ride' && plan.kind === 'ride') {
    // 평소 아침 열차가 떠난 뒤 — 갈아탈 열차·회사 도착(12/23 우댕 「갈아탈 열차가 나와야」)
    const kp = kstParts(effNow);
    content = (
      <CommuteRideCard
        ride={plan.ride}
        nowMin={kp.hour * 60 + kp.minute + effNow.getUTCSeconds() / 60}
        train={plan.train}
        missedNext={plan.missedNext}
        onToggle={toggle}
        onOpenSettings={openSettings}
        {...missedFor(plan.train)}
      />
    );
  } else if (kind === 'evening' && hasHomeLegs && timetable) {
    // 퇴근 갈아타기(12/23 우댕 「퇴근길 갈아타기도 진행해」) — 회사에서 몇 시까지 나서면 어느 열차, 나온 뒤엔 「지금쯤」
    const homeName = settings.homeStation ?? '';
    const firstNote = (r: { steps: { approx: boolean; line: string }[] }) =>
      r.steps[0]?.approx ? `${r.steps[0].line || '첫 구간'}은 짐작 시각` : '';
    if (leftMin !== null) {
      content = homeRide && effMin < homeRide.end ? (
        <CommuteRideCard
          ride={homeRide}
          nowMin={effMin}
          label="퇴근길 · 집 가는 중"
          ariaLabel="퇴근길 갈아타기 안내"
          note={[`${homeName} ${fmtMin(homeRide.end)} 도착`, firstNote(homeRide)].filter(Boolean).join(' · ')}
          row={me === '꼼이' ? <UndoRow text={`${fmtMin(leftMin)}에 회사에서 나왔어요`} onUndo={() => writeLeft(null)} /> : undefined}
          onToggle={toggle}
          onOpenSettings={openSettings}
        />
      ) : (
        <OneLine
          text={homeRide ? `${homeName} ${fmtMin(homeRide.end)} 도착 · 오늘 퇴근길 끝` : '퇴근길을 계산하지 못했어요'}
          action={me === '꼼이' ? '되돌리기' : undefined}
          onClick={me === '꼼이' ? () => writeLeft(null) : undefined}
        />
      );
    } else {
      const hp = homePlan(settings, timetable, effMin);
      if (!hp) {
        content = <OneLine text="오늘 남은 퇴근 열차가 없어요" />;
      } else {
        const g = hp.ride.steps[hp.ride.steps.length - 1];
        const ng = hp.next ? hp.next.steps[hp.next.steps.length - 1] : null;
        const minsLeft = Math.max(0, Math.floor(hp.deadline - effMin + 1e-6));
        content = (
          <CommuteRideCard
            ride={hp.ride}
            nowMin={effMin}
            cur={-1}
            label="퇴근길 · 지금 나서면"
            ariaLabel="퇴근길 갈아타기 안내"
            head={
              <>
                <p className="break-keep text-[19px] font-bold leading-snug text-[var(--sd-ink)] tabular-nums">
                  <span className="text-[28px] leading-none tracking-tight">{fmtMin(hp.deadline)}</span>까지 나서요
                  <span className="ml-1.5 text-[14px] font-semibold text-[var(--sd-muted)]">{minsLeft <= 1 ? '곧' : `${minsLeft}분 남음`}</span>
                </p>
                <p className="break-keep text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                  {g.from} {fmtMin(g.dep)} {g.line} · {homeName} {fmtMin(hp.ride.end)} 도착
                </p>
              </>
            }
            note={[
              hp.next && ng ? `늦으면 ${fmtMin(ng.dep)} 열차 · ${homeName} ${fmtMin(hp.next.end)} 도착` : null,
              firstNote(hp.ride) || null,
            ].filter(Boolean).join(' · ')}
            actions={me === '꼼이' ? <LeftButton onClick={() => writeLeft({ day: dayKey, at: toHms(effMin) })} /> : undefined}
            onToggle={toggle}
            onOpenSettings={openSettings}
          />
        );
      }
    }
  } else if (kind === 'evening') {
    const v = eveningView(settings, live, effNow, timetable);
    content = 'line' in v
      ? <OneLine text={v.line} action={openEvening ? '접기' : undefined} onClick={openEvening ? () => setOpenEvening(false) : undefined} />
      : <CommuteCardHelper
          phase="evening" source="live"
          stationName={settings.eveningStation || '갈아타는 역'} directionLabel="집 방향"
          {...v.props}
          {...timerFor('evening', v.props.depMin)}
          onToggle={toggle}
          onOpenSettings={openSettings}
          onOpenItx={() => window.open(ITX_URL, '_blank', 'noopener')}
        />;
  } else if (plan.kind === 'off' && me === '꼼이') {
    content = <OneLine text={plan.text} action="다시 켜기" onClick={() => toggleOff(plan.ymd, false)} />;
  } else if (plan.kind === 'line' && me === '꼼이') {
    content = <OneLine text={plan.text} action={plan.expandable ? plan.action ?? '보기' : undefined}
      onClick={plan.expandable ? () => setOpenEvening(true) : undefined} />;
  }

  if (place === 'grid') {
    // 밤 「남은 열차」(막차까지)는 아래 칸에서도 펼칠 수 있게 — 입구 카드 아래 줄이 「내일 …」 이라 글은 겹치지 않게 따로
    const lateOpen = !showsHere && me === '꼼이' && plan.kind === 'line' && plan.expandable && plan.action
      ? <OneLine text="늦은 퇴근이면 열어 보세요" action={plan.action} onClick={() => setOpenEvening(true)} />
      : null;
    return (
      <div className="flex flex-col gap-4">
        <KkomTxCard />
        {showsHere ? content : lateOpen}
        {confirmMissed}
      </div>
    );
  }
  return (
    <>
      {content}
      {sheet}
      {confirmMissed}
    </>
  );
}
