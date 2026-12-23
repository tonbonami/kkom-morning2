// 꼼TX 잠금화면 열차 칸 보내기 — /api/notify-commute(1분 크론)가 부른다. 값 계산은 lib/commuteTrainLive.ts.
//  · 우댕 12/24 「잠금화면에도 실시간 열차 뜨게」 「꼼이 화면 뿐 아니라 내 화면에도」 → 두 폰(kkomi·udaeng) 다.
//  · 언제: 평일 아침 탈 열차(카드와 같은 planCommute 의 morning) 30분 전부터 — 위치가 아직 없으면 「7:35 예정」으로 시작(듀엣:
//    마석에서 처음 떠나는 열차는 6정거장 밖에 있던 적이 없어 늦게 뜸). 열차가 집 앞역을 떠나는 걸 보면 「열차가 떠났어요」
//    1분 남짓 뒤 닫는다. 열차를 못 찾으면 출발 3분 뒤, 아무리 늦어도 출발 25분 뒤 닫는다.
//  · 처음 한 번만 원격 시작(소리 없이). 꼼이가 밀어서 지우면 그 열차 동안은 다시 안 띄운다(「놓쳤어요」로 열차가 바뀌면 새로).
//  · 바뀐 게 있으면 바로, 없어도 2분마다 한 번 다시 보낸다(stale 4.5분 — 끊기면 칸이 스스로 회색 「열차 소식 없음」).
//  · 옛 빌드엔 안 보낸다 — 새 빌드가 caps 에 'train' 을 실어 liveActivityCaps/{key}.train 을 켠다.
import { adminRtdb } from '@/lib/firebaseAdmin';
import { deliverLiveActivity } from '@/lib/apns';
import { hasNonMissionContent, loadMergedLiveActivityState } from '@/lib/liveActivity';
import { fetchCommutePosition, fetchLineArrivals } from '@/lib/commuteLive.server';
import {
  chainLegs, eveningRide, GYEONGCHUN_ORDER, kstToday, planCommute, runsOf, toMin, type CommuteSettings, type CommuteTimetable,
} from '@/lib/commuteLine';
import {
  buildTrainLive, buildTransferLive, lineFor, pickMine, pickXfer, planRunFor, subwayIdOf, TR_CLEAR, trainSig, trainSpot, xferHead, xferStops,
  type ArrTrain, type TrainLiveFields, type TrainWho,
} from '@/lib/commuteTrainLive';

const KEYS: TrainWho[] = ['kkomi', 'udaeng'];
const LEAD_MIN = 30;
const HEARTBEAT_MS = 110_000;
const STALE_SEC = 270;

type Track = { day: string; dep: number; itx?: boolean; trainNo?: string | null; lastStops?: number | null; departedAt?: number | null; done?: boolean };
type Sig = { key?: string; sig?: string; at?: number; ended?: string };

export type TrainLiveResult = Record<string, unknown>;

