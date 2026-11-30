import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { doc, setDoc } from 'firebase/firestore';
import { db, storage } from './firebase';
import { ALBUM_LOG, albumLogId } from './widgetPhotoAlbum';
import { isDemo, settleDemoWrite } from './demo';
import { isPractice, practiceBlocked } from './practice';
import { fitWidgetPhotoSize } from './widgetPhotoImage';
import type { WidgetPhotoPerson } from './widgetPhotoRequest';

export { fitWidgetPhotoSize } from './widgetPhotoImage';
export type { WidgetPhotoPerson } from './widgetPhotoRequest';

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 열지 못했어.')); };
    image.src = url;
  });
}

export async function resizeWidgetPhoto(file: Blob): Promise<Blob> {
  const image = await loadImage(file);
  const size = fitWidgetPhotoSize(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('사진을 줄이지 못했어.');
  context.drawImage(image, 0, 0, size.width, size.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('사진을 JPEG로 바꾸지 못했어.')),
      'image/jpeg',
      0.82,
    );
  });
}

const partnerOf = (from: WidgetPhotoPerson): WidgetPhotoPerson => from === '우댕' ? '꼼이' : '우댕';

// withChar — 받는 위젯이 사진 위에 보낸 사람 캐릭터(브이)를 얹을지(우댕 11/29 「찍으면 꿀됑이 브이」). 사진 자체엔 그려 넣지 않는다(위젯 크기마다 잘리는 곳이 달라서).
export async function sendWidgetPhoto(from: WidgetPhotoPerson, file: Blob, caption: string, withChar = true): Promise<void> {
  if (isPractice()) {
    practiceBlocked('홈 화면 위젯 사진');
    throw new Error('연습 모드에서는 상대에게 사진을 보내지 않아요.');
  }
  const to = partnerOf(from);
  const atMs = Date.now();
  const cleanCaption = Array.from(caption.trim()).slice(0, 20).join('');
  const documentRef = doc(db, 'widgetPhoto', to);

  const logRef = doc(db, ALBUM_LOG, albumLogId(atMs, from));

  // 시연은 메모리 Firestore에 모양만 남기고 Storage·서버 호출은 절대 하지 않는다.
  //   모아 보기에서 방금 보낸 걸 보이게, 기록에는 이 탭 안에서만 열리는 임시 주소를 단다.
  if (isDemo()) {
    await settleDemoWrite(setDoc(documentRef, {
      kind: 'photo', caption: cleanCaption, from, atMs, withChar,
    }));
    await settleDemoWrite(setDoc(logRef, {
      url: URL.createObjectURL(file), caption: cleanCaption, from, to, atMs, withChar,
    }));
    return;
  }

  const resized = await resizeWidgetPhoto(file);
  const path = `widgetPhotos/${to}/${atMs}.jpg`;
  const photoRef = ref(storage, path);
  await uploadBytes(photoRef, resized, { contentType: 'image/jpeg' });
  const url = await getDownloadURL(photoRef);

  await settleDemoWrite(setDoc(documentRef, {
    kind: 'photo', url, path, caption: cleanCaption, from, atMs, withChar,
  }));

  // 「우리 사진」 모아 보기(lib/widgetPhotoAlbum.ts) — 2026-11-30부터 이전 파일을 지우지 않고 한 줄씩 남긴다.
  //   기록이 실패해도 보내기는 성공으로 친다(파일은 남아 있어 모아 보기가 Storage 목록으로 찾는다 — 메모만 빠짐).
  await setDoc(logRef, { url, path, caption: cleanCaption, from, to, atMs, withChar })
    .catch((e) => console.warn('[widgetPhoto] 모아 보기 기록 실패', e));

  const response = await fetch('/api/widget-photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, kind: 'photo' }),
  });
  if (!response.ok) throw new Error('사진은 저장했지만 알림을 보내지 못했어.');
}
