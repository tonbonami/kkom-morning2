import { describe, expect, it } from 'vitest';
import { effectFor } from './chatEffect';
import { arriveFor } from './chatArrive';
import { peekFor } from './chatPeek';
import {
  CHAT_FX, chatFxFires, fxPctFor, fxRoll, fxWordFor, parseFxPrefs, type ChatFxPrefs,
} from './chatFxRules';

const P = (pct: Record<string, number> = {}, off: string[] = []): ChatFxPrefs => parseFxPrefs({ off, pct });

describe('숨은 말 효과 — 단어 묶음', () => {
  it('효과마다 맨 끝 묶음은 나머지 전부', () => {
    for (const f of CHAT_FX) expect(f.words[f.words.length - 1].test('아무 말')).toBe(true);
  });
  it('웃음은 ㅋ 개수·ㅎ·이모지로 나뉜다', () => {
    expect(fxWordFor('laugh', 'ㅋ')?.key).toBe('one');
    expect(fxWordFor('laugh', '응ㅎ')?.key).toBe('one');
    expect(fxWordFor('laugh', 'ㅎㅎ')?.key).toBe('hh');
    expect(fxWordFor('laugh', 'ㅋㅋㅋ')?.key).toBe('kk');
    expect(fxWordFor('laugh', 'ㅋㅋㅋㅋㅋ')?.key).toBe('kkkk');
    expect(fxWordFor('laugh', '😂')?.key).toBe('emoji');
  });
  it('달려오기는 부른 캐릭터·말투로', () => {
    expect(arriveFor('꿀됑온다')).toBe('kkul');
    expect(fxWordFor('arrive', '꿀됑온다')?.key).toBe('kkulCome');
    expect(fxWordFor('arrive', '꿀댕아~')?.key).toBe('kkulCall');
    expect(fxWordFor('arrive', '꼼이와!')?.key).toBe('kkomiCome');
    expect(fxWordFor('arrive', '꼼이야')?.key).toBe('kkomiCall');
  });
  it('빼꼼·뭐해, 사랑해·하트, 눈사람·눈 와', () => {
    expect(peekFor('빼꼼')).toBe(true);
    expect(fxWordFor('ppaekkom', '빼꼼')?.key).toBe('ppaek');
    expect(fxWordFor('ppaekkom', '꼼이야 뭐해?')?.key).toBe('mwohae');
    expect(effectFor('사랑해')).toBe('love');
    expect(fxWordFor('love', '사랑해❤️')?.key).toBe('saranghae');
    expect(fxWordFor('love', '❤️')?.key).toBe('heart');
    expect(fxWordFor('snow', '눈사람 만들자')?.key).toBe('snowman');
    expect(fxWordFor('snow', '눈 와!')?.key).toBe('falling');
  });
});

describe('숨은 말 효과 — 확률', () => {
  it('저장값 없으면 100%, 끄면 0%', () => {
    expect(fxPctFor(P(), 'laugh', 'ㅋㅋ')).toBe(100);
    expect(fxPctFor(P({ laugh: 30 }, ['laugh']), 'laugh', 'ㅋㅋ')).toBe(0);
  });
  it('단어를 따로 정했으면 그 값, 아니면 효과 기본값', () => {
    const p = P({ laugh: 50, 'laugh:one': 10 });
    expect(fxPctFor(p, 'laugh', 'ㅋ')).toBe(10);
    expect(fxPctFor(p, 'laugh', 'ㅋㅋ')).toBe(50);
  });
  it('이상한 저장값은 버린다', () => {
    const p = parseFxPrefs({ off: ['laugh', 'nope'], pct: { laugh: 250, 'laugh:nope': 5, nope: 5, kiss: 'a' } });
    expect([...p.off]).toEqual(['laugh']);
    expect(p.pct).toEqual({ laugh: 100 });
  });
  it('같은 메시지는 늘 같은 결과(두 폰이 같다)', () => {
    const p = P({ laugh: 50 });
    for (const id of ['a1', 'xY9', 'msg-77']) {
      expect(chatFxFires(p, 'laugh', 'ㅋㅋ', id)).toBe(chatFxFires(p, 'laugh', 'ㅋㅋ', id));
    }
  });
  it('0%는 절대 안, 100%는 늘', () => {
    for (let i = 0; i < 200; i++) {
      expect(chatFxFires(P({ love: 0 }), 'love', '사랑해', `m${i}`)).toBe(false);
      expect(chatFxFires(P(), 'love', '사랑해', `m${i}`)).toBe(true);
    }
  });
  it('30%면 대략 열에 셋', () => {
    const p = P({ laugh: 30 });
    let n = 0;
    for (let i = 0; i < 4000; i++) {
      // Firestore 자동 id 와 비슷한 20자
      const id = Array.from({ length: 20 }, (_, k) => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[(i * 31 + k * 17 + (i >> k)) % 62]).join('');
      if (chatFxFires(p, 'laugh', 'ㅋㅋ', `${id}${i}`)) n++;
    }
    expect(n / 4000).toBeGreaterThan(0.26);
    expect(n / 4000).toBeLessThan(0.34);
  });
  it('굴림은 0~99', () => {
    for (let i = 0; i < 500; i++) { const r = fxRoll(`s${i}`, 'kiss'); expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThan(100); }
  });
});
