// 꼼톡 「간질간질」 — 꼼모닝에만 있는 숨은 말 효과(12/19 우댕이 36개 후보 중 고름, 고르기 표 art/chat-effects/hidden-picks 「tickle」,
//   그림 젠스파크 R1 art/genspark/R). 꿀됑·꼼이는 꼼모닝 캐릭터라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// ⭐ 깃털이 발바닥으로 살랑 → 불안하게 내려다봄 → 데굴데굴 구르며 깔깔 → 깃털이 멈춰도 눈만 굴리며 경계.
// ⭐ 간지럼을 「태우는」 말일 때만 — 「목이 간질간질해」처럼 몸이 근질거린다는 말엔 안 뜬다(허용 낱말 밖이 섞이면 X).
// 누가 나오나: 말에 이름이 있으면 그 캐릭터(「꼼이 간질간질」→ 꼼이), 없으면 보낸 사람.
const CALL = ['꼼이', '꼼이야', '꼼아', '꼼', '꿀됑', '꿀됑아', '꿀댕', '꿀댕아', '꿀됭아', '우댕', '우댕아', '오빠', '자기', '자기야', '너', '우리', '에잇', '얍', '자', '이제'];
const TAIL = ['공격', '공격이다', '받아라', '당해라', '지롱', '해야지', '할거야', '할 거야', '한다', '할까', '해줄까', '해 줄까', '태우기', '태워', '태운다',
  '태울까', '태워야지', '태워 줄게', '태워줄게', '시작', '시작한다', '간다', '얍', '에잇'];
const CORE = '(?:간질+(?:간질+)+|간지럼|간지럽지롱|간지럽지|간지럽징|간지럽쥐|간지럽겠지)';
const ALT = (xs: string[]) => xs.map((x) => x.replace(' ', '\\s?')).sort((a, b) => b.length - a.length).join('|');
const TICKLE_RE = new RegExp(`^(?:(?:${ALT(CALL)})\\s?)*${CORE}(?:\\s?(?:${CORE}|${ALT(TAIL)}))*$`);

export function tickleFor(text: string | null | undefined): boolean {
  // 한글 글자만 남긴다 — ㅋㅋ(낱자)·이모지·!~? 는 지운다(「간질간질~ㅋㅋ」「간지럽지?」도 뜬다).
  const s = (text ?? '').replace(/[^가-힣]+/g, ' ').trim();
  return s.length > 0 && s.length <= 20 && TICKLE_RE.test(s);
}

/** 말에 부른 이름이 있으면 그 캐릭터, 없으면 undefined(→ 보낸 사람). */
export function tickleTarget(text: string | null | undefined): '꼼이' | '우댕' | undefined {
  const s = text ?? '';
  if (/꼼/.test(s)) return '꼼이';
  if (/꿀[됑댕됭]|우댕|오빠/.test(s)) return '우댕';
  return undefined;
}
