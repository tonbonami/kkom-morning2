// 나만 보는 노트 — 2026-12-05 우댕 「노트가 있었으면 좋겠어 … 이건 혼자만 쓰는 기능이야, 우댕 따로, 꼼이 따로」.
// 첫 판(GPT 상의 + 우댕 「만들어줘」): 목록(최근 고친 순)·자동 날짜·검색(화면에서)·고정(핀)·빠른 입력. 태그·사진·체크리스트·휴지통은 나중.
// 12/8 사이담에서 거꾸로 가져옴(65da720·7975039·4c58f4a·05221d3): 사람·날짜 붙이기 + D-7 나에게만 알림(api/notify-notes),
//   편지로 쓰기·꼼톡으로 보내기(원본 노트는 그대로), 꼼톡 말풍선 → 노트에 담기, 노트별 Face ID 잠금(빌드 86, lib/noteLock.ts).
//
// 경로: notes/{uid}/items/{noteId}. uid 는 **Firebase 로그인 열쇠의 uid**(udaeng|kkomi) — localStorage 의 이름이 아니다.
//   firestore.rules 가 notes 만 「request.auth.uid == uid」로 잠가서, 꼼이 계정으로는 우댕 노트를 못 읽는다(반대도).
//   ⚠️ 남는 구멍(우댕께 그대로 알림): 상대 4자리 로그인 코드를 알면 그 계정으로 들어올 수 있고, Firebase 관리자(콘솔·Admin)는 본다.
//      그래서 화면 문구는 「{상대} 계정으로는 열 수 없어요」까지만. 「아무도 못 봐요」라고 쓰지 말 것.
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentData,
  type Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { demoAs, isDemo, settleDemoWrite } from './demo';
import { noteRemindAt } from './noteReminder';
export { noteRemindAt } from './noteReminder';

export type NoteOwner = 'udaeng' | 'kkomi';
export const NOTE_OWNER_NAME: Record<NoteOwner, '우댕' | '꼼이'> = { udaeng: '우댕', kkomi: '꼼이' };

/** 노트에 붙인 날. source: 만난 날 기념(dday)·다이어리 기념일(anniv)·직접 고름(custom). */
export interface NoteOccasion {
  label: string;
  ymd: string;
  source: 'dday' | 'anniv' | 'custom';
  key?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
  /** 붙인 사람 — 꼼모닝은 둘뿐이라 상대 한 명(udaeng|kkomi) */
  personUid?: NoteOwner;
  occasion?: NoteOccasion;
  remindAt: Date | null;
  remindedAt: Date | null;
  /** 열 때마다 Face ID 를 묻는다(빌드 86, noteLock.ts) */
  locked: boolean;
  pending: boolean;
}

export interface NoteDraft {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  personUid?: NoteOwner;
  occasion?: NoteOccasion;
  /** 사람 또는 날짜가 마지막 저장 뒤 달라졌나 */
  linkChanged?: boolean;
  /** 날짜가 마지막 저장 뒤 달라졌나 — 이때만 알림 시각을 다시 잡는다(본문 자동 저장이 보낸 알림을 되살리면 안 된다) */
  occasionChanged?: boolean;
}

export interface LocalNoteDraft extends NoteDraft {
  savedAt: number;
}

// 규칙(firestore.rules)과 같은 상한 — 넘으면 서버가 거절하니 화면에서 먼저 자른다.
export const NOTE_TITLE_MAX = 200;
export const NOTE_BODY_MAX = 50_000;

const itemsOf = (owner: NoteOwner) => collection(db, 'notes', owner, 'items');
const draftKey = (owner: NoteOwner) => `kk-notes-draft:v1:${owner}`;

/** 새 노트는 쓰기 전에 id를 정해 자동 저장이 겹쳐도 한 문서만 쓴다. */
export function createNoteId(owner: NoteOwner): string {
  return doc(itemsOf(owner)).id;
}

export function cleanOccasion(raw: unknown): NoteOccasion | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const x = raw as Record<string, unknown>;
  if (typeof x.label !== 'string' || !x.label.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.ymd ?? ''))
      || (x.source !== 'dday' && x.source !== 'anniv' && x.source !== 'custom')) return undefined;
  return {
    label: x.label.trim().slice(0, 24), ymd: String(x.ymd), source: x.source,
    ...(typeof x.key === 'string' && x.key ? { key: x.key.slice(0, 200) } : {}),
  };
}

