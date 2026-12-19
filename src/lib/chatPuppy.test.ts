import { describe, expect, it } from 'vitest';
import { puppyFor } from './chatPuppy';

describe('우리 강아지', () => {
  it('꼼이를 부르는 말엔 뜬다', () => {
    for (const t of ['강아지야', '강아지야~', '우리 강아지', '우쭈쭈 강아지', '우리 강아지❤️', '내 강아지', '우리 귀여운 강아지', '아이고 우리 강아지',
      '우쭈쭈 우리 강아지', '귀여운 강아지야', '우리 강아지 최고', '울 강쥐', '강아지야 어디 갔어', '우리 강아지 왔어?'])
      expect(puppyFor(t), t).toBe(true);
  });
  it('진짜 강아지 얘기엔 안 뜬다', () => {
    for (const t of ['옆집 강아지', '강아지 영상 봐', '강아지 귀여워', '강아지', '강아지 키우고 싶다', '우리 강아지가 아파', '강아지 산책 시켰어',
      '그 강아지 이름 뭐야', ''])
      expect(puppyFor(t), t).toBe(false);
  });
});
