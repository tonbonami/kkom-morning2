// 에어코리아 「내일 예보」 전국 문장에서 **수도권 한 줄**만 뽑는다 — 홈 날씨·미세먼지 카드(2026-11-30 피클 검수 #4).
// 문제: 요약 등급은 「보통 예상」인데 본문엔 「다만, 수도권은 자정부터 오전까지, …, 전남은 밤에 '나쁨' 수준」 — 홈 카드가
//   전국 문장을 두 줄로 자르면서 수도권 나쁨이 묻혀 내일 아침 마스크를 놓칠 수 있었다.
// 규칙: 「수도권은 〈때〉, … 〈등급〉 수준」 꼴이면 「수도권 〈때 줄임〉 〈등급〉」. 「수도권」·「서울」·「경기」가 「'나쁨'」 묶음에 없으면 null.
//   예) → 「수도권 자정~오전 나쁨」. 때 줄임: 「A부터 B까지」→「A~B」, 「A부터」→「A부터」, 「B까지」 그대로, 「에」 뗌.

const GRADES = ['매우 나쁨', '나쁨'] as const;

function shortWhen(s: string): string {
  const t = s.trim().replace(/에$/, '');
  const m = t.match(/^(.+?)부터\s*(.+?)까지$/);
  if (m) return `${m[1]}~${m[2]}`;
  return t;
}

export function metroTomorrowLine(summary: string | null | undefined): string | null {
  if (!summary) return null;
  // 「…'나쁨' 수준」 묶음 문장 하나씩(「다만,」 뒤)
  for (const sentence of summary.split(/(?<=[.。])\s*/)) {
    const grade = GRADES.find((g) => sentence.includes(`'${g}'`) && /수준|예상/.test(sentence) && sentence.includes('다만'));
    if (!grade) continue;
    const body = sentence.replace(/^.*?다만,?\s*/, '');
    // 지역은 「수도권은 A, 충청권은 B, … 전남은 C '나쁨'」 꼴 — 쉼표로 나눠 수도권(또는 서울·경기) 조각을 찾는다
    const parts = body.split(/,\s*/);
    for (const part of parts) {
      const m = part.match(/^(수도권|서울|경기북부|경기남부|경기)(?:은|는)\s*(.+?)(?:\s*'(?:매우 나쁨|나쁨)'.*)?$/);
      if (m) {
        const when = shortWhen(m[2].replace(/\s*'.*$/, ''));
        return `${m[1] === '수도권' ? '수도권' : m[1]} ${when} ${grade}`.replace(/\s+/g, ' ').trim();
      }
    }
    // 「수도권·강원권은 '나쁨'」처럼 때 없이
    if (/(^|[\s,·])(수도권|서울|경기)/.test(body)) return `수도권 ${grade}`;
  }
  return null;
}
