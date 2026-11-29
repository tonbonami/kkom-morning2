import { NextRequest, NextResponse } from 'next/server';
import { keyForName, sendApns } from '@/lib/apns';
import { adminDb } from '@/lib/firebaseAdmin';
import { validateWidgetPhotoBody, type WidgetPhotoRequest, type WidgetPhotoPerson } from '@/lib/widgetPhotoRequest';

const partnerOf = (from: WidgetPhotoPerson): WidgetPhotoPerson => from === '우댕' ? '꼼이' : '우댕';

export async function POST(req: NextRequest) {
  let body: WidgetPhotoRequest;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }
  if (!validateWidgetPhotoBody(body)) {
    return NextResponse.json({ error: 'from/photo required' }, { status: 400 });
  }

  const to = partnerOf(body.from);
  let caption = '';
  let photoUrl = '';
  try {
    const snapshot = await adminDb()?.collection('widgetPhoto').doc(to).get();
    const data = snapshot?.data();
    if (typeof data?.caption === 'string') caption = Array.from(data.caption.trim()).slice(0, 20).join('');
    if (typeof data?.url === 'string' && /^https:\/\//.test(data.url)) photoUrl = data.url;
  } catch { /* 사진 알림 자체는 문서 조회 실패와 무관하게 보낸다. */ }

  const userInfo: Record<string, string> = { widgetPhoto: '1', sender: body.from };
  if (photoUrl) userInfo.widgetPhotoUrl = photoUrl;
  const pushed = await sendApns(
    keyForName(to),
    body.from,
    caption || '홈 화면에 사진을 보냈어 📷',
    { sender: body.from, mutableContent: true, userInfo },
  ).catch(() => false);

  return NextResponse.json({ ok: true, pushed });
}
