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

// ── 포즈 그림으로 보내기(/api/widget-photo/pose) — 돈이 들어 로그인 열쇠(ID 토큰)를 싣는다 ──
async function authHeader(): Promise<Record<string, string>> {
  const { getClientAuth, ensureClientAuth } = await import('./auth');
  const auth = getClientAuth();
  await auth.authStateReady();
  if (!auth.currentUser) await ensureClientAuth().catch(() => undefined);
  const user = auth.currentUser;
  if (!user) throw new Error('로그인을 다시 확인해 줘.');
  return { Authorization: `Bearer ${await user.getIdToken()}` };
}

export type PoseStatus = { available: boolean; left: number };

/** 보내기 화면을 열 때 — 쓸 수 있나(열쇠·시연)·오늘 남은 횟수. */
export async function fetchPoseStatus(): Promise<PoseStatus> {
  if (isDemo() || isPractice()) return { available: false, left: 0 };
  const res = await fetch('/api/widget-photo/pose', { headers: await authHeader(), cache: 'no-store' });
  if (!res.ok) return { available: false, left: 0 };
  const j = await res.json().catch(() => ({}));
  return { available: !!j.available, left: Number(j.left) || 0 };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(new Error('사진을 읽지 못했어.'));
    reader.readAsDataURL(blob);
  });
}

/** 사진 → 서버가 그림으로 다시 그려 상대 위젯·모아 보기·알림까지(20초~1분). 실패하면 throw(err.left = 남은 횟수). */
export async function sendPosePhoto(file: Blob, caption: string): Promise<{ url: string; left: number }> {
  if (isPractice()) {
    practiceBlocked('포즈 그림');
    throw new Error('연습 모드에서는 그림을 그리지 않아요.');
  }
  if (isDemo()) throw new Error('시연 모드에서는 그림을 그리지 않아요.');
  const image = await blobToBase64(await resizeWidgetPhoto(file));
  const res = await fetch('/api/widget-photo/pose', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ image, caption: Array.from(caption.trim()).slice(0, 20).join('') }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || typeof j.url !== 'string') {
    const err = new Error(typeof j.error === 'string' ? j.error : '그림을 못 그렸어') as Error & { left?: number };
    if (typeof j.left === 'number') err.left = j.left;
    throw err;
  }
  return { url: j.url, left: Number(j.left) || 0 };
}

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
