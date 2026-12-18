import { describe, expect, it } from 'vitest';
import { peekFor } from './chatPeek';
import { arriveFor } from './chatArrive';
import { effectFor } from './chatEffect';

describe('빼꼼·뭐해?', () => {
  it('빼꼼 계열이면 뜬다', () => {
    for (const t of ['빼꼼', '빼꼼~', '빼꼼?', '빼꼼!', '빼꼼빼꼼', '빼꼼 빼꼼', '빼애꼼', '뺴꼼', '빼꼼ㅋㅋ', '빼꼼 ㅎㅎ', '빼꼼 👀', ' 빼꼼~~ ', '빼꼼…'])
      expect(peekFor(t), t).toBe(true);
  });

  it('짧은 뭐해 물음이면 뜬다', () => {
    for (const t of ['뭐해', '뭐해?', '뭐해??', '뭐해용', '뭐해요?', '모해', '머해', '머해~', '뭐행', '뭐하니', '뭐하냐', '뭐하셔?', '뭐함?', '머함',
      '뭐하구 있어', '뭐하고 있어?', '뭐하구있어?', '뭐하는 중?', '뭐 해?', '지금 뭐해?', '뭐해 뭐해', '뭐해뭐해?', '뭐해 ❤️', '뭐해ㅋㅋ'])
      expect(peekFor(t), t).toBe(true);
  });

  it('부르는 말 + 뭐해도 뜬다', () => {
    for (const t of ['꼼이야 뭐해?', '꿀됑아 뭐해', '꿀댕아~ 뭐해?', '자기야 뭐해?', '자기 뭐해', '꼼이 뭐해', '꼼아, 뭐해?', '여보 뭐해', '애기야 지금 뭐해?', '꼼순아 뭐해', '우댕아 뭐하구 있어?'])
      expect(peekFor(t), t).toBe(true);
  });

  it('문장 속·지난 일·앞날 물음엔 안 뜬다', () => {
    for (const t of ['내일 뭐해?', '오늘 뭐해?', '주말에 뭐해', '그거 해서 뭐해', '너 지금 뭐해 보여?', '뭐해도', '뭐해봤자', '뭐해먹지', '뭐 해 먹을까?',
      '빼꼼이', '빼꼼 놀이', '모함', '뭐해서', '뭐했어?', '아까 뭐했어', '뭐하러 가?', '이따 뭐해', '꼼이랑 뭐해?', '뭐', '해', ''])
      expect(peekFor(t), t).toBe(false);
  });

  it('까꿍이 먼저 — 「까꿍~ 뭐해?」는 빼꼼이 아니다', () => {
    expect(peekFor('까꿍~ 뭐해?')).toBe(false);
    expect(effectFor('까꿍~ 뭐해?')).toBe('peekaboo');
  });

  it('웃음보다 먼저 — 「뭐해ㅋㅋ」는 빼꼼(ChatPanel 이 peekFor 를 effectFor 보다 먼저 본다)', () => {
    expect(effectFor('뭐해ㅋㅋ')).toBe('laugh');
    expect(peekFor('뭐해ㅋㅋ')).toBe(true);
  });

  it('꿀됑온다·꼼이온다와 겹치지 않는다', () => {
    for (const t of ['꼼이야 뭐해', '꼼순아 뭐해', '꿀댕아 뭐해?']) expect(arriveFor(t), t).toBeNull();
    for (const t of ['꿀됑온다', '꼼이야', '꿀댕아']) expect(peekFor(t), t).toBe(false);
  });
});
