// 꼼톡 「쓰담쓰담」·「토닥토닥」 — 꼼모닝에만 있는 숨은 말 효과(12/19 우댕이 36개 후보 중 고름, GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md,
//   그림 젠스파크 R5·R5p art/genspark/R). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 받는 사람 캐릭터가 나와 정수리를 내밀면 → 보낸 사람의 큰 앞발이 위에서 내려와 쓰담쓰담 → 행복해서 납작 → 「더 해 줘」 고개 들이밀기.
// ⭐ 쓰담·토닥은 언제든(쓰담쓰담·토닥토닥·쓰담쓰담해 줘), 쓰다듬다는 해 달라는 말일 때만(쓰다듬어 줘) — 「고양이 쓰다듬었어」엔 안 뜬다.
const PAT_RE = /쓰담|토닥|쓰다듬어\s?(?:줘|조|죠|주세요|주세용|주라|줄래)/;

export function patFor(text: string | null | undefined): boolean {
  return PAT_RE.test(text ?? '');
}
