// 꼼이 폰 출퇴근 열차 알림 + 3분 전 알림 + 연착 + 코레일 소식 — vercel.json 1분 크론(* * * * *).
//  우댕 12/22: 「꼼이가 출근기차 타는 7:30~7:50사이, 퇴근하는 6:00~6:30 사이에는 꼼이 폰에 기차 푸시 알림이 떴으면 좋겠어.
//              나는 기차 안타. 그리고 혹시 연착이나, 파업뉴스 같은것은 알림으로 떴으면 좋겠고.」
//  ① 열차 알림: 평일(공휴일 빼고) 아침·저녁 알림 창이 시작되면 한 번씩(설정 pushMorningFrom~To, pushEveningFrom~To).
//     아침은 시간표(집 앞역은 서울 밖이라 실시간 없음), 저녁은 실시간(키 있을 때)·없으면 시간표.
//  ② 연착: 창 15분 전~창 끝, 저녁 역 실시간이 시간표보다 5분 넘게 늦으면 창마다 한 번. 아침은 서울 방향 열차가 저녁 역에
//     닿는 시각으로 노선이 밀리는지 본다(실시간 키가 있어야 돈다).
//  ②' 3분 전(우댕 12/22 「열차 도착시간 3분전에는 타이머 가능?」): 아침은 탈 열차(고른 열차, 없으면 창 첫 열차)에 자동으로,
//     저녁·그 밖은 카드 「3분 전 알림」 단추로 맞춘 열차(userPrefs/kkomi.commuteTimer). 실시간이 있으면 실제로 3분 남았을 때.
//     1분마다 돌아야 3분 전을 맞춘다 — 실시간 호출은 연착 확인 5분마다 + 타이머 걸린 열차 앞뒤만(하루 1,000번 한도).
//  ③ 코레일 소식: 매일 05~23시 30분마다 코레일 보도자료·공지 제목에서 파업·경춘선 운행 소식(오늘·어제 것)을 골라 한 번씩.
//  · 받는 사람은 꼼이뿐. 설정(userPrefs/kkomi.commute)이 아직 없으면 아무것도 안 보낸다(역·시간표는 우댕 「넣어」 뒤에 들어감).
//  · 보낸 도장: commutePush/kkomi { day, sent[], news[] } — 크론이 겹쳐도 두 번 안 간다.
//  · 사람이 앱에서 쓰는 곳(userPrefs/kkomi)엔 타이머 fired 표시만 쓴다.
//  · 시험: ?dry=1&at=2026-12-23T07:31:00+09:00 (보내지 않고 글만, CRON_SECRET 필요) · ?fake=1 은 지어낸 설정으로 글만(비밀 없음).
//    &news=1 이면 시각과 상관없이 코레일 소식도 본다.
import { NextRequest, NextResponse } from 'next/server';
import { doc, getDoc, runTransaction, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { pushTo } from '@/lib/errandPush.server';
import { fetchCommuteLive } from '@/lib/commuteLive.server';
import { fetchKorailNews } from '@/lib/commuteNews.server';
import { syncEveningLive, syncTrainLive } from '@/lib/commuteTrainLive.server';
import {
  commuteNewsKind, delayFrom, delayPush, etaMinOf, eveningPush, isCommuteNews, NEWS_PUSH_TITLE, isWorkday, kstToday, matchDelay, morningPush, morningTarget,
  leftToday, parseCommute, parseLeft, parseMissed, parseOffDays, parseTimer, parseTimetable, preAlertPush, withMissed, runsOf, toMin, toMinSec, PRE_MIN,
  type CommuteSettings, type CommuteTimer, type CommuteTimetable, type LiveResp, type PushMsg,
} from '@/lib/commuteLine';

export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const CRON_SECRET = process.env.CRON_SECRET || '';
function authorized(req: NextRequest): boolean {
  if ((req.headers.get('authorization') || '') === `Bearer ${CRON_SECRET}`) return true;
  const key = new URL(req.url).searchParams.get('key');
  return !!(key && CRON_SECRET && key === CRON_SECRET);
}

// ?fake=1 용 — 지어낸 역·시각(실제 값은 Firestore 에만)
const FAKE_SETTINGS = { homeStation: '마석', eveningStation: '청량리', morningTrains: ['07:35'] };
const FAKE_TT: CommuteTimetable = {
  basis: '지어낸 시간표',
  morning: [{ dep: '07:12:00', arr: '07:40:00' }, { dep: '07:35:00', arr: '08:03:00' }, { dep: '07:58:30', arr: '08:26:30' }],
  morningItx: [{ dep: '07:40:00', arr: '08:00:00' }],
  evening: [{ dep: '18:05:00', arr: '18:31:00' }, { dep: '18:19:00', arr: '18:45:00' }, { dep: '18:33:00', arr: '18:59:00' }],
  itx: [{ dep: '18:24:00', arr: '18:42:00' }],
  morningLegs: [],
  eveningLegs: [],
};

const pushRef = () => doc(db, 'commutePush', 'kkomi');

/** 오늘 이 종류를 처음 보내는 거면 도장 찍고 true */
async function stamp(day: string, key: string): Promise<boolean> {
  return runTransaction(db, async (tx) => {
    const s = await tx.get(pushRef());
    const d = s.data() as { day?: string; sent?: string[] } | undefined;
    const sent = d?.day === day ? d.sent ?? [] : [];
    if (sent.includes(key)) return false;
    tx.set(pushRef(), { day, sent: [...sent, key] }, { merge: true });
    return true;
  }).catch(() => false);
}

/** 처음 보는 소식 번호만 돌려주고 기억 */
async function stampNews(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  return runTransaction(db, async (tx) => {
    const s = await tx.get(pushRef());
    const seen = ((s.data()?.news as string[] | undefined) ?? []).filter((x) => typeof x === 'string');
    const fresh = ids.filter((id) => !seen.includes(id));
    if (fresh.length) tx.set(pushRef(), { news: [...seen, ...fresh].slice(-80) }, { merge: true });
    return fresh;
  }).catch(() => []);
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const fake = url.searchParams.get('fake') === '1';
  const dry = fake || url.searchParams.get('dry') === '1';
  if (!fake && !authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const atMs = Date.parse(url.searchParams.get('at') ?? '');
  const now = new Date(Number.isFinite(atMs) ? atMs : Date.now());
  const t = kstToday(now);
  const nowMin = t.min;

  let s: CommuteSettings;
  let tt: CommuteTimetable | null;
  let timer: CommuteTimer | null = null;
  let offDays: string[] = [];
  let left: number | null = null; // 「회사에서 나왔어요」 누른 시각(오늘)
  if (fake) {
    s = parseCommute(FAKE_SETTINGS);
    tt = FAKE_TT;
    const tq = url.searchParams.get('timer'); // 시험: &timer=18:19:00
    if (tq) timer = parseTimer({ day: t.ymd, kind: toMinSec(tq) < 720 ? 'morning' : 'evening', dep: tq });
    if (url.searchParams.get('off') === '1') offDays = [t.ymd]; // 시험: &off=1 이면 오늘 쉬는 날
  } else {
    await ensureServerFirebaseAuth();
    const raw = (await getDoc(doc(db, 'userPrefs', 'kkomi'))).data();
    if (!raw?.commute) return NextResponse.json({ skip: 'no settings' });
    // 「열차 놓쳤어요」로 그날 바꾼 아침 열차가 있으면 그 열차로(3분 전 자동 알림이 새 열차를 말하게)
    s = withMissed(parseCommute(raw.commute), parseMissed(raw.commuteMissed), now);
    tt = parseTimetable(raw.commuteTimetable);
    timer = parseTimer(raw.commuteTimer);
    offDays = parseOffDays(raw.commuteOff);
    left = leftToday(parseLeft(raw.commuteLeft), now);
  }

  const out: Record<string, unknown> = { at: `${t.ymd} ${Math.floor(nowMin / 60)}:${String(nowMin % 60).padStart(2, '0')}` };
  // 쉬는 날(우댕 12/22 「쉬기 넣어」, 연차·재택) — 그날 열차 알림·3분 전 자동·연착은 안 보낸다.
  // 꼼이가 카드에서 직접 맞춘 3분 전(타이머)과 코레일 파업 소식은 그대로 간다.
  const dayOff = offDays.includes(t.ymd);
  if (dayOff) out.dayOff = true;
  // 이번 차례에 이미 말한 열차(같은 분에 「퇴근 열차 18:03」과 「18:03 열차 3분 전」이 겹치지 않게 — 피클 12/22)
  const told = new Set<number>();
  const send = async (key: string, msg: PushMsg, evenIfOpen = false) => {
    if (msg.dep !== undefined) told.add(Math.floor(msg.dep));
    if (dry) { out[key] = msg; return; }
    if (!(await stamp(t.ymd, key))) return;
    out[key] = { ...msg, r: await pushTo('꼼이', msg.title, msg.body, { url: '/', threadId: 'commute', evenIfOpen }) };
  };
  // 실시간은 한 번 부른 걸 같이 쓴다(서버도 30초 캐시)
  const liveCache: Partial<Record<'down' | 'up', Promise<LiveResp | null>>> = {};
  const live = (dir: 'down' | 'up'): Promise<LiveResp | null> =>
    (liveCache[dir] ??= fake || !s.eveningStation ? Promise.resolve(null) : fetchCommuteLive(s.eveningStation, s.homeStation ?? '', dir));
  const every5 = nowMin % 5 === 0 || dry;
  const workday = isWorkday(t.y, t.m, t.d) && !dayOff;

  // ① 열차 알림 + ② 연착 — 평일만. 창 시작 시각에 한 번(1분 크론이라 정각에), 연착은 5분마다 본다.
  if (s.pushOn && tt && workday) {
    const mF = toMin(s.pushMorningFrom), mT = toMin(s.pushMorningTo);
    const eF = toMin(s.pushEveningFrom), eT = toMin(s.pushEveningTo);
    if (nowMin >= mF - 15 && nowMin < mT) {
      if (nowMin >= mF) {
        const m = morningPush(s, tt, nowMin);
        if (m) await send('morning', m);
      }
      if (every5) {
        const d = delayFrom(await live('up'), runsOf(tt.morning), 'arr', nowMin);
        if (d) await send('delayMorning', delayPush('morning', d));
      }
    }
    if (nowMin >= eF - 15 && nowMin < eT) {
      if (nowMin >= eF) {
        const keep = timer && timer.day === t.ymd && !timer.fired && timer.kind === 'evening' ? toMinSec(timer.dep) : undefined;
        const m = eveningPush(s, tt, nowMin, await live('down'), keep, left);
        if (m) await send('evening', m);
      }
      if (every5) {
        const d = delayFrom(await live('down'), runsOf(tt.evening), 'dep', nowMin);
        if (d) await send('delayEvening', delayPush('evening', d));
      }
    }
  }

  // ②' 3분 전 — 아침 탈 열차는 자동(평일·preAlertOn), 카드 단추로 맞춘 열차는 그날만
  if (tt && workday && s.pushOn && s.preAlertOn) {
    const mt = morningTarget(s, tt);
    if (mt && nowMin >= mt.dep - PRE_MIN - 0.5 && nowMin < mt.dep) {
      const next = runsOf(tt.morning).find((x) => x.dep > mt.dep);
      if (told.has(Math.floor(mt.dep))) {
        // 방금 아침 알림이 같은 열차를 말했으면 3분 전은 한 번으로(도장만)
        if (!dry) await stamp(t.ymd, `pre-${Math.floor(mt.dep)}`);
        out.preMerged = Math.floor(mt.dep);
      } else {
        await send(`pre-${Math.floor(mt.dep)}`, { ...preAlertPush('morning', mt.dep, mt.dep - nowMin, { next: next?.dep ?? null, itx: mt.itx }), dep: mt.dep });
      }
    }
  }
  if (timer && timer.day === t.ymd && !timer.fired) {
    const dep = toMinSec(timer.dep);
    const runs = runsOf(timer.kind === 'morning' ? tt?.morning : tt?.evening);
    const next = runs.find((x) => x.dep > dep + 0.5)?.dep ?? null;
    let msg: PushMsg | null = null;
    if (timer.kind === 'evening' && nowMin >= dep - 20 && nowMin < dep + 30) {
      // 실시간에서 그 열차를 찾아 실제로 3분 남았을 때. 못 찾으면 시간표로.
      const down = await live('down');
      const hit = (down?.ok ? down.trains : []).filter((x) => x.kind === 'local').map((x) => ({ x, e: etaMinOf(x) }))
        .find(({ e }) => {
          if (!e) return false;
          const here = nowMin + e.min;
          const m = runs.length ? matchDelay(here, runs, 'dep') : null;
          return m ? Math.abs(m.run.dep - dep) < 0.6 : Math.abs(here - dep) <= 10;
        });
      if (hit?.e && hit.e.min <= PRE_MIN) {
        const here = nowMin + hit.e.min;
        msg = preAlertPush('evening', dep, Math.max(1, hit.e.min), { live: true, delayMin: hit.e.approx ? 0 : Math.round(here - dep), next });
      } else if (!hit && nowMin >= dep - PRE_MIN && nowMin < dep) {
        msg = preAlertPush('evening', dep, dep - nowMin, { next });
      }
    } else if (timer.kind === 'morning' && nowMin >= dep - PRE_MIN - 0.5 && nowMin < dep) {
      msg = preAlertPush('morning', dep, dep - nowMin, { next });
    }
    if (msg && told.has(Math.floor(dep))) {
      // 같은 열차를 방금 다른 알림이 말했으면 하나만
      if (!dry) await setDoc(doc(db, 'userPrefs', 'kkomi'), { commuteTimer: { ...timer, fired: true } }, { merge: true }).catch(() => {});
      out.timerMerged = Math.floor(dep);
    } else if (msg) {
      // 아침 자동 3분 전과 같은 열차면 같은 도장(pre-…)으로 한 번만
      await send(timer.kind === 'morning' ? `pre-${Math.floor(dep)}` : `timer-${Math.floor(dep)}`, msg, true);
      if (!dry) await setDoc(doc(db, 'userPrefs', 'kkomi'), { commuteTimer: { ...timer, fired: true } }, { merge: true }).catch(() => {});
    }
  }

  // ②'' 잠금화면 꼼TX 열차 칸(우댕 12/24 A안) — 꼼이·우댕 두 폰. 지어낸 설정(fake)으론 안 돈다(실시간 호출 아끼기).
  if (!fake && workday) {
    // 시험: &board=07:53 이면 그 시각에 첫 열차가 떠났다고 치고 갈아탈 열차 칸을 본다(dry 에서만)
    const bq = dry ? (url.searchParams.get('board') ?? '').match(/^(\d{1,2}):(\d{2})$/) : null;
    const fakeBoard = bq ? Number(bq[1]) * 60 + Number(bq[2]) : null;
    out.train = await syncTrainLive(s, tt, offDays, now, { dry, fakeBoard }).catch((e) => ({ error: String(e).slice(0, 120) }));
    // 퇴근 — 평소엔 퇴근 알림 시작 시각에 나선다고 보고, 「회사에서 나왔어요」 누른 날은 그 시각(시험: &left=18:20, dry 에서만)
    const lq = dry ? (url.searchParams.get('left') ?? '').match(/^(\d{1,2}):(\d{2})$/) : null;
    out.eve = await syncEveningLive(s, tt, lq ? Number(lq[1]) * 60 + Number(lq[2]) : left, now, { dry }).catch((e) => ({ error: String(e).slice(0, 120) }));
  }

  // ③ 코레일 소식 — 05~23시, 30분마다(:00, :30)
  const newsSlot = nowMin >= 300 && nowMin < 1380 && nowMin % 30 === 0;
  if (s.newsOn && (newsSlot || url.searchParams.get('news') === '1')) {
    const { items, errors } = await fetchKorailNews();
    const y = new Date(Date.UTC(t.y, t.m - 1, t.d - 1)).toISOString().slice(0, 10);
    const hits = items.filter((i) => (i.date === t.ymd || i.date === y) && isCommuteNews(i.title))
      .map((i) => ({ ...i, kind: commuteNewsKind(i.title)! }));
    out.newsChecked = items.length;
    if (errors.length) out.newsErrors = errors;
    if (dry) out.news = hits;
    else {
      const fresh = await stampNews(hits.map((h) => h.id));
      const sent = [];
      for (const h of hits.filter((x) => fresh.includes(x.id)).slice(0, 2)) {
        sent.push({ title: h.title, r: await pushTo('꼼이', NEWS_PUSH_TITLE[h.kind], h.title, { url: '/', threadId: 'commute', evenIfOpen: true }) });
      }
      if (sent.length) out.news = sent;
    }
  }

  return NextResponse.json(out);
}
