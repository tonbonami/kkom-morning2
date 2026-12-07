// 나만 보는 노트 — 2026-12-05 우댕 「노트가 있었으면 좋겠어 … 이건 혼자만 쓰는 기능이야, 우댕 따로, 꼼이 따로」.
// 첫 판(GPT 상의 + 우댕 「만들어줘」): 목록(최근 고친 순)·자동 날짜·검색(화면에서)·고정(핀)·빠른 입력. 태그·사진·체크리스트·휴지통은 나중.
//
// 경로: notes/{uid}/items/{noteId}. uid 는 **Firebase 로그인 열쇠의 uid**(udaeng|kkomi) — localStorage 의 이름이 아니다.
//   firestore.rules 가 notes 만 「request.auth.uid == uid」로 잠가서, 꼼이 계정으로는 우댕 노트를 못 읽는다(반대도).
//   ⚠️ 남는 구멍(우댕께 그대로 알림): 상대 4자리 로그인 코드를 알면 그 계정으로 들어올 수 있고, Firebase 관리자(콘솔·Admin)는 본다.
//      그래서 화면 문구는 「{상대} 계정으로는 열 수 없어요」까지만. 「아무도 못 봐요」라고 쓰지 말 것.
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { demoAs, isDemo, settleDemoWrite } from './demo';

export type NoteOwner = 'udaeng' | 'kkomi';

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
  pending: boolean;
}

export interface NoteDraft {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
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

/** 서버에 보내는 값과 임시본 값을 같게 맞춰 확인된 임시본만 정확히 지운다. */
export function normalizeNoteDraft(draft: NoteDraft): NoteDraft {
  return {
    id: draft.id,
    title: clip(draft.title.trim(), NOTE_TITLE_MAX),
    body: clip(draft.body.replace(/\s+$/, ''), NOTE_BODY_MAX),
    pinned: draft.pinned === true,
  };
}

function sameDraft(a: Pick<NoteDraft, 'title' | 'body' | 'pinned'>, b: Pick<NoteDraft, 'title' | 'body' | 'pinned'>): boolean {
  return a.title === b.title && a.body === b.body && a.pinned === b.pinned;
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
      valid[id] = { id, title: x.title, body: x.body, pinned: x.pinned, savedAt: x.savedAt };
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
    drafts[normalized.id] = { ...normalized, savedAt: Date.now() };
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
  const { id, title, body, pinned } = normalizeNoteDraft(draft);
  if (!title && !body.trim()) return;
  if (!create) {
    await settleDemoWrite(updateDoc(doc(itemsOf(owner), id), {
      title, body, pinned, updatedAt: serverTimestamp(),
    }));
    return;
  }
  await settleDemoWrite(setDoc(doc(itemsOf(owner), id), {
    title, body, pinned,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), schemaVersion: 1,
  }));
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
