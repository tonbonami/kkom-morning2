import { describe, expect, it } from 'vitest';
import { excitedFor } from './chatExcited';

describe('신나', () => {
  it('신나는 마음 한마디엔 뜬다', () => {
    for (const t of ['신나', '신난다', '신나용', '신나 신나', '너무 신나!!', '완전 신났어', '야호 신난다🎉', '(신나)', '꿀됑아 신나',
      '신나신나', '신났당', '오예 신나', '신난다아'])
      expect(excitedFor(t), t).toBe(true);
  });
  it('뒤에 다른 말이 붙거나 긴 말엔 안 뜬다', () => {
    for (const t of ['신나는 노래', '신나게 놀았어', '신나 보이네', '신나서 그래', '안 신나', '신나지?', '오늘 진짜 신나는 날이었어', '신발', ''])
      expect(excitedFor(t), t).toBe(false);
  });
});
