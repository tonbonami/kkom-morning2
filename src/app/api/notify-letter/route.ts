// 즉시 편지가 전송된 직후 sendLetter()가 호출하는 경량 POST.
// body { to, from, hasBody, hasVoice, hasEmoticons, emoticonIds, isScheduled, letterId? }
// 예약 편지(isScheduled=true)는 도착 시각이 되면 cron이 보냄.
// KST 22:00 ~ 06:59 (방해 금지 시간)이면 즉시 push 안 보내고 letter doc에
// pendingNotify=true 표시 → 다음 날 07:05 KST notify-letters-batch가 정리해서 발송.
// 2026-12-25: 웹 알림만 보내던 것을 앱 알림(APNs)까지 — lib/notifyPartner.server.ts.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { doc, updateDoc } from 'firebase/firestore';
import { buildEmoticonNotificationTitle, subjectName } from '@/lib/emoticons';
import { notifyPartner, partnerPair } from '@/lib/notifyPartner.server';
import { withMember } from '@/lib/apiGuard.server';

type LetterNotifyBody = {
  to?: unknown; from?: unknown; hasBody?: boolean; hasVoice?: boolean; hasEmoticons?: boolean;
  emoticonIds?: string[]; isScheduled?: boolean; letterId?: unknown;
};

const kstHour = () => new Date(Date.now() + 9 * 3600 * 1000).getUTCHours();

async function run(req: NextRequest) {
  const body = await req.json().catch(() => null) as LetterNotifyBody | null;
  const pair = partnerPair(body?.from, body?.to);
  if (!body || !pair) return NextResponse.json({ error: 'bad to/from' }, { status: 400 });
  if (body.isScheduled) return NextResponse.json({ skipped: 'scheduled — cron will notify on arrival' });
  await ensureServerFirebaseAuth();

  // 방해 금지: KST 22:00 ~ 06:59 → 즉시 push 안 함, 다음 날 07:05 배치 cron이 정리.
  const h = kstHour();
  if (h >= 22 || h < 7) {
    if (typeof body.letterId === 'string' && /^[A-Za-z0-9_-]{6,60}$/.test(body.letterId)) {
      await updateDoc(doc(db, 'letters', body.letterId), { pendingNotify: true })
        .catch((e) => console.warn('pendingNotify 표시 실패:', e));
    }
    return NextResponse.json({ deferred: true, kstHour: h, reason: 'quiet hours 22-07' });
  }

  const { hasBody, hasVoice, hasEmoticons } = body;
  const emoticonIds = Array.isArray(body.emoticonIds) ? body.emoticonIds.filter((x) => typeof x === 'string') : [];
  const teaser =
    hasBody && hasVoice && hasEmoticons ? '글 + 보이스 + 이모티콘'
      : hasBody && hasVoice ? '글 + 보이스'
      : hasVoice && hasEmoticons ? '보이스와 이모티콘'
      : hasVoice ? '보이스 편지'
      : '편지';
  const title = hasEmoticons && !hasVoice
    ? buildEmoticonNotificationTitle(pair.from, hasBody ? '편지 있음' : '', emoticonIds)
    : `${hasVoice ? '🎙' : '💌'} ${subjectName(pair.from)} ${teaser} 보냈어`;
  return NextResponse.json(await notifyPartner(pair.to, {
    title, body: '꼼모닝에서 열어봐 💚', url: '/letters', threadId: 'letters', sender: pair.from,
  }));
}

export const POST = withMember('notify-letter', run);
