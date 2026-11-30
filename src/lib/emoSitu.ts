// 이모티콘 서랍 「상황」 탭 + 캐릭터 탭 안 순서(순수 함수 — 시험 src/lib/emoSitu.test.ts).
// 2026-11-30 우댕 「팩 안에도 여러 개가 막 뒤섞였잖아. 제대로 분류하는 방법 없을까?」 → GPT 회의(docs/gpt-emo-search-2026-11-30.md):
//   · 캐릭터 탭은 그대로 두고 「상황」 탭 하나를 더한다(카톡·라인도 팩은 두고 상황 모아보기를 따로 둔다).
//   · 상황 12가지, 그림마다 주 1 + 보조 0~1(src/lib/emoMeta.ts p·s — 그림을 보고 붙인 초안).
//   · 칩을 고르면 주·보조가 그 상황인 그림 전부. 순서 = 주 상황 먼저 → 내 캐릭터 → 원래 순서.
//     앞 12칸엔 같은 뜻(c) 그림을 두 장까지만(사랑해 6장이 첫 화면을 다 차지하지 않게), 나머지는 뒤로.
//   · 「전체」는 12상황 소제목으로 나눠 전부(주 상황 하나에만 — 두 번 나오지 않게).
//   · 캐릭터 탭 안은 주 상황 순으로 조용히 다시 줄 세운다(소제목 없음). 같은 상황 안은 원래 순서 그대로(떡 말놀이 순서 등).
import { EMO_META } from './emoMeta';

/** 칩 첫 줄(자주 쓰는 6) */
export const SITU_MAIN = ['사랑·스킨십', '대답·리액션', '아침·밤', '밥·생활', '일·이동', '기분·표정'] as const;
/** 더보기로 여는 6 */
export const SITU_MORE = ['인사·안부', '고마워·미안', '응원·축하', '데이트·함께', '날씨·계절', '둘만의 말'] as const;
/** 탭 안 줄 세우기·「전체」 소제목 순서 — 하루 흐름에 가깝게 */
export const SITU_ORDER = ['인사·안부', '아침·밤', '사랑·스킨십', '고마워·미안', '응원·축하', '기분·표정', '대답·리액션',
  '밥·생활', '일·이동', '데이트·함께', '날씨·계절', '둘만의 말'] as const;

const bare = (src: string) => src.split('?')[0];
const rankOf = (p?: string) => { const i = (SITU_ORDER as readonly string[]).indexOf(p ?? ''); return i < 0 ? SITU_ORDER.length : i; };

export function situOf(image: string): { p?: string; s?: string; c?: string } {
  const m = EMO_META[bare(image)];
  return m ? { p: m.p, s: m.s, c: m.c } : {};
}

/** 캐릭터 탭 안 — 주 상황 순(같은 상황 안은 원래 순서). */
export function sortBySitu<T extends { image: string }>(items: T[]): T[] {
  return items.map((it, idx) => ({ it, idx, r: rankOf(situOf(it.image).p) }))
    .sort((a, b) => (a.r - b.r) || (a.idx - b.idx)).map((x) => x.it);
}

/** 한 상황의 그림들. ownRank(item) 작을수록 앞(내 캐릭터). 앞 12칸엔 같은 뜻 두 장까지. */
export function situItems<T extends { image: string }>(all: T[], situ: string, ownRank: (it: T) => number, firstPage = 12): T[] {
  const picked = all.map((it, idx) => ({ it, idx, m: situOf(it.image) }))
    .filter((x) => x.m.p === situ || x.m.s === situ)
    .sort((a, b) => (Number(a.m.p !== situ) - Number(b.m.p !== situ)) || (ownRank(a.it) - ownRank(b.it)) || (a.idx - b.idx));
  const head: typeof picked = [];
  const rest: typeof picked = [];
  const seen = new Map<string, number>();
  for (const x of picked) {
    const c = x.m.c ?? `#${x.idx}`;
    const n = seen.get(c) ?? 0;
    if (head.length < firstPage && n < 2) { head.push(x); seen.set(c, n + 1); } else rest.push(x);
  }
  return [...head, ...rest].map((x) => x.it);
}

/** 「전체」 — 12상황 소제목, 주 상황에만. */
export function situAll<T extends { image: string }>(all: T[], ownRank: (it: T) => number): { label: string; items: T[] }[] {
  return SITU_ORDER.map((label) => ({
    label,
    items: all.map((it, idx) => ({ it, idx })).filter((x) => situOf(x.it.image).p === label)
      .sort((a, b) => (ownRank(a.it) - ownRank(b.it)) || (a.idx - b.idx)).map((x) => x.it),
  })).filter((sec) => sec.items.length > 0);
}
