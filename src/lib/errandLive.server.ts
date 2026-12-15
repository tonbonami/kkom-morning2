// 슈퍼 꿀됑 미션 → 우댕 잠금화면 칸(Live Activity) — 우댕 12/15 「잠금화면에도 뜨게… 꿀됑폰에만. 꿀됑이는 깜빡하면 안되니까」
//   GPT 회의(art/kkuldaeng/super-errand/lockscreen/GPT_답_잠금화면.md) → 우댕 「칸만 만들기」: 체크 단추 없이 미션 줄만, 누르면 앱.
//   · 하드 가드: 칸은 udaeng 키에만 보낸다(꼼이 폰엔 절대 안 감).
//   · 옛 빌드엔 안 보낸다 — 새 빌드가 /api/live-activity/event {kind:'caps'} 로 liveActivityCaps/udaeng.mission 을 켠다.
//   · 값은 liveActivityExtra/udaeng 의 msn* 에 두고, 날씨·낙서·선물 같은 다른 칸 갱신도 loadMergedLiveActivityState 로 같이 실어 간다.
import { collection, getDocs, query, Timestamp, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { adminRtdb } from '@/lib/firebaseAdmin';
import { deliverLiveActivity, type LiveActivityAlert } from '@/lib/apns';
import { pushTo } from '@/lib/errandPush.server';
import { hasNonMissionContent, LIVE_ACTIVITY_UPDATE_MAX_AGE_MS, loadMergedLiveActivityState } from '@/lib/liveActivity';
import { deadlineLabel, errandBoard, errandFromDoc, kstYmd } from '@/lib/errands';

const KEY = 'udaeng' as const;
const TITLE_MAX = 40;

export type MissionSummary = { left: number; done: number; title: string | null; due: string | null };

/** 우댕에게 맡긴 남은 미션(급한 순 — 홈 카드와 같은 errandBoard 정렬)과 오늘 끝낸 수 */
export async function loadMissionSummary(now = new Date()): Promise<MissionSummary> {
  // 5분 크론도 부르므로 작게 읽는다: 열린 것 + 오늘 끝낸 것(completedAt 한 칸 범위는 색인 없이 된다).
  const startOfToday = new Date(Date.parse(`${kstYmd(now)}T00:00:00+09:00`));
  const [openSnap, doneSnap] = await Promise.all([
    getDocs(query(collection(db, 'errands'), where('status', '==', 'open'))),
    getDocs(query(collection(db, 'errands'), where('completedAt', '>=', Timestamp.fromDate(startOfToday)))),
  ]);
  const seen = new Set<string>();
  const list = [...openSnap.docs, ...doneSnap.docs]
    .filter((d) => (seen.has(d.id) ? false : (seen.add(d.id), true)))
    .map((d) => errandFromDoc(d.id, d.data()))
    .filter((e) => e.assignee === '우댕');
  const b = errandBoard(list, now);
  const first = b.open[0];
  return {
    left: b.open.length,
    done: b.doneToday.length,
    title: first ? first.title.slice(0, TITLE_MAX) : null,
    due: first ? deadlineLabel(first, now) : null,
  };
}

/** 미션 칸 값만 만든다(시험용으로 따로 뺌). 남은 게 없으면 전부 null = 지움. */
export function missionExtra(m: MissionSummary): Record<string, string | number | null> {
  if (m.left <= 0 || !m.title) return { msnLeft: null, msnDone: null, msnTitle: null, msnDue: null };
  return { msnLeft: m.left, msnDone: m.done, msnTitle: m.title, msnDue: m.due };
}

export type MissionLiveResult = { delivered: boolean; skipped?: string; left?: number; ended?: boolean };

const sigOf = (x: Record<string, unknown>) => JSON.stringify(x);

/**
 * 미션이 바뀌었을 때(맡김·끝냄·취소·고침·저녁/아침 재촉) 우댕 잠금화면 칸을 다시 그린다.
 *   alert 가 있으면 알림도 같이 울리고, 칸이 없으면 새로 띄운다(원격 시작). 없으면 떠 있는 칸만 조용히 바꾼다.
 *   마지막 미션이 끝나면: 다른 볼거리(낙서·선물·날씨 칸)가 없으면 칸을 닫고, 있으면 미션 줄만 뺀다.
 */
export async function syncMissionLive(
  opts: { alert?: LiveActivityAlert; quiet?: boolean; onlyIfChanged?: boolean; dry?: boolean } = {},
): Promise<MissionLiveResult> {
  const root = adminRtdb();
  if (!root) return { delivered: false, skipped: 'no admin' };
  const caps = (await root.ref(`liveActivityCaps/${KEY}`).get()).val() as { mission?: boolean } | null;
  if (!caps?.mission) return { delivered: false, skipped: 'old build' };

  const m = await loadMissionSummary();
  const extra = missionExtra(m);
  const sig = sigOf(extra);
  const sigRef = root.ref(`pushMeta/${KEY}/msnSig`);
  if (opts.dry) return { delivered: false, skipped: 'dry', left: m.left };
  // 크론(onlyIfChanged): 마지막으로 칸에 실린 값과 같으면 안 보낸다. 다르면(기한이 지나 「기한 지남」이 됨, 앞서 못 보낸 것) 조용히 다시.
  if (opts.onlyIfChanged) {
    const [last, tok] = await Promise.all([sigRef.get(), root.ref(`liveActivityTokens/${KEY}`).get()]);
    if (last.val() === sig) return { delivered: false, skipped: 'same', left: m.left };
    if (!(tok.val() as { token?: string } | null)?.token) {
      await root.ref(`liveActivityExtra/${KEY}`).update(extra);
      await sigRef.set(sig);   // 떠 있는 칸이 없다 — 다음 알림 때 새로 띄운다
      return { delivered: false, skipped: 'no live', left: m.left };
    }
  }
  await root.ref(`liveActivityExtra/${KEY}`).update(extra);

  const state = await loadMergedLiveActivityState(KEY);
  if (!state) return { delivered: false, skipped: 'no base state', left: m.left };

  let res: MissionLiveResult;
  if (m.left > 0) {
    const ok = await deliverLiveActivity(KEY, state, opts.alert
      ? { alert: opts.alert, startAlert: opts.alert, alertSound: !opts.quiet }
      : { allowStart: false });
    res = { delivered: ok, left: m.left };
  } else if (hasNonMissionContent(state)) {
    res = { delivered: await deliverLiveActivity(KEY, state, { allowStart: false }), left: 0 };
  } else {
    const ok = await deliverLiveActivity(KEY, state, { endAtMs: Date.now(), allowStart: false });
    res = { delivered: ok, left: 0, ended: ok };
  }
  if (res.delivered) await sigRef.set(sig).catch(() => {});
  return res;
}

/**
 * 앱을 열었을 때(새 빌드가 보내는 caps) 남은 미션이 있는데 칸이 없으면 띄운다 — 12/15 우댕 「업데이트하고 설정도 했는데 왜 안 뜨지?」.
 *   92 전에 맡긴 미션, 밀어서 지운 칸, 8시간이 지나 iOS 가 내린 칸이 여기서 다시 뜬다. 소리 없이, 2시간에 한 번만.
 */
export async function ensureMissionLive(): Promise<MissionLiveResult> {
  const root = adminRtdb();
  if (!root) return { delivered: false, skipped: 'no admin' };
  const tok = (await root.ref(`liveActivityTokens/${KEY}`).get()).val() as { token?: string; startedAt?: number } | null;
  if (tok?.token && tok.startedAt && Date.now() - tok.startedAt < LIVE_ACTIVITY_UPDATE_MAX_AGE_MS) {
    return { delivered: false, skipped: 'live' };
  }
  const m = await loadMissionSummary();
  if (m.left <= 0 || !m.title) return { delivered: false, skipped: 'none', left: 0 };
  const tx = await root.ref(`pushMeta/${KEY}/msnEnsureAt`).transaction((last) =>
    typeof last === 'number' && Date.now() - last < 2 * 3600_000 ? undefined : Date.now());
  if (!tx.committed) return { delivered: false, skipped: 'recent', left: m.left };
  const body = `${m.title}${m.left > 1 ? ` 외 ${m.left - 1}개` : ''}${m.due ? ` · ${m.due}` : ''}`;
  return syncMissionLive({ alert: { title: '슈퍼 꿀됑, 남은 미션이 있어요 🦸', body }, quiet: true });
}

/**
 * 우댕에게 미션 알림 — 잠금화면 칸이 알림까지 맡고(칸이 없으면 새로 띄움), 칸이 안 되면 예전처럼 글 알림.
 *   칸이 갔으면 폰 글 알림은 빼고(같은 말 두 번) 워치·웹푸시만 보낸다.
 */
export async function alertUdaengMission(title: string, body: string): Promise<{ live: MissionLiveResult; push?: unknown }> {
  const live = await syncMissionLive({ alert: { title, body } }).catch(() => ({ delivered: false, skipped: 'error' }) as MissionLiveResult);
  const push = await pushTo('우댕', title, body, { skipPhone: live.delivered });
  return { live, push };
}
