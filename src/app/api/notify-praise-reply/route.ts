// 칭찬 답글 알림 — 답글 단 사람의 상대에게. 보내는 길은 lib/notifyPartner.server.ts.
import { NextRequest, NextResponse } from 'next/server';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { clipLine, nameGa, notifyPartner, partnerPair } from '@/lib/notifyPartner.server';
import { withMember } from '@/lib/apiGuard.server';

async function run(req: NextRequest) {
  const body = await req.json().catch(() => null) as { from?: unknown; to?: unknown; reply?: unknown } | null;
  const pair = partnerPair(body?.from, body?.to);
  if (!pair) return NextResponse.json({ error: 'bad to/from' }, { status: 400 });
  await ensureServerFirebaseAuth();
  return NextResponse.json(await notifyPartner(pair.to, {
    title: `💬 ${nameGa(pair.from)} 답글을 달았어`,
    body: clipLine(String(body?.reply ?? ''), 60, '칭찬 다이어리에서 답글 확인해줘 ✨'),
    url: '/praise', threadId: 'praise', sender: pair.from,
  }));
}

export const POST = withMember('notify-praise-reply', run);
