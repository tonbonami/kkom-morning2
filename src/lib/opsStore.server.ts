// 고장 기록과 우댕 폰 알림 — 판단은 opsRules.ts. 자리는 실시간DB ops/ (서버만 쓴다).
//   ⚠️ 받는 사람은 우댕뿐. 꼼이에게는 어떤 고장 알림도 안 간다.
//   푸시가 안 되면(애플 열쇠 만료·주소 없음) 메일로 — 푸시 고장은 푸시로 알릴 수 없다.
//   진짜 배포(VERCEL_ENV=production)에서만 움직인다: 내 컴퓨터·시험에선 아무것도 안 쓴다.
import { after } from 'next/server';
import { ServerValue } from 'firebase-admin/database';
import vercel from '../../vercel.json';
import { adminRtdb } from './firebaseAdmin';
import {
  AGAIN_MS, DAY_CAP, cleanText, failLimit, kstYmd, lastDue, missedCrons, nextAlert, nextBurst, nextCron, opsKey, opsNight,
  type AlertRec, type BurstRec, type CronRec,
} from './opsRules';

const live = () => process.env.VERCEL_ENV === 'production';
const root = () => (live() ? adminRtdb() : null);

export const CRONS = vercel.crons.map((c) => ({ name: c.path.replace('/api/', ''), schedule: c.schedule }));
const LABEL: Record<string, string> = {
  'notify-air-commute': '저녁 날씨·공기 알림', 'notify-air': '주말 아침 공기 알림', 'notify-air-spike': '미세먼지 나빠짐 알림',
  'notify-letters-batch': '밤사이 온 편지 알림', 'notify-calendar-reminders': '일정 미리 알림', 'calendar-chat-cards': '꼼톡 일정 카드',
  'notify-pending-letters': '예약 편지 배달', 'notify-errands': '미션 알림', 'notify-diary-written': '일기 썼어요 알림',
  'notify-commute': '열차 알림', 'skin/backup': '꿀닥터 백업', 'diary-trash-purge': '일기 휴지통 비우기',
  'notify-morning': '아침 날씨 알림', 'notify-notes': '노트 알림',
};
const label = (name: string) => LABEL[name] ?? name;

/** 답을 먼저 보내고 나서 기록한다(요청 밖이면 그냥 돌린다). 기록이 틀려도 본 일은 그대로. */
export function later(work: () => Promise<unknown>): void {
  const safe = async () => { try { await work(); } catch (e) { console.warn('[ops] 기록 실패', e instanceof Error ? e.message : e); } };
  try { after(safe); } catch { void safe(); }
}

async function deliver(title: string, body: string): Promise<boolean> {
  const day = root()?.ref(`ops/day/${kstYmd(Date.now())}`);
  if (!day) return false;
  const n = await day.transaction((v) => (typeof v === 'number' ? v : 0) + 1);
  const count = Number(n.snapshot.val()) || 0;
  if (count > DAY_CAP) { console.warn(`[ops] 오늘 ${count}번째라 안 보냄: ${title}`); return false; }
  const { sendApns } = await import('./apns');
  if (await sendApns('udaeng', title, body, { threadId: 'ops' }).catch(() => false)) return true;
  const { sendMail } = await import('./mail');
  return sendMail({ subject: `[꼼모닝] ${title}`, text: `${body}\n\n(폰 알림이 안 돼서 메일로 보냈어요)` }).catch(() => false);
}

/** 고장 하나 — 같은 sig 는 12시간에 한 번, 밤엔 모아 뒀다 아침에 */
export async function opsAlert(sig: string, title: string, body: string): Promise<void> {
  console.error(`[ops] ${title} — ${body}`);
  const ref = root()?.ref(`ops/alerts/${opsKey(sig)}`);
  if (!ref) return;
  const now = Date.now();
  let send = false, held = false;
  await ref.transaction((v: AlertRec | null) => { const r = nextAlert(v, title, cleanText(body, 300), now); send = r.send; held = r.rec.held === true; return r.rec; });
  if (send) await deliver(title, cleanText(body, 300));
  else if (held) await root()?.ref(`ops/held/${opsKey(sig)}`).set(true);   // 아침에 볼 목록
}

/** limit 번 실패하면 알린다(창 안에서) */
export async function noteBurst(sig: string, limit: number, windowMs: number, title: string, body: string): Promise<void> {
  const ref = root()?.ref(`ops/burst/${opsKey(sig)}`);
  if (!ref) return;
  const now = Date.now();
  let hit = false;
  await ref.transaction((v: BurstRec | null) => { const r = nextBurst(v, now, limit, windowMs); hit = r.hit; return r.rec; });
  if (hit) await opsAlert(sig, title, body);
}

