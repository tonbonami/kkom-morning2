// 쓰던 편지 — 알림을 누르거나 앱이 내려가면 긴 편지가 통째로 사라졌다(12/25 점검). 이 폰에만 적어 두고 다시 열면 이어 쓴다.
//   목소리(녹음)는 파일이라 못 적는다 — 나갈 때 한 번 묻는다. 시연 모드는 아무것도 안 적는다.
import { isDemo } from './demo';

export interface LetterDraft {
  body: string; paper: string; mood: string; emoticonIds: string[]; animatedSticker: string | null;
  doodle: unknown; scheduled: boolean; openAt: string; savedAt: number;
}
const key = (me: string) => `kk-letter-draft:v1:${me}`;
/** 고른 편지지·분위기만 있고 쓴 것이 없으면 쓰던 편지로 치지 않는다. */
export const letterDraftHasContent = (d: Pick<LetterDraft, 'body' | 'emoticonIds' | 'animatedSticker' | 'doodle'>): boolean =>
  !!d.body.trim() || d.emoticonIds.length > 0 || !!d.animatedSticker || !!d.doodle;

export function saveLetterDraft(me: string, d: Omit<LetterDraft, 'savedAt'>): void {
  if (!me || isDemo() || typeof window === 'undefined') return;
  try {
    if (letterDraftHasContent(d)) localStorage.setItem(key(me), JSON.stringify({ ...d, savedAt: Date.now() }));
    else localStorage.removeItem(key(me));
  } catch { /* 저장소가 막혔거나 꽉 참 — 쓰기는 계속 */ }
}
export function readLetterDraft(me: string): LetterDraft | null {
  if (!me || isDemo() || typeof window === 'undefined') return null;
  try {
    const d = JSON.parse(localStorage.getItem(key(me)) ?? 'null') as Partial<LetterDraft> | null;
    if (!d || typeof d.body !== 'string') return null;
    const out: LetterDraft = {
      body: d.body, paper: typeof d.paper === 'string' ? d.paper : '', mood: typeof d.mood === 'string' ? d.mood : '',
      emoticonIds: Array.isArray(d.emoticonIds) ? d.emoticonIds.filter((x) => typeof x === 'string') : [],
      animatedSticker: typeof d.animatedSticker === 'string' ? d.animatedSticker : null,
      doodle: d.doodle ?? null, scheduled: d.scheduled === true, openAt: typeof d.openAt === 'string' ? d.openAt : '',
      savedAt: typeof d.savedAt === 'number' ? d.savedAt : 0,
    };
    return letterDraftHasContent(out) ? out : null;
  } catch { return null; }
}
export function clearLetterDraft(me: string): void {
  if (typeof window === 'undefined') return;
  try { localStorage.removeItem(key(me)); } catch { /* */ }
}
