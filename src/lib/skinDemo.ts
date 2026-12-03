// 피부 일지 연습 모드(?practice=1) — Aside 같은 검수자가 PIN·실제 기록 없이 화면을 끝까지 눌러 볼 수 있게.
//   서버(/api/skin/*)에 아무것도 묻지도 쓰지도 않는다. 기록은 이 탭 메모리에만, 새로고침하면 처음으로.
//   보이는 숫자·메모·사진은 전부 지어낸 예시다(꼼이 실제 기록 아님).
import { addDaysIso, sevOf, type MemoSlot, type SkinLog } from './skinTypes';
import { practiceAsViewer } from './practice';
import { demoAs, isDemo } from './demo';
import { patchFromProposals, type ApplyItem, type ChatSummary, type MemoryCandidate, type Proposal } from './skinChatSummary';
import { emptyPlan, sanitizePlan, type SkinPlan } from './skinPlan';

const kst = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const add = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

function demoLogs(): Record<string, SkinLog> {
  const today = kst();
  const out: Record<string, SkinLog> = {};
  for (let i = -24; i <= -1; i++) {
    const date = add(today, i);
    if (i % 6 === 0) continue;                          // 가끔 빈 날
    const missed = i % 7 === -3;
    const prevMissed = (i - 1) % 7 === -3;
    const period = i >= -12 && i <= -8;
    const wheals = prevMissed ? 3 : period ? 2 : i % 3 === 0 ? 1 : 0;
    const itch = prevMissed ? 3 : period ? 2 : i % 2 === 0 ? 1 : 0;
    const at = new Date(Date.parse(date + 'T12:30:00Z')).toISOString();
    // 최근 1주는 새 점수(가려움·붉어짐 0~10, 메모 네 칸), 그 전은 예전 점수(팽진·가려움 0~3) — 둘 다 보이게
    const fresh = i >= -7;
    const itch10 = fresh ? (prevMissed ? 8 : period ? 6 : i % 2 === 0 ? 3 : 1) : null;
    const redness = fresh ? (prevMissed ? 7 : period ? 5 : i % 3 === 0 ? 2 : 1) : null;
    out[date] = {
      date, wheals: fresh ? null : wheals, itch: fresh ? null : itch, uas: fresh ? null : wheals + itch,
      itch10, redness, sev: fresh ? Math.max(itch10!, redness!) : Math.round((itch * 10) / 3),
      memos: fresh
        ? { morning: i === -1 ? '예시 — 일어나니 팔이 살짝 붉었어요' : '', noon: '', evening: prevMissed ? '예시 — 퇴근길 손바닥이 뜨거웠어요' : '', night: i % 2 === 0 ? '예시 — 샤워 뒤 조금 가려움' : '' }
        : { morning: '', noon: '', evening: '', night: '' },
      meds: [{ name: '항히스타민(예시)', dose: null, time: missed ? null : '22:00', status: missed ? 'missed' : 'taken' }],
      episodes: wheals >= 2 ? [{ start: '19:40', durMin: 90, areas: ['손·손바닥', '팔'], over24h: false, bruiseLike: false }] : [],
      angioedema: null, trace: wheals >= 2 ? '흔적 없음' : null,
      triggers: prevMissed ? ['약 거름', '더위·열감'] : i % 4 === 0 ? ['땀'] : [],
      foods: i % 5 === 0 ? [{ t: '12:30', text: '예시 점심 — 비빔국수' }] : [],
      sleepH: prevMissed ? 4.5 : 7, wakeItch: prevMissed ? true : false, waterMl: 1250, stress: prevMissed ? 6 : 3,
      cycleDay: period ? i + 13 : null, period: period ? true : null, newProducts: [], photos: [],
      note: i === -2 ? '예시 메모 — 연습 모드에서만 보이는 지어낸 기록이에요.' : '',
      env: null, source: 'app', createdAt: at, updatedAt: at,
    };
  }
  return out;
}

const store = { logs: demoLogs(), photos: {} as Record<string, { id: string; url: string; t: string | null; slot?: MemoSlot | null }[]>, partnerAlert: false,
  intake: { '1.1': '30대', '2.4': '6' } as Record<string, string | string[]>, role: 'kkomi' as 'kkomi' | 'viewer',
  summaries: {} as Record<string, ChatSummary>, plan: emptyPlan() as SkinPlan };