export const cleanPerson = (raw: unknown): NoteOwner | undefined => (raw === 'udaeng' || raw === 'kkomi' ? raw : undefined);

/** 사람·날짜 비교용 열쇠 — 저장한 것과 쓰는 중인 것이 같은지 본다. */
export const linkKey = (n: Pick<NoteDraft, 'personUid' | 'occasion'>) => JSON.stringify([n.personUid ?? null, n.occasion ?? null]);
export const occasionKey = (n: Pick<NoteDraft, 'occasion'>) => JSON.stringify(n.occasion ?? null);

/** 서버에 보내는 값과 임시본 값을 같게 맞춰 확인된 임시본만 정확히 지운다. */
export function normalizeNoteDraft(draft: NoteDraft): NoteDraft {
  const occasion = cleanOccasion(draft.occasion);
  const personUid = cleanPerson(draft.personUid);
  return {
    id: draft.id,
    title: clip(draft.title.trim(), NOTE_TITLE_MAX),
    body: clip(draft.body.replace(/\s+$/, ''), NOTE_BODY_MAX),
    pinned: draft.pinned === true,
    ...(personUid ? { personUid } : {}),
    ...(occasion ? { occasion } : {}),
  };
}

type Comparable = Pick<NoteDraft, 'title' | 'body' | 'pinned' | 'personUid' | 'occasion'>;
function sameDraft(a: Comparable, b: Comparable): boolean {
  return a.title === b.title && a.body === b.body && a.pinned === b.pinned && linkKey(a) === linkKey(b);
}

/** 시연 모드에서는 진짜 사용자 임시본과 섞이지 않도록 localStorage를 전혀 읽지 않는다. */
export function readLocalNoteDrafts(owner: NoteOwner): Record<string, LocalNoteDraft> {
  if (isDemo() || typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(draftKey(owner)) ?? '{}') as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const valid: Record<string, LocalNoteDraft> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const x = value as Partial<LocalNoteDraft>;
      if (
        x.id !== id || typeof x.title !== 'string' || typeof x.body !== 'string' ||
        typeof x.pinned !== 'boolean' || typeof x.savedAt !== 'number'
      ) continue;
      const personUid = cleanPerson(x.personUid);
      const occasion = cleanOccasion(x.occasion);
      valid[id] = {
        id, title: x.title, body: x.body, pinned: x.pinned, savedAt: x.savedAt,
        ...(personUid ? { personUid } : {}), ...(occasion ? { occasion } : {}),
      };
    }
    return valid;
  } catch {
    return {};
  }
}

/** 입력할 때마다 동기 저장해 iOS가 웹뷰를 갑자기 내려도 마지막 글을 남긴다. */
export function writeLocalNoteDraft(owner: NoteOwner, draft: NoteDraft): void {
  if (isDemo() || typeof window === 'undefined') return;
  try {
    const normalized = normalizeNoteDraft(draft);
    const drafts = readLocalNoteDrafts(owner);
    // 바뀜 표시(linkChanged 등)는 저장 순간의 것이라 임시본엔 남기지 않는다 — 되살릴 때 서버 것과 다시 비교한다.
    const { linkChanged: _l, occasionChanged: _o, ...keep } = normalized;
    void _l; void _o;
    drafts[normalized.id] = { ...keep, savedAt: Date.now() };
    window.localStorage.setItem(draftKey(owner), JSON.stringify(drafts));
  } catch {
    // 저장 공간 차단·부족이어도 화면 입력은 계속 쓸 수 있어야 한다.
  }
}

/** 더 최신 입력이 생겼다면 예전 저장 완료가 그 임시본을 지우지 못하게 내용까지 확인한다. */
export function removeLocalNoteDraft(owner: NoteOwner, id: string, expected?: NoteDraft): void {
  if (isDemo() || typeof window === 'undefined') return;
  try {
    const drafts = readLocalNoteDrafts(owner);
    const current = drafts[id];
    if (!current || (expected && !sameDraft(current, normalizeNoteDraft(expected)))) return;
    delete drafts[id];
    if (Object.keys(drafts).length === 0) window.localStorage.removeItem(draftKey(owner));
    else window.localStorage.setItem(draftKey(owner), JSON.stringify(drafts));
  } catch {
    // 임시본 정리 실패는 다음 서버 확인 때 다시 시도한다.
  }
}

