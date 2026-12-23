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
import { fetchCommutePosition } from '@/lib/commuteLive.server';
import { kstToday, planCommute, runsOf, toMin, type CommuteSettings, type CommuteTimetable } from '@/lib/commuteLine';
import { buildTrainLive, lineFor, pickMine, TR_CLEAR, trainSig, trainSpot, type TrainLiveFields, type TrainWho } from '@/lib/commuteTrainLive';

const KEYS: TrainWho[] = ['kkomi', 'udaeng'];
const LEAD_MIN = 30;
const HEARTBEAT_MS = 110_000;
const STALE_SEC = 270;

type Track = { day: string; dep: number; trainNo?: string | null; lastStops?: number | null; departedAt?: number | null; done?: boolean };
type Sig = { key?: string; sig?: string; at?: number; ended?: string };

export type TrainLiveResult = Record<string, unknown>;

export async function syncTrainLive(
  s: CommuteSettings, tt: CommuteTimetable | null, offDays: string[], now: Date, opts: { dry?: boolean } = {},
): Promise<TrainLiveResult> {
  if (!s.enabled || !s.homeStation || !tt) return { skip: 'no settings' };
  const root = adminRtdb();
  if (!root) return { skip: 'no admin' };
  const t = kstToday(now);
  const nowMs = now.getTime();
  const nowMin = t.min + (Math.floor(nowMs / 1000) % 60) / 60;
  const trackRef = root.ref('pushMeta/kkomi/trTrack');
  const prev = ((await trackRef.get()).val() as Track | null) ?? null;
  const stored = prev && prev.day === t.ymd && !prev.done ? prev : null;

  // 탈 열차 — 홈 카드와 같은 계산(놓쳤어요로 바꾼 열차 포함). 평소 열차를 다 놓친 뒤의 「다음 열차」는 자동으로 안 띄운다.
  const plan = planCommute(s, now, tt, offDays);
  const allRuns = [...runsOf(tt.morning), ...runsOf(tt.morningItx).map((x) => ({ ...x, itx: true }))];
  const runAt = (hm: string) => allRuns.find((x) => Math.floor(x.dep) === toMin(hm)) ?? null;
  const planRun = plan.kind === 'morning' && !plan.missed ? runAt(plan.target) : null;

  let dep: number | null = null;
  let fresh = false;
  // 이미 닫은 열차(떠남을 봤거나 시간이 다 됨)는 같은 아침에 다시 안 띄운다
  const doneSame = Boolean(prev && prev.day === t.ymd && prev.done && planRun && Math.abs(prev.dep - planRun.dep) < 0.1);
  if (planRun && !doneSame && (!stored || Math.abs(stored.dep - planRun.dep) > 0.1) && nowMin >= planRun.dep - LEAD_MIN) {
    dep = planRun.dep; fresh = true;
  } else if (stored) {
    dep = stored.dep;
  }
  if (dep === null) return { skip: 'no window', plan: plan.kind };
  const track: Track = fresh || !stored ? { day: t.ymd, dep } : { ...stored };
  const itx = Boolean(allRuns.find((x) => Math.abs(x.dep - dep!) < 0.1 && 'itx' in x));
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

  // 위치를 못 받았는데(서울시 오류) 이미 열차를 따라가던 중이면 보내지 않는다 — 칸이 4.5분 뒤 스스로 「소식 없음」이 된다
  const holdForError = !pos.ok && pos.configured && Boolean(track.trainNo) && !end;

  for (const who of KEYS) {
    const sigRef = root.ref(`pushMeta/${who}/trSig`);
    const caps = (await root.ref(`liveActivityCaps/${who}`).get()).val() as { train?: boolean } | null;
    if (!caps?.train) { out[who] = 'old build'; continue; }
    const last = ((await sigRef.get()).val() as Sig | null) ?? {};

    if (end) {
      if (last.key !== startKey || last.ended === startKey) { out[who] = 'nothing to end'; continue; }
      if (opts.dry) { out[who] = 'would end'; continue; }
      await root.ref(`liveActivityExtra/${who}`).update(TR_CLEAR);
      const state = await loadMergedLiveActivityState(who);
      const others = state && (hasNonMissionContent(state) || (typeof state.msnLeft === 'number' && state.msnLeft > 0));
      const ok = state ? await deliverLiveActivity(who, state, others ? { allowStart: false } : { endAtMs: nowMs, allowStart: false }).catch(() => false) : false;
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
  return out;
}

/** 시험·점검용 — 노선 위 열차 하나가 내 역까지 몇 정거장·몇 분인지 */
export { trainSpot };
