// 미세먼지 등급 — WHO 기준 8단계(미세미세와 같은 표). 앱·알림·잠금화면·위젯이 모두 이 한 곳을 따른다.
//
// 우댕 2026-12-01 「왜 꼼모닝은 미세미세에 비해 한 단계 낮아?」 → 꼼모닝·네이버는 환경부 4단계(초미세 35까지 보통),
//   미세미세는 WHO 권고(2005 기준·잠정 목표) 바탕 8단계(초미세 25까지 보통). → 「WHO 기준으로 보여줘. 경보도 그걸로. 나쁨일 때부터.」
// 미세·초미세 중 더 나쁜 쪽이 그 시각의 등급. 1시간 값(에어코리아 pm10Value·pm25Value)에 매긴다.
// ⚠️ 내일 예보(에어코리아 informGrade)는 등급 글자만 와서 환경부 4단계 그대로다 — 여기 표로 다시 매길 수 없다.

export const AIR_LEVELS = ['최고', '좋음', '양호', '보통', '나쁨', '상당히 나쁨', '매우 나쁨', '최악'] as const;
export type AirLevel = (typeof AIR_LEVELS)[number];

/** 이 값 「이하」면 그 단계(마지막 단계는 그 위 전부). ㎍/㎥ */
const PM10_MAX = [15, 30, 40, 50, 75, 100, 150];
const PM25_MAX = [8, 15, 20, 25, 37, 50, 75];

/** 0=최고 … 7=최악, 값이 없으면 -1 */
function levelOf(v: number | null | undefined, maxes: number[]): number {
  if (v == null || !Number.isFinite(v)) return -1;
  const i = maxes.findIndex((m) => v <= m);
  return i === -1 ? maxes.length : i;
}
export const pm10Level = (v: number | null | undefined) => levelOf(v, PM10_MAX);
export const pm25Level = (v: number | null | undefined) => levelOf(v, PM25_MAX);

/** 미세·초미세 중 더 나쁜 쪽. 둘 다 없으면 null. */
export function airLevel(pm10: number | null | undefined, pm25: number | null | undefined): AirLevel | null {
  const i = Math.max(pm10Level(pm10), pm25Level(pm25));
  return i < 0 ? null : AIR_LEVELS[i];
}

/** 0(최고)~7(최악). 옛 환경부 이름(좋음·보통·나쁨·매우 나쁨)도 같은 이름이라 그대로 읽힌다. 모르면 -1. */
export function airRank(label: string | null | undefined): number {
  const t = (label ?? '').trim() === '매우나쁨' ? '매우 나쁨' : (label ?? '').trim();
  return (AIR_LEVELS as readonly string[]).indexOf(t);
}
export const isAirLevel = (label: string | null | undefined): label is AirLevel => airRank(label) >= 0;

/** 「나쁨」부터 — 마스크·급변 알림·잠금화면 마스크 장면의 기준(우댕 「나쁨일 때부터」). */
export const BAD_RANK = 4;
export const isBadAir = (label: string | null | undefined) => airRank(label) >= BAD_RANK;
/** 「매우 나쁨」부터 — KF94·외출 줄이기. */
export const isVeryBadAir = (label: string | null | undefined) => airRank(label) >= 6;

/** 색·그림은 지금까지의 4가지를 그대로 쓴다: 최고·좋음 → 좋음, 양호·보통 → 보통, 나쁨·상당히 나쁨 → 나쁨, 매우 나쁨·최악 → 매우 나쁨. */
export type AirFamily = '좋음' | '보통' | '나쁨' | '매우 나쁨';
export function airFamily(label: string | null | undefined): AirFamily | null {
  const r = airRank(label);
  if (r < 0) return null;
  return r <= 1 ? '좋음' : r <= 3 ? '보통' : r <= 5 ? '나쁨' : '매우 나쁨';
}

/** 마스크 한 줄(홈 카드·알림). */
export function maskAdvice(label: string | null | undefined): string | null {
  const r = airRank(label);
  if (r < 0) return null;
  if (r <= 2) return '마스크 필요 없어요';
  if (r === 3) return '민감하면 마스크 챙겨요';
  if (r === 4) return '마스크 챙겨요';
  if (r === 5) return '마스크 꼭 챙겨요';
  return 'KF94 꼭, 밖은 짧게';
}

/** 등급 옆 그림 글자(알림 제목). */
export function airEmoji(label: string | null | undefined): string {
  const r = airRank(label);
  if (r < 0) return '';
  return r <= 1 ? '🌿' : r <= 3 ? '🌤' : r <= 5 ? '😷' : '🚨';
}

/** 그래프 띠(미세먼지 상세) — 단계마다 [아래, 위) */
export const AIR_BANDS: Record<'pm10' | 'pm25', { label: AirLevel; from: number; to: number }[]> = {
  pm10: AIR_LEVELS.map((label, i) => ({ label, from: i === 0 ? 0 : PM10_MAX[i - 1], to: PM10_MAX[i] ?? Infinity })),
  pm25: AIR_LEVELS.map((label, i) => ({ label, from: i === 0 ? 0 : PM25_MAX[i - 1], to: PM25_MAX[i] ?? Infinity })),
};
