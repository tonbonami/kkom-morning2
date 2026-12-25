import { describe, expect, it } from 'vitest';
import vercel from '../../vercel.json';
import { AGAIN_MS, cleanText, clientSig, isFrequent, isNoise, isPermission, lastDue, missedCrons, nextAlert, nextBurst, nextCron, opsKey, opsNight } from './opsRules';

const kst = (s: string) => Date.parse(`${s}+09:00`);
const iso = (ms: number | null) => (ms == null ? null : new Date(ms + 9 * 3600e3).toISOString().slice(0, 16));

describe('정기 작업이 마지막으로 돌았어야 할 때', () => {
  it('매분·5분마다·매시 15분', () => {
    const now = kst('2026-12-28T10:07:30');
    expect(iso(lastDue('* * * * *', now))).toBe('2026-12-28T10:07');
    expect(iso(lastDue('*/5 * * * *', now))).toBe('2026-12-28T10:05');
    expect(iso(lastDue('15 * * * *', now))).toBe('2026-12-28T09:15');
  });
  it('요일이 있는 것 — 평일 아침(UTC 일~목 22:10 = 한국 월~금 07:10)', () => {
    expect(iso(lastDue('10 22 * * 0-4', kst('2026-12-27T12:00:00')))).toBe('2026-12-25T07:10');   // 일요일 낮 → 금요일 아침
    expect(iso(lastDue('10 22 * * 0-4', kst('2026-12-28T07:10:00')))).toBe('2026-12-28T07:10');
    expect(iso(lastDue('0 22 * * 5,6', kst('2026-12-28T12:00:00')))).toBe('2026-12-27T07:00');
  });
  it('vercel.json 의 모든 작업표를 읽는다', () => {
    for (const c of vercel.crons) expect(lastDue(c.schedule, kst('2026-12-28T12:00:00')), c.path).not.toBeNull();
  });
});

describe('제때 안 돈 작업', () => {
  const crons = [{ name: 'a', schedule: '*/5 * * * *' }, { name: 'b', schedule: '10 22 * * 0-4' }];
  const since = kst('2026-12-20T00:00:00');
  it('제때 돌았으면 없다', () => {
    const now = kst('2026-12-28T10:07:00');
    expect(missedCrons(crons, { a: { at: now - 2 * 60e3 }, b: { at: kst('2026-12-28T07:10:05') } }, since, now)).toEqual([]);
  });
  it('15분까지는 기다렸다가 말한다', () => {
    const last = { at: kst('2026-12-25T07:10:04') };
    expect(missedCrons([crons[1]], { b: last }, since, kst('2026-12-28T07:20:00'))).toEqual([]);
    expect(missedCrons([crons[1]], { b: last }, since, kst('2026-12-28T07:26:00')).map((m) => m.name)).toEqual(['b']);
  });
  it('한 번도 안 돈 것은 지켜보기 시작한 뒤의 차례부터 따진다', () => {
    const now = kst('2026-12-28T10:07:00');
    expect(missedCrons([crons[1]], {}, kst('2026-12-28T09:00:00'), now)).toEqual([]);
    expect(missedCrons([crons[1]], {}, since, now)).toHaveLength(1);
  });
});

describe('알림을 아껴 보낸다', () => {
  const day = kst('2026-12-28T10:00:00');
  it('같은 고장은 12시간에 한 번', () => {
    const a = nextAlert(null, 't', 'b', day); expect(a.send).toBe(true);
    const b = nextAlert(a.rec, 't', 'b', day + 60e3); expect(b.send).toBe(false); expect(b.rec.n).toBe(2); expect(b.rec.held).toBeNull();
    expect(nextAlert(b.rec, 't', 'b', day + AGAIN_MS).send).toBe(true);
  });
  it('밤에는 안 보내고 모아 둔다', () => {
    const night = kst('2026-12-28T03:00:00');
    expect(opsNight(night)).toBe(true); expect(opsNight(day)).toBe(false);
    const a = nextAlert(null, 't', 'b', night); expect(a.send).toBe(false); expect(a.rec.held).toBe(true);
  });
  it('저장할 수 없는 undefined 가 없다', () => {
    for (const r of [nextAlert(null, 't', 'b', day).rec, nextCron(null, false, day, 5, 'x'), nextCron(null, true, day, 5, null)]) expect(Object.values(r)).not.toContain(undefined);
  });
  it('한 시간에 세 번째에만', () => {
    let r = nextBurst(null, day, 3, 3600e3); const hits = [r.hit];
    for (let i = 1; i < 5; i++) { r = nextBurst(r.rec, day + i * 60e3, 3, 3600e3); hits.push(r.hit); }
    expect(hits).toEqual([false, false, true, false, false]);
    expect(nextBurst(r.rec, day + 2 * 3600e3, 3, 3600e3).rec.n).toBe(1);
  });
  it('이어서 실패한 횟수는 성공하면 0', () => {
    const a = nextCron(null, false, day, 1, 'x'), b = nextCron(a, false, day, 1, 'x');
    expect(b.fails).toBe(2); expect(nextCron(b, true, day, 1, null).fails).toBe(0);
    expect(isFrequent('* * * * *') && isFrequent('*/5 * * * *')).toBe(true); expect(isFrequent('15 * * * *') || isFrequent('0 22 * * 5,6')).toBe(false);
  });
});

describe('폰에서 온 오류', () => {
  it('열쇠·긴 숫자·주소 뒷부분은 지운다', () => {
    const s = cleanText('실패 https://x.app/a?token=abc123&k=1 eyJhbGci.eyJz.sig 01012345678', 200);
    expect(s).not.toMatch(/abc123|eyJ|01012345678/); expect(s).toContain('https://x.app/a');
  });
  it('끊김은 고장이 아니고, 규칙에 막힌 것은 고장이다', () => {
    expect(isNoise('TypeError: Load failed')).toBe(true); expect(isNoise("undefined is not an object (evaluating 'a.b')")).toBe(false);
    expect(isPermission('FirebaseError: Missing or insufficient permissions.')).toBe(true); expect(isPermission('PERMISSION_DENIED: Permission denied')).toBe(true);
  });
  it('숫자·글 id 만 다른 같은 오류는 한 묶음', () => {
    expect(clientSig('error', 'x at 12', '/poems/AbCdEf123456xyz')).toBe(clientSig('error', 'x at 99', '/poems/ZZZZZZ999999qqq'));
    expect(clientSig('error', 'x', '/a')).not.toBe(clientSig('perm', 'x', '/a'));
  });
  it('저장 자리 이름에 못 쓰는 글자를 바꾼다', () => { expect(opsKey('req_/api/a.b#c$[d]')).not.toMatch(/[.#$[\]/]/); });
});
