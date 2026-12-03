// 꿀닥터 새 단장 고르기(2026-12-03) — 꼼이가 개편안 12개를 「하자·보류·빼자」로 고르고 질문 3개에 답하는 곳.
// 우댕 「꼬미가 카톡에서 확인할 수 있게… 거기서 입력하면 나한테는 안 오나?」 → 꿀닥터 PIN 안 페이지(/skin/plan).
// 저장: skin/kkomi/meta/plan (Admin 전용, 규칙상 클라 차단). 꼼이만 쓰고, 우댕(보기 전용)은 읽기만.
// 서버·브라우저 공용(브라우저 의존 없음). 개편안 원문: backups/kkuldoctor-review(GPT 회의, 저장소 밖).

export type PlanPick = 'go' | 'hold' | 'drop';
export type PlanQ3 = 'ok' | 'some' | 'keep';

export interface SkinPlan {
  picks: Record<string, PlanPick>;
  notes: Record<string, string>;
  q1: string;            // 11/28 들은 진단, 들은 말 그대로
  q2: string[];          // 매일 꼭 남길 것(두 개까지)
  q2note: string;
  q3: PlanQ3 | '';
  q3note: string;
  extra: string;         // 하고 싶은 말
  updatedAt?: string;
}

export interface PlanItem { id: string; title: string; what: string; care: string }

// 꼼이 눈높이 말로 다시 씀(GPT 회의안 → 우댕 「쉬운 말로」). 순서 = 먼저 할 것부터.
export const PLAN_ITEMS: PlanItem[] = [
  { id: 'dx', title: '바뀐 진단 반영하기',
    what: '11월 28일에 들은 진단을 「지금 진단 + 들은 날」로 적어 두고, 상담할 때 옛 전제(원인 모를 두드러기, 6주 안내)를 더는 꺼내지 않게 해요.',
    care: '진단은 꼼이가 들은 말 그대로 적어야 해요 → 위 질문 1번 답을 받고 시작해요.' },
  { id: 'form', title: '하루 기록 화면 줄이기',
    what: '거의 안 쓰는 칸(물·스트레스·수면·붓기·두드러기 시각)은 「더보기」 안으로 접고, 메모·약·사진·점수가 먼저 보이게 해요. 지난 기록은 그대로 남아요.',
    care: '새 칸을 많이 넣으면 다시 설문지처럼 돼요 → 꼼이가 고른 칸만 넣어요.' },
  { id: 'score', title: '분석에서 가려움·붉어짐 따로 보기',
    what: '지금은 둘을 합친 「하루 점수」 하나라 무엇이 달라졌는지 안 보여요. 둘을 따로 그리고, 11월 28일에 표시선을 그어요.',
    care: '음식·약 비교에는 「같이 적힌 것이지 원인은 아니에요」와 날 수를 늘 붙여요. 힘든 날 알림도 이 점수를 써서 같이 바꿔요.' },
  { id: 'memory', title: '상담 기억 정리',
    what: '꿀닥터가 기억하는 게 130개 넘게 쌓였어요(비슷한 것도 겹쳐요). 「지금 / 옛 정보」로 나누고, 꼼이가 보고 지울 수 있는 화면을 만들어요.',
    care: '옛 진단은 지우지 않고 「바뀜」으로만 표시해요. 실수로 지운 건 되살릴 수 있게 해요.' },
  { id: 'short', title: '상담 답 짧게',
    what: '지금 답이 평균 600자쯤이에요. 첫 줄에 결론, 근거 한두 줄, 확인할 것 하나만 먼저 보이고 「자세히」를 누르면 더 나와요.',
    care: '병원에 바로 가야 하는 급한 안내는 길이와 상관없이 그대로 다 보여요.' },
  { id: 'quick', title: '빠른 기록 단추',
    what: '꼼이는 하루에 4~5번 나눠 저장하고, 열에 셋은 다음 날 채워요. 메모·사진·약을 20~30초 안에 한 번에 저장하는 단추와 「어제 것 채우기」를 만들어요.',
    care: '지금 자세히 적는 화면과 겹치지 않게 해요.' },
  { id: 'report', title: '병원 갈 때 보여 줄 한 장',
    what: '지금 진단·기간·증상 흐름·약과 화장품 바뀐 날·대표 사진·의사에게 물을 것을 한 장에 모아요.',
    care: '사적인 메모·상담 원문은 기본으로 빼고, 넣을지는 꼼이가 골라요.' },
  { id: 'cost', title: '상담 비용 줄이기',
    what: '지금은 상담할 때마다 5월부터 기록 전체를 보내요. 평소엔 최근 2주 + 지금 기억만 보내고, 「지난달」을 물을 때만 더 보내요.',
    care: '오래된 기록이 필요한 질문에서 놓칠 수 있어서, 바꾸기 전후를 20번씩 비교해 보고 정해요.' },
  { id: 'photo', title: '같은 구도로 사진 찍기 안내',
    what: '같은 자리·같은 빛으로 찍으면 진료 때 나란히 비교하기 쉬워요. 날마다 대표 사진 한 장을 고를 수 있게 해요.',
    care: '사진이 부담이 되지 않게 언제나 선택이에요.' },
  { id: 'alert', title: '힘든 날 우댕 알림 바꾸기',
    what: '스위치를 한 번도 안 켰어요. 숨기거나, 점수로 자동으로 가는 대신 꼼이가 직접 누르는 「연락 부탁」 단추로 바꿔요.',
    care: '사실은 자동 알림이 좋으면 메모에 적어 주세요.' },
  { id: 'intake', title: '초진 설문 접기',
    what: '86문항 초진 설문은 접고, 진단·약·검사·의사가 말한 것만 고쳐 적는 칸으로 바꿔요.',
    care: '의사가 원하는 항목을 빠뜨리지 않게 확인해요.' },
  { id: 'privacy', title: '사생활 정리',
    what: '상담할 때 꿀닥터 뒤의 AI 회사(Anthropic)에 무엇이 가는지 안내, 매일 백업 메일에 담기는 범위와 보관 기간, 「나만 보기」 칸, 내보내기·지우기를 정리해요.',
    care: '지금은 우댕도 다 볼 수 있어요. 어디까지 할지는 꼼이 뜻대로 정해요.' },
];

