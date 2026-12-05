// 나만 보는 노트 — 2026-12-05 우댕 「노트가 있었으면 좋겠어 … 이건 혼자만 쓰는 기능이야, 우댕 따로, 꼼이 따로」.
// 첫 판(GPT 상의 + 우댕 「만들어줘」): 목록(최근 고친 순)·자동 날짜·검색(화면에서)·고정(핀)·빠른 입력. 태그·사진·체크리스트·휴지통은 나중.
//
// 경로: notes/{uid}/items/{noteId}. uid 는 **Firebase 로그인 열쇠의 uid**(udaeng|kkomi) — localStorage 의 이름이 아니다.
//   firestore.rules 가 notes 만 「request.auth.uid == uid」로 잠가서, 꼼이 계정으로는 우댕 노트를 못 읽는다(반대도).
//   ⚠️ 남는 구멍(우댕께 그대로 알림): 상대 4자리 로그인 코드를 알면 그 계정으로 들어올 수 있고, Firebase 관리자(콘솔·Admin)는 본다.
//      그래서 화면 문구는 「{상대} 계정으로는 열 수 없어요」까지만. 「아무도 못 봐요」라고 쓰지 말 것.
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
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
}

export interface NoteDraft {
  id?: string;
  title: string;
  body: string;
  pinned: boolean;
}

// 규칙(firestore.rules)과 같은 상한 — 넘으면 서버가 거절하니 화면에서 먼저 자른다.
export const NOTE_TITLE_MAX = 200;
export const NOTE_BODY_MAX = 50_000;

const itemsOf = (owner: NoteOwner) => collection(db, 'notes', owner, 'items');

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
  cb: (items: NoteItem[]) => void,
  onError: (e: Error) => void,
): () => void {
  return onSnapshot(
    query(itemsOf(owner), orderBy('updatedAt', 'desc')),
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
        };
      }));
    },
    (e) => onError(e),
  );
}

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);

/** id 없으면 새 노트. 제목·본문 둘 다 비면 아무것도 안 한다. */
export async function saveNote(owner: NoteOwner, draft: NoteDraft): Promise<void> {
  const title = clip(draft.title.trim(), NOTE_TITLE_MAX);
  const body = clip(draft.body.replace(/\s+$/, ''), NOTE_BODY_MAX);
  if (!title && !body.trim()) return;
  if (draft.id) {
    await settleDemoWrite(updateDoc(doc(itemsOf(owner), draft.id), {
      title, body, pinned: draft.pinned === true, updatedAt: serverTimestamp(),
    }));
    return;
  }
  await settleDemoWrite(addDoc(itemsOf(owner), {
    title, body, pinned: draft.pinned === true,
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
