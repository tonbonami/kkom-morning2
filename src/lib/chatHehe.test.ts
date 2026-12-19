import { describe, expect, it } from 'vitest';
import { heheFor } from './chatHehe';

describe('헤헤', () => {
  it('헤헤 한마디엔 뜬다', () => {
    for (const t of ['헤헤', '헤헤헤', '헤헷', '헤헤ㅎㅎ', '헤헷☺️', '헤헤 부끄', '헤헤헤헤!', '헤헤 헤헤', '꿀됑아 헤헤', '헤헿'])
      expect(heheFor(t), t).toBe(true);
  });
  it('뒤에 할 말이 붙거나 헤 하나면 안 뜬다', () => {
    for (const t of ['헤헤 그래서 말인데 오늘 저녁 뭐 먹을까', '헤헤 고마워 진짜', '헤', '헤어 했어', '헤헤 그거 봤어?', 'ㅎㅎ', ''])
      expect(heheFor(t), t).toBe(false);
  });
});
