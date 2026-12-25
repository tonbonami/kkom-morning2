// 공유 확장(KkomShare)용 — 유튜브 등에서 '공유 → 꼼모닝' 하면 URL이 여기로 온다.
//   메타를 og-preview로 긁어서 '공유 리스트'(Firestore shareList)에 저장.
//   확장을 얇게 유지하려고 무거운 일(메타·저장)은 전부 서버가 한다. from은 앱그룹 pushUser 매핑.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { normalizePreview, hostOf, type LinkPreview } from '@/lib/linkPreview';
import { withMember } from '@/lib/apiGuard.server';

function youTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if (host.endsWith('youtube.com')) {
      if (u.pathname === '/watch') return u.searchParams.get('v');
      const m = u.pathname.match(/^\/(shorts|embed)\/([^/?]+)/);
      if (m) return m[2];
    }
    return null;
  } catch { return null; }
}

async function run(req: NextRequest) {
  await ensureServerFirebaseAuth();
  let body: { url?: string; from?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }

  const raw = (body.url || '').trim();
  if (!raw) return NextResponse.json({ error: 'url required' }, { status: 400 });
  // 정상 http(s) URL만
  let url: string;
  try { const u = new URL(raw); if (!/^https?:$/.test(u.protocol)) throw new Error(); url = u.toString(); }
  catch { return NextResponse.json({ error: 'invalid url' }, { status: 400 }); }

  const from = body.from === '우댕' || body.from === '꼼이' ? body.from : '';

  // 메타 — 같은 서버의 og-preview 재사용(유튜브 oEmbed·네이버 장소 포함). 실패해도 URL은 저장.
  //   예전엔 title·image·siteName 셋만 옮겨서 네이버 장소의 분류·동네·리뷰가 버려졌다 → 공통 normalizePreview 로 다 보존(11/18).
  let preview: LinkPreview = { version: 2 };
  try {
    const r = await fetch(new URL(`/api/og-preview?url=${encodeURIComponent(url)}`, req.nextUrl.origin), {
      signal: AbortSignal.timeout(9000),
    });
    if (r.ok) preview = normalizePreview(await r.json()) ?? preview;
  } catch { /* 메타 실패 무시 */ }
  const yt = youTubeId(url);
  if (yt && !preview.image) preview.image = `https://img.youtube.com/vi/${yt}/hqdefault.jpg`; // 폴백 썸네일
  if (!preview.siteName) { const h = hostOf(url); if (h) preview.siteName = h; }

  // '공유 리스트'(shareList) 스키마로 저장 — preview(LinkPreview) + by/seenBy.
  // (예전엔 별도 'links'(이거봐봐)에 저장했는데, 공유 리스트와 이원화돼 헷갈려서 shareList로 통합.)
  const payload: Record<string, unknown> = {
    url, by: from, seenBy: from ? [from] : [], createdAt: serverTimestamp(),
  };
  payload.preview = JSON.parse(JSON.stringify(preview));

  try {
    await addDoc(collection(db, 'shareList'), payload);
    return NextResponse.json({ ok: true, saved: { url, title: preview.title ?? null } });
  } catch (e) {
    // 공유 창(iOS)은 2xx 면 「저장했어」라고 말한다 — 못 넣었으면 꼭 실패로 답한다(12/25).
    console.error('[save-link] 저장 실패', e);
    return NextResponse.json({ ok: false, error: 'save_failed' }, { status: 500 });
  }
}

export const POST = withMember('save-link', run, { open: true });
