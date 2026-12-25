// 예약편지 도착 알림이 크론 둘이 같은 분에 돌아도 한 번만 — 에뮬레이터에서만 돈다(scripts/emu.sh "npx vitest run tests/promoteLetters.emu.test.ts").
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, setDoc, Timestamp, type Firestore } from 'firebase/firestore';

const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
const sent = vi.hoisted(() => [] as { to: string; title: string }[]);
const box = vi.hoisted(() => ({ db: null as unknown }));

vi.mock('../src/lib/firebase', () => ({ get db() { return box.db; } }));
vi.mock('../src/lib/serverFirebaseAuth', () => ({ ensureServerFirebaseAuth: async () => true }));
vi.mock('../src/lib/notifyPartner.server', () => ({
  isPartnerName: (v: unknown) => v === '우댕' || v === '꼼이',
  notifyPartner: async (to: string, m: { title: string }) => { sent.push({ to, title: m.title }); return { ok: true, apns: true, web: false }; },
}));

describe.skipIf(!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host))('예약편지 도착', () => {
  let app: FirebaseApp; let db: Firestore;
  const ids = ['emuTestA', 'emuTestB', 'emuTestC'];
  const wrote = Timestamp.fromMillis(Date.now() - 3 * 86400_000);
  beforeAll(async () => {
    app = initializeApp({ projectId: 'kkom-morning', apiKey: 'emu' }, 'promote-test');
    db = getFirestore(app);
    const [h, p] = host.split(':');
    connectFirestoreEmulator(db, h, Number(p), { mockUserToken: { sub: 'server', user_id: 'server' } });
    box.db = db;
    const past = Timestamp.fromMillis(Date.now() - 60_000), later = Timestamp.fromMillis(Date.now() + 3600_000);
    await setDoc(doc(db, 'letters', ids[0]), { from: '우댕', to: '꼼이', createdAt: wrote, openAt: past, sealed: true });
    await setDoc(doc(db, 'letterVault', ids[0]), { body: '시험', mood: 'none' });
    await setDoc(doc(db, 'letters', ids[1]), { from: '꼼이', to: '우댕', createdAt: past, openAt: past, notifiedAt: past, sealed: false });
    await setDoc(doc(db, 'letters', ids[2]), { from: '꼼이', to: '우댕', createdAt: past, openAt: later, sealed: true });
  });
  afterAll(async () => {
    for (const id of ids) { await deleteDoc(doc(db, 'letters', id)); await deleteDoc(doc(db, 'letterVault', id)); }
    await deleteApp(app);
  });
  it('넷이 한꺼번에 돌아도 알림은 한 번, 본문은 풀린다', async () => {
    const { promotePendingLetters } = await import('../src/lib/promoteLetters');
    await Promise.all([1, 2, 3, 4].map(() => promotePendingLetters()));
    await promotePendingLetters();
    expect(sent).toEqual([{ to: '꼼이', title: '💌 우댕의 예약 편지가 도착했어' }]);
    const a = (await getDoc(doc(db, 'letters', ids[0]))).data();
    expect(a?.sealed).toBe(false); expect(a?.body).toBe('시험'); expect(a?.revealVersion).toBe(1);
    // 편지함 맨 위에 새 편지로 오르게 도착 시각이 createdAt 이 되고, 쓴 날은 따로 남는다
    expect(a?.createdAt.toMillis()).toBe(a?.openAt.toMillis()); expect(a?.writtenAt.toMillis()).toBe(wrote.toMillis());
    expect((await getDoc(doc(db, 'letterVault', ids[0]))).exists()).toBe(false);
    expect((await getDoc(doc(db, 'letters', ids[2]))).data()?.sealed).toBe(true);
  }, 30_000);
});
