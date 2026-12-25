'use client';
// 홈 「출퇴근 열차」 카드 — 계산은 lib/commute.ts, 그림은 CommuteCards(제미나이 시안 C 판단 도우미형).
//  · 꼼이: 아침엔 「7:43에 나가요」 카드, 저녁엔 갈아타는 역 실시간, 그 밖의 평일엔 한 줄, 주말·공휴일엔 없음.
//  · 우댕: 아침엔 「7:43에 출발하면 돼요 · 목표 7:58」 한 줄(누르면 카드), 저녁엔 같은 카드, 나머진 안 보임.
//    꼼TX 띠(진짜 열차 위치)가 뜨는 동안은 한 줄 대신 보드 카드를 저절로 펼친다 — 단추·종 없이 보기만(12/24 「내 화면에도」).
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
//  · 꼼TX 2차(우댕 12/23 시안 3안 「환승 보드형」): 아침·출근 갈아타기·퇴근 갈아타기 카드를 KkomTxBoard 로 —
//    배지 · 큰 문장 · (실시간 띠) · 노선 색 막대 · 단추 둘. 카드를 누르면 「꼼TX 상세」(구간 순서·놓쳤을 때 다음 열차·근거·설정).
//    시간표 갈아타기 칸이 없을 때의 저녁 실시간 카드는 예전 CommuteCardHelper 그대로.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Settings2, TrainFront, ChevronRight } from 'lucide-react';
import { CommuteCardHelper, SwapRow, UdaengDriveLine, UndoRow, type CommuteCardProps, type SwapInfo } from './CommuteCards';
import { lazyPart } from '@/lib/lazyPart';
import { feedback } from '@/lib/feedback';
import { QUEUED_TEXT } from '@/lib/slowWrite';
import { BoardButton, KkomTxBoardCard, KkomTxDetailSheet, type BoardCardProps, type BoardLeg, type SheetAlt } from './KkomTxBoard';
import KkomTxCard, { COMMUTE_SETTINGS_EVENT } from './KkomTxCard';
import { PREVIEWS, PREVIEW_SETTINGS, previewNowOf, previewTtOf, type Preview } from './commutePreview';
import {
  commuteDayAhead, commuteDayKey, etaMinOf, kstToday, isCommuteRush, fmtMin, matchDelay, median, morningChoices, morningItxTimes, morningTarget, planCommute, ridingStops, runsOf,
  eveningRide, homePlan, leftToday, morningRide, nextMorningRun, toHms, toMin, toMinSec, useCommuteSettings, withMissed,
  COMMUTE_DEFAULT, LOCAL_MIN_PER_STOP, ITX_MIN_PER_STOP,
  type CommuteLeft, type CommuteMissed, type CommuteSettings, type CommuteTimer, type CommuteTimetable, type LiveResp, type LiveTrain,
  type MorningRide, type RideStep,
} from '@/lib/commute';
import { CommuteMissedConfirm } from './CommuteMissedConfirm';
import { isDemo } from '@/lib/demo';
import { kstParts } from '@/lib/kst';
import { stripDemoSteps, stripStations, type PosResp, type PosTrain } from '@/lib/commuteStrip';
import { buildTrainLive, lineFor, pickMine, trainSpot, type MineHit, type TrainLiveFields } from '@/lib/commuteTrainLive';
import { TrainStripCard } from './TrainStripCard';

// 설정 창은 홈이 뜬 뒤에 받는다(12/25 속도)
const CommuteSettingsSheet = lazyPart(() => import('./CommuteSettingsSheet'));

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
/** 띠 모양 — 안티그래비티 시안 B(기본)·A(?strip=a, 잠금화면 그대로) */
function useStripVariant(): 'a' | 'b' {
  const [v, setV] = useState<'a' | 'b'>('b');
  useEffect(() => { if (new URLSearchParams(window.location.search).get('strip') === 'a') setV('a'); }, []);
  return v;
}

