// 위시 ↔ 또 갈래 — 사진·하트·댓글이 같이 가고, 둘이 한꺼번에 눌러도 하나만 남는다. 에뮬레이터에서만(scripts/emu.sh "npx vitest run tests/wishMove.emu.test.ts").
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, setDoc, Timestamp, type Firestore } from 'firebase/firestore';

const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
const box = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('../src/lib/firebase', () => ({ get db() { return box.db; } }));

describe.skipIf(!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host))('위시 ↔ 또 갈래', () => {
  let app: FirebaseApp; let db: Firestore;
  const id = 'emuWishMove';
  const at = Timestamp.fromMillis(1_700_000_000_000);
  const texts = async (col: string) => (await getDocs(collection(db, col, id, 'comments'))).docs.map((d) => d.data().text).sort();
  const get = async (col: string) => (await getDoc(doc(db, col, id))).data();
  beforeAll(async () => {
    app = initializeApp({ projectId: 'kkom-morning', apiKey: 'emu' }, 'wish-move-test');
    db = getFirestore(app);
    const [h, p] = host.split(':');
    connectFirestoreEmulator(db, h, Number(p), { mockUserToken: { sub: 'udaeng', user_id: 'udaeng' } });
    box.db = db;
    await setDoc(doc(db, 'wishlist', id), { category: 'food', title: '시험 가게', by: '꼼이', done: false, createdAt: at, photoUrls: ['a', 'b'], hearts: 3, commentCount: 2 });
    for (const t of ['하나', '둘']) await setDoc(doc(db, 'wishlist', id, 'comments', t), { by: '우댕', text: t, createdAt: at });
  });
  afterAll(async () => {
    for (const col of ['wishlist', 'again']) {
      for (const d of (await getDocs(collection(db, col, id, 'comments'))).docs) await deleteDoc(d.ref);
      await deleteDoc(doc(db, col, id));
    }
    await deleteApp(app);
  });
  it('옮기고 되돌려도 그대로', async () => {
    const { moveWishToAgain, moveAgainToWish } = await import('../src/lib/wishMove');
    await Promise.all([1, 2, 3].map(() => moveWishToAgain(id, '우댕')));
    expect(await moveWishToAgain(id, '우댕')).toBe(false);
    expect(await get('wishlist')).toBeUndefined();
    const a = await get('again');
    expect(a).toMatchObject({ title: '시험 가게', by: '꼼이', sentBy: '우댕', photoUrls: ['a', 'b'], hearts: 3, commentCount: 2 });
    expect(a?.wishlistCreatedAt.toMillis()).toBe(at.toMillis()); expect(a?.done).toBeUndefined();
    expect(await texts('again')).toEqual(['둘', '하나']); expect(await texts('wishlist')).toEqual([]);
    expect(await moveAgainToWish(id)).toBe(true);
    const w = await get('wishlist');
    expect(w).toMatchObject({ title: '시험 가게', by: '꼼이', done: false, photoUrls: ['a', 'b'], hearts: 3 });
    expect(w?.sentBy).toBeUndefined(); expect(await get('again')).toBeUndefined();
    expect(await texts('wishlist')).toEqual(['둘', '하나']);
  }, 30_000);
});
