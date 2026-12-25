// 슈퍼 꿀됑 미션(처음 이름 「심부름」, 우댕 12/15 「오늘의 미션이라고 해줘」) — 꼼이가 우댕(꿀됑)에게 맡기는 일. 우댕 2026-12-15 「꼼이가 나한테 부탁하는 일들이 있어 …」.
//   GPT 설계 상의: art/kkuldaeng/super-errand/plan/gpt-answer.md (기한 네 가지·오늘 묶음 정의·데이터 모양·함정).
//
// 데이터
//   errands/{id}            맡긴 일 하나(꼼이 → 우댕). status open → done(우댕) / cancelled(꼼이).
//   messages/errand-{id}-assigned · errand-{id}-done
//                           꼼톡 특별 카드(kind 'errand'). id 를 고정해 두 번 눌러도 한 장. from 은 보낸 사람(안 읽음 점이 맞게).
//   errandCelebrations/{오늘-끝낸수}  「오늘 할 일을 모두 완료」 작별 장면 한 번 — seenBy 에 본 사람이 쌓인다(안 본 사람은 다음에 홈에서).
//
// 「오늘 묶음」 = 오늘 기한(오늘 안에·오늘 몇 시까지) + 지난 날짜부터 밀린 일. 내일 이후·기한 없음은 빼고 센다.
//   묶음이 1개 이상이었다가 0개가 되면 작별. 다른 일(내일·기한 없음)이 남아 있으면 카드는 그 일들로 남는다.
import { db, usingEmulator } from './firebase';
import {
  collection, doc, onSnapshot, query, orderBy, limit, serverTimestamp, Timestamp,
  writeBatch, runTransaction, updateDoc, arrayUnion, arrayRemove, getDocs, where,
} from 'firebase/firestore';
import { kstParts, formatKstTime } from './kst';
import { isPractice, practiceBlocked } from './practice';
import { isDemo, settleDemoWrite } from './demo';

export type DeadlineType = 'day' | 'time' | 'none';
export type ErrandStatus = 'open' | 'done' | 'cancelled';

export interface Errand {
  id: string;
  title: string;
  requester: string;     // '꼼이'
  assignee: string;      // '우댕'
  status: ErrandStatus;
  deadlineType: DeadlineType;
  dueDay: string | null; // 'YYYY-MM-DD' KST — day·time 둘 다(time 은 dueAt 의 날짜)
  dueAt: Date | null;    // time 일 때만
  createdAt: Date | null;
  completedAt: Date | null;
}

/** replay = 「봤다」로 찍혔지만 다시 보여 줄 사람(12/15 꼼이가 꼼톡 보던 사이 작별이 홈 뒤에서 혼자 끝나 seenBy 에 찍힘 → 우댕 「첫화면에서 볼 수 있게」). */
export interface ErrandCelebration { id: string; dayKey: string; titles: string[]; seenBy: string[]; replay: string[]; createdAt: Date | null }

export const ERRAND_TITLE_MAX = 60;
/** 홈 카드·시트·꼼톡 카드가 같이 쓰는 그림 */
export const SUPER_KKUL_IMG = '/emo/kkuldaeng/errand/super-fly.webp';

// ── 날짜 ──────────────────────────────────────────────────────────────────
/** 'YYYY-MM-DD'(KST) — 문자열 비교로 앞뒤를 가린다. */
export function kstYmd(d: Date): string {
  const p = kstParts(d);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}
export function kstTomorrowYmd(now: Date): string {
  return kstYmd(new Date(now.getTime() + 24 * 3600e3));
}

/** 「오늘 묶음」에 드는 열린 일인가(오늘 기한 + 밀린 일). */
export function inTodayBundle(e: Errand, now: Date): boolean {
  if (e.deadlineType === 'none' || !e.dueDay) return false;
  return e.dueDay <= kstYmd(now);
}

export function isOverdue(e: Errand, now: Date): boolean {
  if (e.status !== 'open') return false;
  if (e.deadlineType === 'time' && e.dueAt) return e.dueAt.getTime() < now.getTime();
  if (e.deadlineType === 'day' && e.dueDay) return e.dueDay < kstYmd(now);
  return false;
}

function mdLabel(ymd: string): string {
  const [, m, d] = ymd.split('-').map(Number);
  return `${m}월 ${d}일`;
}

