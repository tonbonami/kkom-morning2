import { describe, expect, it } from 'vitest';
import { extractChatLinks, listChatLinks, searchChatRows, type ChatSearchRow } from '../src/lib/chatSearch';

const row = (id: string, text: string, createdAt: number, extra: Partial<ChatSearchRow> = {}): ChatSearchRow => ({
  id, text, createdAt, from: '꼼이', links: extractChatLinks(text), ...extra,
});

describe('꼼톡 메시지 찾기', () => {
  it('띄어 쓴 낱말이 모두 든 메시지만 최신순으로 찾는다', () => {
    const rows = [
      row('old', '주말 꽃시장 같이 갈까', 100),
      row('miss', '주말엔 집에서 쉬자', 300),
      row('new', '꽃시장 이번 주말에 가자', 200),
    ];
    expect(searchChatRows(rows, '주말 꽃시장', '우댕').map((item) => item.id)).toEqual(['new', 'old']);
  });

  it('한글 대소문자와 괄호를 평범한 글자로 포함 검색한다', () => {
    const rows = [row('mini', '오늘도 (사랑해) ABC', 100)];
    expect(searchChatRows(rows, '사랑해 abc', '우댕').map((item) => item.id)).toEqual(['mini']);
    expect(searchChatRows(rows, '(사랑해)', '우댕').map((item) => item.id)).toEqual(['mini']);
  });

  it('지운 메시지·달력 카드·아직 안 온 상대 타임캡슐을 뺀다', () => {
    const now = 1_000;
    const rows = [
      row('deleted', '비밀', 100, { deleted: true }),
      row('calendar', '비밀', 200, { kind: 'calendar' }),
      row('future-other', '비밀', 2_000, { capsule: true }),
      row('future-mine', '비밀', 2_000, { capsule: true, from: '우댕' }),
      row('normal', '비밀', 300),
    ];
    expect(searchChatRows(rows, '비밀', '우댕', now).map((item) => item.id)).toEqual(['future-mine', 'normal']);
  });

  it('글에서 링크를 뽑고 지운 메시지와 숨은 캡슐 링크는 목록에서 뺀다', () => {
    expect(extractChatLinks('봐 https://naver.com/a). 또 https://example.com/x')).toEqual([
      'https://naver.com/a', 'https://example.com/x',
    ]);
    const rows = [
      row('visible', 'https://naver.com/a', 300),
      row('deleted', 'https://deleted.example', 400, { deleted: true }),
      row('future', 'https://future.example', 2_000, { capsule: true }),
    ];
    expect(listChatLinks(rows, '우댕', 1_000).map((item) => item.url)).toEqual(['https://naver.com/a']);
  });
});
