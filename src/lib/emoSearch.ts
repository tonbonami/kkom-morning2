// 이모티콘 서랍 찾기 엔진(순수 함수 — 시험 src/lib/emoSearch.test.ts).
// 2026-11-30 우댕 「꼼이가 이모티콘 찾기 너무 어렵다」「자동차 장면이면 여행·드라이브·자동차… 무슨 단어를 쳐도 나오게」.
// 피클 2편·재현에서 본 고장: 「우산 챙겨」처럼 두 낱말이면 0건(띄어쓰기를 지우고 통째로 맞췄다), 「차」 한 글자에 찰떡·찰칵·참는중 7장,
//   「고마웠어」에 「올해도 고마워」 없음, 「자동차」 0건. GPT 회의 규칙(docs/gpt-emo-search-2026-11-30.md):
//   · 그림마다 말 네 겹: 이름 120 · 엄격한 말(t) 110 · 그림에 보이는 말(d) 95 · 상황 말(i) 85 — 보이는 말이 짐작한 말보다 앞.
//   · 낱말마다 따로 맞춘다. 어느 그림에도 안 걸리는 낱말(「오니까」)은 빼고, 남은 낱말을 많이 맞춘 그림이 앞.
//   · 한 글자는 딱 그 한 글자일 때만(「차」가 「찰떡」에 걸리지 않게). 자음만(ㄱㅅ)은 이름·엄격한 말의 초성 앞부분만.
//   · 「고마웠어」처럼 말 뒤가 바뀐 꼴은 말(2글자 이상)이 낱말의 앞부분이면 건다.
//   · 즐겨찾기·자주 쓴 것·내 캐릭터는 **같은 등급 안에서만** 순서를 바꾼다(엉뚱한 그림이 즐겨찾기라고 앞으로 오지 않게).
import { normForMatch, toJamo, toChosung, isConsonantsOnly, hasHangul } from './hangulMatch';

export const TERM_WEIGHT = { name: 120, t: 110, d: 95, i: 85 } as const;
type Kind = keyof typeof TERM_WEIGHT;
type Term = { norm: string; jamo: string; cho: string; len: number; w: number; kind: Kind };
export type EmoDoc<T> = { item: T; terms: Term[] };

const syllables = (s: string) => [...s].length;

export function makeTerm(word: string, kind: Kind): Term | null {
  const norm = normForMatch(word);
  if (!norm) return null;
  return { norm, jamo: toJamo(norm), cho: toChosung(norm), len: syllables(norm), w: TERM_WEIGHT[kind], kind };
}

/** 그림 하나의 찾기 문서 — 이름 + 말 목록(같은 말은 센 쪽 하나만). */
export function makeDoc<T>(item: T, name: string, words: { t?: string[]; d?: string[]; i?: string[] } = {}): EmoDoc<T> {
  const best = new Map<string, Term>();
  const put = (w: string, kind: Kind) => {
    const t = makeTerm(w, kind);
    if (!t) return;
    const prev = best.get(t.norm);
    if (!prev || prev.w < t.w) best.set(t.norm, t);
  };
  put(name, 'name');
  (words.t ?? []).forEach((w) => put(w, 't'));
  (words.d ?? []).forEach((w) => put(w, 'd'));
  (words.i ?? []).forEach((w) => put(w, 'i'));
  return { item, terms: [...best.values()] };
}

/** 낱말 하나가 말 하나에 얼마나 맞나(0 = 안 맞음). */
function termScore(tok: string, tokJamo: string, tokLen: number, term: Term): number {
  if (tok === term.norm) return term.w;
  if (isConsonantsOnly(tok)) {
    // 초성 찾기는 이름·엄격한 말만(넓은 말까지 초성으로 걸면 엉뚱한 게 쏟아진다)
    return tokLen >= 2 && (term.kind === 'name' || term.kind === 't') && term.cho.startsWith(tok) ? term.w - 50 : 0;
  }
  if (tokLen < 2) return 0;   // 한 글자는 딱 그 말일 때만(위에서 끝)
  if (!hasHangul(tok)) return tok.length >= 2 && term.norm.startsWith(tok) ? term.w - 25 : 0;
  if (term.norm.startsWith(tok)) return term.w - 20;           // 「여행」→「여행 가자」
  if (term.jamo.startsWith(tokJamo)) return term.w - 22;       // 치는 중(「여햅」)
  if (term.len >= 2 && tokJamo.startsWith(term.jamo)) return term.w - 25;   // 「고마웠어」→「고마워」, 「우산챙겨」→「우산」
  if (term.norm.includes(tok)) return term.w - 40;             // 「크리스마스」→「메리크리스마스」
  return 0;
}

function bestScore(tok: string, tokJamo: string, tokLen: number, doc: EmoDoc<unknown>): number {
  let best = 0;
  for (const term of doc.terms) {
    const s = termScore(tok, tokJamo, tokLen, term);
    if (s > best) best = s;
  }
  return best;
}

