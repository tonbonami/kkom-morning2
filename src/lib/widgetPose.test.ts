import { describe, it, expect } from 'vitest';
import { kstDay, posePrompt, takePose, usedToday } from './widgetPose';

describe('포즈 그림 — 하루 2번', () => {
  it('한국 날짜 — UTC 15시는 다음 날', () => {
    expect(kstDay(Date.UTC(2026, 10, 30, 14, 59))).toBe('2026-11-30');
    expect(kstDay(Date.UTC(2026, 10, 30, 15, 0))).toBe('2026-12-01');
  });
  it('다른 날 기록은 0부터', () => {
    expect(usedToday({ day: '2026-11-29', used: 2 }, '2026-11-30')).toBe(0);
    expect(usedToday(undefined, '2026-11-30')).toBe(0);
    expect(usedToday({ day: '2026-11-30', used: 'x' }, '2026-11-30')).toBe(0);
  });
  it('두 번까지, 세 번째는 막힘', () => {
    const d = '2026-11-30';
    expect(takePose(undefined, d)).toEqual({ ok: true, used: 1, left: 1 });
    expect(takePose({ day: d, used: 1 }, d)).toEqual({ ok: true, used: 2, left: 0 });
    expect(takePose({ day: d, used: 2 }, d)).toEqual({ ok: false, used: 2, left: 0 });
    expect(takePose({ day: '2026-11-29', used: 2 }, d)).toEqual({ ok: true, used: 1, left: 1 });
  });
  it('요청문 — 보낸 사람 캐릭터, 글자·흰 배경 금지 조건', () => {
    expect(posePrompt('우댕')).toContain('bee vest');
    expect(posePrompt('꼼이')).toContain('Maltipoo');
    expect(posePrompt('꼼이')).toContain('NO TEXT');
    expect(posePrompt('우댕').toLowerCase()).not.toContain('white background');
  });
});
