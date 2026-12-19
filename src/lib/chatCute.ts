// 꼼톡 「귀여워」 — 꼼모닝에만 있는 숨은 말 효과(12/19 우댕이 36개 후보 중 고름, GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md,
//   그림 젠스파크 R6 art/genspark/R). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 받는 사람 캐릭터가 얌전히 앉아 새침 → 보낸 사람 앞발 둘이 양옆에서 볼을 잡고 쭉 → 놓으면 띠용, 어리둥절.
// ⭐ 상대를 귀여워하는 말일 때만 — 「나 귀여워?」「나 좀 귀엽지」처럼 자기 자랑엔 안 뜬다(보낸 사람이 볼을 당기는 그림이라).
const CUTE_RE = /귀여워|귀엽다|귀여운|귀여웡|귀여버|귀요미|귀욤|귀염/;
const SELF_RE = /(?:^|\s)나\s?(?:좀|넘|너무|진짜|완전|많이)?\s?귀[여엽요욤염]/;

export function cuteFor(text: string | null | undefined): boolean {
  const t = text ?? '';
  return CUTE_RE.test(t) && !SELF_RE.test(t);
}
