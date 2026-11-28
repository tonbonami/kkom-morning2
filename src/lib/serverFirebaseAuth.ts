// 서버 라우트가 기존 클라이언트 SDK 코드를 그대로 쓸 때 붙이는 Firebase Auth 열쇠.
// Admin SDK로 만든 server 커스텀 토큰을 같은 Firebase 앱에 한 번 로그인해 재사용한다.
import { getAuth, signInWithCustomToken } from 'firebase/auth';
import { firebaseApp } from './firebase';
import { adminAuth } from './firebaseAdmin';

let ready: Promise<boolean> | null = null;
let warned = false;

export function ensureServerFirebaseAuth(): Promise<boolean> {
  if (typeof window !== 'undefined') return Promise.resolve(false);
  if (ready) return ready;
  ready = (async () => {
    const auth = getAuth(firebaseApp);
    if (auth.currentUser?.uid === 'server') return true;
    const admin = adminAuth();
    if (!admin) {
      if (!warned) console.warn('[server auth] Admin 설정이 없어 열린 규칙 폴백으로 실행해요');
      warned = true;
      return false;
    }
    const token = await admin.createCustomToken('server', { name: 'server' });
    await signInWithCustomToken(auth, token);
    return auth.currentUser?.uid === 'server';
  })().catch((error) => {
    ready = null;
    console.error('[server auth] Firebase 열쇠 준비 실패:', error);
    return false;
  });
  return ready;
}
