// 「우리 사진」 위젯에 새 사진(또는 포즈 그림)이 갔다고 받는 사람 폰에 알린다 — /api/widget-photo 와 /api/widget-photo/pose 가 같이 쓴다.
// 알림엔 위젯 칸(widgetPhoto/{받는 사람})의 메모·주소를 싣는다(알림 서비스 확장이 사진을 붙이고 위젯을 새로 그린다).
import { keyForName, sendApns } from './apns';
import { adminDb } from './firebaseAdmin';
import type { WidgetPhotoPerson } from './widgetPhotoRequest';

export const partnerOf = (from: WidgetPhotoPerson): WidgetPhotoPerson => (from === '우댕' ? '꼼이' : '우댕');

export async function notifyWidgetPhoto(from: WidgetPhotoPerson, fallbackBody = '홈 화면에 사진을 보냈어 📷'): Promise<boolean> {
  const to = partnerOf(from);
  let caption = '';
  let photoUrl = '';
  try {
    const snapshot = await adminDb()?.collection('widgetPhoto').doc(to).get();
    const data = snapshot?.data();
    if (typeof data?.caption === 'string') caption = Array.from(data.caption.trim()).slice(0, 20).join('');
    if (typeof data?.url === 'string' && /^https:\/\//.test(data.url)) photoUrl = data.url;
  } catch { /* 사진 알림 자체는 문서 조회 실패와 무관하게 보낸다. */ }

  const userInfo: Record<string, string> = { widgetPhoto: '1', sender: from };
  if (photoUrl) userInfo.widgetPhotoUrl = photoUrl;
  return sendApns(
    keyForName(to),
    from,
    caption || fallbackBody,
    { sender: from, mutableContent: true, userInfo },
  ).catch(() => false);
}
