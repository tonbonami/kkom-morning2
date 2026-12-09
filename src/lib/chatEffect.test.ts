import { describe, expect, it } from 'vitest';
import { effectFor, laughLevel } from './chatEffect';

describe('웃음 세기', () => {
  it('한 글자는 1, 2~3개는 2, 4개부터 3', () => {
    expect(laughLevel('ㅋ')).toBe(1);
    expect(laughLevel('고마워ㅎ')).toBe(1);
    expect(laughLevel('ㅋㅋ')).toBe(2);
    expect(laughLevel('ㅎㅎㅎ')).toBe(2);
    expect(laughLevel('ㅋㅋㅋㅋ')).toBe(3);
    expect(laughLevel('아 진짜ㅋㅋㅋㅋㅋㅋㅋ')).toBe(3);
  });
  it('여러 덩어리면 가장 긴 것', () => {
    expect(laughLevel('ㅋ 그래서 ㅋㅋㅋㅋ')).toBe(3);
    expect(laughLevel('ㅋㅎㅋ')).toBe(2);
  });
  it('이모지만 있으면 2', () => {
    expect(laughLevel('😂')).toBe(2);
  });
});

describe('꼼톡 말 효과', () => {
  it('ㅋ·ㅎ 하나부터 웃음', () => {
    expect(effectFor('ㅋ')).toBe('laugh');
    expect(effectFor('ㅋㅋ')).toBe('laugh');
    expect(effectFor('진짜ㅋㅋㅋㅋ')).toBe('laugh');
    expect(effectFor('ㅎ')).toBe('laugh');
    expect(effectFor('고마워ㅎ')).toBe('laugh');
    expect(effectFor('응ㅎㅎ')).toBe('laugh');
    expect(effectFor('ㅎㅎㅎ')).toBe('laugh');
    expect(effectFor('😂')).toBe('laugh');
  });
  it('완성된 글자 속 ㅎ 소리(하·호)는 웃음 아님', () => {
    expect(effectFor('하이')).toBeNull();
    expect(effectFor('호호 불어')).toBeNull();
  });
  it('사랑해는 꽃잎 — ㅋ 가 섞여도', () => {
    expect(effectFor('사랑해')).toBe('love');
    expect(effectFor('사랑해ㅋㅋ')).toBe('love');
    expect(effectFor('❤️')).toBe('love');
  });
  it('축하·생일', () => {
    expect(effectFor('생일 축하해ㅋㅋ')).toBe('party');
    expect(effectFor('🎉')).toBe('party');
  });
  it('눈 오는 말', () => {
    for (const t of ['눈와', '눈 와', '눈 와!!', '눈 왔어', '눈 온다', '눈온다', '눈 오네', '밖에 눈 내려', '첫눈이다', '겨울이야', '❄️', '눈 와ㅋㅋ']) {
      expect(effectFor(t), t).toBe('snow');
    }
  });
  it('눈(얼굴)·오른쪽은 눈 아님', () => {
    expect(effectFor('눈 오른쪽이 아파')).toBeNull();
    expect(effectFor('눈 오늘 부었어')).toBeNull();
    expect(effectFor('화이트 와인')).toBeNull();
  });
  it('뽀뽀·쪽', () => {
    expect(effectFor('뽀뽀')).toBe('kiss');
    expect(effectFor('쪽')).toBe('kiss');
    expect(effectFor('쪽쪽')).toBe('kiss');
    expect(effectFor('쪽ㅋㅋ')).toBe('kiss');
    expect(effectFor('잘자 쪽!')).toBe('kiss');
  });
  it('이쪽·저쪽·쪽지는 뽀뽀 아님', () => {
    expect(effectFor('이쪽으로 와')).toBeNull();
    expect(effectFor('쪽지 남겼어')).toBeNull();
  });
  it('빈 말', () => {
    expect(effectFor('')).toBeNull();
    expect(effectFor(undefined)).toBeNull();
    expect(effectFor('밥 먹었어?')).toBeNull();
  });
});
