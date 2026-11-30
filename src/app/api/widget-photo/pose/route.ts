// 「포즈 그림으로 보내기」 서버 — 사진 장면 + 보낸 사람 캐릭터 → OpenAI 그림(꼬미지 스튜디오와 같은 모델) → 상대 위젯·모아 보기·알림.
// ⚠️ 돈이 드는 길이라 두 사람만: Firebase Auth ID 토큰(uid udaeng|kkomi)을 확인한다(다른 /api 처럼 열어 두지 않는다).
// ⚠️ 한 사람 하루 2번(한국 날짜) — poseQuota/{uid}. 그리기가 실패하면 쓴 횟수를 돌려준다.
// 열쇠: Vercel 환경 변수 OPENAI_API_KEY(꼬미지와 같은 이름). 없으면 GET 이 available:false → 보내기 화면이 고르기를 숨긴다.
import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminBucket, adminDb } from '@/lib/firebaseAdmin';
import { notifyWidgetPhoto, partnerOf } from '@/lib/widgetPhotoNotify';
import {
  POSE_CHAR, POSE_DAILY_LIMIT, POSE_MODEL_DEFAULT, POSE_QUALITY, POSE_SIZE,
  kstDay, posePrompt, takePose, usedToday, type PosePerson,
} from '@/lib/widgetPose';

export const runtime = 'nodejs';
export const maxDuration = 150; // 그림 20초~1분 + 올리기

/** 붙여 넣을 때 섞여 들어온 빈칸·줄바꿈·보이지 않는 글자는 빼고 쓴다(열쇠엔 원래 빈칸이 없다).
 *  11/30 첫 시험이 「Incorrect API key」 — 메모에서 줄이 넘어간 채 복사하면 가운데 줄바꿈이 섞인다. */
const openaiKey = () => (process.env.OPENAI_API_KEY || '').replace(/[\s​-‍⁠﻿]+/g, '');

const MAX_PHOTO_BYTES = 3_000_000; // 클라가 긴 변 1080px JPEG 로 줄여 보낸다(보통 0.2~0.5MB)

async function member(req: NextRequest): Promise<{ uid: 'udaeng' | 'kkomi'; name: PosePerson } | null> {
  const m = /^Bearer (.+)$/.exec(req.headers.get('authorization') || '');
  const auth = adminAuth();
  if (!m || !auth) return null;
  try {
    const t = await auth.verifyIdToken(m[1]);
    if (t.uid === 'udaeng') return { uid: 'udaeng', name: '우댕' };
    if (t.uid === 'kkomi') return { uid: 'kkomi', name: '꼼이' };
  } catch { /* 만료·위조 */ }
  return null;
}

/** 남은 횟수·쓸 수 있나(보내기 화면이 연다). */
export async function GET(req: NextRequest) {
  const me = await member(req);
  if (!me) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = adminDb();
  const saved = db ? (await db.collection('poseQuota').doc(me.uid).get().catch(() => null))?.data() : undefined;
  const left = Math.max(0, POSE_DAILY_LIMIT - usedToday(saved, kstDay()));
  return NextResponse.json({ available: !!openaiKey() && !!db, left, limit: POSE_DAILY_LIMIT });
}

type Drawn = { buf: Buffer; ext: 'jpg' | 'png'; usage: unknown };

async function draw(photo: Buffer, ref: { buf: Buffer; type: string; name: string }, from: PosePerson): Promise<Drawn> {
  const key = openaiKey();
  const model = process.env.KKOM_IMAGE_MODEL || POSE_MODEL_DEFAULT;
  const call = async (jpeg: boolean) => {
    const form = new FormData();
    form.append('model', model);
    form.append('image[]', new Blob([new Uint8Array(photo)], { type: 'image/jpeg' }), 'photo.jpg');
    form.append('image[]', new Blob([new Uint8Array(ref.buf)], { type: ref.type }), ref.name);
    form.append('prompt', posePrompt(from));
    form.append('size', POSE_SIZE);
    form.append('quality', POSE_QUALITY);
    if (jpeg) { form.append('output_format', 'jpeg'); form.append('output_compression', '86'); }
    return fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(130_000),
    });
  };
  let res = await call(true);
  let jpeg = true;
  if (res.status === 400) {
    const text = await res.clone().text().catch(() => '');
    if (/output_(format|compression)/.test(text)) { res = await call(false); jpeg = false; } // 이 모델이 jpeg 출력을 모르면 png 로
  }
  const json = await res.json().catch(() => ({})) as { data?: { b64_json?: string }[]; usage?: unknown; error?: { message?: string; code?: string } };
  const b64 = json.data?.[0]?.b64_json;
  if (!res.ok || !b64) {
    const err = new Error(json.error?.message || `openai ${res.status}`) as Error & { code?: string; status?: number };
    err.code = json.error?.code; err.status = res.status;
    throw err;
  }
  return { buf: Buffer.from(b64, 'base64'), ext: jpeg ? 'jpg' : 'png', usage: json.usage ?? null };
}

