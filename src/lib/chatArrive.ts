// 꼼톡 「꿀됑온다」·「꼼이온다」 — 꼼모닝에만 있는 말 효과(12/11 우댕 「꿀됑온다 하면 달려와서 유리 같은 곳에 코 박고 밑으로 떨어지는 거」,
//   GPT 회의 art/chat-effects/gpt-1211-coming-answer.md). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 말에 적힌 캐릭터가 나온다(보낸 사람 아님) — 꼼이가 「꿀됑온다~」 하고 부르면 꿀됑이 달려온다.
// ⭐ 메시지 전체가 부르는 말일 때만 — 「꿀됑 온다고 했잖아?」「꼼이 온다며」「꿀됑 안 온다」「꼼이야 뭐해」엔 안 뜬다.
//    뒤에 ~ ! . ♡ ㅋ ㅎ 이모지 정도만 붙어도 된다(물음표는 안 됨 — 「꼼이 와?」「꼼이야?」는 묻는 말).
// 12/11 우댕 「꼼이와, 꿀됑와, 꿀댕와, 꿀댕아, 꼼이야, 꼼아, 꼼슌아, 꼬미야 해도 오게. 꿀댕, 꼼이만 하면 절대 안 오게」
//   → 이름: 꿀됑·꿀댕 / 꼼이·꼬미·꼼슌. 「○○ 온다·간다·출발」「○○와」「○○아·야」(부르는 말). 이름만(꿀댕·꼼이·꼼)은 안 뜬다.
// 12/12 우댕 「꼼돌아 불러도 꿀댕이, 꼼순아 라고 불러도 꼼이」 → 꼼돌은 꿀됑 쪽, 꼼순은 꼼이 쪽.
export type ArriveWho = 'kkul' | 'kkomi';

const TAIL = String.raw`(?:[\s~!.♡♥ㅋㅎ]|\p{Extended_Pictographic}|\uFE0F|\u200D)*`;
const NAME = '꿀됑|꿀댕|꼼돌|꼼이|꼬미|꼼슌|꼼순';
const CALL = '꿀됑아|꿀댕아|꼼돌아|꼼이야|꼬미야|꼼슌아|꼼순아|꼼아';   // 부르는 말 — 「꼼이야아~」처럼 끝을 늘여도 된다
const ARRIVE_RE = new RegExp(
  String.raw`^\s*(?:(${NAME})\s?(?:이|가)?\s?(?:온다|온당|간다|간당|출발|와+아*)|(${CALL})아*)` + TAIL + '$', 'u');

// 꿀됑 쪽 이름 — 「꼼돌」은 꼼으로 시작해도 꿀됑이다.
const KKUL_NAME = /^(?:꿀|꼼돌)/;

export function arriveFor(text: string | null | undefined): ArriveWho | null {
  const m = (text ?? '').match(ARRIVE_RE);
  if (!m) return null;
  return KKUL_NAME.test(m[1] ?? m[2]) ? 'kkul' : 'kkomi';
}