/** 「오늘 안에」「오후 6:00까지」「내일 오후 6:00까지」「내일까지」「12월 17일까지」「기한 없음」 / 지나면 「기한 지남 · 오후 3:00」 */
export function deadlineLabel(e: Pick<Errand, 'deadlineType' | 'dueDay' | 'dueAt' | 'status'>, now: Date): string {
  const today = kstYmd(now), tomorrow = kstTomorrowYmd(now);
  if (e.deadlineType === 'none' || !e.dueDay) return '기한 없음';
  if (e.deadlineType === 'time' && e.dueAt) {
    const t = formatKstTime(e.dueAt);
    if (e.status === 'open' && e.dueAt.getTime() < now.getTime()) return e.dueDay === today ? `기한 지남 · ${t}` : `기한 지남 · ${mdLabel(e.dueDay)} ${t}`;
    if (e.dueDay === today) return `${t}까지`;
    if (e.dueDay === tomorrow) return `내일 ${t}까지`;
    return `${mdLabel(e.dueDay)} ${t}까지`;
  }
  if (e.status === 'open' && e.dueDay < today) return `기한 지남 · ${mdLabel(e.dueDay)}`;
  if (e.dueDay === today) return '오늘 안에';
  if (e.dueDay === tomorrow) return '내일까지';
  return `${mdLabel(e.dueDay)}까지`;
}

/** 받침 따라 을/를 */
export function eulReul(word: string): string {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return '을(를)';
  return code % 28 === 0 ? '를' : '을';
}

// ── 홈 카드에 보일 것 ─────────────────────────────────────────────────────
export interface ErrandBoard {
  open: Errand[];          // 남은 일 — 밀린 것 → 시각 있는 것 → 오늘 안에 → 내일 → 기한 없음 순
  doneToday: Errand[];     // 오늘 끝낸 일(체크된 줄로 보여 준다)
  bundleTotal: number;     // 오늘 묶음 전체(끝낸 것 포함) — 「1/2 완료」의 분모
  bundleDone: number;
}
function sortKey(e: Errand, now: Date): string {
  const over = isOverdue(e, now) ? '0' : '1';
  const day = e.dueDay ?? '9999-99-99';
  const t = e.dueAt ? String(e.dueAt.getTime()).padStart(15, '0') : (e.deadlineType === 'none' ? '9' : '8').repeat(15);
  return `${over}|${day}|${t}|${e.createdAt?.getTime() ?? 0}`;
}
export function errandBoard(list: Errand[], now: Date): ErrandBoard {
  const today = kstYmd(now);
  const open = list.filter((e) => e.status === 'open').sort((a, b) => sortKey(a, now).localeCompare(sortKey(b, now)));
  const doneToday = list.filter((e) => e.status === 'done' && e.completedAt && kstYmd(e.completedAt) === today)
    .sort((a, b) => (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0));
  const openBundle = open.filter((e) => inTodayBundle(e, now)).length;
  const doneBundle = doneToday.filter((e) => e.deadlineType !== 'none' && !!e.dueDay && e.dueDay <= today).length;
  return { open, doneToday, bundleTotal: openBundle + doneBundle, bundleDone: doneBundle };
}

// ── 읽기 ──────────────────────────────────────────────────────────────────
function toDate(v: unknown): Date | null {
  return v instanceof Timestamp ? v.toDate() : null;
}
/** Firestore 문서 → Errand(서버 lib/errandLive.server.ts 도 쓴다) */
export function errandFromDoc(id: string, x: Record<string, unknown>): Errand {
  return {
    id,
    title: typeof x.title === 'string' ? x.title : '',
    requester: typeof x.requester === 'string' ? x.requester : '꼼이',
    assignee: typeof x.assignee === 'string' ? x.assignee : '우댕',
    status: x.status === 'done' || x.status === 'cancelled' ? x.status : 'open',
    deadlineType: x.deadlineType === 'time' || x.deadlineType === 'none' ? x.deadlineType : 'day',
    dueDay: typeof x.dueDay === 'string' ? x.dueDay : null,
    dueAt: toDate(x.dueAt),
    createdAt: toDate(x.createdAt),
    completedAt: toDate(x.completedAt),
  };
}

/** 최근 맡긴 일(끝낸 것·취소한 것 포함 80개) — 홈 카드가 남은 일과 오늘 끝낸 일을 골라 쓴다. */
export function subscribeErrands(cb: (list: Errand[]) => void): () => void {
  const q = query(collection(db, 'errands'), orderBy('createdAt', 'desc'), limit(80));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => errandFromDoc(d.id, d.data({ serverTimestamps: 'estimate' })))), () => {});
}

