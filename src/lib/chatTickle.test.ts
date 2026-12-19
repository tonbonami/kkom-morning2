import { describe, expect, it } from 'vitest';
import { tickleFor, tickleTarget } from './chatTickle';

describe('간질간질', () => {
  it('간지럼 태우는 말엔 뜬다', () => {
    for (const t of ['간질간질', '간질간질간질', '간지럼', '간지럽지?', '간지럽지롱', '간질간질~ㅋㅋ', '꼼이 간질간질', '간지럼 공격', '간지럼 태운다',
      '꿀됑아 간지럼 태워 줄게', '간질간질 공격이다!', '에잇 간질간질', '간지럽징'])
      expect(tickleFor(t), t).toBe(true);
  });
  it('몸이 근질거린다는 말·다른 말엔 안 뜬다', () => {
    for (const t of ['목이 간질간질해', '코가 간질간질', '간지러워', '간지럼 타는 편이야?', '발바닥이 간지러워', '간질환', '간질간질해서 잠이 안 와', ''])
      expect(tickleFor(t), t).toBe(false);
  });
  it('부른 이름으로 캐릭터를 고른다', () => {
    expect(tickleTarget('꼼이 간질간질')).toBe('꼼이');
    expect(tickleTarget('꿀됑아 간지럼')).toBe('우댕');
    expect(tickleTarget('오빠 간지럽지')).toBe('우댕');
    expect(tickleTarget('간질간질')).toBeUndefined();
  });
});
