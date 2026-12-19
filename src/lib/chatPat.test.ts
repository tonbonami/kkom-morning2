import { describe, expect, it } from 'vitest';
import { patFor } from './chatPat';

describe('쓰담쓰담', () => {
  it('쓰담·토닥·쓰다듬어 줘엔 뜬다', () => {
    for (const t of ['쓰담쓰담', '쓰담', '쓰담쓰담해 줘', '토닥토닥', '토닥토닥 고생했어', '(토닥토닥)', '머리 쓰다듬어 줘', '쓰다듬어줘', '쓰다듬어 주세용'])
      expect(patFor(t), t).toBe(true);
  });
  it('쓰다듬은 지난 일엔 안 뜬다', () => {
    for (const t of ['고양이 쓰다듬었어', '쓰다듬어서 좋았어', '쓰다듬다', '쓸어 담아', '안녕', ''])
      expect(patFor(t), t).toBe(false);
  });
});