/** 아직 내가 안 본 작별 장면(최근 3일). */
export function subscribeCelebrations(me: string, cb: (c: ErrandCelebration | null) => void): () => void {
  const q = query(collection(db, 'errandCelebrations'), orderBy('createdAt', 'desc'), limit(3));
  return onSnapshot(q, (snap) => {
    const now = Date.now();
    const list = snap.docs.map((d) => {
      const x = d.data({ serverTimestamps: 'estimate' });
      return {
        id: d.id, dayKey: String(x.dayKey ?? d.id),
        titles: Array.isArray(x.titles) ? x.titles.filter((t: unknown): t is string => typeof t === 'string') : [],
        seenBy: Array.isArray(x.seenBy) ? x.seenBy.filter((t: unknown): t is string => typeof t === 'string') : [],
        replay: Array.isArray(x.replay) ? x.replay.filter((t: unknown): t is string => typeof t === 'string') : [],
        createdAt: toDate(x.createdAt),
      };
    });
    cb(list.find((c) => (!c.seenBy.includes(me) || c.replay.includes(me))
      && c.createdAt != null && now - c.createdAt.getTime() < 3 * 24 * 3600e3) ?? null);
  }, () => cb(null));
}

// ── 쓰기 ──────────────────────────────────────────────────────────────────
export interface Deadline { type: DeadlineType; dueDay: string | null; dueAt: Date | null }

/** 연습 모드는 진짜 저장을 막는다 — 단 에뮬레이터(가짜 저장소)면 시험하게 둔다(꼼톡 보관함과 같음). */
function blocked(): boolean { return isPractice() && !usingEmulator; }

function pushErrand(errandId: string, event: 'assigned' | 'done' | 'cancelled' | 'edited'): void {
  if (isDemo() || usingEmulator) return;
  fetch('/api/errand-push', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ errandId, event }),
  }).catch(() => {});
}

/** 꼼이가 일을 맡긴다 — 일 + 꼼톡 의뢰 카드를 한 번에(서버가 받을 때 끝남) 저장하고 우댕에게 알림. */
export async function createErrand(requester: string, title: string, dl: Deadline): Promise<string | null> {
  const t = title.trim().slice(0, ERRAND_TITLE_MAX);
  if (!t) return null;
  if (blocked()) { practiceBlocked(`심부름 「${t.slice(0, 20)}」`); return null; }
  const ref = doc(collection(db, 'errands'));
  const now = new Date();
  const label = deadlineLabel({ deadlineType: dl.type, dueDay: dl.dueDay, dueAt: dl.dueAt, status: 'open' }, now);
  const stamp = isDemo() ? Timestamp.now() : serverTimestamp();
  const b = writeBatch(db);
  b.set(ref, {
    title: t, requester, assignee: requester === '꼼이' ? '우댕' : '꼼이', status: 'open',
    deadlineType: dl.type, dueDay: dl.dueDay, dueAt: dl.dueAt ? Timestamp.fromDate(dl.dueAt) : null,
    createdAt: stamp, updatedAt: stamp, completedAt: null, completedBy: null, reminderSentAt: null,
  });
  b.set(doc(db, 'messages', `errand-${ref.id}-assigned`), {
    from: requester, kind: 'errand', errandEvent: 'assigned', errandId: ref.id, errandTitle: t, deadlineLabel: label,
    text: `슈퍼 꿀됑 미션 · ${t}`, createdAt: stamp,
  });
  await settleDemoWrite(b.commit());
  pushErrand(ref.id, 'assigned');
  return ref.id;
}

/** 꼼이가 고친다(제목·기한). 꼼톡 카드는 그대로 둔다(그때 맡긴 기록). */
export async function updateErrand(id: string, title: string, dl: Deadline): Promise<void> {
  const t = title.trim().slice(0, ERRAND_TITLE_MAX);
  if (!t) return;
  if (blocked()) { practiceBlocked('심부름 고치기'); return; }
  await settleDemoWrite(updateDoc(doc(db, 'errands', id), {
    title: t, deadlineType: dl.type, dueDay: dl.dueDay, dueAt: dl.dueAt ? Timestamp.fromDate(dl.dueAt) : null,
    reminderSentAt: null, updatedAt: isDemo() ? Timestamp.now() : serverTimestamp(),
  }));
  pushErrand(id, 'edited');   // 알림은 없고 우댕 잠금화면 칸만 새 제목·기한으로
}

