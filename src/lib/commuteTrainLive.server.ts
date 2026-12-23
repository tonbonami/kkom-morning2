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
import { chainLegs, kstToday, planCommute, runsOf, type CommuteSettings, type CommuteTimetable } from '@/lib/commuteLine';
import {
  buildTrainLive, buildTransferLive, lineFor, pickMine, pickXfer, planRunFor, subwayIdOf, TR_CLEAR, trainSig, trainSpot, xferStops,
  type TrainLiveFields, type TrainWho,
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

// ─── 갈아탈 열차 ──────────────────────────────────────────────────
type XTrack = { day: string; legDep: number; updn?: string | null; trainNo?: string | null; lastStops?: number | null; departedAt?: number | null; done?: boolean };
type Root = NonNullable<ReturnType<typeof adminRtdb>>;

/** 출근 갈아타기 첫 칸 — 시간표가 있는 칸만(짐작 칸은 실시간을 볼 열차가 없다) */
function xferLegOf(tt: CommuteTimetable) {
  const leg = tt.morningLegs?.[0];
  return leg && leg.runs.length && subwayIdOf(leg.line) ? leg : null;
}

/**
 * 첫 열차가 집 앞역을 떠난 뒤 ~ 갈아탈 열차가 갈아타는 역을 떠날 때까지.
 *  · 꼼이가 그 역에 닿는 때 = 시간표 도착 + 첫 열차가 늦게 떠난 만큼. 거기서 내려 갈아타기(transferMin) 뒤 첫 열차가 탈 열차.
 *  · 가는 방향은 그날 처음 한 번 — 갈아타는 역과 내릴 역 목록에 같이 있는 열차의 상행·하행.
 *  · 닫기: 떠나는 걸 보고 80초 뒤 · 못 찾으면 출발 3분 뒤 · 아무리 늦어도 출발 15분 뒤.
 */
async function syncTransferLive(root: Root, s: CommuteSettings, tt: CommuteTimetable, first: Track, now: Date, opts: { dry?: boolean }): Promise<TrainLiveResult> {
  const leg = xferLegOf(tt);
  if (!leg) return { skip: 'no transfer leg' };
  const sid = subwayIdOf(leg.line)!;
  const t = kstToday(now);
  const nowMs = now.getTime();
  const nowMin = t.min + (Math.floor(nowMs / 1000) % 60) / 60;

  const run = runsOf(tt.morning).find((x) => Math.abs(x.dep - first.dep) < 0.1);
  if (!run) return { skip: 'first run not in timetable' };
  // 첫 열차가 늦게 떠난 만큼 갈아타는 역에도 늦게 닿는다(떠남은 1분 크론이 보므로 반 분 덜어 냄). 떠남을 못 봤으면 시간표대로.
  let delay = 0;
  if (first.departedAt) {
    const dt = kstToday(new Date(first.departedAt));
    delay = Math.max(0, dt.min + (Math.floor(first.departedAt / 1000) % 60) / 60 - first.dep - 0.5);
  }
  const arrAt = run.arr + delay;
  const chain = chainLegs(tt.morningLegs, arrAt, true);
  const step = chain?.steps[0];
  if (!chain || !step) return { skip: 'no leg run' };
  const legDep = step.dep;
  const last = chain.steps[chain.steps.length - 1];
  // 다 지난 뒤엔 읽지도 않는다(첫 열차를 본 날은 「창 없음」마다 여기로 온다)
  if (nowMin >= legDep + 30) return { skip: 'transfer over', legDep };

  const xRef = root.ref('pushMeta/kkomi/trXfer');
  const prev = ((await xRef.get()).val() as XTrack | null) ?? null;
  const stored = prev && prev.day === t.ymd && Math.abs(prev.legDep - legDep) < 0.1 ? prev : null;
  if (stored?.done) return { skip: 'transfer done', legDep };
  const xt: XTrack = stored ? { ...stored } : { day: t.ymd, legDep };
  const startKey = `x-${t.ymd}-${Math.round(legDep * 10)}`;

  const here = await fetchLineArrivals(leg.from, sid);
  let there: Awaited<ReturnType<typeof fetchLineArrivals>> | null = null;
  if ((!xt.updn || opts.dry) && here.ok) there = await fetchLineArrivals(leg.to, sid);
  if (!xt.updn && here.ok && there) {
    // 두 역 목록에 다 있는 열차 중 갈아타는 역에 먼저 닿는 것(반대 방향 열차는 내릴 역에 먼저 닿는다)
    const both = here.trains.find((a) => a.trainNo && a.cd !== '2'
      && there.trains.some((b) => b.trainNo === a.trainNo && b.updn === a.updn && b.cd !== '2' && xferStops(b) > xferStops(a)));
    if (both) xt.updn = both.updn;
  }
  const same = xt.updn ? here.trains.filter((a) => a.updn === xt.updn && a.cd !== '2') : [];
  const hit = xt.updn ? pickXfer(here.trains, xt.updn, nowMin, legDep, xt.trainNo) : null;

  // 떠났나 — 따라가던 열차가 갈아타는 역 1정거장 안이었는데 이제 목록에 없거나 「출발」
  let departed = Boolean(xt.departedAt);
  if (!departed && here.ok && xt.trainNo && (xt.lastStops ?? 99) <= 1) {
    const now2 = here.trains.find((a) => a.trainNo === xt.trainNo);
    if (!now2 || now2.cd === '2') { departed = true; xt.departedAt = nowMs; }
  }
  if (hit && !departed) {
    xt.trainNo = hit.train.trainNo || null;
    xt.lastStops = hit.train.cd === '1' ? 0 : hit.train.cd === '0' ? 0 : hit.train.stops;
  }
  const end = (departed && xt.departedAt && nowMs - xt.departedAt >= 80_000)
    || nowMin >= legDep + 15
    || (!hit && !departed && nowMin >= legDep + 3);
  if (end) xt.done = true;

  const out: TrainLiveResult = {
    legDep, arrAt: Math.round(arrAt * 10) / 10, delay: Math.round(delay * 10) / 10, updn: xt.updn ?? null, ok: here.ok, configured: here.configured,
    near: same.length, hit: hit ? { no: hit.train.trainNo, cd: hit.train.cd, stops: hit.train.stops, at: hit.train.at, eta: Math.round((hit.expected - nowMin) * 10) / 10 } : null,
    departed, end,
  };
  if (opts.dry) {
    // 시험에서만 — 두 역에 보이는 그 노선 열차(번호·방향·상태·남은 정거장·지금 역)
    const brief = (l: typeof here.trains) => l.map((a) => `${a.trainNo}/${a.updn}/${a.cd}/${a.stops ?? '-'}/${a.at}`);
    out.seen = { here: brief(here.trains), there: there ? brief(there.trains) : null };
  }
  const holdForError = !here.ok && here.configured && Boolean(xt.trainNo) && !end;

  for (const who of KEYS) {
    const sigRef = root.ref(`pushMeta/${who}/trSig`);
    const caps = (await root.ref(`liveActivityCaps/${who}`).get()).val() as { train?: boolean } | null;
    if (!caps?.train) { out[who] = 'old build'; continue; }
    const lastSig = ((await sigRef.get()).val() as Sig | null) ?? {};
    if (end) {
      if (lastSig.key !== startKey || lastSig.ended === startKey) { out[who] = 'nothing to end'; continue; }
      if (opts.dry) { out[who] = 'would end'; continue; }
      await root.ref(`liveActivityExtra/${who}`).update(TR_CLEAR);
      const state = await loadMergedLiveActivityState(who);
      const others = state && (hasNonMissionContent(state) || (typeof state.msnLeft === 'number' && state.msnLeft > 0));
      const ok = state ? await deliverLiveActivity(who, state, others ? { allowStart: false } : { endAtMs: nowMs, allowStart: false }).catch(() => false) : false;
      if (ok && !others) await root.ref(`liveActivityTokens/${who}`).remove().catch(() => {});
      await sigRef.set({ ...lastSig, ended: startKey, at: nowMs });
      out[who] = { ended: ok, kept: Boolean(others) };
      continue;
    }
    if (holdForError) { out[who] = 'hold (position error)'; continue; }
    const fields = buildTransferLive({
      who, nowMs, nowMin, from: leg.from, legDep, alt: step.alt ?? null, arrAt, gap: leg.transferMin ?? 1,
      endTo: last.to, endAt: chain.at, hit: departed ? null : hit, others: same, departed,
      untilMs: nowMs + (departed ? 150_000 : 10 * 60_000),
    });
    const sig = trainSig(fields);
    const firstPush = lastSig.key !== startKey;
    if (!firstPush && lastSig.ended === startKey) { out[who] = 'ended'; continue; }
    const due = firstPush || lastSig.sig !== sig || nowMs - (lastSig.at ?? 0) >= HEARTBEAT_MS;
    if (opts.dry) { out[who] = { first: firstPush, due, fields }; continue; }
    if (!due) { out[who] = 'same'; continue; }
    await root.ref(`liveActivityExtra/${who}`).update(fields as unknown as Record<string, unknown>);
    const state = await loadMergedLiveActivityState(who);
    if (!state) { out[who] = 'no base state'; continue; }
    const alert = who === 'kkomi'
      ? { title: `갈아탈 열차 · ${fields.trDep}`, body: fields.trNote ? `${fields.trBig} · ${fields.trNote}` : fields.trBig }
      : { title: '꼼이가 갈아탈 열차', body: `${fields.trDep} 열차 · ${fields.trBig}` };
    // 첫 열차 칸이 떠 있으면 그 칸이 그대로 바뀐다(update). 없을 때만 소리 없이 새로 띄운다.
    const ok = await deliverLiveActivity(who, state, firstPush
      ? { startAlert: alert, alertSound: false, staleInSec: STALE_SEC }
      : { allowStart: false, staleInSec: STALE_SEC }).catch(() => false);
    if (ok || !firstPush) await sigRef.set({ key: startKey, sig, at: nowMs });
    out[who] = { delivered: ok, first: firstPush, big: fields.trBig };
  }
  if (!opts.dry) await xRef.set(xt);
  return out;
}

/** 시험·점검용 — 노선 위 열차 하나가 내 역까지 몇 정거장·몇 분인지 */
export { trainSpot };
