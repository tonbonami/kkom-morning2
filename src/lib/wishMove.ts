// 위시리스트 ↔ 또 갈래 옮기기.
//   같은 문서 번호로 옮긴다 — 두 번 누르거나 둘이 같이 눌러도 하나만 남는다.
//   사진·하트·댓글도 같이 간다(12/25 점검: 예전엔 제목·링크·메모만 가고 나머지는 지워졌다).
import { collection, doc, getDoc, getDocs, getDocsFromServer, serverTimestamp, Timestamp, writeBatch, type DocumentData } from 'firebase/firestore';
import { db } from './firebase';
import { isDemo, settleDemoWrite } from './demo';

const now = () => (isDemo() ? Timestamp.now() : serverTimestamp());

export function wishToAgain(raw: DocumentData, by: string): DocumentData {
  const { done, doneAt, doneBy, createdAt, updatedAt, ...rest } = raw;
  void done; void doneAt; void doneBy; void updatedAt;
  return { ...rest, sentBy: by, ...(createdAt ? { wishlistCreatedAt: createdAt } : {}) };
}

export function againToWish(raw: DocumentData): DocumentData {
  const { sentBy, sentAt, wishlistCreatedAt, ...rest } = raw;
  void sentBy; void sentAt; void wishlistCreatedAt;
  return { ...rest, done: false };
}

/** 옮겼으면 true, 이미 옮겨졌거나 지워졌으면 false. 인터넷이 끊겼으면 던진다(댓글을 못 읽은 채 옮기면 댓글을 잃는다). */
async function move(from: 'wishlist' | 'again', to: 'wishlist' | 'again', id: string, build: (raw: DocumentData) => DocumentData): Promise<boolean> {
  const src = doc(db, from, id);
  const dst = doc(db, to, id);
  const commentsRef = collection(src, 'comments');
  const [snap, comments] = await Promise.all([getDoc(src), isDemo() ? getDocs(commentsRef) : getDocsFromServer(commentsRef)]);
  const raw = snap.data();
  if (!raw) return false;
  const b = writeBatch(db);
  b.set(dst, build(raw));
  comments.forEach((c) => {
    b.set(doc(dst, 'comments', c.id), c.data());
    b.delete(c.ref);
  });
  b.delete(src);
  await settleDemoWrite(b.commit());
  return true;
}

export const moveWishToAgain = (id: string, by: string) => move('wishlist', 'again', id, (raw) => ({ ...wishToAgain(raw, by), sentAt: now() }));
export const moveAgainToWish = (id: string) => move('again', 'wishlist', id, (raw) => ({ ...againToWish(raw), createdAt: now() }));
