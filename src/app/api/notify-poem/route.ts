// 새 시 알림 — 시를 올린 사람의 상대에게. 보내는 길은 lib/notifyPartner.server.ts.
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
    title: `📜 ${nameGa(pair.from)} 시를 올렸어`,
    body: clipLine(String(body?.title ?? ''), 60, '우리들의 시집에서 읽어봐 ✨'),
    url: '/poems', threadId: 'poems', sender: pair.from,
  }));
}

export const POST = withMember('notify-poem', run);
