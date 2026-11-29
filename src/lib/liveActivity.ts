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
  return { token: null, extra: Object.keys(kept).length ? kept : null };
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
  return !hasFreshDoodle && !hasGift;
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
