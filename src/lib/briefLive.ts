// 아침 7:10·저녁 5:50 날씨를 잠금화면 칸(Live Activity)으로 — 우댕 11/30 시안 「이대로 하자」.
//   칸 기본값(liveActivityState)은 그날 그 동네 값으로 덮고(옛 빌드도 숫자는 맞게 보이게),
//   새 줄·오른쪽 그림(wx*)은 liveActivityExtra 에 둔다(앱을 열면 seen 이 지움 — lib/liveActivity.ts).
//   칸을 못 띄우면(실시간 현황 꺼 둠·토큰 없음·기본값 없음) 'failed'/'no-base' → 부르는 쪽이 글 알림으로 대신 보낸다.
import { adminRtdb } from './firebaseAdmin';
import { deliverLiveActivity } from './apns';
import { loadMergedLiveActivityState } from './liveActivity';
import type { WeatherCard } from './morningBrief';

export type CardResult = 'card' | 'no-base' | 'failed';

export async function deliverWeatherCard(
  ownerKey: 'udaeng' | 'kkomi',
  card: WeatherCard,
  alert: { title: string; body: string },
): Promise<CardResult> {
  const root = adminRtdb();
  if (!root) return 'failed';
  const baseRef = root.ref(`liveActivityState/${ownerKey}`);
  const base = (await baseRef.get().catch(() => null))?.val() as Record<string, unknown> | null;
  // 기본값(상대 이름·D-day 등)은 앱이 올린다 — 한 번도 안 올렸으면 칸을 만들 수 없다.
  if (!base || typeof base.partnerName !== 'string') return 'no-base';
  // RTDB update 에서 null 은 그 키를 지운다(비 소식이 없으면 ☔ 지우기).
  await baseRef.update({ ...card.base });
  await root.ref(`liveActivityExtra/${ownerKey}`).update({ ...card.wx });
  const state = await loadMergedLiveActivityState(ownerKey);
  if (!state) return 'failed';
  const ok = await deliverLiveActivity(ownerKey, state, { alert, startAlert: alert, staleInSec: 150 }).catch(() => false);
  return ok ? 'card' : 'failed';
}