/** 잠금화면과 같은 값(buildTrainLive)으로 앱 안 띠를 그린다 */
function stripOf(f: TrainLiveFields, basis: string, stale: boolean, variant: 'a' | 'b') {
  return (
    <TrainStripCard
      stations={f.trStations}
      myIndex={f.trMy}
      pos={f.trPos}
      big={f.trBig}
      minText={f.trMin !== null ? `약 ${f.trMin}분 뒤` : null}
      caption={f.trTitle}
      late={f.trLate === true}
      detail={f.trDetail ?? ''}
      basis={basis}
      stale={stale}
      variant={variant}
    />
  );
}

/** 지금 잠금화면 칸(/api/commute?tr=) — 앱 안에도 같은 띠 + 따라가는 열차가 떠났는지 */
type TrNow = {
  fields: TrainLiveFields | null;
  xfer: { legDep: number; departedAt: number | null; done: boolean } | null;
  eve: { leave: number; p: Record<string, { legDep: number; departedAt: number | null; done: boolean } | null> } | null;
};
async function trAuthHeader(): Promise<Record<string, string>> {
  const { getClientAuth } = await import('@/lib/auth');
  const auth = getClientAuth();
  await auth.authStateReady();
  const user = auth.currentUser;
  return user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {};
}
function trStripOf(t: { resp: TrNow; at: number } | null, variant: 'a' | 'b') {
  const f = t?.resp.fields;
  if (!f || !f.trStations?.length) return null;
  const at = typeof f.trAt === 'number' ? f.trAt : null;
  const stale = Date.now() - t.at > 90_000 || (at !== null && Date.now() - at > 270_000);
  return stripOf(f, at !== null ? `${fmtMin(kstToday(new Date(at)).min)} 기준` : '잠금화면과 같은 값', stale, variant);
}

/** 시연 띠(?commute=live) — 띠 첫 역부터 내 역까지 가짜 열차가 한 칸씩. &strip=delay 3분 늦음 · stale 끊김 · a 시안 A */
function StripDemo({ home, dep, who }: { home: string; dep: number; who: 'kkomi' | 'udaeng' }) {
  const win = stripStations(home, true);
  const variant = useStripVariant();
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
  const st = mode === 'stale' ? steps[Math.max(0, n - 4)] : steps[Math.min(step, n - 1)];
  const line = lineFor(true);
  const me = line.indexOf(home);
  const train: PosTrain = { trainNo: 'demo', at: st.at, status: st.status, towardSeoul: true, dest: '', express: false };
  const spot = trainSpot(line, me, train);
  if (!spot) return null;
  // 시연 시각 = 그 자리에서 제때(또는 3분 늦게) 닿도록 거꾸로 맞춤
  const nowMin = dep - spot.eta + (mode === 'delay' ? 3 : 0);
  const mine: MineHit = { train, spot, expected: nowMin + spot.eta };
  const f = buildTrainLive({ who, nowMs: Date.now(), nowMin, dep, leaveAt: dep - 12, nextDep: null, home, towardSeoul: true, mine, untilMs: 0 });
  return stripOf(f, '시연 화면', mode === 'stale', variant);
}

/**
 * 아침 꼼TX 띠 — 진짜 열차 위치(/api/commute?pos=up). 잠금화면 칸과 같은 열차(서버가 따라가는 열차 번호 → 없으면 시각이 맞는 열차)를
 * 같은 계산(buildTrainLive)으로 — 12/24 우댕 「잠김화면이 이해하기 편하긴 해」. 탈 열차를 못 찾으면 띠 없이 시간표 카드 그대로.
 */
