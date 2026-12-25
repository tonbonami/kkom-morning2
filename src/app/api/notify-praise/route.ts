// 칭찬 스티커·조르기 알림 — 받는 사람에게. 보내는 길은 lib/notifyPartner.server.ts.
import { NextRequest, NextResponse } from 'next/server';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { clipLine, nameGa, notifyPartner, partnerPair } from '@/lib/notifyPartner.server';
import { withMember } from '@/lib/apiGuard.server';

type PraiseNotifyBody = { kind?: unknown; from?: unknown; to?: unknown; reason?: unknown; stickerEmoji?: unknown; stickerCount?: unknown };

async function run(req: NextRequest) {
  const body = await req.json().catch(() => null) as PraiseNotifyBody | null;
  const pair = partnerPair(body?.from, body?.to);
  if (!body || !pair) return NextResponse.json({ error: 'bad to/from' }, { status: 400 });
  await ensureServerFirebaseAuth();

  const isRequest = body.kind === 'request';
  const emoji = typeof body.stickerEmoji === 'string' && body.stickerEmoji ? body.stickerEmoji.slice(0, 8) : '⭐';
  const count = Math.max(1, Math.min(20, Math.floor(Number(body.stickerCount) || 1)));
  return NextResponse.json(await notifyPartner(pair.to, {
    title: isRequest
      ? `🥺 ${nameGa(pair.from)} 칭찬을 조르고 있어`
      : `${emoji} ${nameGa(pair.from)} 칭찬 스티커 ${count}개를 붙였어`,
    body: clipLine(String(body.reason ?? ''), 42, isRequest ? '나 이거 했으니까 칭찬해주세요오' : '꼼모닝에서 칭찬장을 열어봐'),
    url: '/praise', threadId: 'praise', sender: pair.from,
  }));
}

export const POST = withMember('notify-praise', run);
