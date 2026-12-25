// 한 번-탭 Bump 푸시 — narrator 톤으로 다양한 멘트를 랜덤 셔플 (사용자 요청).
// body { from, to, kind?: 'miss' | 'love' | 'hug' | 'kiss' | 'whitening' | 'night' }
// 밤에도 미루지 않고 바로 보낸다(즉시 액션) — 꼼이에게는 23~07시 소리·진동 없이 조용히(apns.ts quietFor).

import { NextRequest, NextResponse, after } from 'next/server';
import webpush from 'web-push';
import { sendApns, sendApnsWatch, keyForName } from '@/lib/apns';
import { db } from '@/lib/firebase';
import { ensureServerFirebaseAuth } from '@/lib/serverFirebaseAuth';
import { doc, getDoc, deleteDoc, setDoc } from 'firebase/firestore';
import { withMember } from '@/lib/apiGuard.server';

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY!;
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:nobody@example.com';

webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);

// 받침 처리 — 우댕(받침) → '우댕이가/우댕이', 꼼이(이미 '이') → '꼼이가/꼼이'
function nameWithI(name: string): string {
  if (name === '우댕') return '우댕이';
  if (name === '꼼이') return '꼼이';
  return name;
}
function withSubjectParticle(name: string): string {
  if (!name) return name;
  const last = name.charCodeAt(name.length - 1);
  if (last < 0xAC00 || last > 0xD7A3) return name + '이가';
  const hasFinal = (last - 0xAC00) % 28 !== 0;
  return name + (hasFinal ? '이가' : '가');
}
// 호격 — 우댕→우댕아, 꼼이→꼼이야
function vocative(name: string): string {
  if (!name) return name;
  const last = name.charCodeAt(name.length - 1);
  if (last < 0xAC00 || last > 0xD7A3) return name + '아';
  const hasFinal = (last - 0xAC00) % 28 !== 0;
  return name + (hasFinal ? '아' : '야');
}

function fillTemplate(template: string, from: string, to: string, item = '', note = ''): string {
  return template
    .replace(/\{fromName\}/g, nameWithI(from))
    .replace(/\{toName\}/g, nameWithI(to))
    .replace(/\{fromSubj\}/g, withSubjectParticle(from))
    .replace(/\{toSubj\}/g, withSubjectParticle(to))
    .replace(/\{toVoc\}/g, vocative(to))
    .replace(/\{item\}/g, item)
    .replace(/\{note\}/g, note);   // 선물 '짧은 말'(gift msg) — 그림이 대신 건네는 한마디
}

type BumpKind = 'miss' | 'love' | 'hug' | 'kiss' | 'whitening' | 'night' | 'pet' | 'gift';