export const PLAN_Q2_CHOICES = ['붉어짐', '불편감(가려움·화끈거림 등)', '약', '사진'] as const;
export const PLAN_Q3_CHOICES: { id: PlanQ3; label: string }[] = [
  { id: 'ok', label: '접어도 괜찮아요' },
  { id: 'some', label: '몇 개는 남겨 줘요' },
  { id: 'keep', label: '그대로 둬요' },
];

export const PLAN_IDS = new Set(PLAN_ITEMS.map((i) => i.id));
const PICKS = new Set<PlanPick>(['go', 'hold', 'drop']);
const Q3S = new Set<string>(PLAN_Q3_CHOICES.map((c) => c.id));
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');

export const emptyPlan = (): SkinPlan => ({ picks: {}, notes: {}, q1: '', q2: [], q2note: '', q3: '', q3note: '', extra: '' });

// 서버가 받기 전에 정리 — 아는 칸·값만, 글자 수 제한
export function sanitizePlan(raw: unknown): SkinPlan {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const picks: Record<string, PlanPick> = {};
  const notes: Record<string, string> = {};
  const rp = (b.picks && typeof b.picks === 'object' ? b.picks : {}) as Record<string, unknown>;
  const rn = (b.notes && typeof b.notes === 'object' ? b.notes : {}) as Record<string, unknown>;
  for (const id of PLAN_IDS) {
    if (PICKS.has(rp[id] as PlanPick)) picks[id] = rp[id] as PlanPick;
    const n = clip(rn[id], 600).trim();
    if (n) notes[id] = n;
  }
  const q2 = Array.isArray(b.q2) ? b.q2.filter((x): x is string => (PLAN_Q2_CHOICES as readonly string[]).includes(x as string)).slice(0, 2) : [];
  return {
    picks, notes,
    q1: clip(b.q1, 300),
    q2, q2note: clip(b.q2note, 300),
    q3: Q3S.has(b.q3 as string) ? (b.q3 as PlanQ3) : '',
    q3note: clip(b.q3note, 300),
    extra: clip(b.extra, 1500),
  };
}