function morningPosStrip(
  pos: { resp: PosResp; at: number } | null, home: string, dep: number, nowMin: number,
  who: 'kkomi' | 'udaeng', leaveAt: number, nextDep: number | null, variant: 'a' | 'b',
) {
  const r = pos?.resp;
  if (!pos || !r || !r.configured) return null;
  const line = lineFor(true);
  const me = line.indexOf(home);
  if (me < 0) return null;
  const trains = r.trains ?? (r.train ? [r.train] : []);
  const mine = pickMine(trains, line, me, nowMin, dep, r.track?.trainNo ?? null);
  if (!mine) return null;
  // 끊김 = 화면이 1분 반 넘게 새 값을 못 받았을 때만(열차 쪽 ageSec 은 역 사이를 달리는 동안 늘 커져 쓰지 않는다)
  const age = Math.round((Date.now() - pos.at) / 1000);
  const stale = !r.ok || age > 90;
  const f = buildTrainLive({ who, nowMs: Date.now(), nowMin, dep, leaveAt, nextDep, home, towardSeoul: true, mine, untilMs: 0 });
  return { live: !stale, node: stripOf(f, `${fmtMin(nowMin - age / 60)} 기준`, stale, variant) };
}

// ─── 꼼TX 2차 보드 카드 도우미 ───────────────────────────────────────
const toLegs = (steps: RideStep[], cur: number): BoardLeg[] =>
  steps.map((x, i) => ({ ...x, state: i < cur ? 'done' : i === cur ? 'now' : 'next' }));
const tA = (m: number, approx: boolean) => `${approx ? '약 ' : ''}${fmtMin(m)}`;
/** 타고 가는 중 — 지금 구간(시간표로 짐작)과 큰 문장 */
/**
 * 지금 구간 — 다음 열차가 떠나야 그 구간으로 넘어간다(12/24 우댕 「도착 전엔 안 바뀌는 거?」).
 * hold: 잠금화면 칸이 따라가는 열차가 아직 안 떠났으면 그 칸(step) 앞에 머물고, 출발은 그 열차 시각(dep)으로.
 */