// 각 종류별 narrator 톤 멘트 변주. 매번 랜덤 셔플 → 매번 새로운 푸시 멘트.
const TEMPLATES: Record<BumpKind, Array<{ title: string; body: string }>> = {
  // 중계 톤 — 옆에서 지켜보던 제3자가 놀리듯 전한다. 직접 말보다 덜 부끄럽고 매번 다르다.
  // (사이담 세션에서 다듬은 문구 병합 + 꼼모닝 알짜 유지)
  miss: [
    { title: '🥹 {fromSubj} 또 보고싶대', body: '진짜 자주 찾는다 ㅋㅋ' },
    { title: '💌 또 {toName} 생각났대', body: '모른 척하기엔 티 난다' },
    { title: '👀 누가 또 찾는다', body: '네 이름부터 나오던데' },
    { title: '🌙 갑자기 보고싶어졌대', body: '이유는 굳이 안 묻자' },
    { title: '💗 {fromName}, 또 걸렸어', body: '{toName} 생각 중이래' },
    { title: '🙈 또 보고싶대 ㅋㅋ', body: '이 정도면 습관 맞지?' },
    { title: '📮 {toVoc}, 제보 들어왔어', body: '{fromSubj} 보고싶대' },
    { title: '☁️ 오늘도 네 생각이래', body: '꽤 오래 가는 중인가 봐' },
    { title: '💚 {fromName}가 {toName} 그리워하고 있어', body: '눈에 아른거리나봐' },
    { title: '💚 {toName} 보고싶다고 {fromName}가 보냈어', body: '받아줘 🥹' },
  ],
  love: [
    { title: '❤️ {fromSubj} 사랑한대', body: '이건 숨길 생각도 없네' },
    { title: '💘 또 사랑한대 ㅋㅋ', body: '네, 또 그 얘기입니다' },
    { title: '🫶 {toVoc}, 들었지?', body: '{fromSubj} 많이 사랑한대' },
    { title: '💌 사랑 고백 접수됨', body: '누구인진 말 안 할게' },
    { title: '😌 오늘도 결론은 사랑', body: '중간 과정은 생략한대' },
    { title: '💗 {fromName} 마음 또 샜다', body: '전부 {toName} 생각이래' },
    { title: '🙈 또 들켜버렸네', body: '사랑한다는 말 말이야' },
    { title: '🌷 별일 아닌 척하더니', body: '결국 사랑한대' },
    { title: '❤️ {fromName}한테 {toName}는 전부야', body: '이거 보고 답해줘 💕' },
    { title: '💕 {fromName}가 {toName} 세상에서 제일 좋대', body: '진짜 푹 빠졌네 ❤️' },
  ],
  hug: [
    { title: '🫂 {fromSubj} 안아달래', body: '오늘은 좀 꽉 안아줘' },
    { title: '🤍 포옹 요청 들어왔어', body: '누구 요청인진 알겠지' },
    { title: '👐 {toVoc}, 팔 좀 빌려줘', body: '{fromSubj} 안기고 싶대' },
    { title: '🥺 오늘은 안아줘야겠대', body: '이유는 묻지 말래' },
    { title: '📮 포옹 한 번 예약이래', body: '취소는 잘 안 받는대' },
    { title: '☁️ 품이 좀 필요하대', body: '누군지는 알 것 같은데' },
    { title: '🙈 {fromName} 요청사항', body: '{toVoc}, 한 번 안아달래' },
    { title: '🧸 가까이 있고 싶대', body: '일단 안아주면 될 듯' },
    { title: '🤗 안아달라고 {fromName} 콕 찔렀어', body: '오늘 힘들었나봐 🥹' },
    { title: '🤗 {fromName}가 {toName}한테 폭 안기고 싶대', body: '얼른 두 팔 벌려줘' },
  ],
  kiss: [
    { title: '😘 {fromSubj} 뽀뽀 원한대', body: '네, 전달만 합니다' },
    { title: '💋 뽀뽀 요청 접수', body: '요청자는 아주 당당함' },
    { title: '🙈 또 뽀뽀래 ㅋㅋ', body: '이 둘 진짜 어쩌면 좋아' },
    { title: '😚 {toVoc}, 소식 왔어', body: '{fromSubj} 뽀뽀하고 싶대' },
    { title: '💌 오늘의 요구사항', body: '뽀뽀 한 번이래' },
    { title: '😌 또 가까이 오고 싶대', body: '이유는 뽀뽀래' },
    { title: '💗 {fromName} 또 솔직해짐', body: '{toVoc}, 뽀뽀 원한대' },
    { title: '📮 뽀뽀 소식 도착', body: '택배는 아니래 ㅋㅋ' },
    { title: '💋 쪽! 쪽! 쪽!', body: '{fromName}한테서 뽀뽀 폭격이야' },
    { title: '😘 {fromName}가 입술 모은 채 기다려', body: '얼른 뽀뽀해줘 💋' },
  ],
  whitening: [
    { title: '😬 {fromName}가 화이트닝 보냈어!', body: '치아 환하게! 오늘도 화이팅 ✨' },
    { title: '✨ {fromName} 응원 도착', body: '{toVoc} 환하게 빛나자!' },
    { title: '😬 화이트닝! — {fromName}가 외쳤어', body: '이 반짝반짝하게 빛나는 하루 💫' },
    { title: '✨ 오늘도 환하게! — {fromName}', body: '{toName} 미백 응원해, 화이팅 💪' },
    { title: '😬 {fromName}가 또 화이트닝 외쳤어', body: '치아 환하게 빛난다 ✨' },
    { title: '💪 화이트닝!', body: '{fromName}가 {toName} 위해 외쳐 ✨' },
  ],
  night: [
    { title: '🌙 {fromName}가 {toName}한테 잘 자래', body: '좋은 꿈 꿔 ✨' },
    { title: '🌙 잘 자 {toVoc}', body: '{fromName}가 자장가 보냈어, 꿈에서 만나' },
    { title: '🌙 {fromName} 굿나잇 도착', body: '편안한 밤 💤' },
    { title: '🌙 오늘 하루 수고했어', body: '{fromName}가 {toName}한테 잘 자래 ✨' },
  ],
  // 살아있는 꼼이를 쓰다듬으면 — 상대가 앱을 안 보고 있을 때만(라이브 하트로 안 닿을 때) 이 알림이 간다.
  pet: [
    { title: '🐶 {fromSubj} {toName} 보고싶나 봐', body: '또 만지작만지작하고 갔어' },
    { title: '💗 {toVoc}, 방금 쓰담받았어', body: '{fromSubj} 왔다 갔대' },
    { title: '🐾 누가 살짝 쓰다듬고 갔어', body: '{fromName} 손길이던데?' },
    { title: '🥹 {fromSubj} 또 {toName} 생각났나 봐', body: '가만히 쓰다듬고 갔어' },
    { title: '☁️ 온기 하나 두고 갔어', body: '{fromSubj} 다녀간 자리야' },
    { title: '🙈 이 정도면 보고싶은 거지', body: '{fromName}가 또 쓰담하고 갔어' },
  ],
  // 두고 가기 — 상대 홈 마스코트에 {item}(담요·치킨 등)을 얹어 두고 감.
  gift: [
    { title: '🎁 {fromSubj} {item} 두고 갔어', body: '{note}' },
    { title: '🎁 {toVoc}, {item} 왔어', body: '{note} · 살포시 두고 갔대' },
    { title: '💗 {fromName}가 {item} 두고 갔어', body: '{note}' },
    { title: '🍽️ 누가 {item} 놓고 갔네', body: '{note} — {fromName} 마음이야' },
  ],
};

