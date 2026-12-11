// 꼼톡 크리스마스 「트리 옆 선물 열기」 — 꼼모닝에만 있는 장면(꿀됑·꼼이)이라 사이담과 같이 쓰는 lib/chatEffect.ts 에 넣지 않는다.
// 12/12 우댕 「크리스마스는 22일부터 열자. "크리스마스" "메리크리스마스" "메리 크리스마스" 라고 하면 나오게」
//   → 12/22 아침 6시(한국)부터, 인사말이면 늘 선물 열기. 다른 크리스마스 말(산타·루돌프·「크리스마스에 뭐 해?」)은 예전처럼 넷 중 하나.
//   보낸 시각으로 따지니 두 폰이 같은 장면을 본다. ?emoAll=1 이면 미리 열림(이 기기만).
import { isReleased } from './stickerRelease';

export const XMAS_GIFTS_OPEN_ON = '2026-12-22';

const TAIL = String.raw`(?:[\s~!.♡♥ㅋㅎ]|\p{Extended_Pictographic}|️|‍)*`;
// 「메리 크리스마스」·「메리크리스마스」는 뒤에 말이 붙어도 인사(「메리 크리스마스 꼼아」). 「크리스마스」는 그 말 하나일 때만.
const GREETING_RE = new RegExp(String.raw`메리\s?크리스마스|^\s*크리스마스` + TAIL + '$', 'u');

export function isXmasGreeting(text: string | null | undefined): boolean {
  return GREETING_RE.test(text ?? '');
}

export function xmasGiftsOpen(sentAt?: Date | number | null): boolean {
  const t = sentAt == null ? Date.now() : typeof sentAt === 'number' ? sentAt : sentAt.getTime();
  return isReleased(XMAS_GIFTS_OPEN_ON, t);
}
