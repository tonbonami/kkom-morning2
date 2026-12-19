// 꼼톡 「헤헤」 — 꼼모닝에만 있는 숨은 말 효과(12/19 우댕이 36개 후보 중 고름, 고르기 표 art/chat-effects/hidden-picks 「hehe」,
//   그림 젠스파크 R10 art/genspark/R). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 보낸 사람 캐릭터가 두 손으로 입 가리고 키득 → 볼이 분홍으로 번짐 → 몸을 배배 꼼 → 부끄러워 화면 아래로 쏙.
// ⭐ 「헤헤」 한마디일 때만(꼼이 「헤헤」 174번 중 통째 13번) — 「헤헤 그래서 말인데…」처럼 뒤에 할 말이 붙으면 안 뜬다.
//    「헤」 하나는 너무 흔해서 빼고, 「헤헤·헤헷·헤헤헤」처럼 두 번 이상일 때. ㅎㅎ·이모지·!~는 섞여도 된다.
const WORDS = ['부끄', '부끄부끄', '부끄러워', '부끄러웡', '쑥스', '쑥스러워', '히히', '히힛', '흐흐', '헷', '꿀됑아', '꿀댕아', '꼼이야', '오빠', '자기야', '나', '나도'];
const CORE = '(?:헤헤+[헷헿힛]?|헤헷|헤힛|헤헿)';
const HEHE_RE = new RegExp(`^(?:(?:${WORDS.join('|')})\\s?)*${CORE}(?:\\s?(?:${CORE}|${WORDS.join('|')}))*$`);

export function heheFor(text: string | null | undefined): boolean {
  // 한글 글자만 남긴다 — ㅎㅎ(낱자)·이모지·!~ 는 지운다(「헤헤ㅎㅎ」「헤헷☺️」도 뜬다).
  const s = (text ?? '').replace(/[^가-힣]+/g, ' ').trim();
  return s.length > 0 && s.length <= 16 && HEHE_RE.test(s);
}
