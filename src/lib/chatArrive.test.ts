import { describe, expect, it } from 'vitest';
import { arriveFor } from './chatArrive';
import { effectFor } from './chatEffect';

describe('꿀됑온다·꼼이온다', () => {
  it('부르는 말이면 말에 적힌 캐릭터', () => {
    for (const t of ['꿀됑온다', '꿀됑 온다', '꿀됑이 온다', '꿀됑 간다', '꿀됑 출발', '꿀됑온다~', '꿀됑 온다!!', '꿀됑온당', '꿀됑온다ㅋㅋ', '꿀됑 온다 ㅎㅎ', '꿀됑온다 🐷', '꿀됑 간다~~ ♡', ' 꿀됑온다 '])
      expect(arriveFor(t), t).toBe('kkul');
    for (const t of ['꼼이온다', '꼼이 온다', '꼼이가 온다', '꼼이 간다', '꼼이 출발!', '꼼이온다~', '꼼이온당', '꼼이 온다 ❤️'])
      expect(arriveFor(t), t).toBe('kkomi');
  });

  it('지난 일·물음·부정·긴 문장엔 안 뜬다', () => {
    for (const t of ['꿀됑 온다고 했잖아?', '꼼이 온다며', '꿀됑 온다던데', '꿀됑 온다 했어', '꿀됑 오나?', '꿀됑 안 온다', '꼼이 못 간다',
      '오늘 꿀됑 온다', '꿀됑온다고', '꿀댕 온다', '꼼 온다', '꿀됑', '꼼이', '꿀됑 온다 그러니까 기다려', '꼼이 온다?'])
      expect(arriveFor(t), t).toBeNull();
  });

  it('다른 말 효과보다 먼저 — 「꿀됑온다ㅋㅋ」는 웃음판이 아니라 달려오기', () => {
    expect(effectFor('꿀됑온다ㅋㅋ')).toBe('laugh');
    expect(arriveFor('꿀됑온다ㅋㅋ')).toBe('kkul');
  });
});
