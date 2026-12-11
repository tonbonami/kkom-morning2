import { describe, expect, it } from 'vitest';
import { arriveFor } from './chatArrive';
import { effectFor } from './chatEffect';

describe('꿀됑온다·꼼이온다', () => {
  it('부르는 말이면 말에 적힌 캐릭터', () => {
    for (const t of ['꿀됑온다', '꿀됑 온다', '꿀됑이 온다', '꿀됑 간다', '꿀됑 출발', '꿀됑온다~', '꿀됑 온다!!', '꿀됑온당', '꿀됑온다ㅋㅋ', '꿀됑 온다 ㅎㅎ', '꿀됑온다 🐷', '꿀됑 간다~~ ♡', ' 꿀됑온다 ',
      '꿀댕 온다', '꿀댕온다~'])
      expect(arriveFor(t), t).toBe('kkul');
    for (const t of ['꼼이온다', '꼼이 온다', '꼼이가 온다', '꼼이 간다', '꼼이 출발!', '꼼이온다~', '꼼이온당', '꼼이 온다 ❤️', '꼬미 온다'])
      expect(arriveFor(t), t).toBe('kkomi');
  });

  it('12/11 우댕 — ○○와·○○아(야)도 온다', () => {
    for (const t of ['꿀됑와', '꿀댕와', '꿀댕아', '꿀됑아', '꿀됑 와', '꿀됑이 와', '꿀댕와~', '꿀댕아!!', '꿀댕아아', '꿀됑와아 ㅎㅎ'])
      expect(arriveFor(t), t).toBe('kkul');
    for (const t of ['꼼이와', '꼼이야', '꼼아', '꼼슌아', '꼬미야', '꼼이 와', '꼼이야~', '꼼아!', '꼼이야아아', '꼬미와', '꼼슌아 ♡'])
      expect(arriveFor(t), t).toBe('kkomi');
  });

  it('12/12 우댕 — 꼼돌아는 꿀됑, 꼼순아는 꼼이', () => {
    for (const t of ['꼼돌아', '꼼돌아~', '꼼돌아아', '꼼돌아!! ㅎㅎ', '꼼돌 온다', '꼼돌이 와', '꼼돌와'])
      expect(arriveFor(t), t).toBe('kkul');
    for (const t of ['꼼순아', '꼼순아~', '꼼순아아 ♡', '꼼순 온다', '꼼순이 와', '꼼순와'])
      expect(arriveFor(t), t).toBe('kkomi');
    for (const t of ['꼼돌', '꼼순', '꼼돌이', '꼼순이 ♡', '꼼돌아?', '꼼순아 뭐해', '꼼돌아 밥 먹었어?'])
      expect(arriveFor(t), t).toBeNull();
  });

  it('이름만 부르면 절대 안 온다', () => {
    for (const t of ['꿀댕', '꿀됑', '꼼이', '꼼', '꼬미', '꼼슌', '꿀댕~', '꼼이!!', '꼼이ㅋㅋ', '꿀됑이', '꼼이가', '꿀댕이 ♡'])
      expect(arriveFor(t), t).toBeNull();
  });

  it('지난 일·물음·부정·긴 문장엔 안 뜬다', () => {
    for (const t of ['꿀됑 온다고 했잖아?', '꼼이 온다며', '꿀됑 온다던데', '꿀됑 온다 했어', '꿀됑 오나?', '꿀됑 안 온다', '꼼이 못 간다',
      '오늘 꿀됑 온다', '꿀됑온다고', '꼼 온다', '꿀됑 온다 그러니까 기다려', '꼼이 온다?',
      '꼼이 와?', '꼼이야?', '꼼아?', '이거 꼼이야', '꼼이야 뭐해', '꼼이와 꿀됑', '꿀댕아 밥 먹었어?', '꼼이랑', '꿀됑와요?'])
      expect(arriveFor(t), t).toBeNull();
  });

  it('다른 말 효과보다 먼저 — 「꿀됑온다ㅋㅋ」는 웃음판이 아니라 달려오기', () => {
    expect(effectFor('꿀됑온다ㅋㅋ')).toBe('laugh');
    expect(arriveFor('꿀됑온다ㅋㅋ')).toBe('kkul');
  });
});