type RideHold = { step: number; dep: number } | null;
function rideHead(ride: MorningRide, nowMin: number, hold: RideHold = null) {
  const { steps } = ride;
  let cur = 0;
  steps.forEach((x, i) => { if (i > 0 && nowMin >= x.dep) cur = i; });
  if (hold && hold.step > 0 && cur >= hold.step) cur = hold.step - 1;
  const last = steps[steps.length - 1];
  const nx0 = steps[cur + 1];
  const nx = nx0 && hold && hold.step === cur + 1 ? { ...nx0, dep: hold.dep, approx: false } : nx0;
  if (nx) {
    return {
      cur,
      headline: `${steps[cur].to}에서 ${fmtMin(nx.dep)}${nx.approx ? '쯤' : ''} 갈아타요`,
      sub: [nx.line || null, `${nx.to} 방향`, nx.alt !== undefined ? `놓치면 ${fmtMin(nx.alt)}` : null].filter(Boolean).join(' · '),
      arrive: `${last.to} 도착 ${tA(ride.end, last.approx)}`,
    };
  }
  return { cur, headline: `${last.to} 도착 ${tA(ride.end, last.approx)}`, sub: last.line ? `${last.line} 타고 가는 중` : '가는 중', arrive: undefined };
}
/** 아침 — 이 열차(dep) 다음 열차들을 탔을 때 갈아타기·회사 도착(상세 시트 「놓쳤을 때」) */
function morningAlts(s: CommuteSettings, tt: CommuteTimetable | null, dep: number, n = 3): SheetAlt[] {
  const out: SheetAlt[] = [];
  let at = dep;
  for (let i = 0; i < n; i++) {
    const nx = nextMorningRun(tt, at);
    if (!nx) break;
    const r = morningRide(s, tt, nx.dep);
    const tr = r?.steps[1];
    const last = r?.steps[r.steps.length - 1];
    out.push({
      dep: `${fmtMin(nx.dep)} 열차`,
      note: tr ? `${tr.from} ${tA(tr.dep, tr.approx)} 갈아타기` : undefined,
      arr: r && last ? `${last.to} ${tA(r.end, last.approx)}` : undefined,
    });
    at = nx.dep;
  }
  return out;
}
type DetailData = { legs: BoardLeg[]; alternatives: SheetAlt[]; altTitle?: string; basisLines: string[] };
const BASIS_TT = '경춘선·갈아탈 열차는 시간표 기준이에요(실시간이 들어오면 늦음도 같이 보여요)';
const BASIS_APPROX = '「짐작」 칸은 시간표가 없는 구간 — 평소 기다림·타는 시간으로 셈해요';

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
  // 우댕 화면 — 진짜 열차 띠가 뜨면 한 줄 대신 보드 카드를 저절로 펼친다(우댕 12/24 「내 화면에도 보이게」). 접으면 그날 아침은 다시 안 펼침.
  const [udaengHid, setUdaengHid] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [live, setLive] = useState<Live>(null);
  // 꼼TX 띠 — 아침 집 앞역으로 오는 진짜 열차 위치(실시간 키가 있을 때만 띄움)
  const [pos, setPos] = useState<{ resp: PosResp; at: number } | null>(null);
  const [trNow, setTrNow] = useState<{ resp: TrNow; at: number } | null>(null);
  const [previewSettings, setPreviewSettings] = useState<CommuteSettings>(PREVIEW_SETTINGS);
  // 미리보기 쉬는 날 — &commuteOff=1 이면 그때 「쉬기」가 가리키는 날을 쉬는 날로 시작
  const [previewOff, setPreviewOff] = useState<string[] | null>(null);
  // 「열차 놓쳤어요」 — 미리보기는 화면에서만, 확인 창은 누른 열차·바꿀 열차를 들고 뜬다
  const [previewMissed, setPreviewMissed] = useState<CommuteMissed | null>(null);
  const [askMissed, setAskMissed] = useState<{ from: string; to: string; dep: string } | null>(null);
  const [previewLeft, setPreviewLeft] = useState<CommuteLeft | null>(null);
  const [previewOffFlag, setPreviewOffFlag] = useState(false);
  const [obeyPlace, setObeyPlace] = useState(true);
  // 「꼼TX 상세」 시트 — 카드를 누르면 열린다(내용은 그때 카드와 같은 계산)
  const [detailOpen, setDetailOpen] = useState(false);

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
    const onVis = () => { if (document.visibilityState === 'visible') setNow(new Date()); };   // 다시 열면 바로 지금 시각으로
    document.addEventListener('visibilitychange', onVis);
    // 홈 아래 「꼼TX」 카드(KkomTxCard)를 누르면 이 시트를 연다
    const openSheet = () => setSheetOpen(true);
    if (place === 'top') window.addEventListener(COMMUTE_SETTINGS_EVENT, openSheet);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); window.removeEventListener(COMMUTE_SETTINGS_EVENT, openSheet); };
  }, [place]);

  const me = asKkomi ? '꼼이' : realMe;
  const stripVariant = useStripVariant();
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
  // 잠금화면 칸이 따라가는 열차가 아직 집 앞역을 안 떠났으면 시간표 시각이 지나도 아침 카드에 둔다(12/24 3분 늦은 날, 홈만 먼저 갈아탈 열차 안내)
  const track = pos && Date.now() - pos.at < 120_000 ? pos.resp.track ?? null : null;
  const holdDep = !preview && !demo && track && track.day === kstToday(effNow).ymd && !track.done && !track.departedAt ? track.dep : null;
  const plan = planCommute(settings, effNow, timetable, offDays, holdDep);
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

  // 아침 꼼TX 띠 — 탈 열차 30분 전부터 떠날 때까지, 화면이 보일 때만 20초마다(서버 20초 캐시·하루 1,000번 한도)
  const morningDep = plan.kind === 'morning' ? toMin(plan.target.padStart(5, '0')) : NaN;
  // 갈아타기로 막 넘어간 뒤 25분도 — 서버가 「아직 안 떠났어요」라고 하면 아침 카드로 되돌린다(앱을 늦게 연 날). 떠남·닫힘을 받으면 그만.
  const rideDep = plan.kind === 'ride' ? plan.ride.steps[0]?.dep ?? NaN : NaN;
  const released = Boolean(pos?.resp.track && (pos.resp.track.done || pos.resp.track.departedAt));
  const wantPos = !folded && showsHere && !preview && !demo && Boolean(home) && (
    (kind === 'morning' && Number.isFinite(morningDep) && effMin >= morningDep - 30 && effMin < morningDep + 25)
    || (kind === 'ride' && Number.isFinite(rideDep) && effMin < rideDep + 25 && !released));
  useEffect(() => {
    if (!wantPos) { setPos(null); return; }
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(`/api/commute?pos=up&home=${encodeURIComponent(home)}`, { cache: 'no-store' });
        const j = (await r.json()) as PosResp;
        // 서버가 잠깐 실패하면 마지막 열차 자리를 흐리게(끊김) 남겨 둔다
        if (!stop) setPos((p) => (j.ok || !p?.resp.train ? { resp: j, at: Date.now() } : { ...p, resp: { ...p.resp, ok: false } }));
      } catch {
        if (!stop) setPos((p) => (p ? { ...p, resp: { ...p.resp, ok: false } } : null));
      }
    };
    void load();
    const id = window.setInterval(load, 20_000);
    const onVis = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [wantPos, home]);

  // 출근 갈아타기·퇴근길 — 잠금화면 칸 값(서울시 호출 없음, RTDB 만)을 30초마다. 화면이 보일 때만.
  const wantTr = !folded && showsHere && !preview && !demo && (kind === 'ride' || (kind === 'evening' && hasHomeLegs));
  const trWho = me === '꼼이' ? 'kkomi' : 'udaeng';
  useEffect(() => {
    if (!wantTr) { setTrNow(null); return; }
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(`/api/commute?tr=${trWho}`, { cache: 'no-store', headers: await trAuthHeader() });
        if (!r.ok) return;
        const j = (await r.json()) as TrNow;
        if (!stop) setTrNow({ resp: j, at: Date.now() });
      } catch { /* 끊기면 마지막 값을 흐리게 */ }
    };
    void load();
    const id = window.setInterval(load, 30_000);
    const onVis = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [wantTr, trWho]);
  const trStrip = trStripOf(trNow, stripVariant);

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
            const r = await save(next);
            setSaving(false);
            if (r === 'failed') { feedback('저장을 못 했어요. 다시 해 주세요', 'error'); return; }
            setSheetOpen(false);
            if (r === 'queued') feedback(QUEUED_TEXT, 'info');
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

  // 설정 시트는 위쪽(top) 하나만 그린다 — 아래 칸 카드에서 누르면 신호로 위쪽에 열어 달라고
  const openSettings = () => {
    if (place === 'top') setSheetOpen(true);
    else window.dispatchEvent(new Event(COMMUTE_SETTINGS_EVENT));
  };
  const boardOpen = () => setDetailOpen(true);
  let detail: DetailData | null = null;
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
  // 누른 순간의 시각으로 — 화면의 now 는 30초마다라, 앱을 다시 연 직후엔 한참 전 시각일 수 있다
  const leaveNow = () => {
    const at = preview ? effNow : new Date();
    const p = kstParts(at);
    writeLeft({ day: commuteDayKey(at), at: toHms(p.hour * 60 + p.minute + at.getUTCSeconds() / 60) });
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
    // 접어도 한 줄은 남긴다 — 우댕 화면에서 출근 갈아타기 카드를 접었더니 꼼TX 가 홈에서 통째로 사라졌다(12/24 「뭐 잘못 눌렀더니」)
    content = <OneLine text="열차 안내를 접어 뒀어요" action="보기" onClick={() => setFolded(false)} />;
  } else if (kind === 'morning' && plan.kind === 'morning') {
    // 시간표에서 그 열차의 정확한 출발(초까지). 설정 「3분 전 알림」이 그 열차를 이미 자동으로 맡으면 종은 「늘 켜짐」(누르면 설정).
    const tm = toMin(plan.target.padStart(5, '0'));
    const run = timetable ? runsOf([...timetable.morning, ...timetable.morningItx]).find((x) => Math.floor(x.dep) === tm) : undefined;
    const dep = run?.dep ?? tm;
    const auto = settings.preAlertOn && timetable ? morningTarget(settings, timetable) : null;
    const tf = timerFor('morning', dep);
    const bell: BoardCardProps['bell'] = me === '꼼이' && settings.pushOn && auto && Math.abs(auto.dep - dep) < 0.6
      ? { state: 'auto', onClick: openSettings }
      : tf.onTimer && tf.timerState ? { state: tf.timerState, onClick: tf.onTimer } : undefined;
    const mf = missedFor(plan.target);
    const mr = timetable ? morningRide(settings, timetable, dep) : null;
    const last = mr?.steps[mr.steps.length - 1];
    const drive = `차 ${settings.driveMin}분 · 여유 ${settings.bufferMin}분`;
    const toTrain = Math.max(0, Math.floor(dep - effMin + 1e-6));
    const legs = mr ? toLegs(mr.steps, 0) : [];
    const who = me === '꼼이' ? 'kkomi' : 'udaeng';
    const nextDep = timetable ? runsOf(timetable.morning).find((x) => x.dep > dep + 0.5)?.dep ?? null : null;
    const real = preview === 'live' ? null : morningPosStrip(pos, home, dep, effMin, who, dep - (settings.driveMin + settings.bufferMin), nextDep, stripVariant);
    const strip = preview === 'live' && settings.homeStation ? <StripDemo home={settings.homeStation} dep={dep} who={who} /> : real?.node;
    detail = {
      legs,
      alternatives: morningAlts(settings, timetable, dep),
      altTitle: `${plan.target} 열차를 놓치면`,
      basisLines: [
        plan.leaveAt ? `나갈 시각 ${plan.leaveAt} = ${plan.target} 열차 − ${drive.replace(' · ', ' − ')}` : `${plan.target} 열차까지 ${toTrain}분`,
        BASIS_TT,
        ...(mr?.steps.some((x) => x.approx) ? [BASIS_APPROX] : []),
      ],
    };
    const board = (
      <KkomTxBoardCard
        ariaLabel="아침 열차 안내"
        basis={preview === 'live' || real?.live ? 'live' : 'timetable'}
        headline={plan.leaveAt ? `${plan.leaveAt}에 나가요` : `${plan.target} 열차예요`}
        sub={plan.leaveAt
          ? `${plan.target} 열차 · ${drive}`
          : mf.swap ? `오늘만 바꾼 열차 · ${toTrain}분 뒤 출발`
          : plan.missed ? `${plan.missed} 열차를 놓쳤으면 · ${toTrain}분 뒤 출발`
          : effMin >= dep ? '시간표보다 늦게 오는 중 · 아직 안 떠났어요'
          : `나갈 시각이 지났어요 · ${toTrain}분 뒤 출발`}
        nextLine={[mr && last ? `${last.to} 도착 ${tA(mr.end, last.approx)}` : null, plan.later ? `다음 열차 ${plan.later}` : null].filter(Boolean).join(' · ') || undefined}
        strip={strip}
        legs={legs}
        bell={bell}
        rows={mf.swap ? <SwapRow swap={mf.swap} /> : undefined}
        actions={[
          mf.onMissed ? <BoardButton key="missed" label="열차 놓쳤어요" icon="skip" primary onClick={mf.onMissed} /> : null,
          // 「오늘 쉬기」 — 꼼이 화면만(연차·재택 날 그날 열차 알림 끄기, 자정 지나면 저절로 다시 켜짐)
          me === '꼼이' && dayAhead?.label === '오늘' ? <BoardButton key="off" label="오늘 열차 쉬기" icon="off" onClick={() => toggleOff(dayAhead.ymd, true)} /> : null,
        ].filter((x): x is React.JSX.Element => x !== null)}
        onCollapse={me === '우댕' ? () => { setUdaengOpen(false); if (strip) setUdaengHid(true); } : toggle}
        onOpen={boardOpen}
      />
    );
    content = me === '우댕' && plan.leaveAt && !udaengOpen && !(strip && !udaengHid)
      ? <UdaengDriveLine departAt={plan.leaveAt} targetTime={plan.target} onOpen={() => setUdaengOpen(true)} />
      : board;
  } else if (kind === 'ride' && plan.kind === 'ride') {
    // 평소 아침 열차가 떠난 뒤 — 갈아탈 열차·회사 도착(12/23 우댕 「갈아탈 열차가 나와야」)
    // 갈아탈 열차가 아직 안 떠났으면 그 열차 앞에 머문다(잠금화면 칸이 따라가는 열차)
    const xf = trNow?.resp.xfer;
    const h = rideHead(plan.ride, effMin, xf && !xf.done && !xf.departedAt ? { step: 1, dep: xf.legDep } : null);
    const mf = missedFor(plan.train);
    const legs = toLegs(plan.ride.steps, h.cur);
    detail = {
      legs,
      alternatives: morningAlts(settings, timetable, plan.ride.steps[0].dep),
      altTitle: `${plan.train} 열차를 놓쳤으면`,
      basisLines: [`${plan.train} 열차를 탔다고 보고 시간표로 지금 구간을 짚어요`, BASIS_TT, ...(plan.ride.steps.some((x) => x.approx) ? [BASIS_APPROX] : [])],
    };
    content = (
      <KkomTxBoardCard
        ariaLabel="출근길 갈아타기 안내"
        basis={trStrip ? 'live' : 'timetable'}
        headline={h.headline}
        sub={h.sub}
        nextLine={[h.arrive, plan.missedNext && !mf.swap ? `놓쳤으면 다음 ${plan.missedNext}` : null].filter(Boolean).join(' · ') || undefined}
        strip={trStrip ?? undefined}
        legs={legs}
        rows={mf.swap ? <SwapRow swap={mf.swap} /> : undefined}
        actions={mf.onMissed ? [<BoardButton key="missed" label="열차 놓쳤어요" icon="skip" primary onClick={mf.onMissed} />] : []}
        onCollapse={toggle}
        onOpen={boardOpen}
      />
    );
  } else if (kind === 'evening' && hasHomeLegs && timetable) {
    // 퇴근 갈아타기(12/23 우댕 「퇴근길 갈아타기도 진행해」) — 회사에서 몇 시까지 나서면 어느 열차, 나온 뒤엔 「지금쯤」
    const homeName = settings.homeStation ?? '';
    const evBasis = (r: MorningRide) => [
      `${r.steps[0]?.line || '첫 구간'}(회사 → 첫 역)은 걷는 시간 + 평소 기다림으로 짐작해요`,
      BASIS_TT,
      ...(r.steps.slice(1).some((x) => x.approx) ? [BASIS_APPROX] : []),
    ];
    if (leftMin !== null) {
      if (homeRide && effMin < homeRide.end) {
        // 잠금화면 칸이 따라가는 열차 중 아직 안 떠난 첫 칸 앞에 머문다(같은 「나온 시각」으로 짠 것만)
        const ev = trNow?.resp.eve;
        let hold: RideHold = null;
        if (ev && Math.abs(ev.leave - leftMin) < 0.5) {
          for (let i = 1; i < homeRide.steps.length; i++) {
            const x = ev.p[`p${i}`];
            if (x && !x.done && !x.departedAt) { hold = { step: i, dep: x.legDep }; break; }
          }
        }
        const h = rideHead(homeRide, effMin, hold);
        const legs = toLegs(homeRide.steps, h.cur);
        const g = homeRide.steps[homeRide.steps.length - 1];
        detail = {
          legs,
          alternatives: g.alt !== undefined ? [{ dep: `${fmtMin(g.alt)} 경춘선`, note: `${g.from}에서 다음 열차` }] : [],
          altTitle: `${fmtMin(g.dep)} 경춘선을 놓치면`,
          basisLines: [`${fmtMin(leftMin)}에 회사에서 나왔다고 보고 시간표로 지금 구간을 짚어요`, ...evBasis(homeRide)],
        };
        content = (
          <KkomTxBoardCard
            ariaLabel="퇴근길 갈아타기 안내"
            basis={trStrip ? 'live' : 'timetable'}
            headline={h.headline}
            sub={h.sub}
            nextLine={h.arrive ?? undefined}
            strip={trStrip ?? undefined}
            legs={legs}
            bell={(() => { const tf = timerFor('evening', g.dep); return tf.onTimer && tf.timerState ? { state: tf.timerState, onClick: tf.onTimer } : undefined; })()}
            rows={me === '꼼이' ? <UndoRow text={`${fmtMin(leftMin)}에 회사에서 나왔어요`} onUndo={() => writeLeft(null)} /> : undefined}
            onCollapse={toggle}
            onOpen={boardOpen}
          />
        );
      } else {
        content = (
          <OneLine
            text={homeRide ? `${homeName} ${fmtMin(homeRide.end)} 도착 · 오늘 퇴근길 끝` : '퇴근길을 계산하지 못했어요'}
            action={me === '꼼이' ? '되돌리기' : undefined}
            onClick={me === '꼼이' ? () => writeLeft(null) : undefined}
          />
        );
      }
    } else {
      const hp = homePlan(settings, timetable, effMin);
      if (!hp) {
        content = <OneLine text="오늘 남은 퇴근 열차가 없어요" />;
      } else {
        const g = hp.ride.steps[hp.ride.steps.length - 1];
        const ng = hp.next ? hp.next.steps[hp.next.steps.length - 1] : null;
        const minsLeft = Math.max(0, Math.floor(hp.deadline - effMin + 1e-6));
        const legs = toLegs(hp.ride.steps, 0);
        // 늦어지면 — 그다음 경춘선들을 타려면 몇 시까지 나서면 되는지
        const alts: SheetAlt[] = [];
        let from = hp.deadline + 1;
        for (let i = 0; i < 3; i++) {
          const np = homePlan(settings, timetable, from);
          if (!np) break;
          const ng2 = np.ride.steps[np.ride.steps.length - 1];
          alts.push({ dep: `${fmtMin(np.deadline)}까지`, note: `${ng2.from} ${fmtMin(ng2.dep)} 경춘선`, arr: `${homeName} ${fmtMin(np.ride.end)}` });
          from = np.deadline + 1;
        }
        detail = { legs, alternatives: alts, altTitle: '늦게 나서면', basisLines: [`${fmtMin(hp.deadline)}까지 나서면 ${g.from} ${fmtMin(g.dep)} 경춘선을 탈 수 있어요`, ...evBasis(hp.ride)] };
        const tf = timerFor('evening', g.dep);
        content = (
          <KkomTxBoardCard
            ariaLabel="퇴근길 갈아타기 안내"
            basis="timetable"
            strip={trStrip ?? undefined}
            headline={`${fmtMin(hp.deadline)}까지 나서요`}
            sub={`${minsLeft <= 1 ? '곧' : `${minsLeft}분 남음`} · ${g.from} ${fmtMin(g.dep)} → ${homeName} ${fmtMin(hp.ride.end)}`}
            nextLine={hp.next && ng ? `늦으면 ${fmtMin(ng.dep)} 경춘선 · ${homeName} ${fmtMin(hp.next.end)} 도착` : undefined}
            legs={legs}
            bell={tf.onTimer && tf.timerState ? { state: tf.timerState, onClick: tf.onTimer } : undefined}
            actions={me === '꼼이' ? [<BoardButton key="left" label="회사에서 나왔어요" icon="door" primary onClick={leaveNow} />] : []}
            onCollapse={toggle}
            onOpen={boardOpen}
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

  const detailSheet = (
    <KkomTxDetailSheet
      open={detailOpen && detail !== null}
      onClose={() => setDetailOpen(false)}
      legs={detail?.legs ?? []}
      alternatives={detail?.alternatives ?? []}
      altTitle={detail?.altTitle}
      basisLines={detail?.basisLines ?? []}
      onOpenSettings={() => { setDetailOpen(false); openSettings(); }}
    />
  );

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
        {showsHere && detailSheet}
      </div>
    );
  }
  return (
    <>
      {content}
      {sheet}
      {confirmMissed}
      {detailSheet}
    </>
  );
}
