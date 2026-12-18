// 꼼톡 「빼꼼」·「뭐해?」 — 꼼모닝에만 있는 말 효과(12/18 우댕 「빼꼼 또는 뭐해? 라고 하면 내가 말할 때는 꿀됑이,
//   꼼이가 말할 때는 꼼이가 나와서 문 뒤나 어디 숨어서 보이는 거. 액션은 3가지 정도로 캐릭터당 만들어서 랜덤으로」,
//   GPT 회의 art/chat-effects/gpt-1218-ppaekkom-answer.md). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 보낸 사람 캐릭터가 나온다(우댕 = 꿀됑, 꼼이 = 꼼이) — 「꿀됑온다」(말에 적힌 캐릭터)와 다르다.
// ⭐ 메시지 전체가 빼꼼 계열이거나, (부르는 말 +) 짧은 「뭐해」 계열 물음일 때만 — 「내일 뭐해?」「그거 해서 뭐해」「뭐해도」엔 안 뜬다.
//    뒤에 ? ! ~ ♡ ㅋ ㅎ 이모지 정도만 붙어도 된다. 「까꿍~ 뭐해?」는 까꿍(lib/chatEffect peekaboo)이 먼저.
export const PEEK_VARIANTS = ['door', 'curtain', 'box'] as const;
export type PeekVariant = (typeof PEEK_VARIANTS)[number];

const TAIL = String.raw`(?:[\s~!?.,…♡♥ㅋㅎ]|\p{Extended_Pictographic}|️|‍)*`;
// 빼꼼·빼꼼빼꼼·빼꼼 빼꼼·빼애꼼(늘여 치기)·뺴꼼(자주 틀리는 글자)
const PPAEK = String.raw`(?:[빼뺴]+[애에]*꼼+\s?)+`;
// 부르는 말 — chatArrive 의 이름들 + 자기·여보·애기. 「꼼이 뭐해」처럼 이름만 앞에 와도 된다.
const CALL = '(?:꿀됑아|꿀댕아|꼼돌아|꼼이야|꼬미야|꼼슌아|꼼순아|꼼아|우댕아|자기야|애기야|여보야|여보|자기|꼼이|꿀됑|꿀댕)';
// 뭐해·뭐해?·뭐해용·뭐해요·모해·머해·뭐행·뭐하니·뭐하냐·뭐하셔·뭐하구 있어·뭐하고 있어·뭐하는 중·뭐함(「모함」은 다른 말이라 뺀다)
const WHAT1 = String.raw`(?:(?:뭐|머)\s?함|(?:뭐|머|모)\s?(?:해(?:요|용|여|욤|유)?|행|햐|하니|하냐|하셔|하세요|하구\s?있(?:어요|어용|어|니|나)|하고\s?있(?:어요|어용|어|니|나)|하는\s?중(?:이야)?))`;
const WHAT = String.raw`${WHAT1}(?:\s?${WHAT1})?`;
const PEEK_RE = new RegExp(String.raw`^\s*(?:${PPAEK}|(?:${CALL}[\s,~!♡♥]*)?(?:지금\s?)?${WHAT})` + TAIL + '$', 'u');

export function peekFor(text: string | null | undefined): boolean {
  return PEEK_RE.test(text ?? '');
}
