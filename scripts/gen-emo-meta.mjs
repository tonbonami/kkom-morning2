// 이모티콘 검색어 표(src/lib/emoMeta.ts) 만들기 — 2026-11-30 이모티콘 찾기 개편(우댕 「무슨 단어를 쳐도 나오게」).
//   원본: docs/emo-meta-draft-2026-11-30.jsonl (Codex 가 그림을 보고 쓴 초안 + 피클 1편이 이름 가린 그림을 보고 떠올린 말)
//   + 아래 EXTRA(피클 2편·우리 재현에서 0건이던 말을 손으로 더함).
//   node scripts/gen-emo-meta.mjs  →  src/lib/emoMeta.ts 를 다시 쓴다(손으로 고치지 말 것).
import { readFileSync, writeFileSync } from 'node:fs';

const SRC = 'docs/emo-meta-draft-2026-11-30.jsonl';
const OUT = 'src/lib/emoMeta.ts';

// 그림 주소 → 더할 말. d = 그림에 보이는 것, i = 보낼 때 상황.
const EXTRA = {
  '/emo/uri/26-drive.webp': { d: ['차'] },                                     // 한 글자 「차」는 딱 「차」일 때만 걸린다(엔진 규칙)
  '/emo/kkom/office/k09-chameum.webp': { i: ['참았어', '참았다', '꾹 참았어', '화 참았어', '참는 중'] }, // 피클 2편 「화 참았어」 0건
  '/emo/kkom/office/r11-bangjeon.webp': { i: ['방전됐어', '지쳤다', '녹초'] },
  '/emo/kkom/office/r10-melting.webp': { i: ['지쳤다', '녹초', '힘들었어'] },
  '/emo/uri/30-cheers.webp': { i: ['맥주', '한잔', '술', '건배'] },
  '/emo/uri/04-mukbang.webp': { i: ['먹자', '같이 먹자', '맛집'] },
  '/emo/winter/w17-thanks.webp': { i: ['고마웠어', '올해 고마웠어'] },
  // 「우쭐」 그림이 아직 없어서(12/23 우댕 「우쭐 찾아도 안나오고」) 뿌듯·당당한 꼼이 그림이 먼저 나오게. 우쭐꼼이 움짤이 들어오면 그게 이름으로 맨 앞.
  '/emo/saidami/crown.webp': { i: ['우쭐', '우쭐꼼이', '으쓱', '잘난 척'] },
  '/emo/saidami/medal.webp': { i: ['우쭐', '으쓱'] },
  '/emo/sai-anim/kkom-nyang.webp': { i: ['우쭐', '우쭐꼼이', '으쓱'] },
};

const clean = (w) => String(w).replace(/\s+/g, ' ').trim();
const meta = {};
for (const line of readFileSync(SRC, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const r = JSON.parse(line);
  const key = String(r.src).split('?')[0];
  const m = (meta[key] ??= { p: r.p, s: r.s || undefined, c: (r.concept ?? [])[0], t: new Set(), d: new Set(), i: new Set() });
  for (const t of r.trigger ?? []) m.t.add(clean(t));
  for (const [w, tag] of r.search ?? []) (tag === 'd' ? m.d : m.i).add(clean(w));
}
for (const [key, add] of Object.entries(EXTRA)) {
  const m = meta[key];
  if (!m) throw new Error(`EXTRA 주소가 초안에 없음: ${key}`);
  for (const w of add.d ?? []) m.d.add(clean(w));
  for (const w of add.i ?? []) m.i.add(clean(w));
}
// 같은 말이 여러 칸이면 센 칸 하나만(t > d > i)
const out = {};
for (const [key, m] of Object.entries(meta)) {
  const t = [...m.t];
  const d = [...m.d].filter((w) => !m.t.has(w));
  const i = [...m.i].filter((w) => !m.t.has(w) && !m.d.has(w));
  out[key] = { p: m.p, ...(m.s ? { s: m.s } : {}), ...(m.c ? { c: m.c } : {}), t, d, i };
}

const body = `// ⚠️ 자동 생성 — scripts/gen-emo-meta.mjs 가 ${SRC} 에서 만든다. 손으로 고치지 말 것.
// 그림 주소(?v 뗀 것) → 분류(p 주·s 보조) · c 뜻 묶음(상황 탭에서 같은 뜻 겹침 줄이기) · t 입력칸 추천용 엄격한 말 · d 그림에 보이는 말 · i 보낼 때 상황 말.
// 엔진은 src/lib/emoSearch.ts. 2026-11-30 이모티콘 찾기 개편(GPT 회의 docs/gpt-emo-search-2026-11-30.md).
export type EmoMeta = { p: string; s?: string; c?: string; t: string[]; d: string[]; i: string[] };
export const EMO_META: Record<string, EmoMeta> = ${JSON.stringify(out)};
`;
writeFileSync(OUT, body);
console.log(`${OUT}: 그림 ${Object.keys(out).length}장, 말 ${Object.values(out).reduce((n, m) => n + m.t.length + m.d.length + m.i.length, 0)}개, ${Buffer.byteLength(body)}바이트`);