// 연습 모드 상담 정리 예시(지어낸 것) — 약 용량 고치기·일지와 다를 때·날짜 고르기·짐작을 다 보여 주게
const P = (p: Partial<Proposal> & Pick<Proposal, 'field' | 'label' | 'evidence'>): Proposal => ({
  date: null, num: null, bool: null, text: null, list: [], med: null, episode: null, food: null, angio: null, certain: true, ...p,
});
function sampleSummary(date: string): ChatSummary {
  return {
    date, status: 'draft', createdAt: new Date().toISOString(), msgCount: 6,
    key: ['예시 — 어젯밤 항히스타민을 늦게 먹고 오늘 아침 손바닥이 가려웠다는 이야기', '술 마신 다음날 더 올라오는지 같이 살펴봄'],
    facts: ['어젯밤 항히스타민 3알을 밤 11시에 먹음', '저녁에 맥주 한 캔', '잠은 5시간 반쯤'],
    worries: ['약을 늦게 먹으면 다음날 더 심해지는지'],
    plans: ['일주일 동안 술 마신 날을 「의심 가는 것」에 꼭 적어 보기', '다음 진료 때 약 먹는 시간 물어보기'],
    claudeNotes: ['약 먹는 시간·양은 의사와 상의하라고 안내함'],
    proposals: [
      P({ field: 'meds', date: addDaysIso(date, -1), label: '약 — 항히스타민 · 3알 · 23:00 · 늦게', evidence: '어젯밤 11시에 3알 먹었어', med: { name: '항히스타민', dose: '3알', time: '23:00', status: 'late' } }),
      P({ field: 'triggers', date, label: '의심 가는 것 — 술', evidence: '저녁에 맥주 한 캔 마셨어', list: ['술'] }),
      P({ field: 'sleepH', date: null, label: '잠 — 5.5시간', evidence: '다섯 시간 반쯤 잔 것 같아', num: 5.5, certain: false }),
      P({ field: 'itch10', date, label: '가려움 — 6 / 10', evidence: '오늘 가려움은 6 정도였어', num: 6 }),
      P({ field: 'note', date, label: '메모 — 아침 · 손바닥이 가려워서 일어남', evidence: '아침에 손바닥 가려워서 깼어', text: '손바닥이 가려워서 일어남', slot: 'morning' }),
    ],
    memory: [
      { kind: 'plan', text: '일주일 동안 술 마신 날을 적어서 다음날 점수와 비교해 보기로 함' },
      { kind: 'todo', text: '다음 진료 때 약 먹는 시간을 물어보기로 함' },
    ],
  };
}

export const demo = {
  // ?practice=1&view=1 이면 보기 전용(우댕 폰)으로 흉내
  session() {
    store.role = practiceAsViewer() || (isDemo() && demoAs() === '우댕') ? 'viewer' : 'kkomi';
    return { configured: true, authed: true, role: store.role };
  },
  logs(from: string, to: string): SkinLog[] {
    return Object.values(store.logs).filter((l) => l.date >= from && l.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  },
  save(log: Partial<SkinLog> & { date: string }): SkinLog {
    const now = new Date().toISOString();
    const prev = store.logs[log.date];
    const next = { ...(prev ?? {}), ...log, updatedAt: now, createdAt: prev?.createdAt ?? now } as SkinLog;
    next.uas = next.wheals != null && next.itch != null ? next.wheals + next.itch : null;
    next.sev = sevOf(next);
    store.logs[log.date] = next;
    return next;
  },
  photos(date: string) { return store.photos[date] ?? []; },
  addPhoto(date: string, file: Blob, slot?: MemoSlot) {
    const p = { id: 'demo-' + Date.now(), url: URL.createObjectURL(file), t: new Date().toISOString(), slot: slot ?? null };
    store.photos[date] = [...(store.photos[date] ?? []), p];
    return p;
  },
  deletePhoto(date: string, id: string) { store.photos[date] = (store.photos[date] ?? []).filter((p) => p.id !== id); },
  settings() { return { partnerAlert: store.partnerAlert }; },
  setSettings(v: boolean) { store.partnerAlert = v; },
  plan(): SkinPlan { return { ...store.plan }; },
  setPlan(p: SkinPlan) { store.plan = { ...sanitizePlan(p), updatedAt: new Date().toISOString() }; return store.plan.updatedAt!; },
  intake() { return { ...store.intake }; },
  setIntake(id: string, value: string | string[] | null) { if (value === null) delete store.intake[id]; else store.intake[id] = value; },
  chatSummary(date: string): ChatSummary | null { return store.summaries[date] ?? null; },
  makeChatSummary(date: string) {
    store.summaries[date] = sampleSummary(date);
    return { summary: store.summaries[date], logs: [store.logs[date]].filter(Boolean) };
  },
  applyChatSummary(date: string, items: ApplyItem[], memory: MemoryCandidate[] = []) {
    for (const d of new Set(items.map((i) => i.proposal.date!))) {
      const prev = store.logs[d] ?? ({ date: d, meds: [], episodes: [], triggers: [], foods: [], newProducts: [], photos: [], note: '' } as unknown as SkinLog);
      demo.save({ ...(patchFromProposals(prev, items.filter((i) => i.proposal.date === d)) as Partial<SkinLog>), date: d });
    }
    if (store.summaries[date]) store.summaries[date] = { ...store.summaries[date], status: 'applied', appliedAt: new Date().toISOString(), appliedItems: items, appliedMemory: memory };
  },
  chatReply: '연습 모드라 실제 Claude에게는 보내지 않았어요.\n\n실제로는 여기서 Anthropic이 만든 AI Claude가 꼼이 기록 30일치(점수·약·생리·의심 요인·메모)를 보고, 날짜를 짚어 가며 답해요. 진단이나 약 변경은 하지 않고, 입술·혀가 붓거나 숨이 차면 119부터 안내해요.',
};