export async function cancelErrand(id: string): Promise<void> {
  if (blocked()) { practiceBlocked('심부름 취소'); return; }
  await settleDemoWrite(updateDoc(doc(db, 'errands', id), { status: 'cancelled', updatedAt: isDemo() ? Timestamp.now() : serverTimestamp() }));
  pushErrand(id, 'cancelled');
}

/**
 * 우댕이 끝냈다 — 열린 일일 때만 done + 꼼톡 완료 카드(id 고정 → 두 번 눌러도 한 장)를 한 번에. 알림은 꼼이에게.
 * 오늘 묶음이 이걸로 다 끝났으면(또는 남은 일이 하나도 없으면) 작별 장면 문서를 만든다.
 * 돌려주는 값: 'done' | 'already'(이미 끝났거나 취소됨)
 */
export async function completeErrand(id: string, by: string): Promise<'done' | 'already'> {
  if (blocked()) { practiceBlocked('심부름 완료'); return 'already'; }
  const ref = doc(db, 'errands', id);
  const msgRef = doc(db, 'messages', `errand-${id}-done`);
  let title = '';
  let wasBundle = false;
  if (isDemo()) {
    await settleDemoWrite(updateDoc(ref, { status: 'done', completedAt: Timestamp.now(), completedBy: by }));
    return 'done';
  }
  const res = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return 'already' as const;
    const e = errandFromDoc(snap.id, snap.data());
    if (e.status !== 'open') return 'already' as const;
    title = e.title;
    wasBundle = inTodayBundle(e, new Date());
    tx.update(ref, { status: 'done', completedAt: serverTimestamp(), completedBy: by, updatedAt: serverTimestamp() });
    tx.set(msgRef, {
      from: by, kind: 'errand', errandEvent: 'done', errandId: id, errandTitle: e.title,
      text: `슈퍼 꿀됑 임무 완료 · ${e.title}`, createdAt: serverTimestamp(),
    });
    return 'done' as const;
  });
  if (res !== 'done') return res;
  pushErrand(id, 'done');
  // 작별 장면 — 남은 일을 서버에서 다시 센다.
  try {
    const now = new Date();
    const openSnap = await getDocs(query(collection(db, 'errands'), where('status', '==', 'open')));
    const open = openSnap.docs.map((d) => errandFromDoc(d.id, d.data()));
    const bundleLeft = open.filter((e) => inTodayBundle(e, now)).length;
    if ((wasBundle && bundleLeft === 0) || open.length === 0) {
      const day = kstYmd(now);
      // ⚠️ status + completedAt 정렬은 복합 색인이 필요해서, 최근 것을 받아 여기서 거른다(얼마 안 된다).
      const recent = await getDocs(query(collection(db, 'errands'), orderBy('createdAt', 'desc'), limit(80)));
      const titles = recent.docs.map((d) => errandFromDoc(d.id, d.data({ serverTimestamps: 'estimate' })))
        .filter((e) => e.status === 'done' && e.completedAt && kstYmd(e.completedAt) === day).map((e) => e.title);
      // id = 날짜-오늘 끝낸 수: 두 개를 거의 동시에 끝내도 한 장(같은 id, 있으면 그대로), 같은 날 또 다 끝내면 새 장.
      const list = titles.length ? titles : [title];
      const cref = doc(db, 'errandCelebrations', `${day}-${list.length}`);
      await runTransaction(db, async (tx) => {
        if ((await tx.get(cref)).exists()) return;
        tx.set(cref, { dayKey: day, titles: list, seenBy: [], createdAt: serverTimestamp() });
      });
    }
  } catch { /* 작별 장면은 덤 — 못 만들어도 완료는 끝났다 */ }
  return 'done';
}

export async function markCelebrationSeen(id: string, me: string): Promise<void> {
  if (blocked() || isDemo()) return;
  await updateDoc(doc(db, 'errandCelebrations', id), { seenBy: arrayUnion(me), replay: arrayRemove(me) }).catch(() => {});
}

// ── 꼼톡 호출어 ───────────────────────────────────────────────────────────
// 「도와줘요」「슈퍼꿀됑」 등을 **그 말만** 쳤을 때만 조용히 띠를 띄운다(문장 속에 섞이면 안 뜸 — 그냥 대화일 때 방해 X).
const CALL_WORDS = new Set(['도와줘요', '도와줘', '도와주세요', '슈퍼꿀됑', '슈퍼꿀댕', '슈퍼꿀돼지', '꿀됑아도와줘', '꿀댕아도와줘']);
export function isErrandCallWord(text: string): boolean {
  const s = text.replace(/[\s!~.?ㅠㅜ♥❤️💕]/g, '');
  return s.length > 0 && CALL_WORDS.has(s);
}

