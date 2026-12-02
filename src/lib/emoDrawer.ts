/**
 * 꼼톡 이모티콘 서랍 정리 — B안(2026-12-03 우댕 「B안으로 진행해. 숨기기랑 커플 모으기도 같이 해」).
 *   꼼이 「정리가 안 된 느낌, 구색이 안 맞고, 쓸데없이 많고, 뒤섞여 있다」 → Aside 검수(art/emo-review/emoticon-review.md)
 *   + 꼼톡 실제 사용 횟수(이모티콘 주소만 셈) → 정리안 https://claude.ai/artifact/63kWvjRHZonuXbd3YbzWnH
 *
 * ⭐ 여기 있는 건 전부 **꼼톡 서랍(탭·상황·찾기·입력 추천·짝 답장)에서만** 쓴다.
 *    그림 목록(stickerPacks·miniEmoticons)은 그대로 둔다 — 편지에 붙인 이모티콘(팩 id/파일 이름)·글 속 미니 「(헤헤)」·
 *    이미 보낸 메시지(그림 주소)가 그 목록으로 그려져서, 목록에서 빼면 지난 것이 깨진다.
 */
import { EMO_POP_ORDER } from './emoPopOrder';

const bare = (src: string) => src.split('?')[0];

/** 서랍에서 숨긴 그림 16장 — 오래 있었는데 거의 안 쓴 15장 + 결함 1장(꿀됑 잠깐만: 돼지 손에 강아지 발바닥).
 *  11/25 이후 들어온 그림은 쓴 기간이 짧아 이번엔 안 숨김 → 2027-01-15 무렵 다시 셀 것. */
const HIDDEN = new Set<string>([
  '/emo/sai/goodmorning.webp',        // 말티푸 굿모닝 — 꼼이 움짤 「좋은 아침」이 있음
  '/emo/sai/sleepy.webp',             // 말티푸 졸려 — 꼼이 움짤 「졸려」
  '/emo/sai/apple.webp',              // 말티푸 미안 — 꼼이 움짤 「미안해」
  '/emo/sai/simsim.webp',             // 말티푸 심심해
  '/emo/saidami/heart.webp',          // 미니 하트
  '/emo/saidami/medal.webp',          // 미니 잘했어
  '/emo/saidami/flower.webp',         // 미니 꽃다발
  '/emo/saidami/please.webp',         // 미니 칭찬해줘
  '/emo/saidami/hehe.webp',           // 미니 헤헤 — 아래가 잘리고 흐림(글 속 「(헤헤)」는 그대로 그려진다)
  '/emo/sai-anim/night.webp',         // 꼼이 움짤 잘자 — 서랍 정지 그림이 눈 뜬 얼굴
  '/emo/sai-anim/gift.webp',          // 꼼이 움짤 선물 — 겨울 「선물이야」와 겹침
  '/emo/kkuldaeng/09-euak.webp',      // 꿀됑 으악 — 꿀됑 움짤 「으악!」이 있음
  '/emo/sai-anim/kkul-euak.webp',     // 꿀됑 움짤 으악 펄쩍 — 같은 탭 「으악!」
  '/emo/uri/10-sulk.webp',            // 우리 삐짐 — 꼼이 움짤 「삐짐」
  '/emo/uri/12-congrats.webp',        // 우리 축하해 — 꼼이 움짤 「축하해」
  '/emo/kkuldaeng/d-wait.webp',       // 꿀됑 잠깐만 — 돼지 손에 강아지 발바닥(결함)
]);
export const isDrawerHidden = (src: string) => HIDDEN.has(bare(src));

/** 혼자 탭에 섞여 있던 커플 그림 → 「우리」 탭으로(서랍에서만 옮김). */
export const MOVE_TO_URI: readonly { word: string; image: string; from: 'maltipoo' | 'kkul' }[] = [
  { word: '귀여워!!', image: '/emo/sai/naebok-chase.webp', from: 'maltipoo' },    // 분홍 내복 추격전
  { word: '잡았다!', image: '/emo/sai/naebok-gotcha.webp', from: 'maltipoo' },    // 분홍 내복 백허그
  { word: '볼 뽀뽀', image: '/emo/kkuldaeng/19-ppoppo.webp', from: 'kkul' },  // 「우리」에 원래 「뽀뽀」(21-kiss)가 있어 이름을 다르게(같은 이름이면 서랍 칸 key 가 겹친다)
];
const MOVED = new Set(MOVE_TO_URI.map((m) => bare(m.image)));
export const isMovedToUri = (src: string) => MOVED.has(bare(src));

/** 탭 안 순서 — ★ 즐겨찾기 먼저, 그다음 많이 쓴 순(EMO_POP_ORDER), 한 번도 안 쓴 것은 원래 순서로 뒤에. */
const POP_RANK = new Map(EMO_POP_ORDER.map((src, i) => [src, i]));
export function sortByPop<T extends { image: string }>(items: T[], isFav?: (x: T) => boolean): T[] {
  const r = (x: T) => (isFav?.(x) ? -1 : POP_RANK.get(bare(x.image)) ?? Infinity);
  return items.map((x, i) => ({ x, i })).sort((a, b) => (r(a.x) - r(b.x)) || (a.i - b.i)).map((o) => o.x);
}
