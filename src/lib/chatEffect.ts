// 꼼톡 말 효과 — 어떤 말에 어떤 장식이 뜨는지. 그림·움직임은 components/ChatEffectLayer.
//   2026-12-09 우댕 「ㅋㅋ 도 나오게 ㅋ 만해도 나오게」「이거 다듬어서 사이담에서도 그대로 하게 해주자」
//   → 규칙을 이 파일 하나로 떼어 시험(chatEffect.test.ts)을 붙이고, 사이담 사이챗에도 같은 규칙으로 넘긴다.
// ⚠️ 사이담 src/lib/chatEffect.ts(점검 scripts/check-chat-effect.ts)와 한 글자도 다르지 않게 둔다 — 고치면 사이담 방에 알려 같이 고친다.
// ⭐ 한 말에 여럿이 섞이면 위에서부터 먼저 맞는 하나만. 웃음(ㅋ)은 너무 흔해서 맨 끝 — 「눈 와ㅋㅋ」는 눈, 「쪽ㅋㅋ」는 뽀뽀.
export type ChatEffectKind = 'love' | 'laugh' | 'party' | 'snow' | 'kiss' | 'xmas' | 'peekaboo' | 'rain';

const RULES: [ChatEffectKind, RegExp][] = [
  ['love', /사랑해|사랑행|러브|하트|❤️|💕|💗|💖/],
  ['party', /축하|생일|생축|🎉|🎊/],
  // 크리스마스(우댕 12/9 「크리스마스 입력만 하면 루돌프나 산타나 트리나 눈사람이나 뭐가 툭」, GPT 회의) — 1년 내내.
  //   「메리」 하나·「선물」·「눈」은 안 잡는다(사람 이름·메리트·평소 말). 「산타페」(차)도 뺀다. 「화이트 크리스마스」도 여기.
  ['xmas', /크리스마스|성탄절|산타(?!페)|루돌프|🎄|🎅|🤶/],
  // 눈 와·눈와·눈 왔어·눈 온다·눈 오네·눈 내려 — 「오」 하나로는 안 잡는다(「눈 오른쪽」「눈 오늘 부었어」에 눈이 내리면 안 되니까).
  ['snow', /눈 ?(와|왔|온다|오네|오는|오나|오려|내린|내려|내리)|눈 ?(이 ?)?(엄청|많이|펑펑|막|진짜|겁나|되게|너무|완전)( ?(많이|펑펑|막))? ?(와|왔|온다|오네|오고|내려|내린|내리|쌓)|눈이(다|야|네)|눈사람|눈싸움|눈덩이|첫눈|함박눈|폭설|겨울|❄️|☃️/],
  // 비(우댕 12/11 「비온다 하면 보낸 사람 캐릭터가 우산 들고 춤, 비 살짝 10초」) — 비 와·비와요·비 온다·비가 오네·비 내려·비 쏟아져·소나기·장마.
  //   앞이 한글이면 안 잡는다(「나비와 꽃」「교통비 와?」) — 단 「오늘비와」「지금 비와」처럼 때·곳 말이 붙은 건 잡는다.
  //   「비 오면」「비 안 와」(아직 안 옴)·「비와이」(사람 이름)는 아님.
  ['rain', /(^|[^가-힣]|오늘|지금|밖에|밖|여기|거기|또|막|계속|갑자기|엄청|많이|완전|진짜|벌써|이제)비 ?(가 ?)?((와|왔)(?!이)|온다|오네|오는|오나|오려|오고|내려|내린|내리|쏟아)|소나기|장마|☔|🌧/],
  // 「쪽」은 따로 쓴 것만(쪽·쪽쪽·쪽!·쪽ㅎㅎ) — 「이쪽·저쪽·쪽지」엔 안 뜬다.
  ['kiss', /뽀뽀|💋|😘|(^|\s)쪽+(?=$|[\s!~♡♥.,]|ㅎ|ㅋ)/],
  // 까꿍(우댕 12/10 「꼼이가 까꿍 놀이 좋아하니까」, GPT 회의 A안) — 까꿍·깍꿍·꺄꿍·까~꿍·까아꿍·까까꿍, 「까꿍~ 뭐해?」처럼 뒤에 말이 붙어도.
  //   「까꿍 놀이」(놀이 이야기)·「까꿍이」(이름)엔 안 뜬다. 앞이 한글이면 안 잡는다(「아까 꿍 소리」).
  ['peekaboo', /(^|[^가-힣])(까+|깍|꺄)[~ ]?아*꿍(?!\s?놀이|이)/],
  // ㅋ·ㅎ 하나부터(우댕 12/9 「ㅎ 하나도 나오게 해줘」).
  ['laugh', /ㅋ|ㅎ|😂|🤣/],
];

export function effectFor(text: string | null | undefined): ChatEffectKind | null {
  if (!text) return null;
  for (const [kind, re] of RULES) if (re.test(text)) return kind;
  return null;
}

/** 웃음 세기 — 가장 길게 이어 친 ㅋ·ㅎ 개수로. 1 = 한 글자(보낸 사람 캐릭터 한 명만 작게) · 2 = 2~3개(둘 다 보통) · 3 = 4개부터(둘 다 크게, 더 들썩).
 *  우댕 12/9 「막는 건 빼고 한 글자면 한 명만 작게, 나머지 추천대로」 — 연달아 와도 약하게 하거나 막지 않는다. 😂🤣 만 있으면 2. */
export type LaughLevel = 1 | 2 | 3;
export function laughLevel(text: string | null | undefined): LaughLevel {
  const runs = (text ?? '').match(/[ㅋㅎ]+/g) ?? [];
  const n = runs.reduce((a, r) => Math.max(a, r.length), 0);
  if (n === 0) return 2;
  return n === 1 ? 1 : n <= 3 ? 2 : 3;
}

/** 판 고르기 — 메시지 id 로 정해서 두 폰이 같은 판을 본다. 바로 앞에 나온 판과 같으면 다음 판(GPT 회의 「직전과 다른 판」). */
function idHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function pickVariant<T extends string>(list: readonly T[], id: string, prev?: string | null): T {
  const i = idHash(id) % list.length;
  return list[i] === prev && list.length > 1 ? list[(i + 1) % list.length] : list[i];
}

/** 웃음판 — peek 양옆 빼꼼(처음 판) · bounce 아래에서 통통. 「위에서 거꾸로」(upside)는 꼼이 그림을 다시 받으면 더한다. */
export const LAUGH_VARIANTS = ['peek', 'bounce'] as const;
export type LaughVariant = (typeof LAUGH_VARIANTS)[number] | 'upside';

/** 크리스마스 판 — 산타 꿀됑 · 루돌프 꼼이 · 눈사람 놀이(둘이 같이) · 트리.
 *  12월 25일(한국 시각)엔 그날 첫 번째(prev 없음)는 눈사람 놀이, 그 뒤엔 반쯤 눈사람 놀이. */
export const XMAS_VARIANTS = ['santa', 'rudolph', 'snowman', 'tree'] as const;
export type XmasVariant = (typeof XMAS_VARIANTS)[number];
export function xmasVariant(id: string, prev: string | null | undefined, now: Date): XmasVariant {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  if (kst.getUTCMonth() === 11 && kst.getUTCDate() === 25) {
    if (!prev) return 'snowman';
    if (idHash(id + '#25') % 2 === 0) return 'snowman';
  }
  return pickVariant(XMAS_VARIANTS, id, prev);
}