// ⚠️ 알림 본문 맨 앞에 '무슨 범프인지'를 항상 박는다.
//   네이티브 커뮤니케이션 알림(NSE)은 sender(꼼이)만 남기고 title 을 버려서 BODY 만 보이는데,
//   기존엔 body 가 은근한 나레이션("이유는 굳이 안 묻자")뿐이라 폰에서 뭘 받았는지 안 보였다.
//   → 명확한 한마디를 앞에, 재미난 나레이션은 뒤에(우댕 "함께 표시" 요청). 잘려도 앞이 먼저 보인다.
const BUMP_HEADLINE: Record<BumpKind, string> = {
  miss: '💗 보고싶어 보냈어',
  love: '❤️ 사랑해 보냈어',
  hug: '🤗 안아줘 보냈어',
  kiss: '😘 뽀뽀 보냈어',
  whitening: '💪 화이트닝 보냈어',
  night: '🌙 잘 자 보냈어',
  pet: '🐾 쓰담쓰담 받았어',
  gift: '🎁 {item} 두고 갔어',
};

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function run(req: NextRequest) {
  await ensureServerFirebaseAuth();
  let body: { from?: string; to?: string; kind?: BumpKind; item?: string; note?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { from, to, kind = 'miss', item = '', note = '' } = body;
  if (!to || !from) {
    return NextResponse.json({ error: 'to/from required' }, { status: 400 });
  }
  const itemLabel = String(item).slice(0, 20);   // gift 소품 이름(담요·치킨 등)
  const noteText = String(note).slice(0, 40);     // gift '짧은 말'(따뜻하게 있어 등)

  // 누른 사람에게 필요한 건 '무슨 문구가 갔는지' 하나뿐 — 그건 지금 이 자리에서 확정된다.
  // 그래서 문구만 '즉시' 응답하고, 집계·APNs·웹푸시는 응답 뒤(after)로 미룬다 → 영수증이 곧바로 뜬다.
  // (사이담 세션 제안 ①: 이전엔 이 전부를 순서대로 await한 뒤에야 응답 → 영수증이 늦게 떴음)
  const templates = TEMPLATES[kind] || TEMPLATES.miss;
  const picked = pickRandom(templates);
  const title = fillTemplate(picked.title, from, to, itemLabel, noteText);
  // 명확한 한마디('보고싶어 보냈어')를 앞에 + 재미난 나레이션을 뒤에. 알림엔 body만 보여서 여기가 관건.
  const bodyText = `${fillTemplate(BUMP_HEADLINE[kind], from, to, itemLabel, noteText)} · ${fillTemplate(picked.body, from, to, itemLabel, noteText)}`;

  after(async () => {
    // 집계 — '보냈다'는 사실이므로 푸시 결과와 무관하게 항상 increment.
    if (from === '우댕' || from === '꼼이') {
      try {
        const { incrementBump } = await import('@/lib/dailyStats');
        await incrementBump(from, kind);
      } catch (e) {
        console.warn('[bump] 집계 실패:', e);
      }
    }

    // 워치용 — 받은 범프를 워치 앱에서 '보고싶어'처럼 또렷이 띄우게 liveBumps 문서에 남긴다.
    //   푸시(코이한 랜덤 문구)만으론 워치에서 '무슨 범프인지' 안 보여서, 워치가 이 doc을 폴링해
    //   kind로 라벨을 그린다(하트의 liveHearts와 같은 방식). nonce로 새 범프를 감지.
    // pet(쓰담쓰담)·gift(두고 가기)는 워치 라벨이 아직 없어 liveBumps 제외 — 폰/웹 푸시만.
    if (kind !== 'night' && kind !== 'pet' && kind !== 'gift') {
      try {
        await setDoc(doc(db, 'liveBumps', to), {
          from, kind, nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now(),
        });
      } catch (e) { console.warn('[bump] liveBumps 기록 실패:', e); }
    }

    // APNs(폰)·워치·웹푸시는 서로 독립 채널 — 나란히 보낸다(순차 X).
    await Promise.all([
      // 네이티브 APNs — 웹 구독 없어도 시도. category: 알림 꾹 눌러 답장 / sender: 상대 아바타+이름.
      sendApns(keyForName(to), title, bodyText, { category: 'KKOM_MSG', sender: from })
        .catch((e) => { console.warn('[bump] APNs 실패:', e); return false; }),
      // 워치 독립 푸시 — 폰과 떨어져 있어도 손목에서 바로 울린다.
      sendApnsWatch(keyForName(to), title, bodyText, { category: 'KKOM_MSG' })
        .catch((e) => { console.warn('[bump] 워치 APNs 실패:', e); return false; }),
      // 웹푸시 — 구독 있을 때만.
      (async () => {
        try {
          const subSnap = await getDoc(doc(db, 'pushSubscriptions', to));
          if (!subSnap.exists()) return; // 웹 구독 없음(네이티브만 있을 수 있음)
          const s = subSnap.data() as { endpoint: string; keys: { p256dh: string; auth: string } };
          const payload = JSON.stringify({ title, body: bodyText, url: '/' });
          try {
            await webpush.sendNotification(s as any, payload);
          } catch (e: any) {
            const status = e?.statusCode;
            if (status === 404 || status === 410) { try { await deleteDoc(subSnap.ref); } catch {} }
            console.warn('[bump] 웹푸시 실패:', status || String(e?.body || e));
          }
        } catch (e) {
          console.warn('[bump] 웹푸시 조회 실패:', e);
        }
      })(),
    ]);
  });

  return NextResponse.json({ ok: true, sent: { title, body: bodyText } });
}

export const POST = withMember('bump', run);
