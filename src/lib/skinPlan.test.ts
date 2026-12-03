import { describe, expect, it } from 'vitest';
import { PLAN_ITEMS, sanitizePlan } from './skinPlan';

describe('sanitizePlan', () => {
  it('아는 항목·값만 남기고 글자 수를 자른다', () => {
    const p = sanitizePlan({
      picks: { dx: 'go', form: 'drop', nope: 'go', score: 'maybe' },
      notes: { dx: '  메모  ', nope: 'x', memory: 'a'.repeat(900) },
      q1: 'b'.repeat(400), q2: ['약', '사진', '붉어짐', '없는것'], q3: 'keep', q3note: 1, extra: '좋아요',
    });
    expect(p.picks).toEqual({ dx: 'go', form: 'drop' });
    expect(p.notes.dx).toBe('메모');
    expect(p.notes.nope).toBeUndefined();
    expect(p.notes.memory.length).toBe(600);
    expect(p.q1.length).toBe(300);
    expect(p.q2).toEqual(['약', '사진']);
    expect(p.q3).toBe('keep');
    expect(p.q3note).toBe('');
    expect(p.extra).toBe('좋아요');
  });

  it('이상한 값이 와도 빈 판을 돌려준다', () => {
    const p = sanitizePlan(null);
    expect(p.picks).toEqual({});
    expect(p.q2).toEqual([]);
    expect(p.q3).toBe('');
  });

  it('항목은 12개, id 가 겹치지 않는다', () => {
    expect(PLAN_ITEMS).toHaveLength(12);
    expect(new Set(PLAN_ITEMS.map((i) => i.id)).size).toBe(12);
  });
});
