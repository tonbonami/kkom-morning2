// 앱을 내릴 때 보내는 '나감' 신호(sendBeacon) — presence/{name}.active 만 false 로. lastSeenAt 은 건드리지 않는다.
//   12/9 우댕 「앱을 꺼서 동시접속이 아닌데도 하트가 한참 남아있어」: 앱이 곧바로 멈추면 Firestore 쓰기가 못 나가서
//   상대 화면이 heartbeat 만료(예전 90초 + 재계산 1분)까지 '지금 함께'로 남았다. 비콘은 기기가 대신 보내 준다.
//   이름은 둘만 받는다. 끄는 것만 하므로 잘못 와도 다음 heartbeat(30초)에 다시 켜진다.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { doc, setDoc } from 'firebase/firestore';

export async function POST(req: NextRequest) {
  let name = '';
  try {
    const body = JSON.parse(await req.text()) as { name?: unknown };
    name = typeof body.name === 'string' ? body.name : '';
  } catch { /* 빈 몸 */ }
  if (name !== '우댕' && name !== '꼼이') return new NextResponse(null, { status: 400 });
  try {
    await ensureServerFirebaseAuth();
    await setDoc(doc(db, 'presence', name), { active: false }, { merge: true });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.warn('[presence-leave] 실패', e);
    return new NextResponse(null, { status: 500 });
  }
}
