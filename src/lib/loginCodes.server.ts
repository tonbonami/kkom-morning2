// 꼼모닝 로그인 코드 확인 — 서버 전용. 클라이언트에서 import 하지 말 것.
// env를 넣는 순간 공개 저장소에 남은 예전 코드는 즉시 무효가 된다.
import { createHash, timingSafeEqual } from 'node:crypto';
import { adminDb } from './firebaseAdmin';

export type LoginIdentity = { uid: 'udaeng' | 'kkomi'; name: '우댕' | '꼼이' };
type Attempt = { fails?: number; lockUntil?: number };

const MAX_FAILS = 5;            // 한 기기(IP)
// 전체(모든 IP 합) — 5 면 낯선 사람이 일부러 틀려서 두 사람 로그인을 계속 막을 수 있다. 4자리 대입 속도만 묶을 만큼(15분 30번).
const MAX_FAILS_GLOBAL = 30;
const LOCK_MS = 15 * 60 * 1000;
const ATTEMPTS = 'skin/_loginAuth/attempts';

// 왜: 새 env를 넣기 전 배포해도 두 폰이 잠기지 않게, 기존 값은 서버 안에서만 임시 폴백한다.
const LEGACY_CODES: Record<LoginIdentity['uid'], string> = {
  udaeng: '0319',
  kkomi: '0928',
};

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function configuredCode(uid: LoginIdentity['uid']): string {
  const env = uid === 'udaeng' ? process.env.KKOM_LOGIN_CODE_UDAENG : process.env.KKOM_LOGIN_CODE_KKOMI;
  return env?.normalize('NFC').trim() || LEGACY_CODES[uid];
}

function ipKey(ip: string): string {
  return `ip-${createHash('sha256').update(ip || 'unknown').digest('hex').slice(0, 24)}`;
}

export async function checkLoginCode(
  rawCode: string,
  ip: string,
): Promise<LoginIdentity | 'bad' | 'locked' | 'unconfigured'> {
  const db = adminDb();
  if (!db) return 'unconfigured';
  const code = rawCode.normalize('NFC').trim();
  const identity: LoginIdentity | null = safeEqual(code, configuredCode('udaeng'))
    ? { uid: 'udaeng', name: '우댕' }
    : safeEqual(code, configuredCode('kkomi'))
      ? { uid: 'kkomi', name: '꼼이' }
      : null;

  const globalRef = db.doc(`${ATTEMPTS}/global`);
  const ipRef = db.doc(`${ATTEMPTS}/${ipKey(ip)}`);
  return db.runTransaction(async (tx) => {
    const [globalSnap, ipSnap] = await Promise.all([tx.get(globalRef), tx.get(ipRef)]);
    const global = (globalSnap.data() ?? {}) as Attempt;
    const local = (ipSnap.data() ?? {}) as Attempt;
    const now = Date.now();
    if ((global.lockUntil ?? 0) > now || (local.lockUntil ?? 0) > now) return 'locked';

    if (identity) {
      tx.set(globalRef, { fails: 0, lockUntil: 0, lastOk: now }, { merge: true });
      tx.set(ipRef, { fails: 0, lockUntil: 0, lastOk: now }, { merge: true });
      return identity;
    }

    const nextGlobal = (global.fails ?? 0) + 1;
    const nextLocal = (local.fails ?? 0) + 1;
    const globalLocked = nextGlobal >= MAX_FAILS_GLOBAL;
    const localLocked = nextLocal >= MAX_FAILS;
    tx.set(globalRef, {
      fails: globalLocked ? 0 : nextGlobal,
      lockUntil: globalLocked ? now + LOCK_MS : 0,
      lastFail: now,
    }, { merge: true });
    tx.set(ipRef, {
      fails: localLocked ? 0 : nextLocal,
      lockUntil: localLocked ? now + LOCK_MS : 0,
      lastFail: now,
    }, { merge: true });
    return globalLocked || localLocked ? 'locked' : 'bad';
  });
}
