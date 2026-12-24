import { adminRtdb } from './firebaseAdmin';

export const LIVE_ACTIVITY_MAX_BYTES = 3500;
export const LIVE_ACTIVITY_UPDATE_MAX_AGE_MS = 7.5 * 60 * 60 * 1000;

export type LiveActivityExtra = {
  doodle?: string;
  doodleFrom?: string;
  doodleAt?: number;
  giftIds?: string[];
  giftFrom?: string;
  giftMsg?: string;
  airBetterUntil?: number;
};

export type LiveActivitySeenState = {
  token: Record<string, unknown> | null;
  extra: Record<string, unknown> | null;
};

/** 앱에서 확인한 순간의 서버 상태. 선물은 「고마워」 전까지 남긴다. */
export function applyLiveActivitySeen(
  token: Record<string, unknown> | null | undefined,
  extra: Record<string, unknown> | null | undefined,
): LiveActivitySeenState {
  const kept = { ...(extra ?? {}) };
  delete kept.doodle;
  delete kept.doodleFrom;
  delete kept.doodleAt;
  delete kept.airBetterUntil;
  for (const k of WX_KEYS) delete kept[k];   // 아침·저녁 날씨 칸도 앱을 열면 끝
  // 꼼TX 열차 줄(tr*)은 남긴다 — 앱을 열어 봤다고 끝나는 정보가 아니다(열차가 떠나면 서버가 지움, lib/commuteTrainLive.server)
  return { token: null, extra: Object.keys(kept).length ? kept : null };
}

/** 아침 7:10·저녁 5:50 날씨 칸(우댕 11/30 시안)이 extra 에 남기는 키 — notify-morning·notify-air-commute 가 쓴다. */
export const WX_KEYS = ['wxMain', 'wxSub', 'wxLoc', 'wxScene', 'wxCaption', 'wxUntil'] as const;

/** 슈퍼 꿀됑 미션 칸(우댕 폰에만, lib/errandLive.server.ts) — 앱을 열어도 지우지 않는다(마지막 미션이 끝나면 서버가 지움). */
export const MSN_KEYS = ['msnLeft', 'msnDone', 'msnTitle', 'msnDue'] as const;

/** 꼼TX 열차 줄이 아직 살아 있나(lib/commuteTrainLive 가 trUntil 을 적는다) */
const hasTrain = (state: Record<string, unknown>, now: number) => typeof state.trUntil === 'number' && state.trUntil > now;

/** 미션을 빼고도 칸에 보여 줄 게 남아 있나(낙서 12시간·선물·날씨 칸·공기 회복·꼼TX 열차). 없으면 칸을 닫는다. */
export function hasNonMissionContent(state: Record<string, unknown> | null | undefined, now = Date.now()): boolean {
  if (!state) return false;
  const doodle = typeof state.doodle === 'string' && typeof state.doodleAt === 'number' && state.doodleAt >= now - 12 * 60 * 60 * 1000;
  const gift = Array.isArray(state.giftIds) && state.giftIds.length > 0;
  const wx = typeof state.wxUntil === 'number' && state.wxUntil > now;
  const better = typeof state.airBetterUntil === 'number' && state.airBetterUntil > now;
  return doodle || gift || wx || better || hasTrain(state, now);   // 열차를 빼먹으면 마지막 미션을 끝낼 때 열차 칸까지 꺼진다(12/25)
}

/** 공기 회복만 보여 주는 칸은 종료해도 되는지 판단한다. */
export function shouldEndAirBetterActivity(
  state: Record<string, unknown> | null | undefined,
  now = Date.now(),
): boolean {
  if (!state || typeof state.airBetterUntil !== 'number' || state.airBetterUntil <= now) return false;
  const hasFreshDoodle = typeof state.doodle === 'string'
    && typeof state.doodleAt === 'number'
    && state.doodleAt >= now - 12 * 60 * 60 * 1000;
  const hasGift = Array.isArray(state.giftIds) && state.giftIds.length > 0;
  const hasMission = typeof state.msnLeft === 'number' && state.msnLeft > 0;   // 미션 칸은 공기 회복 30분 뒤에도 남아야 한다
  const hasWeather = typeof state.wxUntil === 'number' && state.wxUntil > now;
  return !hasFreshDoodle && !hasGift && !hasMission && !hasWeather && !hasTrain(state, now);   // 출근 중 공기가 좋아져도 열차 칸은 그대로
}

export function mergeLiveActivityState(
  base: Record<string, unknown> | null | undefined,
  extra: Record<string, unknown> | null | undefined,
  now = Date.now(),
): Record<string, unknown> | null {
  if (!base) return null;
  const merged = { ...base, ...(extra ?? {}) };
  if (typeof merged.doodleAt !== 'number' || merged.doodleAt < now - 12 * 60 * 60 * 1000) {
    delete merged.doodle;
    delete merged.doodleFrom;
    delete merged.doodleAt;
  }
  if (typeof merged.wxUntil !== 'number' || merged.wxUntil <= now) {
    for (const k of WX_KEYS) delete merged[k];
  }
  // 꼼TX 아침 열차 칸(lib/commuteTrainLive) — 시간이 지난 열차 줄은 다른 칸 갱신에 딸려 가지 않게
  if (typeof merged.trUntil !== 'number' || merged.trUntil <= now) {
    for (const k of Object.keys(merged)) if (/^tr[A-Z]/.test(k)) delete merged[k];
  }
  return merged;
}

/** APNs의 content-state 한도를 넘으면 가장 큰 선택 필드인 낙서만 뺀다. */
export function fitLiveActivityState(state: Record<string, unknown>, maxBytes = LIVE_ACTIVITY_MAX_BYTES) {
  const bytes = Buffer.byteLength(JSON.stringify(state));
  if (bytes <= maxBytes || state.doodle == null) return { state, bytes, droppedDoodle: false };
  const { doodle: _doodle, ...withoutDoodle } = state;
  return {
    state: withoutDoodle,
    bytes: Buffer.byteLength(JSON.stringify(withoutDoodle)),
    droppedDoodle: true,
  };
}

export function chooseLiveActivityDelivery(
  update: { token?: string; startedAt?: number } | null | undefined,
  start: { token?: string } | null | undefined,
  now = Date.now(),
): 'update' | 'start' | 'none' {
  if (update?.token && update.startedAt && now - update.startedAt < LIVE_ACTIVITY_UPDATE_MAX_AGE_MS) return 'update';
  if (start?.token) return 'start';
  return 'none';
}

export async function loadMergedLiveActivityState(userKey: string): Promise<Record<string, unknown> | null> {
  const root = adminRtdb();
  if (!root) return null;
  const [baseSnap, extraSnap] = await Promise.all([
    root.ref(`liveActivityState/${userKey}`).get(),
    root.ref(`liveActivityExtra/${userKey}`).get(),
  ]);
  return mergeLiveActivityState(
    baseSnap.val() as Record<string, unknown> | null,
    extraSnap.val() as Record<string, unknown> | null,
  );
}
