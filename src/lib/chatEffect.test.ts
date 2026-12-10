import { describe, expect, it } from 'vitest';
import { effectFor, laughLevel, LAUGH_VARIANTS, pickVariant, XMAS_VARIANTS, xmasVariant } from './chatEffect';

describe('판 고르기', () => {
  it('같은 메시지는 늘 같은 판(두 폰이 같게)', () => {
    expect(pickVariant(LAUGH_VARIANTS, 'abc')).toBe(pickVariant(LAUGH_VARIANTS, 'abc'));
  });
  it('바로 앞 판과는 다르게', () => {
    for (const id of ['a', 'b', 'c', 'msg-1', 'msg-2', 'x9']) {
      const first = pickVariant(XMAS_VARIANTS, id);
      expect(pickVariant(XMAS_VARIANTS, id, first)).not.toBe(first);
    }
  });
  it('여러 메시지면 판이 고루 나온다', () => {
    const seen = new Set(Array.from({ length: 40 }, (_, i) => pickVariant(XMAS_VARIANTS, `m${i}`)));
    expect(seen.size).toBe(4);
  });
  it('12월 25일 첫 번째는 눈사람 놀이', () => {
    const xmas = new Date('2026-12-25T10:00:00+09:00');
    expect(xmasVariant('any', null, xmas)).toBe('snowman');
    // 24일 밤 11시(한국)는 아직 아님
    const eve = new Date('2026-12-24T23:00:00+09:00');
    const ids = Array.from({ length: 20 }, (_, i) => `e${i}`);
    expect(ids.some((id) => xmasVariant(id, null, eve) !== 'snowman')).toBe(true);
  });
});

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
    for (const t of ['눈와', '눈 와', '눈 와!!', '눈 왔어', '눈 온다', '눈온다', '눈 오네', '밖에 눈 내려', '첫눈이다', '겨울이야', '❄️', '눈 와ㅋㅋ',
      '눈이다', '와 눈이다!!', '눈이야', '눈이네', '눈사람 만들자', '눈싸움 하자', '눈덩이 던질 거야',
      '눈 엄청 많이 와', '눈이 펑펑 와', '지금 눈 완전 많이 내려', '함박눈이다', '폭설이야']) {
      expect(effectFor(t), t).toBe('snow');
    }
  });
  it('눈(얼굴)·오른쪽은 눈 아님', () => {
    expect(effectFor('눈 오른쪽이 아파')).toBeNull();
    expect(effectFor('눈 오늘 부었어')).toBeNull();
    expect(effectFor('눈이 다 부었어')).toBeNull();
    expect(effectFor('눈이 아파')).toBeNull();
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
  it('크리스마스', () => {
    for (const t of ['크리스마스', '메리 크리스마스', '메리크리스마스!', '화이트 크리스마스', '크리스마스에 눈 왔으면', '성탄절', '산타 왔다', '산타할아버지', '루돌프', '🎄', '🎅', '🤶', '크리스마스ㅋㅋ']) {
      expect(effectFor(t), t).toBe('xmas');
    }
  });
  it('메리·선물·산타페는 크리스마스 아님', () => {
    expect(effectFor('메리 잘 지내?')).toBeNull();
    expect(effectFor('선물 고마워')).toBeNull();
    expect(effectFor('산타페 타고 가')).toBeNull();
  });
  it('까꿍', () => {
    for (const t of ['까꿍', '깍꿍', '꺄꿍', '까~꿍', '까 꿍', '까아꿍', '까까꿍!', '까꿍~ 뭐해?', '까꿍ㅋㅋ', '야 까꿍', '까꿍♡']) {
      expect(effectFor(t), t).toBe('peekaboo');
    }
  });
  it('까꿍 놀이 이야기·까꿍이(이름)·아까 꿍은 까꿍 아님', () => {
    for (const t of ['까꿍 놀이 하자', '까꿍놀이 좋아해', '까꿍이 어디 갔어', '아까 꿍 소리 났어']) {
      expect(effectFor(t), t).toBeNull();
    }
  });
  it('비', () => {
    for (const t of ['비온다', '비 온다', '비와', '비 와', '비와요~', '비가 와', '비가 온다', '비 오네', '비 오는 중', '비 내려', '비 쏟아져',
      '밖에 비 와', '오늘비와', '지금 비와ㅠ', '갑자기 비가 쏟아져', '비 왔어', '소나기', '장마 시작', '☔']) {
      expect(effectFor(t), t).toBe('rain');
    }
  });
  it('나비와·교통비·비 오면·비 안 와·비와이는 비 아님', () => {
    for (const t of ['나비와 꽃', '교통비 와?', '회비 왔어', '비 오면 말해', '비 안 와', '비와이 노래 좋아', '비밀이야', '비싸']) {
      expect(effectFor(t), t).toBeNull();
    }
  });
  it('사랑해·축하가 먼저', () => {
    expect(effectFor('메리 크리스마스 사랑해')).toBe('love');
  });
  it('빈 말', () => {
    expect(effectFor('')).toBeNull();
    expect(effectFor(undefined)).toBeNull();
    expect(effectFor('밥 먹었어?')).toBeNull();
  });
});