export async function syncTrainLive(
  s: CommuteSettings, tt: CommuteTimetable | null, offDays: string[], now: Date,
  opts: { dry?: boolean; /** 시험(dry)만: 첫 열차를 이미 탔다고 치기 — 떠난 시각(분) */ fakeBoard?: number | null } = {},
): Promise<TrainLiveResult> {
  if (!s.enabled || !s.homeStation || !tt) return { skip: 'no settings' };
  const root = adminRtdb();
  if (!root) return { skip: 'no admin' };
  const t = kstToday(now);
  const nowMs = now.getTime();
  const nowMin = t.min + (Math.floor(nowMs / 1000) % 60) / 60;
  const trackRef = root.ref('pushMeta/kkomi/trTrack');
  let prev = ((await trackRef.get()).val() as Track | null) ?? null;
  if (opts.dry && typeof opts.fakeBoard === 'number') {
    // 시험: 그 시각 이전 마지막 아침 열차를 탔다고 친다(실제 기록은 안 건드림)
    const r = runsOf(tt.morning).filter((x) => x.dep <= opts.fakeBoard! + 0.01).pop();
    if (r) prev = { day: t.ymd, dep: r.dep, done: true, departedAt: nowMs - (t.min - opts.fakeBoard!) * 60_000 } as Track;
  }
  const stored = prev && prev.day === t.ymd && !prev.done ? prev : null;

  // 탈 열차 — 홈 카드와 같은 계산(놓쳤어요로 바꾼 열차 포함). 평소 열차를 다 놓친 뒤의 「다음 열차」는 자동으로 안 띄운다.
  const plan = planCommute(s, now, tt, offDays);
  const planRun = planRunFor(plan, tt);

  let dep: number | null = null;
  let fresh = false;
  // 이미 닫은 열차(떠남을 봤거나 시간이 다 됨)는 같은 아침에 다시 안 띄운다
  const doneSame = Boolean(prev && prev.day === t.ymd && prev.done && planRun && Math.abs(prev.dep - planRun.dep) < 0.1);
  if (planRun && !doneSame && (!stored || Math.abs(stored.dep - planRun.dep) > 0.1) && nowMin >= planRun.dep - LEAD_MIN) {
    dep = planRun.dep; fresh = true;
  } else if (stored) {
    dep = stored.dep;
  }
  if (dep === null) {
    // 첫 열차를 닫은 뒤 — 출근 갈아타기 첫 칸이 있으면 「갈아탈 열차」(12/24 우댕 「갈아탈 때도 띄워」)
    //  · 떠남을 못 봤어도(위치 끊김) 그 열차 칸을 열었던 날이면 시간표대로 이어 간다. 쉬는 날·저녁엔 안 한다.
    if (prev && prev.day === t.ymd && prev.done && plan.kind === 'ride') return { xfer: await syncTransferLive(root, s, tt, prev, now, opts) };
    return { skip: 'no window', plan: plan.kind };
  }
  const track: Track = fresh || !stored ? { day: t.ymd, dep } : { ...stored };
  const itx = planRun && Math.abs(planRun.dep - dep) < 0.1 ? planRun.itx : Boolean(stored?.itx);
  track.itx = itx;
  const startKey = `${t.ymd}-${Math.round(dep * 10)}`;

  // 열차 위치(20초 캐시)
  const pos = await fetchCommutePosition(s.homeStation, true, itx ? 'only' : false);
  const line = lineFor(true);
  const me = line.indexOf(s.homeStation);
  const mine = pos.ok && pos.trains ? pickMine(pos.trains, line, me, nowMin, dep, track.trainNo) : null;

  // 떠났나 — 따라가던 열차가 내 역 가까이(2정거장 안) 있었는데 이제 오는 열차 목록에 없다(1분 크론 사이에 지나칠 수 있어 2)
  let departed = Boolean(track.departedAt);
  if (!departed && pos.ok && track.trainNo && (track.lastStops ?? 99) <= 2 && !(pos.trains ?? []).some((x) => x.trainNo === track.trainNo)) {
    departed = true;
    track.departedAt = nowMs;
  }
  if (mine && !departed) {
    track.trainNo = mine.train.trainNo || null;
    track.lastStops = mine.spot.stops;
  }

  // 닫을 때
  const capMin = dep + 25;
  const end = (departed && track.departedAt && nowMs - track.departedAt >= 80_000)
    || nowMin >= capMin
    || (!mine && !departed && nowMin >= dep + 3);
  const nextDep = runsOf(tt.morning).find((x) => x.dep > dep! + 0.5)?.dep ?? null;
  const leaveAt = dep - (s.driveMin + s.bufferMin);

  const out: TrainLiveResult = { dep, itx, posOk: pos.ok, configured: pos.configured, mine: mine ? { no: mine.train.trainNo, at: mine.train.at, st: mine.train.status, stops: mine.spot.stops, eta: Math.round(mine.spot.eta * 10) / 10 } : null, departed, end };
  if (end) track.done = true;

  // 떠나는 걸 봤고 갈아타기 첫 칸이 있으면 칸을 닫지 않고 바로 「갈아탈 열차」로 넘긴다(잠금화면에서 칸이 사라졌다 다시 뜨지 않게)
  //  · 갈아탈 열차를 못 띄우면(시간표 칸 없음 등) 평소처럼 닫는다.
  let xfer: TrainLiveResult | null = null;
  if (end && departed && xferLegOf(tt)) {
    xfer = await syncTransferLive(root, s, tt, { ...track, done: true }, now, opts);
    if ('skip' in xfer) xfer = null;
  }
  const handover = Boolean(xfer);

  // 위치를 못 받았는데(서울시 오류) 이미 열차를 따라가던 중이면 보내지 않는다 — 칸이 4.5분 뒤 스스로 「소식 없음」이 된다
  const holdForError = !pos.ok && pos.configured && Boolean(track.trainNo) && !end;

  for (const who of KEYS) {
    const sigRef = root.ref(`pushMeta/${who}/trSig`);
    const caps = (await root.ref(`liveActivityCaps/${who}`).get()).val() as { train?: boolean } | null;
    if (!caps?.train) { out[who] = 'old build'; continue; }
    const last = ((await sigRef.get()).val() as Sig | null) ?? {};

    if (end && handover) { out[who] = 'hand over'; continue; }
    if (end) {
      if (last.key !== startKey || last.ended === startKey) { out[who] = 'nothing to end'; continue; }
      if (opts.dry) { out[who] = 'would end'; continue; }
      await root.ref(`liveActivityExtra/${who}`).update(TR_CLEAR);
      const state = await loadMergedLiveActivityState(who);
      const others = state && (hasNonMissionContent(state) || (typeof state.msnLeft === 'number' && state.msnLeft > 0));
      const ok = state ? await deliverLiveActivity(who, state, others ? { allowStart: false } : { endAtMs: nowMs, allowStart: false }).catch(() => false) : false;
      // 닫은 칸의 update 토큰으로 갈아탈 열차를 보내면 잠금화면에 안 뜬다 → 지워서 다음엔 새로 띄우게(공기 알림과 같은 방식)
      if (ok && !others) await root.ref(`liveActivityTokens/${who}`).remove().catch(() => {});
      await sigRef.set({ ...last, ended: startKey, at: nowMs });
      out[who] = { ended: ok, kept: Boolean(others) };
      continue;
    }
    if (holdForError) { out[who] = 'hold (position error)'; continue; }

    const fields: TrainLiveFields = buildTrainLive({
      who, nowMs, nowMin, dep, leaveAt, nextDep, home: s.homeStation, towardSeoul: true, mine: departed ? null : mine,
      departed, untilMs: nowMs + (departed ? 150_000 : 10 * 60_000),
    });
    const sig = trainSig(fields);
    const first = last.key !== startKey;
    if (!first && last.ended === startKey) { out[who] = 'ended'; continue; }
    const due = first || last.sig !== sig || nowMs - (last.at ?? 0) >= HEARTBEAT_MS;
    if (opts.dry) { out[who] = { first, due, fields }; continue; }
    if (!due) { out[who] = 'same'; continue; }

    await root.ref(`liveActivityExtra/${who}`).update(fields as unknown as Record<string, unknown>);
    const state = await loadMergedLiveActivityState(who);
    if (!state) { out[who] = 'no base state'; continue; }
    const alert = who === 'kkomi'
      ? { title: `꼼TX · ${fields.trDep} 열차`, body: fields.trNote ? `${fields.trBig} · ${fields.trNote}` : fields.trBig }
      : { title: '꼼이가 탈 열차', body: `${fields.trDep} 열차 · ${fields.trBig}` };
    // 처음 한 번만 원격 시작(소리 없이). 그 뒤엔 떠 있는 칸만 바꾼다 — 밀어서 지운 칸은 다시 안 띄움.
    const ok = await deliverLiveActivity(who, state, first
      ? { startAlert: alert, alertSound: false, staleInSec: STALE_SEC }
      : { allowStart: false, staleInSec: STALE_SEC }).catch(() => false);
    if (ok || !first) await sigRef.set({ key: startKey, sig, at: nowMs });
    out[who] = { delivered: ok, first, big: fields.trBig };
  }

  if (!opts.dry) await trackRef.set(track);
  if (xfer) out.xfer = xfer;
  return out;
}

