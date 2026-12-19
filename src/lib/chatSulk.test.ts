import { describe, expect, it } from 'vitest';
import { sulkFor } from './chatSulk';

describe('삐짐 구조 신호', () => {
  it('감정 한마디엔 감정마다 뜬다', () => {
    const cases: [string, string][] = [
      ['삐졌어', 'sulk'], ['나 삐졌어', 'sulk'], ['흥', 'sulk'], ['흥칫뿡', 'sulk'], ['(삐졌어)', 'sulk'], ['삐졌어용', 'sulk'], ['칫', 'sulk'],
      ['화났어', 'angry'], ['나 화났어!!', 'angry'], ['진짜 화났음', 'angry'],
      ['속상해', 'sad'], ['서운해ㅠㅠ', 'sad'], ['(속상해)', 'sad'], ['오빠한테 서운해', 'sad'], ['흥 속상해', 'sad'], ['섭섭해', 'sad'],
    ];
    for (const [t, m] of cases) expect(sulkFor(t), t).toBe(m);
  });
  it('묻는 말·남 얘기·위로·긴 말엔 안 뜬다', () => {
    for (const t of ['오빠 화났어?', '삐졌다고 했어', '속상했겠다', '화났어?', '흥미롭다', '회사 때문에 속상해', '흥부와 놀부', '안녕', ''])
      expect(sulkFor(t), t).toBe(null);
  });
});
