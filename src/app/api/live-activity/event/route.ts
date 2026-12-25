import { NextRequest, NextResponse } from 'next/server';
import { deliverLiveActivity, keyForName, sendApnsBackground } from '@/lib/apns';
import { adminDb, adminRtdb } from '@/lib/firebaseAdmin';
import { GIFT_ITEMS } from '@/lib/gifts';
import { applyLiveActivitySeen, loadMergedLiveActivityState } from '@/lib/liveActivity';
import { writeWidgetDoodle } from '@/lib/widgetPhotoServer';
import { ensureMissionLive } from '@/lib/errandLive.server';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { withMember } from '@/lib/apiGuard.server';

type EventBody = {
  from?: string;
  kind?: 'doodle' | 'gift' | 'gift-clear' | 'seen' | 'caps';
  /** seen: 미션 칸이 남아 있어 앱이 칸을 끄지 않았다 → update 토큰을 지우지 말 것(빌드 92~) */
  keep?: boolean;
  /** caps: 이 폰의 앱이 그릴 줄 아는 칸 — ['mission'](빌드 92~), 'train'(꼼TX 잠금화면 열차 칸) */
  caps?: string[];
  doodle?: string;
  sessionId?: string;
  items?: string[];
};

const nameOk = (name: unknown): name is '우댕' | '꼼이' => name === '우댕' || name === '꼼이';
const partnerOf = (name: '우댕' | '꼼이') => name === '우댕' ? '꼼이' : '우댕';
const subj = (name: string) => name === '우댕' ? '우댕이' : '꼼이';

