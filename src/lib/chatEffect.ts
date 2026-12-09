// 꼼톡 말 효과 — 어떤 말에 어떤 장식이 뜨는지. 그림·움직임은 components/ChatEffectLayer.
//   2026-12-09 우댕 「ㅋㅋ 도 나오게 ㅋ 만해도 나오게」「이거 다듬어서 사이담에서도 그대로 하게 해주자」
//   → 규칙을 이 파일 하나로 떼어 시험(chatEffect.test.ts)을 붙이고, 사이담 사이챗에도 같은 규칙으로 넘긴다.
// ⚠️ 사이담 src/lib/chatEffect.ts(점검 scripts/check-chat-effect.ts)와 한 글자도 다르지 않게 둔다 — 고치면 사이담 방에 알려 같이 고친다.
// ⭐ 한 말에 여럿이 섞이면 위에서부터 먼저 맞는 하나만. 웃음(ㅋ)은 너무 흔해서 맨 끝 — 「눈 와ㅋㅋ」는 눈, 「쪽ㅋㅋ」는 뽀뽀.
export type ChatEffectKind = 'love' | 'laugh' | 'party' | 'snow' | 'kiss';

const RULES: [ChatEffectKind, RegExp][] = [
  ['love', /사랑해|사랑행|러브|하트|❤️|💕|💗|💖/],
  ['party', /축하|생일|생축|🎉|🎊/],
  // 눈 와·눈와·눈 왔어·눈 온다·눈 오네·눈 내려 — 「오」 하나로는 안 잡는다(「눈 오른쪽」「눈 오늘 부었어」에 눈이 내리면 안 되니까).
  ['snow', /눈 ?(와|왔|온다|오네|오는|오나|오려|내린|내려|내리)|첫눈|겨울|❄️|☃️|화이트 ?크리스마스/],
  // 「쪽」은 따로 쓴 것만(쪽·쪽쪽·쪽!·쪽ㅎㅎ) — 「이쪽·저쪽·쪽지」엔 안 뜬다.
  ['kiss', /뽀뽀|💋|😘|(^|\s)쪽+(?=$|[\s!~♡♥.,]|ㅎ|ㅋ)/],
  // ㅋ·ㅎ 하나부터(우댕 12/9 「ㅎ 하나도 나오게 해줘」).
  ['laugh', /ㅋ|ㅎ|😂|🤣/],
];

export function effectFor(text: string | null | undefined): ChatEffectKind | null {
  if (!text) return null;
  for (const [kind, re] of RULES) if (re.test(text)) return kind;
  return null;
}
