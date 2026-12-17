import { describe, expect, it } from 'vitest';
import { EMOTICONS } from './emoticons';
import { DIARY_REPLY_STICKER_SRCS } from './diaryReplyStickers';
import { DAILY_STICKERS } from './stickerPacks';
import { isReleased } from './stickerRelease';

// 하루씩 연 새 이모티콘(DAILY_STICKERS)은 열린 뒤 편지 큰 이모티콘·꼼이어리 답장에도 있어야 한다(우댕 12/17 「편지랑 다꾸에도 넣어줘」).
describe('하루씩 연 새 이모티콘 — 편지·꼼이어리 답장', () => {
  const PREFIX = { maltipoo: 'sai', kkul: 'kkul', uri: 'uri' } as const;
  it('열린 것은 편지(id = 팩/파일이름)와 꼼이어리 답장 목록에 있다', () => {
    for (const d of DAILY_STICKERS.filter((s) => isReleased(s.openOn))) {
      const file = d.image.replace(/^.*\//, '').replace(/\.webp$/, '');
      const e = EMOTICONS.find((x) => x.id === `${PREFIX[d.tab]}/${file}`);
      expect(e?.imageUrl, d.word).toBe(d.image);
      expect(DIARY_REPLY_STICKER_SRCS.has(d.image), d.word).toBe(true);
    }
  });
  it('편지 목록에 같은 그림이 두 번 들어가지 않는다', () => {
    const urls = EMOTICONS.map((e) => e.imageUrl);
    for (const d of DAILY_STICKERS) expect(urls.filter((u) => u === d.image).length, d.word).toBeLessThanOrEqual(1);
  });
});
