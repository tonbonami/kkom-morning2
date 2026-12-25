// 새 레시피 알림 — 올린 사람의 상대에게. 보내는 길은 lib/notifyPartner.server.ts.
import { NextRequest, NextResponse } from 'next/server';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { clipLine, nameGa, notifyPartner, partnerPair } from '@/lib/notifyPartner.server';
import { withMember } from '@/lib/apiGuard.server';

async function run(req: NextRequest) {
  const body = await req.json().catch(() => null) as { from?: unknown; to?: unknown; title?: unknown } | null;
  const pair = partnerPair(body?.from, body?.to);
  if (!pair) return NextResponse.json({ error: 'bad to/from' }, { status: 400 });
  await ensureServerFirebaseAuth();
  return NextResponse.json(await notifyPartner(pair.to, {
    title: `🍳 ${nameGa(pair.from)} 새 레시피를 올렸어`,
    body: clipLine(String(body?.title ?? ''), 60, '우리의 레시피에서 확인해줘 ✨'),
    url: '/recipes', threadId: 'recipes', sender: pair.from,
  }));
}

export const POST = withMember('notify-recipe', run);
