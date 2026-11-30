import { describe, it, expect } from 'vitest';
import { SITU_MAIN, SITU_MORE, SITU_ORDER, situOf, sortBySitu, situItems, situAll } from './emoSitu';
import { ANIM_STICKERS, SAI_STICKERS, KKOM_OFFICE_STICKERS, KKUL_STICKERS, KKUL_ANIM, KKUL_GLASSES_STICKERS, URI_STICKERS, WINTER_STICKERS } from './stickerPacks';

type It = { image: string; mode: string };
const packs: [string, { image: string }[]][] = [
  ['gif', ANIM_STICKERS], ['maltipoo', SAI_STICKERS], ['office', KKOM_OFFICE_STICKERS], ['kkul', KKUL_STICKERS],
  ['kkulgif', KKUL_ANIM], ['kkulg', KKUL_GLASSES_STICKERS], ['uri', URI_STICKERS], ['winter', WINTER_STICKERS],
];
const allItems: It[] = packs.flatMap(([mode, list]) => list.map((s) => ({ image: s.image.split('?')[0], mode })));
const kkulAnim: It[] = KKUL_ANIM.map((s) => ({ image: s.image, mode: 'kkulgif' }));

describe('이모티콘 상황 탭', () => {
  it('상황 12가지 — 칩 두 줄과 줄 세우기 순서가 같은 12개', () => {
    expect([...SITU_MAIN, ...SITU_MORE].sort()).toEqual([...SITU_ORDER].sort());
    expect(SITU_ORDER).toHaveLength(12);
  });
  it('그림 분류는 12가지 안에서만', () => {
    const bad = allItems.filter((x) => { const p = situOf(x.image).p; return !p || !(SITU_ORDER as readonly string[]).includes(p); });
    expect(bad).toEqual([]);
  });
  it('드라이브는 데이트·함께, 우산 같이는 날씨·계절 칩에', () => {
    const own = () => 0;
    expect(situItems(allItems, '데이트·함께', own).map((x) => x.image)).toContain('/emo/uri/26-drive.webp');
    expect(situItems(allItems, '날씨·계절', own).map((x) => x.image)).toContain('/emo/uri/29-umbrella.webp');
  });
  it('내 캐릭터가 앞(꼼이 = 움짤·말티푸·직장인 꼼이)', () => {
    const kkomi = (x: It) => (['gif', 'maltipoo', 'office'].includes(x.mode) ? 0 : 1);
    const head = situItems(allItems, '사랑·스킨십', kkomi).filter((x) => situOf(x.image).p === '사랑·스킨십');
    expect(kkomi(head[0])).toBe(0);
    expect(kkomi(head[head.length - 1])).toBe(1);
  });
  it('앞 12칸엔 같은 뜻 그림이 두 장까지', () => {
    const r = situItems(allItems, '사랑·스킨십', () => 0).slice(0, 12);
    const count = new Map<string, number>();
    for (const x of r) { const c = situOf(x.image).c; if (c) count.set(c, (count.get(c) ?? 0) + 1); }
    expect(Math.max(...count.values())).toBeLessThanOrEqual(2);
  });
  it('「전체」는 그림마다 한 번만', () => {
    const imgs = situAll(allItems, () => 0).flatMap((s) => s.items.map((x) => x.image));
    expect(new Set(imgs).size).toBe(imgs.length);
    expect(imgs.length).toBe(allItems.length);
  });
  it('탭 안 줄 세우기 — 같은 상황 안은 원래 순서(떡 말놀이 찰→쑥→콩→개)', () => {
    const tteok = sortBySitu(kkulAnim).map((x) => x.image).filter((s) => s.includes('tteok-') && !s.includes('-all'));
    expect(tteok).toEqual(['/emo/sai-anim/kkul-tteok-chal.webp', '/emo/sai-anim/kkul-tteok-ssuk.webp', '/emo/sai-anim/kkul-tteok-kong.webp', '/emo/sai-anim/kkul-tteok-gae.webp']);
  });
});

describe('상황 칩 한 줄', () => {
  it('전체 + 12상황, 분류 이름과 같은 id', async () => {
    const { SITU_CHIPS } = await import('./emoSitu');
    expect(SITU_CHIPS).toHaveLength(13);
    expect(SITU_CHIPS[0].id).toBe('전체');
    expect(SITU_CHIPS.slice(1).map((c) => c.id).sort()).toEqual([...SITU_ORDER].sort());
  });
});