// ─── 갈아탈 열차 · 퇴근 열차 ───────────────────────────────────────
type XTrack = { day: string; legDep: number; updn?: string | null; trainNo?: string | null; lastStops?: number | null; departedAt?: number | null; done?: boolean };
type Root = NonNullable<ReturnType<typeof adminRtdb>>;
type Arrivals = Awaited<ReturnType<typeof fetchLineArrivals>>;

/** 출근 갈아타기 첫 칸 — 시간표가 있는 칸만(짐작 칸은 실시간을 볼 열차가 없다) */
function xferLegOf(tt: CommuteTimetable) {
  const leg = tt.morningLegs?.[0];
  return leg && leg.runs.length && subwayIdOf(leg.line) ? leg : null;
}

/** 열차가 늦게 떠난 만큼(분) — 떠남은 1분 크론이 보므로 반 분 덜어 냄. 못 봤으면 0 */
function lateBy(departedAt: number | null | undefined, dep: number): number {
  if (!departedAt) return 0;
  const dt = kstToday(new Date(departedAt));
  return Math.max(0, dt.min + (Math.floor(departedAt / 1000) % 60) / 60 - dep - 0.5);
}

/** 잠금화면 열차 칸 닫기(두 폰) — 다른 소식이 남아 있으면 열차 칸만 비운다 */
async function endTrainCard(root: Root, startKey: string, nowMs: number, dry: boolean, out: TrainLiveResult) {
  for (const who of KEYS) {
    const sigRef = root.ref(`pushMeta/${who}/trSig`);
    const caps = (await root.ref(`liveActivityCaps/${who}`).get()).val() as { train?: boolean } | null;
    if (!caps?.train) { out[who] = 'old build'; continue; }
    const lastSig = ((await sigRef.get()).val() as Sig | null) ?? {};
    if (lastSig.key !== startKey || lastSig.ended === startKey) { out[who] = 'nothing to end'; continue; }
    if (dry) { out[who] = 'would end'; continue; }
    await root.ref(`liveActivityExtra/${who}`).update(TR_CLEAR);
    const state = await loadMergedLiveActivityState(who);
    const others = state && (hasNonMissionContent(state) || (typeof state.msnLeft === 'number' && state.msnLeft > 0));
    const ok = state ? await deliverLiveActivity(who, state, others ? { allowStart: false } : { endAtMs: nowMs, allowStart: false }).catch(() => false) : false;
    // 닫은 칸의 update 토큰으로 다음 칸을 보내면 잠금화면에 안 뜬다 → 지워서 다음엔 새로 띄우게(공기 알림과 같은 방식)
    if (ok && !others) await root.ref(`liveActivityTokens/${who}`).remove().catch(() => {});
    await sigRef.set({ ...lastSig, ended: startKey, at: nowMs });
    out[who] = { ended: ok, kept: Boolean(others) };
  }
}

