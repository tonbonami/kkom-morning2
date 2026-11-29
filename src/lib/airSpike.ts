// 미세먼지 급변 판단 — /api/notify-air-spike 가 쓴다(라우트 파일엔 GET 말고 내보내면 빌드가 막혀서 따로 둠).
export const AIR_RANK: Record<string, number> = { '좋음': 0, '보통': 1, '나쁨': 2, '매우 나쁨': 3 };

/** 지난 등급 → 지금 등급이 「급변」인가: 좋음/보통 → 나쁨 이상, 또는 나쁨 → 매우 나쁨. */
export function isAirSpike(prev: string | undefined, cur: string | undefined): boolean {
  if (!prev || !cur || !(prev in AIR_RANK) || !(cur in AIR_RANK)) return false;
  const p = AIR_RANK[prev], c = AIR_RANK[cur];
  return (p <= 1 && c >= 2) || (p === 2 && c === 3);
}

/** 이전이 나쁨 이상이고 지금이 보통 이하로 내려왔는가. */
export function isAirBetter(prev: string | undefined, cur: string | undefined): boolean {
  if (!prev || !cur || !(prev in AIR_RANK) || !(cur in AIR_RANK)) return false;
  return AIR_RANK[prev] >= 2 && AIR_RANK[cur] <= 1;
}
