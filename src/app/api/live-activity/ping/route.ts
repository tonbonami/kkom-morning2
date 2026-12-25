// "나 지금 접속 중" 알림 — 내가 활성일 때 클라가 호출.
// 상대(activity 주인)의 저장된 base를 읽어 프레즌스만 true/now로 패치 → liveactivity 푸시.
// → 이미 떠 있는 상대 칸만 "나 접속 💚"로 갱신하고, 평소에는 새 칸을 만들지 않는다.
import { NextRequest, NextResponse } from 'next/server';
import { deliverLiveActivity, keyForName } from '@/lib/apns';
import { adminRtdb } from '@/lib/firebaseAdmin';
import { loadMergedLiveActivityState } from '@/lib/liveActivity';
import { withMember } from '@/lib/apiGuard.server';
import { checkCronsFromApp } from '@/lib/opsStore.server';
const COOLDOWN_MS = 25_000; // 상대에게 25초당 1번만 (스팸·쓰로틀 방지)

async function run(req: NextRequest) {
  let body: { from?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const from = body.from;
  if (from !== '우댕' && from !== '꼼이') {
    return NextResponse.json({ error: 'from required' }, { status: 400 });
  }
  checkCronsFromApp();   // 정기 작업이 통째로 멈췄으면 여기서라도 알아챈다
  const partnerName = from === '우댕' ? '꼼이' : '우댕';
  const partnerKey = keyForName(partnerName); // activity 주인 = 상대

  // 상대 activity의 base(=나를 describe) 읽기
  let base: Record<string, unknown> | null = null;
  try {
    base = await loadMergedLiveActivityState(partnerKey);
  } catch {
    // ignore
  }
  if (!base) return NextResponse.json({ ok: true, skipped: 'no base state' });

  // 쿨다운
  const metaRef = adminRtdb()?.ref(`pushMeta/${partnerKey}/lastLA`);
  const now = Date.now();
  try {
    const last = (await metaRef?.get())?.val() as number | null | undefined;
    if (last && now - last < COOLDOWN_MS) return NextResponse.json({ ok: true, throttled: true });
    await metaRef?.set(now);
  } catch {
    // 쿨다운 실패해도 발송 시도
  }

  // 제미나이 ContentState 형태 — 내가 접속했으니 online/agoText만 갱신(나머지는 base 유지).
  const patched = { ...base, online: true, agoText: '지금 함께' };
  const ok = await deliverLiveActivity(partnerKey, patched, {
    staleInSec: 150,
    allowStart: false,
  }).catch(() => false);
  return NextResponse.json({ ok: true, apns: ok });
}

export const POST = withMember('live-activity/ping', run);