// 여러 낱말로 칠 때만 빼는 군말 — 「오늘 회사에서 화를 꾹 참았어」의 「오늘」이 「오늘 비 와」(비 그림)에 걸려 먼저 나왔다.
//   혼자 치면(「오늘」만) 그대로 찾는다.
const FILLER = new Set(['오늘', '지금', '이제', '방금', '아까', '너무', '진짜', '정말', '완전', '좀', '꼭', '꾹', '막', '또', '다', '그냥',
  '나', '너', '내가', '니가', '너가', '우리', '나도', '너도', '자기', '자기야', '그럼', '근데', '그래서', '했어', '해', '하자']);
// 낱말 끝 토씨 — 「회사에서」→「회사」, 「화를」→「화」, 「주말에」→「주말」. 뗀 꼴과 원래 꼴 중 잘 맞는 쪽을 쓴다.
const PARTICLE = /(에서|에게|한테|이랑|랑|하고|으로|로|을|를|은|는|이|가|에|도|의)$/u;

function tokenScore(tok: string, doc: EmoDoc<unknown>): number {
  let best = bestScore(tok, toJamo(tok), syllables(tok), doc);
  if (syllables(tok) >= 2 && hasHangul(tok)) {
    const stem = tok.replace(PARTICLE, '');
    if (stem && stem !== tok) best = Math.max(best, bestScore(stem, toJamo(stem), syllables(stem), doc));
  }
  return best;
}

/**
 * 입력칸 단추 추천용 — 낱말 하나가 **확실히** 맞는 그림만(이름·엄격한 말·그림에 보이는 말이 딱 맞거나 이름 앞부분).
 * 짐작한 상황 말(i)만으로는 안 띄운다 — 추천 단추는 엉뚱하면 서랍 찾기보다 훨씬 거슬린다(GPT 회의). 한 글자는 안 다룬다.
 */
export function searchStrong<T>(docs: EmoDoc<T>[], word: string, minScore = 95): T[] {
  const tok = normForMatch(word);
  if (!tok || syllables(tok) < 2) return [];
  return docs.map((doc, idx) => ({ doc, idx, s: tokenScore(tok, doc as EmoDoc<unknown>) }))
    .filter((r) => r.s >= minScore)
    .sort((a, b) => (b.s - a.s) || (a.idx - b.idx))
    .map((r) => r.doc.item);
}

/**
 * 서랍 찾기. bonus(item) = 같은 등급 안 순서용(내 캐릭터·즐겨찾기·자주 쓴 것). 결과는 원래 순서를 깨지 않게 안정 정렬.
 * 자음 한 글자(「ㅂ」)는 여기서 다루지 않는다 — 부르는 쪽의 단축키 표(KEY_SHORTCUTS)가 맡는다.
 */
export function searchDocs<T>(docs: EmoDoc<T>[], q: string, opts: { bonus?: (item: T) => number; limit?: number } = {}): T[] {
  const all = q.trim().split(/\s+/).map(normForMatch).filter(Boolean);
  if (!all.length) return [];
  const phrase = all.length > 1 ? all.join('') : null;
  const toks = all.length > 1 ? all.filter((t) => !FILLER.has(t)) : all;
  if (!toks.length) toks.push(...all);
  type Row = { doc: EmoDoc<T>; idx: number; scores: number[]; phrase: number };
  const rows: Row[] = docs.map((doc, idx) => ({
    doc, idx,
    scores: toks.map((t) => tokenScore(t, doc as EmoDoc<unknown>)),
    phrase: phrase ? bestScore(phrase, toJamo(phrase), syllables(phrase), doc as EmoDoc<unknown>) : 0,
  }));
  // 어느 그림에도 안 걸린 낱말은 뺀다(「비 오니까 우산 챙겨」의 「오니까」)
  const live = toks.map((_, k) => rows.some((r) => r.scores[k] > 0));
  const liveCount = live.filter(Boolean).length;
  const ranked = rows.map((r) => {
    let matched = 0; let sum = 0;
    r.scores.forEach((s, k) => { if (live[k] && s > 0) { matched++; sum += s; } });
    // 문장 통째로 걸리면(말 「우산 챙겨」 = 친 「우산 챙겨」) 낱말을 다 맞춘 것으로 친다
    if (r.phrase > 0) { matched = Math.max(matched, liveCount || 1); sum = Math.max(sum, r.phrase * Math.max(1, liveCount)); }
    // 우리말은 끝 낱말(「…참았어」「…가자」)에 뜻이 실린다 — 맞춘 수가 같으면 끝 낱말을 맞춘 그림이 앞
    const lastLive = live.lastIndexOf(true);
    const last = lastLive >= 0 && (r.scores[lastLive] > 0 || r.phrase > 0) ? 1 : 0;
    return { ...r, matched, last, tier: matched ? Math.floor(sum / matched / 10) : 0 };
  }).filter((r) => r.matched > 0);
  const bonus = opts.bonus ?? (() => 0);
  ranked.sort((a, b) => (b.matched - a.matched) || (b.last - a.last) || (b.tier - a.tier) || (bonus(b.doc.item) - bonus(a.doc.item)) || (a.idx - b.idx));
  return ranked.slice(0, opts.limit ?? 48).map((r) => r.doc.item);
}