interface PhaseCfg {
  kind: 'xfer' | 'home';
  key: string;
  day: string;
  /** 열차를 기다리는 역 · 방향을 가릴 다음 역(null 이면 updn 고정) */
  from: string;
  to: string | null;
  updn?: string;
  sid: string;
  ok?: (t: ArrTrain) => boolean;
  legDep: number;
  alt: number | null;
  arrAt: number;
  gap: number;
  endTo: string;
  endAt: number;
  /** 마지막 칸이면 끝날 때 잠금화면 칸을 닫는다. 아니면 다음 칸이 이어받는다 */
  last: boolean;
}

/**
 * 한 역에서 열차 하나 따라가기 — 출근 갈아탈 열차·퇴근 두 칸이 같이 쓴다.
 *  · 가는 방향은 처음 한 번 — 이 역과 다음 역 목록에 같이 있는 열차 중 이 역에 먼저 닿는 것의 상행·하행.
 *  · 끝: 떠나는 걸 보고 80초 뒤 · 못 찾으면 출발 3분 뒤 · 아무리 늦어도 출발 15분 뒤.
 */
async function runPhase(root: Root, c: PhaseCfg, prev: XTrack | null, now: Date, dry: boolean): Promise<{ out: TrainLiveResult; xt: XTrack; done: boolean }> {
  const t = kstToday(now);
  const nowMs = now.getTime();
  const nowMin = t.min + (Math.floor(nowMs / 1000) % 60) / 60;
  const xt: XTrack = prev && prev.day === c.day && Math.abs(prev.legDep - c.legDep) < 0.1 ? { ...prev } : { day: c.day, legDep: c.legDep };
  if (c.updn) xt.updn = c.updn;

  const here = await fetchLineArrivals(c.from, c.sid);
  let there: Arrivals | null = null;
  if (c.to && (!xt.updn || dry) && here.ok) there = await fetchLineArrivals(c.to, c.sid);
  if (!xt.updn && here.ok && there) {
    // 반대 방향 열차는 다음 역에 먼저 닿는다
    const both = here.trains.find((a) => a.trainNo && a.cd !== '2'
      && there!.trains.some((b) => b.trainNo === a.trainNo && b.updn === a.updn && b.cd !== '2' && xferStops(b) > xferStops(a)));
    if (both) xt.updn = both.updn;
  }
  const same = xt.updn ? here.trains.filter((a) => a.updn === xt.updn && a.cd !== '2' && (!c.ok || c.ok(a))) : [];
  // 다음 열차와의 가운데보다 늦게 오는 열차는 그 다음 열차로 본다
  const maxLate = c.alt !== null ? Math.max(3, Math.min(20, (c.alt - c.legDep) / 2)) : 20;
  const hit = xt.updn ? pickXfer(here.trains, xt.updn, nowMin, c.legDep, xt.trainNo, c.ok, maxLate) : null;

  // 떠났나 — 따라가던 열차가 이 역 1정거장 안이었는데 이제 목록에 없거나 「출발」
  let departed = Boolean(xt.departedAt);
  if (!departed && here.ok && xt.trainNo && (xt.lastStops ?? 99) <= 1) {
    const now2 = here.trains.find((a) => a.trainNo === xt.trainNo);
    if (!now2 || now2.cd === '2') { departed = true; xt.departedAt = nowMs; }
  }
  if (hit && !departed) {
    xt.trainNo = hit.train.trainNo || null;
    xt.lastStops = hit.train.cd === '1' || hit.train.cd === '0' ? 0 : hit.train.stops;
  }
  const done = Boolean((departed && xt.departedAt && nowMs - xt.departedAt >= 80_000)
    || nowMin >= c.legDep + 15
    || (!hit && !departed && nowMin >= c.legDep + 3));
  if (done) xt.done = true;

  const out: TrainLiveResult = {
    from: c.from, legDep: c.legDep, arrAt: Math.round(c.arrAt * 10) / 10, updn: xt.updn ?? null, ok: here.ok, configured: here.configured,
    near: same.length, hit: hit ? { no: hit.train.trainNo, cd: hit.train.cd, stops: hit.train.stops, at: hit.train.at, eta: Math.round((hit.expected - nowMin) * 10) / 10 } : null,
    departed, done,
  };
  if (dry) {
    // 시험에서만 — 두 역에 보이는 그 노선 열차(번호·방향·상태·남은 정거장·지금 역·종착)
    const brief = (l: typeof here.trains) => l.map((a) => `${a.trainNo}/${a.updn}/${a.cd}/${a.stops ?? '-'}/${a.at}/${a.dest ?? ''}`);
    out.seen = { here: brief(here.trains), there: there ? brief(there.trains) : null };
  }
  if (done) {
    if (c.last) await endTrainCard(root, c.key, nowMs, dry, out);
    return { out, xt, done };
  }
  const holdForError = !here.ok && here.configured && Boolean(xt.trainNo);

  for (const who of KEYS) {
    const sigRef = root.ref(`pushMeta/${who}/trSig`);
    const caps = (await root.ref(`liveActivityCaps/${who}`).get()).val() as { train?: boolean } | null;
    if (!caps?.train) { out[who] = 'old build'; continue; }
    const lastSig = ((await sigRef.get()).val() as Sig | null) ?? {};
    if (holdForError) { out[who] = 'hold (position error)'; continue; }
    const fields = buildTransferLive({
      who, kind: c.kind, nowMs, nowMin, from: c.from, legDep: c.legDep, alt: c.alt, arrAt: c.arrAt, gap: c.gap,
      endTo: c.endTo, endAt: c.endAt, hit: departed ? null : hit, others: same, departed,
      untilMs: nowMs + (departed ? 150_000 : 10 * 60_000),
    });
    const sig = trainSig(fields);
    const firstPush = lastSig.key !== c.key;
    if (!firstPush && lastSig.ended === c.key) { out[who] = 'ended'; continue; }
    const due = firstPush || lastSig.sig !== sig || nowMs - (lastSig.at ?? 0) >= HEARTBEAT_MS;
    if (dry) { out[who] = { first: firstPush, due, fields }; continue; }
    if (!due) { out[who] = 'same'; continue; }
    await root.ref(`liveActivityExtra/${who}`).update(fields as unknown as Record<string, unknown>);
    const state = await loadMergedLiveActivityState(who);
    if (!state) { out[who] = 'no base state'; continue; }
    const head = xferHead(who, c.kind);
    const alert = who === 'kkomi'
      ? { title: `${head} · ${fields.trDep}`, body: fields.trNote ? `${fields.trBig} · ${fields.trNote}` : fields.trBig }
      : { title: head, body: `${fields.trDep} 열차 · ${fields.trBig}` };
    // 앞 칸이 떠 있으면 그 칸이 그대로 바뀐다(update). 없을 때만 소리 없이 새로 띄운다.
    const ok = await deliverLiveActivity(who, state, firstPush
      ? { startAlert: alert, alertSound: false, staleInSec: STALE_SEC }
      : { allowStart: false, staleInSec: STALE_SEC }).catch(() => false);
    if (ok || !firstPush) await sigRef.set({ key: c.key, sig, at: nowMs });
    out[who] = { delivered: ok, first: firstPush, big: fields.trBig };
  }
  return { out, xt, done };
}

