// 미세먼지 급변 판단 — /api/notify-air-spike 가 쓴다(라우트 파일엔 GET 말고 내보내면 빌드가 막혀서 따로 둠).
// 12/1부터 WHO 8단계(lib/airGrade.ts) — 우댕 「경보도 그걸로 띄우고. 나쁨일 때부터.」
import { AIR_LEVELS, BAD_RANK } from './airGrade';

/** 이름 → 0(최고)~7(최악). 옛 환경부 이름(좋음·보통·나쁨·매우 나쁨)도 같은 이름이라 지난 기록을 그대로 읽는다. */
export const AIR_RANK: Record<string, number> = Object.fromEntries(AIR_LEVELS.map((l, i) => [l, i]));
const VERY_BAD = AIR_RANK['매우 나쁨'];

/** 지난 등급 → 지금 등급이 「급변」인가: 나쁨 아래 → 나쁨 이상, 또는 나쁨·상당히 나쁨 → 매우 나쁨 이상. */
export function isAirSpike(prev: string | undefined, cur: string | undefined): boolean {
  if (!prev || !cur || !(prev in AIR_RANK) || !(cur in AIR_RANK)) return false;
  const p = AIR_RANK[prev], c = AIR_RANK[cur];
  return (p < BAD_RANK && c >= BAD_RANK) || (p >= BAD_RANK && p < VERY_BAD && c >= VERY_BAD);
}

/** 이전이 나쁨 이상이고 지금이 나쁨 아래(보통 이하)로 내려왔는가. */
export function isAirBetter(prev: string | undefined, cur: string | undefined): boolean {
  if (!prev || !cur || !(prev in AIR_RANK) || !(cur in AIR_RANK)) return false;
  return AIR_RANK[prev] >= BAD_RANK && AIR_RANK[cur] < BAD_RANK;
}