function kstDay(now: number) {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function run(req: NextRequest) {
  let body: EventBody;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }
  if (!nameOk(body.from) || !body.kind) {
    return NextResponse.json({ error: 'from/kind required' }, { status: 400 });
  }

  const now = Date.now();

  if (body.kind === 'doodle') {
    if (typeof body.doodle !== 'string' || !body.doodle.startsWith('1:') || body.doodle.length > 1800) {
      return NextResponse.json({ error: 'invalid doodle' }, { status: 400 });
    }
    const to = partnerOf(body.from);
    const ownerKey = keyForName(to);
    // 왜: 잠금화면 칸과 별개로 최신 낙서 한 장을 위젯 문서에 덮어쓴다.
    const firestore = adminDb();
    if (firestore) await writeWidgetDoodle(firestore, to, body.from, body.doodle, now);
    const reloadApns = sendApnsBackground(ownerKey, { widgetReload: '1' }).catch(() => false);

    const root = adminRtdb();
    if (!root) {
      return NextResponse.json({ ok: true, reloadApns: await reloadApns, skipped: 'rtdb unavailable' });
    }
    const sessionId = String(body.sessionId ?? '').slice(0, 80);
    const metaRef = root.ref(`pushMeta/${ownerKey}/doodle`);
    let firstInSession = true;
    try {
      const before = (await metaRef.get()).val() as { day?: string; count?: number; lastAt?: number; lastSession?: string } | null;
      const day = kstDay(now);
      firstInSession = !sessionId || before?.lastSession !== sessionId;
      const tx = await metaRef.transaction((old) => {
        const m = (old ?? {}) as { day?: string; count?: number; lastAt?: number; lastSession?: string };
        const count = m.day === day ? m.count ?? 0 : 0;
        if ((m.lastAt ?? 0) + 20_000 > now || count >= 40) return undefined;
        return { day, count: count + 1, lastAt: now, lastSession: sessionId || m.lastSession || '' };
      });
      if (!tx.committed) return NextResponse.json({ ok: true, reloadApns: await reloadApns, throttled: true });
    } catch {
      return NextResponse.json({ ok: true, reloadApns: await reloadApns, skipped: 'rate state unavailable' });
    }
    await root.ref(`liveActivityExtra/${ownerKey}`).update({
      doodle: body.doodle, doodleFrom: body.from, doodleAt: now,
    });
    const state = await loadMergedLiveActivityState(ownerKey);
    if (!state) return NextResponse.json({ ok: true, reloadApns: await reloadApns, skipped: 'no base state' });
    const alert = firstInSession
      ? { title: '새 낙서가 왔어 ✏️', body: `${subj(body.from)} 낙서를 그렸어` }
      : undefined;
    const [apns, widgetReloaded] = await Promise.all([
      deliverLiveActivity(ownerKey, state, { alert, staleInSec: 150 }).catch(() => false),
      reloadApns,
    ]);
    return NextResponse.json({ ok: true, apns, reloadApns: widgetReloaded });
  }

  const root = adminRtdb();
  if (!root) return NextResponse.json({ ok: true, skipped: 'admin unavailable' });

  if (body.kind === 'caps') {
    // 새 빌드가 「미션 칸을 그릴 줄 안다」고 알린다 — 옛 빌드엔 미션 칸을 안 보낸다(lib/errandLive.server.ts).
    // 꼼TX 아침 열차 칸('train', 12/24)도 같은 길로 — lib/commuteTrainLive.server.ts
    const caps = (body.caps ?? []).filter((c): c is string => c === 'mission' || c === 'train');
    const capKey = keyForName(body.from);
    await root.ref(`liveActivityCaps/${capKey}`).set({ mission: caps.includes('mission'), train: caps.includes('train'), at: now });
    // 우댕 폰을 열었는데 남은 미션이 있고 칸이 없으면 띄운다(소리 없이, 2시간에 한 번) — lib/errandLive.server.ts
    let live: unknown = null;
    if (capKey === 'udaeng' && caps.includes('mission')) {
      await ensureServerFirebaseAuth().catch(() => {});
      live = await ensureMissionLive().catch((e) => ({ error: String(e).slice(0, 80) }));
    }
    return NextResponse.json({ ok: true, live });
  }

  if (body.kind === 'seen') {
    const ownerKey = keyForName(body.from);
    const tokenRef = root.ref(`liveActivityTokens/${ownerKey}`);
    const extraRef = root.ref(`liveActivityExtra/${ownerKey}`);
    // 왜: 앱을 열어 본 낙서·공기 회복은 다음 선물 칸을 가리지 않게 지우되 선물은 남긴다.
    //   미션 칸이 남아 있으면(keep) 앱이 칸을 끄지 않았으니 update 토큰은 그대로 둔다.
    await Promise.all([
      body.keep === true ? Promise.resolve() : tokenRef.remove(),
      extraRef.transaction((old) => applyLiveActivitySeen(null, old as Record<string, unknown> | null).extra),
    ]);
    return NextResponse.json({ ok: true });
  }

  if (body.kind === 'gift') {
    const ownerKey = keyForName(partnerOf(body.from));
    const valid = (body.items ?? []).filter((id): id is string =>
      typeof id === 'string' && GIFT_ITEMS.some((g) => g.id === id),
    ).slice(0, 3);
    if (!valid.length) return NextResponse.json({ error: 'items required' }, { status: 400 });
    const extraRef = root.ref(`liveActivityExtra/${ownerKey}`);
    const giftMsg = GIFT_ITEMS.find((g) => g.id === valid[valid.length - 1])?.msg ?? '';
    // 왜: 둘이 거의 동시에 선물을 두면 읽기→쓰기로는 먼저 온 선물이 사라질 수 있어 한 트랜잭션으로 잇는다.
    await extraRef.transaction((old) => {
      const prior = (old ?? {}) as Record<string, unknown> & { giftIds?: string[] };
      return {
        ...prior,
        giftIds: [...(prior.giftIds ?? []), ...valid].slice(-3),
        giftFrom: body.from,
        giftMsg,
      };
    });
    const state = await loadMergedLiveActivityState(ownerKey);
    if (!state) return NextResponse.json({ ok: true, skipped: 'no base state' });
    const apns = await deliverLiveActivity(ownerKey, state, {
      // update에는 조용히, 원격 start일 때만 deliver가 기본 alert를 쓰지 않도록 선물 문구를 준다.
      startAlert: { title: '선물이 도착했어 🎁', body: `${subj(body.from)} 선물을 두고 갔어` },
      staleInSec: 150,
    }).catch(() => false);
    return NextResponse.json({ ok: true, apns });
  }

  const ownerKey = keyForName(body.from);
  await root.ref(`liveActivityExtra/${ownerKey}`).update({ giftIds: null, giftFrom: null, giftMsg: null });
  const state = await loadMergedLiveActivityState(ownerKey);
  if (!state) return NextResponse.json({ ok: true, skipped: 'no base state' });
  const apns = await deliverLiveActivity(ownerKey, state, { staleInSec: 150, allowStart: false }).catch(() => false);
  return NextResponse.json({ ok: true, apns });
}

export const POST = withMember('live-activity/event', run);