/** 그리기 실패를 사람 말로(횟수는 돌려준다). */
function failText(e: unknown): string {
  const err = e as { code?: string; status?: number; name?: string };
  if (err?.name === 'TimeoutError') return '그림이 너무 오래 걸려서 멈췄어';
  if (err?.code === 'moderation_blocked' || err?.code === 'content_policy_violation') return '이 사진은 그림으로 못 바꿨어';
  if (err?.status === 401) return '그림 열쇠가 맞지 않아(우댕 설정 확인)';
  if (err?.status === 429) return '그림 쪽이 바빠 — 조금 뒤에 다시 해 줘';
  return '그림을 못 그렸어';
}

export async function POST(req: NextRequest) {
  const me = await member(req);
  if (!me) return NextResponse.json({ error: '로그인을 다시 확인해 줘' }, { status: 401 });
  const db = adminDb();
  const bucket = adminBucket();
  if (!openaiKey() || !db || !bucket) {
    return NextResponse.json({ error: '아직 그림 열쇠가 없어' }, { status: 503 });
  }

  let body: { image?: unknown; caption?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }
  const photo = typeof body.image === 'string' ? Buffer.from(body.image, 'base64') : null;
  if (!photo || photo.length < 1000 || photo.length > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: '사진을 다시 골라 줘' }, { status: 400 });
  }
  const caption = typeof body.caption === 'string' ? Array.from(body.caption.trim()).slice(0, 20).join('') : '';

  // 하루 2번 — 먼저 하나 쓰고(동시에 두 번 눌러도 안 넘게 트랜잭션), 실패하면 돌려준다.
  const today = kstDay();
  const quotaRef = db.collection('poseQuota').doc(me.uid);
  const taken = await db.runTransaction(async (tx) => {
    const snap = await tx.get(quotaRef);
    const t = takePose(snap.data(), today);
    if (t.ok) tx.set(quotaRef, { day: today, used: t.used, updatedAt: FieldValue.serverTimestamp() });
    return t;
  });
  if (!taken.ok) return NextResponse.json({ error: '오늘은 다 썼어 · 내일 또', left: 0 }, { status: 429 });
  const refund = () => db.runTransaction(async (tx) => {
    const snap = await tx.get(quotaRef);
    const used = usedToday(snap.data(), today);
    if (used > 0) tx.set(quotaRef, { day: today, used: used - 1, updatedAt: FieldValue.serverTimestamp() });
  }).catch(() => undefined);

  const from = me.name;
  const to = partnerOf(from);
  const c = POSE_CHAR[from];
  let drawn: Drawn;
  try {
    const refRes = await fetch(new URL(c.ref, req.nextUrl.origin));
    if (!refRes.ok) throw new Error(`ref ${refRes.status}`);
    const ref = { buf: Buffer.from(await refRes.arrayBuffer()), type: refRes.headers.get('content-type') || 'image/png', name: c.ref.split('/').pop() || 'character.png' };
    drawn = await draw(photo, ref, from);
  } catch (e) {
    await refund();
    console.warn('[pose] 그리기 실패', (e as Error)?.message);
    return NextResponse.json({ error: failText(e), left: taken.left + 1 }, { status: 502 });
  }

  // 올리기 — Admin 으로 올린 파일엔 다운로드 토큰이 없어서 직접 단다(클라가 올린 위젯 사진과 같은 주소 모양).
  const atMs = Date.now();
  const path = `widgetPhotos/${to}/${atMs}.${drawn.ext}`;
  const token = randomUUID();
  try {
    await bucket.file(path).save(drawn.buf, {
      resumable: false,
      contentType: drawn.ext === 'jpg' ? 'image/jpeg' : 'image/png',
      metadata: { metadata: { firebaseStorageDownloadTokens: token } },
    });
  } catch (e) {
    await refund(); // 그림 값은 나갔지만 두 분 손에 안 갔으니 횟수는 돌려준다
    console.warn('[pose] 올리기 실패', (e as Error)?.message);
    return NextResponse.json({ error: '그림을 올리지 못했어', left: taken.left + 1 }, { status: 502 });
  }
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;

  const doc = { kind: 'photo', url, path, caption, from, atMs, withChar: false, pose: true };
  await db.collection('widgetPhoto').doc(to).set(doc);
  await db.collection('widgetPhotoLog').doc(`${atMs}_${from}`)
    .set({ ...doc, to, usage: drawn.usage, model: process.env.KKOM_IMAGE_MODEL || POSE_MODEL_DEFAULT })
    .catch((e) => console.warn('[pose] 모아 보기 기록 실패', e?.message));
  const pushed = await notifyWidgetPhoto(from, '포즈 그림을 보냈어 🎨');

  return NextResponse.json({ ok: true, url, left: taken.left, pushed });
}