/**
 * 출근 — 첫 열차가 집 앞역을 떠난 뒤 ~ 갈아탈 열차가 갈아타는 역을 떠날 때까지.
 * 꼼이가 그 역에 닿는 때 = 시간표 도착 + 첫 열차가 늦게 떠난 만큼. 거기서 갈아타기(transferMin) 뒤 첫 열차가 탈 열차.
 */
async function syncTransferLive(root: Root, s: CommuteSettings, tt: CommuteTimetable, first: Track, now: Date, opts: { dry?: boolean }): Promise<TrainLiveResult> {
  const leg = xferLegOf(tt);
  if (!leg) return { skip: 'no transfer leg' };
  const t = kstToday(now);
  const nowMin = t.min + (Math.floor(now.getTime() / 1000) % 60) / 60;
  const run = runsOf(tt.morning).find((x) => Math.abs(x.dep - first.dep) < 0.1);
  if (!run) return { skip: 'first run not in timetable' };
  const delay = lateBy(first.departedAt, first.dep);
  const arrAt = run.arr + delay;
  const chain = chainLegs(tt.morningLegs, arrAt, true);
  const step = chain?.steps[0];
  if (!chain || !step) return { skip: 'no leg run' };
  // 다 지난 뒤엔 읽지도 않는다(첫 열차를 본 날은 「창 없음」마다 여기로 온다)
  if (nowMin >= step.dep + 30) return { skip: 'transfer over', legDep: step.dep };

  const xRef = root.ref('pushMeta/kkomi/trXfer');
  const prev = ((await xRef.get()).val() as XTrack | null) ?? null;
  if (prev && prev.day === t.ymd && Math.abs(prev.legDep - step.dep) < 0.1 && prev.done) return { skip: 'transfer done', legDep: step.dep };
  const r = await runPhase(root, {
    kind: 'xfer', key: `x-${t.ymd}-${Math.round(step.dep * 10)}`, day: t.ymd,
    from: leg.from, to: leg.to, sid: subwayIdOf(leg.line)!, legDep: step.dep, alt: step.alt ?? null, arrAt, gap: leg.transferMin ?? 1,
    endTo: chain.steps[chain.steps.length - 1].to, endAt: chain.at, last: true,
  }, prev, now, Boolean(opts.dry));
  if (!opts.dry) await xRef.set(r.xt);
  return { delay: Math.round(delay * 10) / 10, ...r.out };
}

