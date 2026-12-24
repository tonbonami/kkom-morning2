// 크리스마스 이벤트 — 우댕 「할래」(업그레이드 2탄, 2026-11-29) · 그림 우댕 「다 OK」.
//   12/10~12/24  ChristmasPrep: 둘 다 서로에게 크리스마스 편지를 미리 써 둔다(상대는 못 봄).
//   12/24        ChristmasHero 「이브」: 홈이 크리스마스로 바뀌고, 편지가 있으면 「자정에 열려요」 예고만.
//   12/25        ChristmasHero 「당일」: 편지가 열린다.
//   편지: Firestore christmasLetter/{year}_{받는이} {from,to,text,createdAt} — 생일 편지(birthday.ts)와 같은 꼴.
//   미리보기: ?xmas=eve · ?xmas=day · ?xmas=prep (아무 날에나, prod 에서도).
import { db } from './firebase';
import { doc, setDoc, onSnapshot, serverTimestamp, Timestamp } from 'firebase/firestore';
import { serverNow } from './presence';
import { settleDemoWrite } from './demo';

export type ChristmasMode = 'eve' | 'day';

function kstNow(): Date { return new Date(serverNow() + 9 * 3600_000); }

function override(): string | null {
  if (typeof window === 'undefined') return null;
  try { return new URLSearchParams(window.location.search).get('xmas'); } catch { return null; }
}

/** 오늘(KST)이 이브(12/24)·당일(12/25)이면 그 값, 아니면 null. */
export function christmasMode(): ChristmasMode | null {
  const o = override();
  if (o === 'eve' || o === 'day') return o;
  if (o === 'prep') return null;
  const n = kstNow();
  if (n.getUTCMonth() !== 11) return null;
  if (n.getUTCDate() === 24) return 'eve';
  if (n.getUTCDate() === 25) return 'day';
  return null;
}

export function christmasYear(): number { return kstNow().getUTCFullYear(); }

/** 12/25 까지 남은 날(오늘이 25일이면 0, 지났으면 내년 기준). ?xmas=prep 이면 7. */
export function daysUntilChristmas(): number {
  const o = override();
  if (o === 'prep') return 7;
  if (o === 'eve') return 1;
  if (o === 'day') return 0;
  const n = kstNow();
  const today = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  let t = Date.UTC(n.getUTCFullYear(), 11, 25);
  if (t < today) t = Date.UTC(n.getUTCFullYear() + 1, 11, 25);
  return Math.round((t - today) / 86400000);
}

/** 편지 미리 써 두기 카드가 뜨는 기간 — 12/10 ~ 12/24 (D-15 ~ D-1). */
export function christmasPrepOpen(): boolean {
  const d = daysUntilChristmas();
  return d >= 1 && d <= 15;
}

export interface ChristmasLetter { from: string; to: string; text: string; createdAt: Date | null; }

export function subscribeChristmasLetter(to: string, year: number, cb: (l: ChristmasLetter | null) => void): () => void {
  if (!to) { cb(null); return () => {}; }
  return onSnapshot(
    doc(db, 'christmasLetter', `${year}_${to}`),
    (snap) => {
      const x = snap.data() as { from?: string; to?: string; text?: string; createdAt?: Timestamp } | undefined;
      if (!x?.text) { cb(null); return; }
      cb({ from: x.from ?? '', to: x.to ?? to, text: x.text, createdAt: x.createdAt?.toDate?.() ?? null });
    },
    () => cb(null),
  );
}

export async function saveChristmasLetter(from: string, to: string, year: number, text: string): Promise<boolean> {
  if (!from || !to || !text.trim()) return false;
  try {
    // 시연 모드(메모리 Firestore·네트워크 끔)에선 쓰기 약속이 안 끝난다 → settleDemoWrite 로 바로 돌려받기.
    await settleDemoWrite(setDoc(doc(db, 'christmasLetter', `${year}_${to}`), { from, to, text: text.trim(), createdAt: serverTimestamp() }, { merge: true }));
    return true;
  } catch (e) { console.warn('크리스마스 편지 저장 실패:', e); return false; }
}

// ─── 영상 편지 ──────────────────────────────────────────────────
// 우댕 12/24 「선물상자 … 카드 끝나고 나서 영상 편지 같은 것도 띄우면」「영상 자리 먼저 만들어 둬, 배경음악으로 해(내가 녹음한 거)」.
//   christmasVideo/{year}_{받는이} {from, to, url, poster?, createdAt} — 파일은 Firebase Storage(공개 저장소엔 안 둠).
//   넣는 건 손 스크립트로(앱에 올리는 화면 없음), 우댕이 완성본을 보고 OK 한 뒤에만. 받는 사람이 편지를 한 번 연 뒤에 보인다.
export interface ChristmasVideo { from: string; to: string; url: string; poster: string | null }

export function subscribeChristmasVideo(to: string, year: number, cb: (v: ChristmasVideo | null) => void): () => void {
  if (!to) { cb(null); return () => {}; }
  return onSnapshot(
    doc(db, 'christmasVideo', `${year}_${to}`),
    (snap) => {
      const x = snap.data() as { from?: string; to?: string; url?: string; poster?: string } | undefined;
      if (!x?.url || !/^(https:\/\/|\/)/.test(x.url)) { cb(null); return; }
      cb({ from: x.from ?? '', to: x.to ?? to, url: x.url, poster: x.poster && /^(https:\/\/|\/)/.test(x.poster) ? x.poster : null });
    },
    () => cb(null),
  );
}

/** 이 폰에서 올해 크리스마스 편지를 한 번 열었나 — 영상 편지는 편지를 읽은 뒤에 보인다 */
const readKey = (year: number) => `kkom-xmas-letter-read:${year}`;
export function christmasLetterRead(year: number): boolean {
  try { return localStorage.getItem(readKey(year)) === '1'; } catch { return false; }
}
export function markChristmasLetterRead(year: number): void {
  try { localStorage.setItem(readKey(year), '1'); } catch { /* 사생활 모드 */ }
}
