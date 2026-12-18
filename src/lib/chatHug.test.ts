import { describe, expect, it } from 'vitest';
import { hugFor } from './chatHug';

describe('안아 줘', () => {
  it('안아 달라는 말엔 뜬다', () => {
    for (const t of ['안아줘', '안아 줘', '안아줘요', '안아줘용', '안아주세용', '꼬옥 안아줘', '꼭 안아줘~', '(안아줘)', '오빠 안아줘ㅠㅠ', '집 가면 안아줘', '안아쥬', '안아줄래?'])
      expect(hugFor(t), t).toBe(true);
  });
  it('지난 일·다른 뜻엔 안 뜬다', () => {
    for (const t of ['안아줘서 고마워', '안아줘도 돼?', '안아줘야지', '아이를 안아 줬어', '안아줬어', '안아 봤어', '안아라고 했잖아', '안녕', ''])
      expect(hugFor(t), t).toBe(false);
  });
});
