import { describe, expect, it } from 'vitest';
import { snowmanFor, tteokFor } from './chatAnimPop';

describe('눈사람', () => {
  it('눈사람이 들어간 말엔 뜬다', () => {
    for (const t of ['눈사람', '눈사람 만들자', '우리 눈사람 만들까?', '눈 사람ㅋㅋ', '눈사람 귀엽다'])
      expect(snowmanFor(t), t).toBe(true);
  });
  it('눈사람이 아니면 안 뜬다', () => {
    for (const t of ['눈 와', '사람 많아', '눈싸움', '']) expect(snowmanFor(t), t).toBe(false);
  });
});

describe('역시 우리 · 찰떡', () => {
  it('둘 얘기엔 뜬다', () => {
    for (const t of ['역시 우리', '역시 우리야', '역시 우리는', '역시우리', '역시 우린', '역시 우리야ㅋㅋ', '역시 우리밖에 없어', '역시 우리 둘',
      '역시 우리는 최고야', '역시 우리 짱', '역시 우리!', '찰떡', '찰떡궁합', '우리는 찰떡', '찰떡콩떡', '천생연분'])
      expect(tteokFor(t), t).toBe(true);
  });
  it('「역시 우리 ○○」처럼 다른 걸 가리키면 안 뜬다', () => {
    for (const t of ['역시 우리 꼼이', '역시 우리 회사', '역시 우리 강아지', '우리', '역시', '쑥떡', ''])
      expect(tteokFor(t), t).toBe(false);
  });
});
