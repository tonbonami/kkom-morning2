// 꼼톡 「안아 줘」 — 꼼모닝에만 있는 숨은 말 효과(12/19 우댕이 36개 후보 중 고름, GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md,
//   그림 젠스파크 R8·R4①·R3① art/genspark/R). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 보낸 사람 캐릭터가 팔 벌리고 기다리면 → 상대 캐릭터가 화면 밖에서 달려와 → 꼬옥(너무 세게 안아 둘이 찌부) → 포근한 김.
// ⭐ 안아 달라는 말일 때만 — 안아줘·안아 줘·안아줘요·안아주세용·꼬옥 안아줘·(안아줘) 미니 이모티콘.
//    「안아줘서 고마워」「안아줘도 돼?」「안아줘야지」「안아줬어」(지난 일·다른 뜻)엔 안 뜬다.
const HUG_RE = /안아\s?(?:줘|조|죠|쥬|주세요|주세용|주라|줄래)(?!서|도|야|라고|라는|봤|던)/;

export function hugFor(text: string | null | undefined): boolean {
  return HUG_RE.test(text ?? '');
}
