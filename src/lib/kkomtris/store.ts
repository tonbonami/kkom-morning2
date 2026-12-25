// 꼼트리스 저장 — 둘이 이어 쌓기(kkomtris/relay 한 장) · 하루 한 판(kkomtrisDaily/{YYYYMMDD}) · 혼자 한 판 최고 점수(kkomtris/stats).
//   판은 60자 글자(engine.encodeGrid)로 둔다.
//   이어 쌓기는 차례인 사람만 쓴다. 넘길 때는 runTransaction 으로 「지금 내 차례가 맞나」를 확인하고 rev 를 올린 뒤 /api/kkomtris-push 로 상대에게 알린다.
//   ⚠️ 시연 모드(?demo=1): 메모리 Firestore 라 트랜잭션·서버 알림 없이 setDoc 만(settleDemoWrite). 한 사람이 두 차례를 다 해 볼 수 있다.
import { collection, doc, getDoc, onSnapshot, runTransaction, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { db, usingEmulator } from '@/lib/firebase';
import { isDemo, settleDemoWrite } from '@/lib/demo';
import { RELAY_PER_TURN, cloudSpot, decodeGrid, encodeGrid, newGrid, other, rng32, type Grid, type Who } from './engine';

export type Person = '우댕' | '꼼이';
export const whoOf = (name: Person): Who => (name === '꼼이' ? 'k' : 'u');
export const personOf = (w: Who): Person => (w === 'k' ? '꼼이' : '우댕');
const uidOf = (w: Who) => (w === 'k' ? 'kkomi' : 'udaeng');

export type GiftKind = 'honey' | 'cloud';
export interface RelayState {
  grid: Grid;
  turn: Who;
  left: number;
  team: number;
  hugs: number;
  rev: number;
  round: number;
  status: 'playing' | 'won' | 'over';
  honeyFor: Who | null;              // 이 사람이 쓸 꿀방울이 하나 있다
  lastGift: { from: Who; kind: GiftKind } | null;
  lastBy: Who | null;                // 마지막으로 놓은(넘긴) 사람
  wins: number;
  updatedAt: Date | null;
}

const RELAY = () => doc(db, 'kkomtris', 'relay');
const STATS = () => doc(db, 'kkomtris', 'stats');
const now = () => (isDemo() ? Timestamp.now() : serverTimestamp());

function parseRelay(x: Record<string, unknown> | undefined): RelayState | null {
  if (!x || typeof x.grid !== 'string') return null;
  const w = (v: unknown): Who | null => (v === 'k' || v === 'u' ? v : null);
  const g = x.lastGift as { from?: unknown; kind?: unknown } | null | undefined;
  const ts = x.updatedAt as { toDate?: () => Date } | undefined;
  return {
    grid: decodeGrid(x.grid),
    turn: w(x.turn) ?? 'u',
    left: typeof x.left === 'number' ? x.left : RELAY_PER_TURN,
    team: typeof x.team === 'number' ? x.team : 0,
    hugs: typeof x.hugs === 'number' ? x.hugs : 0,
    rev: typeof x.rev === 'number' ? x.rev : 0,
    round: typeof x.round === 'number' ? x.round : 0,
    status: x.status === 'won' || x.status === 'over' ? x.status : 'playing',
    honeyFor: w(x.honeyFor),
    lastGift: g && w(g.from) && (g.kind === 'honey' || g.kind === 'cloud') ? { from: w(g.from)!, kind: g.kind } : null,
    lastBy: w(x.lastBy),
    wins: typeof x.wins === 'number' ? x.wins : 0,
    updatedAt: ts?.toDate?.() ?? null,
  };
}

/** 이어 쌓기 판 구독. 아직 한 번도 안 열었으면 null. */
export function subscribeRelay(cb: (s: RelayState | null) => void): () => void {
  return onSnapshot(RELAY(), (snap) => cb(parseRelay(snap.data())), () => cb(null));
}

function pushRelay(event: 'pass' | 'won', rev: number): void {
  if (isDemo() || usingEmulator) return;
  fetch('/api/kkomtris-push', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, rev }),
  }).catch(() => {});
}

function pushDaily(ymd: string): void {
  if (isDemo() || usingEmulator) return;
  fetch('/api/kkomtris-push', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'daily', ymd }),
  }).catch(() => {});
}

