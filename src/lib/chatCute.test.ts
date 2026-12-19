import { describe, expect, it } from 'vitest';
import { cuteFor } from './chatCute';

describe('귀여워', () => {
  it('상대를 귀여워하는 말엔 뜬다', () => {
    for (const t of ['귀여워', '너무 귀여워ㅠㅠ', '귀엽다', '귀여운 꼼이', '귀요미', '우리 귀염둥이', '귀여웡', '오늘 왜 이렇게 귀여워'])
      expect(cuteFor(t), t).toBe(true);
  });
  it('자기 자랑·상관없는 말엔 안 뜬다', () => {
    for (const t of ['나 귀여워?', '나 좀 귀엽지', '나 너무 귀엽다', '귀찮아', '귀가 아파', '안녕', ''])
      expect(cuteFor(t), t).toBe(false);
  });
});
