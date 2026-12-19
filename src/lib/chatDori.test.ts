import { describe, expect, it } from 'vitest';
import { doriFor } from './chatDori';

describe('도리도리', () => {
  it('장난스러운 아니엔 뜬다', () => {
    for (const t of ['도리도리', '도리도리도리', '아니지롱', '싫지롱~', '안 돼용', '안돼용!!', '도리도리~ㅋㅋ', '흥 싫지롱', '메롱 아니지롱', '안 돼용 도리도리',
      '시러용', '절대 안 돼용', '아니징'])
      expect(doriFor(t), t).toBe(true);
  });
  it('다른 말·진짜 거절엔 안 뜬다', () => {
    for (const t of ['도리어', '싫은 건 아니야', '싫어', '안 돼', '아니', '도리도리 하는 아기 영상 봤어', '그건 안 돼요', '도리', ''])
      expect(doriFor(t), t).toBe(false);
  });
});
