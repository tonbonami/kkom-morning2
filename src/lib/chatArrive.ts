// 꼼톡 「꿀됑온다」·「꼼이온다」 — 꼼모닝에만 있는 말 효과(12/11 우댕 「꿀됑온다 하면 달려와서 유리 같은 곳에 코 박고 밑으로 떨어지는 거」,
//   GPT 회의 art/chat-effects/gpt-1211-coming-answer.md). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 말에 적힌 캐릭터가 나온다(보낸 사람 아님) — 꼼이가 「꿀됑온다~」 하고 부르면 꿀됑이 달려온다.
// ⭐ 메시지 전체가 부르는 말일 때만 — 「꿀됑 온다고 했잖아?」「꼼이 온다며」「꿀됑 안 온다」엔 안 뜬다.
//    뒤에 ~ ! . ♡ ㅋ ㅎ 이모지 정도만 붙어도 된다. 「꿀댕」「꼼 온다」는 첫판에선 안 잡는다(GPT 회의).
export type ArriveWho = 'kkul' | 'kkomi';

const TAIL = String.raw`(?:[\s~!.♡♥ㅋㅎ]|\p{Extended_Pictographic}|️|‍)*`;
const ARRIVE_RE = new RegExp(String.raw`^\s*(꿀됑|꼼이)\s?(?:이|가)?\s?(?:온다|온당|간다|간당|출발)` + TAIL + '$', 'u');

export function arriveFor(text: string | null | undefined): ArriveWho | null {
  const m = (text ?? '').match(ARRIVE_RE);
  if (!m) return null;
  return m[1] === '꿀됑' ? 'kkul' : 'kkomi';
}