/** 새 판 — 연 사람이 먼저 한다. */
export async function startRelayRound(me: Who, prev: RelayState | null): Promise<void> {
  await settleDemoWrite(setDoc(RELAY(), {
    grid: encodeGrid(newGrid()), turn: me, left: RELAY_PER_TURN, team: 0, hugs: 0,
    rev: (prev?.rev ?? 0) + 1, round: (prev?.round ?? 0) + 1, status: 'playing',
    honeyFor: null, lastGift: null, lastBy: null, wins: prev?.wins ?? 0,
    updatedAt: now(),
  }));
}

export interface RelayProgress { grid: Grid; left: number; team: number; hugs: number; honeyFor: Who | null }

/** 내 차례 중 한 개 놓을 때마다(앱을 닫아도 이어서 하게). 차례인 사람만 부른다. */
export async function saveRelayProgress(me: Who, p: RelayProgress): Promise<void> {
  await settleDemoWrite(setDoc(RELAY(), {
    grid: encodeGrid(p.grid), left: p.left, team: p.team, hugs: p.hugs, honeyFor: p.honeyFor,
    lastBy: me, updatedAt: now(),
  }, { merge: true }));
}

/** 내 차례 8개 끝 → 선물 하나 골라 넘기기. 구름은 넘기는 순간 판에 놓인다. 성공하면 true. */
export async function passRelay(me: Who, p: RelayProgress, gift: GiftKind): Promise<boolean> {
  const to = other(me);
  const grid = p.grid.map((row) => row.map((q) => (q ? { ...q } : null)));
  if (gift === 'cloud') {
    const spot = cloudSpot(grid, rng32((Date.now() & 0x7fffffff) ^ 0x5bd1e995));
    if (spot) grid[spot[0]][spot[1]] = { t: 'c', n: 2 };
  }
  const data = {
    grid: encodeGrid(grid), turn: to, left: RELAY_PER_TURN, team: p.team, hugs: p.hugs,
    honeyFor: gift === 'honey' ? to : p.honeyFor === to ? to : null,
    lastGift: { from: me, kind: gift }, lastBy: me, status: 'playing',
    updatedAt: now(),
  };
  if (isDemo() || usingEmulator) {
    const cur = parseRelay((await getDoc(RELAY()).catch(() => null))?.data());
    await settleDemoWrite(setDoc(RELAY(), { ...data, rev: (cur?.rev ?? 0) + 1 }, { merge: true }));
    return true;
  }
  const rev = await runTransaction(db, async (tx) => {
    const s = await tx.get(RELAY());
    const cur = parseRelay(s.data());
    if (!cur || cur.status !== 'playing' || cur.turn !== me) return null;
    tx.set(RELAY(), { ...data, rev: cur.rev + 1, passedAt: serverTimestamp() }, { merge: true });
    return cur.rev + 1;
  }).catch(() => null);
  if (rev === null) return false;
  pushRelay('pass', rev);
  return true;
}

/** 판이 끝남 — 10줄 성공(won) 또는 꽉 참(over). */
export async function finishRelay(me: Who, p: RelayProgress, status: 'won' | 'over'): Promise<void> {
  const cur = parseRelay((await getDoc(RELAY()).catch(() => null))?.data());
  if (cur && cur.status !== 'playing') return;
  const rev = (cur?.rev ?? 0) + 1;
  await settleDemoWrite(setDoc(RELAY(), {
    grid: encodeGrid(p.grid), team: p.team, hugs: p.hugs, honeyFor: null, left: p.left,
    status, lastBy: me, rev, wins: (cur?.wins ?? 0) + (status === 'won' ? 1 : 0),
    updatedAt: now(),
  }, { merge: true }));
  if (status === 'won') pushRelay('won', rev);
}

// ── 하루 한 판 ──
export interface DailyResult { grid: Grid; score: number; hugs: number; lines: number; blocked: boolean }
export type DailyDoc = Partial<Record<Person, DailyResult>>;

const DAILY = (ymd: string) => doc(db, 'kkomtrisDaily', ymd);

function parseDaily(x: Record<string, unknown> | undefined): DailyDoc {
  const out: DailyDoc = {};
  for (const w of ['u', 'k'] as Who[]) {
    const v = x?.[uidOf(w)] as Record<string, unknown> | undefined;
    if (!v || typeof v.grid !== 'string') continue;
    out[personOf(w)] = {
      grid: decodeGrid(v.grid),
      score: typeof v.score === 'number' ? v.score : 0,
      hugs: typeof v.hugs === 'number' ? v.hugs : 0,
      lines: typeof v.lines === 'number' ? v.lines : 0,
      blocked: v.blocked === true,
    };
  }
  return out;
}

