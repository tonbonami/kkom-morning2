// 새 스티커는 하루씩 연다 — 우댕 2026-12-09 「스티커 한꺼번에 다 올리지는 말자. 꼼이 매일매일 기쁘게 해주고 싶어서.」
//   그림은 미리 배포해 두고, 공개 날짜(KST) 아침 6시가 되면 꼼톡 서랍·검색에 나타난다(앱은 Vercel 라이브라 매일 배포할 필요 없음).
//   ⚠️ 받은 메시지 그리기는 거르지 않는다 — 미리 보기로 보낸 그림도 상대 화면엔 그대로 보여야 한다.
//   미리 보기(우댕): 주소에 ?emoAll=1 한 번 → 이 기기에서 날짜 상관없이 다 보임. ?emoAll=0 이면 끔.

const OPEN_HOUR_KST = 6;
const DAY_MS = 86_400_000;
const PREVIEW_KEY = 'kkom-emo-preview-all';

/** 'YYYY-MM-DD'(KST) → 그날 아침 6시(KST)의 시각 */
export function openTime(day: string): number {
  return Date.parse(`${day}T${String(OPEN_HOUR_KST).padStart(2, '0')}:00:00+09:00`);
}

let previewCache: boolean | null = null;
function previewAll(): boolean {
  if (previewCache !== null) return previewCache;
  if (typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search).get('emoAll');
    if (q === '1') localStorage.setItem(PREVIEW_KEY, '1');
    if (q === '0') localStorage.removeItem(PREVIEW_KEY);
    previewCache = localStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    previewCache = false;
  }
  return previewCache;
}

/** 공개됐나(날짜 없으면 늘 공개) */
export function isReleased(openOn: string | undefined, now = Date.now()): boolean {
  if (!openOn) return true;
  return now >= openTime(openOn) || previewAll();
}

/** 오늘 막 열린 새 그림인가(열린 뒤 하루 동안) — 서랍에 「새」 표시 */
export function isFresh(openOn: string | undefined, now = Date.now()): boolean {
  if (!openOn) return false;
  const t = openTime(openOn);
  return now >= t && now - t < DAY_MS;
}

/** 지금까지 열린 개수 — 서랍·검색 캐시가 새 그림이 열리면 다시 만들어지게 하는 열쇠 */
export function releaseKey(list: readonly { openOn?: string }[], now = Date.now()): string {
  return `${list.filter((s) => isReleased(s.openOn, now)).length}`;
}