/** 정기 작업 하나가 끝났다 */
export async function recordCron(name: string, ok: boolean, ms: number, err: string | null): Promise<void> {
  const r = root();
  if (!r) return;
  const schedule = CRONS.find((c) => c.name === name)?.schedule ?? '* * * * *';
  const out = await r.ref(`ops/cron/${opsKey(name)}`).transaction((v: CronRec | null) => nextCron(v, ok, Date.now(), ms, err ? cleanText(err, 200) : null));
  const fails = Number((out.snapshot.val() as CronRec | null)?.fails) || 0;
  if (ok || fails < failLimit(schedule)) return;
  await opsAlert(`cron_${name}`, `고장: ${label(name)}`, `${fails > 1 ? `${fails}번 이어서 ` : ''}실패했어요. ${err ?? ''}`);
}

/** 제때 안 돈 정기 작업 찾기 + 밤사이 모아 둔 알림 보내기 */
export async function checkCrons(): Promise<void> {
  const r = root();
  if (!r) return;
  const now = Date.now();
  const [recSnap, sinceSnap] = await Promise.all([r.ref('ops/cron').get(), r.ref('ops/since').get()]);
  const since = Number(sinceSnap.val()) || 0;
  if (!since) { await r.ref('ops/since').set(now); return; }
  const raw = (recSnap.val() ?? {}) as Record<string, CronRec>;
  const recs = Object.fromEntries(CRONS.map((c) => [c.name, raw[opsKey(c.name)]]));
  const missed = missedCrons(CRONS, recs, since, now);
  if (missed.length >= 3) {
    await opsAlert('cron_all', '고장: 정기 알림이 멈췄어요', `${missed.length}가지가 제때 안 돌았어요: ${missed.map((m) => label(m.name)).join(', ')}`);
  } else {
    for (const m of missed) {
      const at = new Date(m.due + 9 * 3600_000).toISOString().slice(11, 16).replace(':', '시 ');
      await opsAlert(`miss_${m.name}`, `고장: ${label(m.name)}`, `${at}분에 돌았어야 하는데 안 돌았어요.`);
    }
  }
  if (opsNight(now)) return;
  const held = Object.keys(((await r.ref('ops/held').get()).val() ?? {}) as Record<string, true>);
  // 먼저 도장(겹쳐 돌아도 한 번만) → 보낸다
  const mine: AlertRec[] = [];
  for (const k of held) {
    let got: AlertRec | null = null;
    await r.ref(`ops/alerts/${k}`).transaction((v: AlertRec | null) => { got = v?.held === true ? v : null; return got ? { ...v, held: null, sentAt: now } : v; });
    await r.ref(`ops/held/${k}`).remove();
    if (got) mine.push(got);
  }
  if (mine.length === 1) await deliver(mine[0].title ?? '고장', `밤사이: ${mine[0].body ?? ''}`);
  else if (mine.length) await deliver(`밤사이 고장 ${mine.length}가지`, mine.map((a) => (a.title ?? '').replace('고장: ', '')).join(' · '));
}

let lastBeat = 0;
/** 앱을 쓰는 동안에도 한 번씩 — 정기 작업이 통째로 멈추면 정기 작업은 그걸 못 알린다 */
export function checkCronsFromApp(): void {
  if (!live() || Date.now() - lastBeat < 10 * 60_000) return;
  lastBeat = Date.now();
  later(checkCrons);
}

/** 폰 알림이 닿았나 — 이어서 세 번 못 닿으면 */
export async function noteApns(who: string, ok: boolean, detail: string): Promise<void> {
  const ref = root()?.ref(`ops/apns/${opsKey(who)}`);
  if (!ref) return;
  let fails = 0;
  await ref.transaction((v: { fails?: number } | null) => {
    if (ok && v && !v.fails) return;   // 잘 되던 것이면 쓸 것 없음
    fails = ok ? 0 : (v?.fails ?? 0) + 1;
    return { fails, at: Date.now(), detail: cleanText(detail, 120) };
  });
  if (ok || fails !== 3) return;
  await opsAlert(`apns_${who}`, `고장: ${who === 'kkomi' ? '꼼이' : '우댕'} 폰에 알림이 안 가요`, `세 번 이어서 못 보냈어요. ${detail}. 그 폰에서 꼼모닝을 완전히 껐다 켜면 대개 풀려요.`);
}

/** 두 사람이 보낸 요청인지 센다 — 문을 잠가도 되는지 보는 숫자 */
export async function countCaller(route: string, kind: string): Promise<void> {
  await root()?.ref(`ops/callers/${kstYmd(Date.now())}/${opsKey(route)}/${kind}`).set(ServerValue.increment(1));
}

export async function noteClient(sig: string, rec: Record<string, unknown>, who: string): Promise<number> {
  const ref = root()?.ref(`ops/client/${kstYmd(Date.now())}/${opsKey(sig)}`);
  if (!ref) return 0;
  const out = await ref.transaction((v: Record<string, unknown> | null) => ({ ...(v ?? {}), ...rec, n: (Number(v?.n) || 0) + 1, [who]: (Number(v?.[who]) || 0) + 1, last: Date.now() }));
  return Number((out.snapshot.val() as { n?: number } | null)?.n) || 0;
}

export { AGAIN_MS, lastDue };