export function subscribeDaily(ymd: string, cb: (d: DailyDoc) => void): () => void {
  return onSnapshot(DAILY(ymd), (snap) => cb(parseDaily(snap.data())), () => cb({}));
}

/** 오늘 내 기록 — 처음 한 번만 남는다(다시 해도 안 바뀜).
 *  보내기 전에 폰에 적어 두고, 가면 지운다. 못 가면 던지고 resendDaily 가 다음에 다시 보낸다(12/25 점검: 못 가도 말이 없었다). */
const UNSENT_DAILY = (me: Who) => `kk-kkomtris-daily:v1:${uidOf(me)}`;
type DailyValue = { grid: string; score: number; hugs: number; lines: number; blocked: boolean };
export async function saveDaily(ymd: string, me: Who, r: DailyResult): Promise<void> {
  const value: DailyValue = { grid: encodeGrid(r.grid), score: r.score, hugs: r.hugs, lines: r.lines, blocked: r.blocked };
  if (!isDemo()) { try { localStorage.setItem(UNSENT_DAILY(me), JSON.stringify({ ymd, value })); } catch {} }
  await sendDaily(ymd, me, value);
}
async function sendDaily(ymd: string, me: Who, value: DailyValue): Promise<void> {
  const field = uidOf(me);
  if (isDemo()) {
    const cur = (await getDoc(DAILY(ymd)).catch(() => null))?.data();
    if (cur?.[field]) return;
    await settleDemoWrite(setDoc(DAILY(ymd), { [field]: { ...value, at: now() } }, { merge: true }));
    return;
  }
  const created = await runTransaction(db, async (tx) => {
    const s = await tx.get(DAILY(ymd));
    if (s.data()?.[field]) return false;
    tx.set(DAILY(ymd), { [field]: { ...value, at: now() } }, { merge: true });
    return true;
  });
  try { localStorage.removeItem(UNSENT_DAILY(me)); } catch {}
  if (created) pushDaily(ymd);
}
/** 지난번에 못 보낸 하루 한 판이 있으면 그날 자리에 보낸다. */
export async function resendDaily(me: Who): Promise<void> {
  if (isDemo()) return;
  const raw = localStorage.getItem(UNSENT_DAILY(me));
  if (!raw) return;
  const x = JSON.parse(raw) as { ymd: string; value: DailyValue };
  await sendDaily(x.ymd, me, x.value);
}

/** 하루 한 판 전적 — 둘 다 한 날만 센다(점수가 높은 쪽이 그날 승). 하루 한 문서라 모아 읽어도 작다. */
export interface DailyRecord { 우댕: number; 꼼이: number; ties: number; days: number }
export function subscribeDailyRecord(cb: (r: DailyRecord) => void): () => void {
  return onSnapshot(collection(db, 'kkomtrisDaily'), (qs) => {
    const r: DailyRecord = { 우댕: 0, 꼼이: 0, ties: 0, days: 0 };
    qs.forEach((d) => {
      const x = parseDaily(d.data());
      if (!x.우댕 || !x.꼼이) return;
      r.days++;
      if (x.우댕.score > x.꼼이.score) r.우댕++; else if (x.꼼이.score > x.우댕.score) r.꼼이++; else r.ties++;
    });
    cb(r);
  }, () => cb({ 우댕: 0, 꼼이: 0, ties: 0, days: 0 }));
}

// ── 혼자 한 판 최고 점수 ──
// 0 = 「끝까지」(시간 없이 꽉 찰 때까지, 우댕 12/22 「끝까지 단추 넣어줘」)
export type SoloLimit = 60 | 120 | 0;
export type SoloKey = 's60' | 's120' | 'sEnd';
export const soloKey = (l: SoloLimit): SoloKey => (l === 0 ? 'sEnd' : l === 60 ? 's60' : 's120');
export type SoloBest = Partial<Record<Person, Partial<Record<SoloKey, number>>>>;

export function subscribeSoloBest(cb: (b: SoloBest) => void): () => void {
  return onSnapshot(STATS(), (snap) => {
    const x = snap.data()?.best as Record<string, Partial<Record<SoloKey, number>>> | undefined;
    cb({ 우댕: x?.udaeng, 꼼이: x?.kkomi });
  }, () => cb({}));
}

export async function saveSoloBest(me: Who, limit: SoloLimit, score: number, prev: number | undefined): Promise<void> {
  if (prev !== undefined && score <= prev) return;
  await settleDemoWrite(setDoc(STATS(), { best: { [uidOf(me)]: { [soloKey(limit)]: score } } }, { merge: true }));
}