// ─── 퇴근 ───────────────────────────────────────────────────────
// 우댕 12/24 「B로 … 늦게 퇴근했을 때 누르게」 — 평소엔 퇴근 알림 시작 시각(pushEveningFrom)에 회사에서 나선다고 보고 자동으로,
// 「회사에서 나왔어요」를 누른 날은 그 시각으로. 시간표가 있는 칸마다 차례로: 갈아탈 열차(경의중앙선 등) → 집 가는 경춘선.
// 앞 칸 열차가 실제로 떠나야 다음 칸으로 넘어가고, 늦게 떠난 만큼 다음 칸 도착을 미룬다.
type EveTrack = { day: string; leave: number; p?: Record<string, XTrack> };

export async function syncEveningLive(
  s: CommuteSettings, tt: CommuteTimetable | null, leftMin: number | null, now: Date, opts: { dry?: boolean } = {},
): Promise<TrainLiveResult> {
  if (!s.enabled || !s.homeStation || !tt?.eveningLegs?.length) return { skip: 'no settings' };
  const root = adminRtdb();
  if (!root) return { skip: 'no admin' };
  const t = kstToday(now);
  const nowMin = t.min + (Math.floor(now.getTime() / 1000) % 60) / 60;
  const leave = leftMin ?? toMin(s.pushEveningFrom);
  if (nowMin < leave || nowMin >= toMin(s.eveningTo)) return { skip: 'no window', leave };
  const ride = eveningRide(s, tt, leave);
  if (!ride) return { skip: 'no ride', leave };

  const eRef = root.ref('pushMeta/kkomi/trEve');
  const prev = ((await eRef.get()).val() as EveTrack | null) ?? null;
  const st: EveTrack = prev && prev.day === t.ymd && Math.abs(prev.leave - leave) < 0.1 ? { ...prev, p: { ...(prev.p ?? {}) } } : { day: t.ymd, leave, p: {} };
  const lastI = ride.steps.length - 1;
  const homeIdx = GYEONGCHUN_ORDER.indexOf(s.homeStation);
  const phases = ride.steps.map((x, i) => i).filter((i) => !ride.steps[i].approx && subwayIdOf(ride.steps[i].line));
  if (!phases.length) return { skip: 'no live leg', leave };

  // i 칸에서 탈 열차 — 그 칸 시간표에서 닿은 뒤 갈아타기 시간 지나 첫 열차
  const runFor = (i: number, at: number) => {
    const rs = i === lastI ? runsOf(tt.evening) : runsOf(tt.eveningLegs[i]?.runs);
    const gap = i === lastI ? tt.eveningTransferMin ?? 3 : tt.eveningLegs[i]?.transferMin ?? 1;
    const k = rs.findIndex((x) => x.dep >= at + gap - 1e-6);
    return k < 0 ? null : { run: rs[k], alt: rs[k + 1]?.dep ?? null, gap };
  };
  // at 에 i 칸 역에 닿으면 집 도착 — 뒤 칸들을 시간표대로
  const endFrom = (i: number, at: number): number => {
    let a = at;
    for (let j = i; j <= lastI; j++) {
      if (ride.steps[j].approx) { a += ride.steps[j].arr - ride.steps[j].dep; continue; }
      const r = runFor(j, a);
      if (!r) return a;
      a = r.run.arr;
    }
    return a;
  };

  const out: TrainLiveResult = { leave, pressed: leftMin !== null };
  let at = phases[0] > 0 ? ride.steps[phases[0] - 1].arr : leave;
  const lastPhase = phases[phases.length - 1];
  // 끝난 칸을 이어받을 칸이 없으면(시간표 끝 등) 그 칸을 닫는다
  let pendingEnd: string | null = null;
  for (const i of phases) {
    const step = ride.steps[i];
    const r = runFor(i, at);
    if (!r) { out.stop = `no run at ${step.from}`; break; }
    const key = `e-${t.ymd}-${Math.round(leave)}-${i}-${Math.round(r.run.dep * 10)}`;
    const xp = st.p?.[`p${i}`] ?? null;
    const same = xp && Math.abs(xp.legDep - r.run.dep) < 0.1 ? xp : null;
    if (same?.done) { at = r.run.arr + lateBy(same.departedAt, r.run.dep); pendingEnd = i === lastPhase ? null : key; continue; }
    const res = await runPhase(root, {
      kind: i === lastI ? 'home' : 'xfer', key, day: t.ymd,
      from: step.from, to: i === lastI ? null : step.to, updn: i === lastI ? '하행' : undefined, sid: subwayIdOf(step.line)!,
      // 집 가는 경춘선 — 집 앞역 전에 끊기는 열차는 뺀다
      ok: i === lastI && homeIdx >= 0 ? (a) => { const d = GYEONGCHUN_ORDER.indexOf(a.dest ?? ''); return d < 0 || d >= homeIdx; } : undefined,
      legDep: r.run.dep, alt: r.alt, arrAt: at, gap: r.gap,
      endTo: s.homeStation, endAt: endFrom(i, at), last: i === lastPhase,
    }, same, now, Boolean(opts.dry));
    st.p![`p${i}`] = res.xt;
    out[`p${i}`] = res.out;
    if (!res.done) { pendingEnd = null; break; }
    // 이 칸이 끝났으면 같은 틱에 다음 칸이 이어받는다(잠금화면 칸을 닫지 않고)
    at = r.run.arr + lateBy(res.xt.departedAt, r.run.dep);
    pendingEnd = i === lastPhase ? null : key;
  }
  if (pendingEnd) await endTrainCard(root, pendingEnd, now.getTime(), Boolean(opts.dry), out);
  if (!opts.dry) await eRef.set(st);
  return out;
}

/** 시험·점검용 — 노선 위 열차 하나가 내 역까지 몇 정거장·몇 분인지 */
export { trainSpot };
