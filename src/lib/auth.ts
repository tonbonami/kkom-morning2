'use client';

import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  onIdTokenChanged,
  signInWithCustomToken,
  signOut,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import { firebaseApp } from './firebase';
import { isDemo } from './demo';
import { EMU_PORTS, usingEmulator } from './emu';
import { clearNativeAuth, syncNativeAuth } from './nativeAuth';

export type KkomIdentity = { uid: 'udaeng' | 'kkomi'; name: '우댕' | '꼼이' };
type LoginResponse = KkomIdentity & { token: string };

let clientAuth: Auth | null = null;

export function getClientAuth(): Auth {
  if (clientAuth) return clientAuth;
  try {
    // 왜: WKWebView에서 getAuth 기본 팝업 리졸버가 멈출 수 있어 필요한 persistence만 명시한다.
    clientAuth = initializeAuth(firebaseApp, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    });
  } catch {
    // Fast Refresh 또는 다른 모듈이 이미 초기화한 경우 같은 인스턴스를 쓴다.
    clientAuth = getAuth(firebaseApp);
  }
  if (usingEmulator) {
    try { connectAuthEmulator(clientAuth, `http://127.0.0.1:${EMU_PORTS.auth}`, { disableWarnings: true }); } catch { /* 이미 붙음 */ }
  }
  return clientAuth;
}

function normalizeStoredName(raw: unknown): KkomIdentity['name'] | null {
  return raw === '우댕' ? '우댕' : raw === '꼼이' || raw === '꼼✌️' ? '꼼이' : null;
}

export function storedIdentity(): KkomIdentity | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = JSON.parse(localStorage.getItem('kkom-user') || '{}');
    const name = normalizeStoredName(saved.name) ?? normalizeStoredName(saved.이름);
    if (!name) return null;
    return { uid: name === '우댕' ? 'udaeng' : 'kkomi', name };
  } catch { return null; }
}

function storedCode(): string | null {
  try {
    const code = JSON.parse(localStorage.getItem('kkom-user') || '{}').로그인코드;
    return typeof code === 'string' && /^\d{4}$/.test(code) ? code : null;
  } catch { return null; }
}

function saveUser(code: string, identity: KkomIdentity): void {
  const user = {
    로그인코드: code,
    이름: identity.name === '꼼이' ? '꼼✌️' : identity.name,
    name: identity.name,
  };
  localStorage.setItem('kkom-user', JSON.stringify(user));
}

async function requestCustomToken(code: string): Promise<LoginResponse> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.token || !data?.uid || !data?.name) {
    const error = new Error(data?.error || 'login_failed') as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return data as LoginResponse;
}

async function handToNative(user: FirebaseUser): Promise<void> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '';
  if (!apiKey || !user.refreshToken) return;
  await syncNativeAuth({ refreshToken: user.refreshToken, uid: user.uid, apiKey });
}

export async function loginWithCode(code: string): Promise<KkomIdentity> {
  if (isDemo()) return { uid: 'udaeng', name: '우댕' };
  const result = await requestCustomToken(code);
  const credential = await signInWithCustomToken(getClientAuth(), result.token);
  saveUser(code, result);
  markAuthed(result.uid);
  await handToNative(credential.user);
  return { uid: result.uid, name: result.name };
}

export type AuthGateResult = 'ready' | 'fresh' | 'missing' | 'rejected' | 'demo';   // fresh = 열쇠가 없어서 방금 새로 받음

// 이 폰에서 지난번에 로그인이 됐나 — 됐으면 서버 확인(인터넷 왕복)을 기다리지 않고 홈부터 연다(12/25 속도).
//   열쇠가 아니라 표시일 뿐이다. 저장소(Firestore·Storage·실시간DB)는 스스로 로그인 확인이 끝나기를 기다렸다가 읽는다.
const AUTHED = 'kk-authed';
export function markAuthed(uid: string | null): void {
  try { if (uid) localStorage.setItem(AUTHED, uid); else localStorage.removeItem(AUTHED); } catch { /* 못 적으면 예전처럼 기다린다 */ }
}
export function wasAuthed(): boolean {
  try { const who = storedIdentity(); return !!who && localStorage.getItem(AUTHED) === who.uid; } catch { return false; }
}

export async function ensureClientAuth(): Promise<AuthGateResult> {
  if (isDemo()) return 'demo';
  const auth = getClientAuth();
  if (usingEmulator) {
    // 로컬 시험 — 로그인 코드 없이, 저장된 이름(kkom-user.name)으로 에뮬레이터에 들어간다. 진짜 서버와는 상관없다.
    const who = storedIdentity();
    if (!who) return 'missing';
    await auth.authStateReady();
    if (auth.currentUser?.uid !== who.uid) await signInWithCustomToken(auth, JSON.stringify({ uid: who.uid }));
    if (new URLSearchParams(window.location.search).get('emuseed') === '1') {
      // 빈 창고에 시연용 예시 데이터를 한 번 부어 둔다(화면 점검 로봇용).
      const [{ seedDemo }, { db }] = await Promise.all([import('./demoSeed'), import('./firebase')]);
      const n = await seedDemo(db);
      document.documentElement.dataset.emuSeed = String(n);
    }
    markAuthed(who.uid);
    return 'ready';
  }
  await auth.authStateReady();
  if (auth.currentUser) {
    markAuthed(auth.currentUser.uid);
    await handToNative(auth.currentUser);
    return 'ready';
  }
  const code = storedCode();
  if (!code) return 'missing';
  try {
    await loginWithCode(code);
    return 'fresh';
  } catch (error) {
    const status = (error as { status?: number }).status;
    // 새 env 코드로 바뀌어 옛 코드가 거절된 경우만 저장 신원을 지운다. 일시 장애에는 기존 폰 로그인을 보존한다.
    if (status === 400 || status === 401) {
      try { localStorage.removeItem('kkom-user'); } catch {}
      markAuthed(null);
      await signOut(auth).catch(() => {});
      await clearNativeAuth();
      return 'rejected';
    }
    throw error;
  }
}

export function observeNativeAuth(): () => void {
  if (isDemo()) return () => {};
  return onIdTokenChanged(getClientAuth(), (user) => {
    if (user) void handToNative(user);
  });
}

export async function logoutUser(): Promise<void> {
  try { localStorage.removeItem('kkom-user'); } catch {}
  markAuthed(null);
  if (!isDemo()) await signOut(getClientAuth()).catch(() => {});
  await clearNativeAuth();
}