/** 두 기기에서 갈린 글을 새 노트로 따로 남긴다 — 어느 쪽도 말없이 사라지지 않게. 제목 끝에 어디 글인지 적는다. */
export async function keepNoteCopy(owner: NoteOwner, note: Pick<NoteDraft, 'title' | 'body'>, tag: string, locked = false): Promise<void> {
  const id = createNoteId(owner);
  const head = note.title.trim() || note.body.trim().split('\n')[0].slice(0, 30) || '노트';
  await saveNote(owner, { id, title: `${clip(head, NOTE_TITLE_MAX - tag.length - 3)} (${tag})`, body: note.body, pinned: false }, true);
  if (locked) await setNoteLocked(owner, id, true);   // 잠근 노트의 사본이 잠기지 않은 채 보이면 안 된다
}

/** 서버 확인 스냅샷과 내용이 같은 임시본만 지운다. */
export function clearConfirmedLocalDrafts(owner: NoteOwner, items: NoteItem[]): void {
  if (isDemo()) return;
  const drafts = readLocalNoteDrafts(owner);
  for (const item of items) {
    const draft = drafts[item.id];
    if (!item.pending && draft && sameDraft(draft, item)) {
      removeLocalNoteDraft(owner, item.id, draft);
    }
  }
}

/**
 * 지금 폰의 노트 주인. 로그인 열쇠(Firebase Auth)가 없으면 null — 규칙이 막으니 읽지도 쓰지도 못한다.
 * 1단계 AuthGate 는 열쇠가 없어도 앱을 열어 주므로(옛 기기), 여기서 한 번 더 받아 본다.
 */
export async function resolveNoteOwner(): Promise<NoteOwner | null> {
  if (isDemo()) return demoAs() === '꼼이' ? 'kkomi' : 'udaeng';
  // auth.ts 는 'use client' 라 위에서 바로 부르지 않는다(widgetPhoto.ts 와 같은 방식).
  const { getClientAuth, ensureClientAuth } = await import('./auth');
  const auth = getClientAuth();
  await auth.authStateReady();
  if (!auth.currentUser) await ensureClientAuth().catch(() => undefined);
  const uid = auth.currentUser?.uid;
  return uid === 'udaeng' || uid === 'kkomi' ? uid : null;
}

type NoteDoc = {
  title?: string;
  body?: string;
  pinned?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  personUid?: unknown;
  occasion?: unknown;
  remindAt?: Timestamp | null;
  remindedAt?: Timestamp | null;
  locked?: boolean;
};

/** 내 노트 전부, 최근 고친 순. 한 사람 많아야 수백 개라 통째로 받고 검색은 화면에서 거른다. */
export function subscribeNotes(
  owner: NoteOwner,
  cb: (items: NoteItem[], fromServer: boolean) => void,
  onError: (e: Error) => void,
): () => void {
  return onSnapshot(
    query(itemsOf(owner), orderBy('updatedAt', 'desc')),
    { includeMetadataChanges: true },
    (snap) => {
      cb(snap.docs.map((d) => {
        // 방금 쓴 노트는 서버 시각이 아직 없어서 estimate 로 받아야 맨 위에 「방금」으로 뜬다.
        const x = d.data({ serverTimestamps: 'estimate' }) as NoteDoc;
        return {
          id: d.id,
          title: typeof x.title === 'string' ? x.title : '',
          body: typeof x.body === 'string' ? x.body : '',
          pinned: x.pinned === true,
          createdAt: x.createdAt?.toDate?.() ?? null,
          updatedAt: x.updatedAt?.toDate?.() ?? null,
          personUid: cleanPerson(x.personUid),
          occasion: cleanOccasion(x.occasion),
          remindAt: x.remindAt?.toDate?.() ?? null,
          remindedAt: x.remindedAt?.toDate?.() ?? null,
          locked: x.locked === true,
          pending: isDemo() ? false : d.metadata.hasPendingWrites,
        };
      }), !snap.metadata.fromCache);
    },
    (e) => onError(e),
  );
}

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);

