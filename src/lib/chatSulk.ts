// 꼼톡 「삐짐 구조 신호」 — 꼼모닝에만 있는 숨은 말 효과(12/19 우댕이 36개 후보 중 고름, GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md 30번,
//   그림 젠스파크 R14 art/genspark/R). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 보낸 사람 캐릭터가 감정마다 첫 박자만 다르게(삐짐 = 등 홱 · 화남 = 볼 빵빵 쿵·머리에서 김 · 속상 = 축 처짐)
//    → 등 돌린 채 작은 빨간 깃발을 몰래 흔듦(「달래 줘」) → 더 크게 흔듦 → 들킨 듯 황급히 숨김.
// ⭐ 말 전체가 그 감정 한마디일 때만 — 「오빠 화났어?」처럼 묻는 말, 「삐졌다고 했어」「속상했겠다」처럼 남 얘기·위로는 안 뜬다.
//    미니 이모티콘 (삐졌어)·(속상해) 도 괄호를 지우고 보면 그 말이라 뜬다.
export type SulkMood = 'sulk' | 'angry' | 'sad';

/** 꼼이 깃발 그림(sulk-kkomi-flag)이 오면 true — 그 전엔 꼼이가 보낸 삐짐 말엔 안 뜬다(12/19, 젠스파크 한도로 1장 늦음). */
export const SULK_KKOMI_READY = false;

const END = '(?:용|요|엉|당)?';
const SULK = `(?:삐졌어+|삐졌다|삐졌음|삐짐|삐쳤어+|삐쳤다|삐침|흥+|흥칫뿡|칫|쳇)${END}`;
const ANGRY = `(?:화났어+|화났다|화났음|화남|화나써)${END}`;
const SAD = `(?:속상해+|속상하다|속상행|속상함|서운해+|서운하다|서운행|서운함|섭섭해+|섭섭하다|섭섭함)${END}`;
const ADV = ['나', '나도', '나는', '난', '지금', '너무', '넘', '진짜', '완전', '좀', '많이', '엄청', '이제', '또', '힝', '흑', '꿀됑', '꿀댕', '꼼이', '오빠',
  '꿀됑한테', '꿀댕한테', '꼼이한테', '오빠한테', '너한테'];
const WORD = `(?:${ADV.join('|')}|${SULK}|${ANGRY}|${SAD})`;
const WHOLE = new RegExp(`^(?:${WORD}\\s?)+$`);
const HAS = { sad: new RegExp(SAD), angry: new RegExp(ANGRY), sulk: new RegExp(SULK) };

export function sulkFor(text: string | null | undefined): SulkMood | null {
  const raw = text ?? '';
  if (/[?？]/.test(raw)) return null;   // 묻는 말(「화났어?」)은 내 감정이 아니다
  const s = raw.replace(/[^가-힣]+/g, ' ').trim();
  if (!s || s.length > 24 || !WHOLE.test(s)) return null;
  // 섞여 있으면 마음이 더 깊은 쪽 첫 박자 — 속상 > 화남 > 삐짐.
  return HAS.sad.test(s) ? 'sad' : HAS.angry.test(s) ? 'angry' : HAS.sulk.test(s) ? 'sulk' : null;
}