// ── 맡기기 창 열기 신호 ─────────────────────────────────────────────────────
// 창(SuperErrandSheetHost)은 홈에 하나만 두고, 꼼톡 ＋·호출 띠·우댕Now 단추·홈 카드가 이 신호로 연다.
export type ErrandSheetMode = { kind: 'new'; title?: string } | { kind: 'edit'; id: string } | { kind: 'list' };
export const ERRAND_SHEET_EVENT = 'kk-errand-sheet';
export function openErrandSheet(mode: ErrandSheetMode): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ErrandSheetMode>(ERRAND_SHEET_EVENT, { detail: mode }));
}

// ── 우댕 완료 8초 되돌리기 ──────────────────────────────────────────────────
// 체크하면 바로 저장하지 않고 8초 기다린다(되돌리기 띠). 그 사이 화면을 떠나거나 앱을 내리면 바로 저장한다
// (앱을 내린 채 꺼지면 8초 안 체크가 날아가므로). 홈 카드·목록 창이 같은 상태를 본다.
export const UNDO_MS = 8000;
const pending = new Map<string, { by: string; timer: ReturnType<typeof setTimeout>; at: number }>();
const pendingSubs = new Set<() => void>();
function emitPending() { pendingSubs.forEach((f) => f()); }
export function pendingIds(): string[] { return [...pending.keys(), ...Object.keys(unsent).filter((id) => !pending.has(id))]; }

// 완료를 눌렀는데 아직 서버에 못 간 것 — 폰에 적어 두고 연결되면 다시 보낸다(12/25 점검: 끊긴 채 누르면 조용히 안 한 일로 돌아갔다).
//   completeErrand 는 몇 번 불러도 한 번만 끝낸다.
const UNSENT_KEY = 'kk-errand-done:v1';
type Unsent = Record<string, { by: string; at: number }>;
let unsent: Unsent = readUnsent();
const sending = new Set<string>();
function readUnsent(): Unsent {
  if (typeof window === 'undefined' || isDemo()) return {};
  try {
    const all = JSON.parse(localStorage.getItem(UNSENT_KEY) ?? '{}') as Unsent;
    return Object.fromEntries(Object.entries(all).filter(([, v]) => Date.now() - v.at < 7 * 86400e3));
  } catch { return {}; }
}
function setUnsent(next: Unsent) {
  unsent = next;
  if (!isDemo()) { try { localStorage.setItem(UNSENT_KEY, JSON.stringify(next)); } catch { /* 못 적으면 이번 실행 안에서만 다시 보낸다 */ } }
  emitPending();
}
function dropUnsent(id: string) {
  const { [id]: _gone, ...rest } = unsent;
  void _gone;
  setUnsent(rest);
}
async function sendDone(id: string, by: string) {
  if (sending.has(id)) return;
  sending.add(id);
  try { await completeErrand(id, by); dropUnsent(id); }
  catch (e) { console.warn('미션 완료를 못 보냄 — 연결되면 다시 보냄:', e); }
  finally { sending.delete(id); }
}
export function resendDone(): void { for (const [id, v] of Object.entries(unsent)) void sendDone(id, v.by); }
export function isUnsent(id: string): boolean { return !pending.has(id) && !!unsent[id]; }
export function subscribePending(f: () => void): () => void { pendingSubs.add(f); return () => { pendingSubs.delete(f); }; }
function commit(id: string) {
  const p = pending.get(id);
  if (!p) return;
  clearTimeout(p.timer);
  pending.delete(id);
  setUnsent({ ...unsent, [id]: { by: p.by, at: Date.now() } });
  void sendDone(id, p.by);
}
export function markPendingDone(id: string, by: string): void {
  if (pending.has(id) || unsent[id]) return;
  pending.set(id, { by, at: Date.now(), timer: setTimeout(() => commit(id), UNDO_MS) });
  emitPending();
}
export function undoPendingDone(id: string): void {
  const p = pending.get(id);
  if (!p) { if (unsent[id] && !sending.has(id)) dropUnsent(id); return; }
  clearTimeout(p.timer);
  pending.delete(id);
  emitPending();
}
export function flushPendingDone(): void { [...pending.keys()].forEach(commit); }
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPendingDone);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPendingDone(); else resendDone(); });
  window.addEventListener('online', resendDone);
}