/** 첫 쓰기는 setDoc, 같은 세션의 다음 쓰기는 updateDoc으로 순서대로 큐에 넣는다. */
export async function saveNote(owner: NoteOwner, draft: NoteDraft, create: boolean): Promise<void> {
  const { id, title, body, pinned, personUid, occasion } = normalizeNoteDraft(draft);
  if (!title && !body.trim()) return;
  if (!create) {
    const patch: DocumentData = { title, body, pinned, updatedAt: serverTimestamp() };
    if (draft.linkChanged) {
      patch.personUid = personUid ?? deleteField();
      patch.occasion = occasion ?? deleteField();
      patch.schemaVersion = 2;
    }
    // 본문 자동 저장은 remindedAt 을 건드리지 않는다. 날짜를 바꾼 순간에만 새 알림으로 되돌린다.
    if (draft.occasionChanged) {
      patch.remindAt = occasion ? noteRemindAt(occasion.ymd) : deleteField();
      patch.remindedAt = occasion ? null : deleteField();
    }
    await settleDemoWrite(updateDoc(doc(itemsOf(owner), id), patch));
    return;
  }
  const linked = Boolean(occasion || personUid);
  await settleDemoWrite(setDoc(doc(itemsOf(owner), id), {
    title, body, pinned,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), schemaVersion: linked ? 2 : 1,
    ...(personUid ? { personUid } : {}),
    ...(occasion ? { occasion, remindAt: noteRemindAt(occasion.ymd), remindedAt: null } : {}),
  }));
}

/**
 * 잠금만 바꾼다 — 고정처럼 updatedAt 은 그대로(잠근다고 목록 맨 위로 오르면 안 된다).
 * ⚠️ 잠금 해제는 노트가 이미 Face ID 로 열린 상태에서만 부른다(화면이 지킨다).
 */
export async function setNoteLocked(owner: NoteOwner, id: string, locked: boolean): Promise<void> {
  await settleDemoWrite(updateDoc(doc(itemsOf(owner), id), { locked: locked ? true : deleteField() }));
}

/** 고정만 바꾼다 — 고친 시각(updatedAt)은 그대로 둬서 목록 순서가 흔들리지 않게. */
export async function setNotePinned(owner: NoteOwner, id: string, pinned: boolean): Promise<void> {
  await settleDemoWrite(updateDoc(doc(itemsOf(owner), id), { pinned }));
}

export async function deleteNote(owner: NoteOwner, id: string): Promise<void> {
  await settleDemoWrite(deleteDoc(doc(itemsOf(owner), id)));
}

/** 검색 — 제목·본문에서 대소문자 무시. 화면(NotesScreen)도 같은 규칙을 쓴다. */
export function matchesNote(n: Pick<NoteItem, 'title' | 'body'>, q: string): boolean {
  const k = q.trim().toLocaleLowerCase('ko');
  if (!k) return true;
  return n.title.toLocaleLowerCase('ko').includes(k) || n.body.toLocaleLowerCase('ko').includes(k);
}

// ── 편지로 꺼내기(이 탭에서 한 번) ─────────────────────────────
// URL 에 본문을 넣으면 방문 기록·로그에 사적인 글이 남는다. 다음 편지 화면이 읽는 즉시 지우는 칸만 쓴다(사이담과 같게).
const LETTER_HANDOFF_KEY = 'kk-note-to-letter';

export function stageNoteForLetter(body: string): boolean {
  if (typeof window === 'undefined' || !body.trim()) return false;
  try {
    window.sessionStorage.setItem(LETTER_HANDOFF_KEY, JSON.stringify({ body, at: Date.now() }));
    return true;
  } catch { return false; }
}

export function takeNoteForLetter(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LETTER_HANDOFF_KEY);
    window.sessionStorage.removeItem(LETTER_HANDOFF_KEY); // 읽었으면 바로 지운다 — 새 편지에 두 번 붙지 않게.
    if (!raw) return null;
    const v = JSON.parse(raw) as { body?: unknown; at?: unknown };
    // 오래 묵은 것(10분 넘음)은 버린다 — 나중에 편지를 새로 열었는데 옛 노트가 붙으면 놀란다.
    if (typeof v.at === 'number' && Date.now() - v.at > 10 * 60_000) return null;
    return typeof v.body === 'string' && v.body.trim() ? v.body : null;
  } catch {
    try { window.sessionStorage.removeItem(LETTER_HANDOFF_KEY); } catch { /* 넘어감 */ }
    return null;
  }
}

// ── 꼼톡 말풍선 → 노트에 담기 ───────────────────────────────
/** 새 노트 하나로 담는다. 상대에겐 아무 표시도 없다(노트 쓰기만). 담은 노트 id, 못 하면 null. */
export async function putTextInNote(text: string): Promise<string | null> {
  const owner = await resolveNoteOwner().catch(() => null);
  if (!owner || !text.trim()) return null;
  const id = createNoteId(owner);
  await saveNote(owner, { id, title: '', body: text, pinned: false }, true);
  return id;
}
