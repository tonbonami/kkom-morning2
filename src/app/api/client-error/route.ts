// 폰에서 난 오류를 받는 곳(lib/clientReport.ts 가 보냄) → 우댕 폰에 알림. 저장: 실시간DB ops/client/{날짜}/{이름표}.
//   쓴 글·사진은 안 온다: 오류 문장·어느 화면·코드 자리뿐. 긴 숫자와 주소 뒷부분은 지운다(opsRules.cleanText).
import { NextRequest, NextResponse } from 'next/server';
import { requestMember } from '@/lib/apiGuard.server';
import { noteBurst, noteClient, opsAlert } from '@/lib/opsStore.server';
import { cleanText, clientLimit, clientSig, isNoise, isPermission, type ClientKind } from '@/lib/opsRules';

const TITLE: Record<ClientKind, string> = {
  crash: '고장: 화면이 멈췄어요', perm: '고장: 저장이 막혔어요', error: '고장: 화면에서 오류가 나요',
};

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 8000) return new NextResponse(null, { status: 413 });
  let b: { kind?: unknown; msg?: unknown; where?: unknown; stack?: unknown; build?: unknown };
  try { b = JSON.parse(raw); } catch { return new NextResponse(null, { status: 400 }); }
  const msg = cleanText(b.msg, 200), where = cleanText(b.where, 60) || '/';
  if (!msg || isNoise(msg)) return new NextResponse(null, { status: 204 });
  const kind: ClientKind = isPermission(msg) ? 'perm' : b.kind === 'crash' ? 'crash' : 'error';
  const who = await requestMember(req);
  if (!who) {
    // 열쇠 없이 온 것은 누구나 보낼 수 있다 → 내용은 안 싣고, 하루에 여러 번이면 한 줄만
    await noteBurst('client_nokey', 5, 24 * 3600_000, '고장: 로그인이 안 된 폰에서 오류가 나요', '하루에 다섯 번 넘게 왔어요. 두 폰에서 꼼모닝이 열리는지 봐 주세요.');
    return new NextResponse(null, { status: 204 });
  }
  const sig = clientSig(kind, msg, where);
  const n = await noteClient(sig, { kind, msg, where, stack: cleanText(b.stack, 600), build: cleanText(b.build, 12) }, who.uid);
  if (n === clientLimit(kind)) await opsAlert(sig, TITLE[kind], `${who.name} 폰 · ${where} · ${msg}`);
  return new NextResponse(null, { status: 204 });
}
