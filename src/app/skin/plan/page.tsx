'use client';
// 꿀닥터 새 단장 고르기(2026-12-03) — 꼼이가 개편안 12개를 「하자·보류·빼자」로 고르고 질문 3개에 답한다. 누르면 바로 저장.
// 우댕 「꼬미가 카톡에서 확인할 수 있게 해줄래? 거기서 입력하면 나한테는 안 오나?」 → ②(꿀닥터 PIN 안 페이지) 고름.
// 카톡 링크로 열어도(앱 로그인 없음) 꿀닥터 PIN 만 넣으면 된다. 우댕 폰(보기 전용)은 꼼이가 고른 것을 보기만.
// 모양은 꿀닥터 화면 토큰(sd-*)만 쓴다(연결용 화면, 새 디자인 없음).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import SkinScreen from '@/components/skin/SkinScreen';
import SkinPinGate from '@/components/skin/SkinPinGate';
import { appUserName, fetchSkinPlan, saveSkinPlan, skinLogin, type SkinRole } from '@/lib/skinClient';
import { PLAN_ITEMS, PLAN_Q2_CHOICES, PLAN_Q3_CHOICES, emptyPlan, type PlanPick, type SkinPlan } from '@/lib/skinPlan';

const PICKS: { id: PlanPick; label: string }[] = [
  { id: 'go', label: '하자' },
  { id: 'hold', label: '보류' },
  { id: 'drop', label: '빼자' },
];
const DOCTOR = '/emo/kkuldaeng/doctor/walk-still.webp';

type Gate = 'loading' | 'locked' | 'open';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const timeText = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

function Choice({ on, label, disabled, onClick }: { on: boolean; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
      className="min-h-[44px] px-4 rounded-full text-[15px] font-bold transition-colors disabled:cursor-default"
      style={on
        ? { background: 'var(--sd-rel)', color: '#fff' }
        : { background: 'var(--sd-surface-2)', color: 'var(--sd-ink)', border: '1px solid var(--sd-line)', opacity: disabled ? 0.7 : 1 }}>
      {label}
    </button>
  );
}

function Note({ value, placeholder, disabled, onChange, rows = 2 }: {
  value: string; placeholder: string; disabled: boolean; onChange: (v: string) => void; rows?: number;
}) {
  return (
    <textarea value={value} placeholder={disabled ? '' : placeholder} readOnly={disabled} rows={rows}
      onChange={(e) => onChange(e.target.value)}
      className="w-full mt-3 px-4 py-3 rounded-2xl text-[16px] leading-relaxed resize-none outline-none focus:ring-2"
      style={{ background: 'var(--sd-surface-2)', color: 'var(--sd-ink)', border: '1px solid var(--sd-line)' }} />
  );
}

export default function SkinPlanPage() {
  const router = useRouter();
  const [gate, setGate] = useState<Gate>('loading');
  const [pinStatus, setPinStatus] = useState<'idle' | 'checking' | 'bad' | 'locked'>('idle');
  const [role, setRole] = useState<SkinRole | null>(null);
  const [plan, setPlan] = useState<SkinPlan>(emptyPlan);
  const [save, setSave] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<string | undefined>();
  const [openNote, setOpenNote] = useState<Record<string, boolean>>({});
  const readOnly = role !== 'kkomi';
  const latest = useRef(plan);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);

  const load = useCallback(async () => {
    const r = await fetchSkinPlan().catch(() => null);
    if (!r) { setGate('locked'); return; }
    setRole(r.role);
    setPlan(r.plan);
    latest.current = r.plan;
    setSavedAt(r.plan.updatedAt);
    setGate('open');
  }, []);

  useEffect(() => { void load(); }, [load]);

  const flush = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (!dirty.current) return;
    dirty.current = false;
    setSave('saving');
    const at = await saveSkinPlan(latest.current).catch(() => null);
    if (at) { setSave('saved'); setSavedAt(at); }
    else { dirty.current = true; setSave('error'); }
  }, []);

  // 화면을 떠날 때 남은 변경 저장
  useEffect(() => () => { if (dirty.current) void saveSkinPlan(latest.current); }, []);

  const update = (patch: Partial<SkinPlan>) => {
    if (readOnly) return;
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setPlan(next);
    dirty.current = true;
    setSave('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 700);
  };

  const onPin = async (pin: string) => {
    setPinStatus('checking');
    const r = await skinLogin(pin, appUserName());
    if (r === 'ok') { setPinStatus('idle'); await load(); }
    else setPinStatus(r === 'locked' ? 'locked' : 'bad');
  };

  if (gate === 'loading') return <SkinScreen><div className="p-10 text-center" style={{ color: 'var(--sd-muted)' }}>여는 중…</div></SkinScreen>;
  if (gate === 'locked') return <SkinScreen><SkinPinGate status={pinStatus} onSubmit={onPin} /></SkinScreen>;

  const pickedCount = PLAN_ITEMS.filter((i) => plan.picks[i.id]).length;
  const setPick = (id: string, v: PlanPick) => update({ picks: { ...latest.current.picks, [id]: v } });
  const setNote = (id: string, v: string) => update({ notes: { ...latest.current.notes, [id]: v } });
  const toggleQ2 = (c: string) => {
    const cur = latest.current.q2;
    const next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c].slice(-2);
    update({ q2: next });
  };

  return (
    <SkinScreen>
      <div className="max-w-md mx-auto flex flex-col min-h-full">
        <div className="flex items-center p-4 sticky top-0 z-20 backdrop-blur-md border-b"
          style={{ background: 'color-mix(in srgb, var(--sd-card-solid) 90%, transparent)', borderColor: 'var(--sd-line)' }}>
          <button onClick={() => { void flush().then(() => router.push('/skin')); }} className="p-2 -ml-2 mr-2" aria-label="꿀닥터로 돌아가기">
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-lg font-bold tracking-tight">꿀닥터 새 단장 고르기</h1>
        </div>

        <div className="p-4 space-y-4 pb-36">
          <div className="sd-card p-5 flex gap-4 items-center" style={{ background: 'var(--sd-card-solid)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DOCTOR} alt="" className="w-20 h-20 object-contain shrink-0" />
            <div className="min-w-0">
              <p className="text-[16px] font-bold leading-snug">꼼이가 고른 대로 바꿀게요</p>
              <p className="text-[14px] mt-1 leading-relaxed" style={{ color: 'var(--sd-muted)' }}>
                {readOnly
                  ? '보기 전용이에요 — 꼼이가 고른 것과 답이 여기 보여요.'
                  : '꿀닥터 쓰는 모습을 보고 바꿀 만한 것 12가지를 골랐어요. 「하자·보류·빼자」만 눌러 주면 돼요. 누르는 대로 바로 저장돼요.'}
              </p>
            </div>
          </div>

          <div className="sd-card sd-card--quiet p-5">
            <p className="text-[13px] font-bold mb-2" style={{ color: 'var(--sd-muted)' }}>지금 꿀닥터 쓰는 모습 (최근 6주)</p>
            <ul className="space-y-1.5 text-[15px] leading-relaxed">
              <li>· 44일 중 43일 기록했어요. 하루에 4~5번 나눠 저장해요.</li>
              <li>· 메모·약·가려움 칸을 가장 많이 쓰고, 물·스트레스 칸은 거의 안 써요.</li>
              <li>· 상담은 100번 가까이, 답은 평균 600자쯤이에요.</li>
            </ul>
          </div>

          <h2 className="text-[17px] font-bold pt-2 px-1">먼저 세 가지만 물어볼게요</h2>

          <div className="sd-card p-5" style={{ background: 'var(--sd-card-solid)' }}>
            <p className="text-[16px] font-bold leading-snug">1. 11월 28일 피부과에서 들은 진단을 들은 말 그대로 적어 주세요</p>
            <p className="text-[13px] mt-1" style={{ color: 'var(--sd-muted)' }}>꿀닥터가 이 말 그대로 기억하고, 「11/28에 들은 말」이라고 날짜를 붙여 둬요.</p>
            <Note value={plan.q1} placeholder="예: ○○○○이라고 들었어요" disabled={readOnly} onChange={(v) => update({ q1: v })} />
          </div>

          <div className="sd-card p-5" style={{ background: 'var(--sd-card-solid)' }}>
            <p className="text-[16px] font-bold leading-snug">2. 매일 꼭 남기고 싶은 건 뭐예요? 두 개만 골라 주세요</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {PLAN_Q2_CHOICES.map((c) => (
                <Choice key={c} on={plan.q2.includes(c)} label={c} disabled={readOnly} onClick={() => toggleQ2(c)} />
              ))}
            </div>
            <Note value={plan.q2note} placeholder="더 하고 싶은 말이 있으면(선택)" disabled={readOnly} onChange={(v) => update({ q2note: v })} rows={1} />
          </div>

          <div className="sd-card p-5" style={{ background: 'var(--sd-card-solid)' }}>
            <p className="text-[16px] font-bold leading-snug">3. 물·스트레스·수면·두드러기 칸을 「더보기」 안으로 접어도 괜찮아요?</p>
            <p className="text-[13px] mt-1" style={{ color: 'var(--sd-muted)' }}>지워지는 건 아니고, 지난 기록도 그대로예요.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {PLAN_Q3_CHOICES.map((c) => (
                <Choice key={c.id} on={plan.q3 === c.id} label={c.label} disabled={readOnly} onClick={() => update({ q3: c.id })} />
              ))}
            </div>
            <Note value={plan.q3note} placeholder="남겨 둘 칸이 있으면 적어 주세요(선택)" disabled={readOnly} onChange={(v) => update({ q3note: v })} rows={1} />
          </div>

          <div className="flex items-end justify-between pt-2 px-1">
            <h2 className="text-[17px] font-bold">바꿀 것 12가지</h2>
            <span className="text-[14px] font-bold" style={{ color: 'var(--sd-muted)' }}>{pickedCount}/12 골랐어요</span>
          </div>

          {PLAN_ITEMS.map((it, n) => {
            const note = plan.notes[it.id] ?? '';
            const showNote = openNote[it.id] || !!note;
            return (
              <div key={it.id} className="sd-card p-5" style={{ background: 'var(--sd-card-solid)' }}>
                <p className="text-[16px] font-bold leading-snug">{n + 1}. {it.title}</p>
                <p className="text-[15px] mt-2 leading-relaxed">{it.what}</p>
                <p className="text-[13px] mt-2 leading-relaxed" style={{ color: 'var(--sd-muted)' }}>조심할 점 · {it.care}</p>
                <div className="flex flex-wrap items-center gap-2 mt-4">
                  {PICKS.map((p) => (
                    <Choice key={p.id} on={plan.picks[it.id] === p.id} label={p.label} disabled={readOnly} onClick={() => setPick(it.id, p.id)} />
                  ))}
                  {!readOnly && !showNote && (
                    <button type="button" onClick={() => setOpenNote((o) => ({ ...o, [it.id]: true }))}
                      className="min-h-[44px] px-3 text-[14px] font-bold underline underline-offset-4" style={{ color: 'var(--sd-muted)' }}>
                      메모 남기기
                    </button>
                  )}
                </div>
                {showNote && <Note value={note} placeholder="이렇게 해 줬으면 좋겠어요…" disabled={readOnly} onChange={(v) => setNote(it.id, v)} />}
              </div>
            );
          })}

          <div className="sd-card p-5" style={{ background: 'var(--sd-card-solid)' }}>
            <p className="text-[16px] font-bold leading-snug">더 바라는 게 있으면 적어 주세요</p>
            <p className="text-[13px] mt-1" style={{ color: 'var(--sd-muted)' }}>불편했던 것, 새로 있었으면 하는 것 뭐든 좋아요.</p>
            <Note value={plan.extra} placeholder="자유롭게 적어 주세요" disabled={readOnly} onChange={(v) => update({ extra: v })} rows={4} />
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 z-30 flex justify-center pointer-events-none" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}>
        <div role="status" className="pointer-events-auto px-4 py-2.5 rounded-full text-[14px] font-bold shadow-lg flex items-center gap-2"
          style={{ background: save === 'error' ? 'var(--sd-crit)' : 'var(--sd-ink)', color: save === 'error' ? '#fff' : 'var(--sd-card-solid)' }}>
          {readOnly
            ? (savedAt ? `꼼이가 마지막으로 고친 때 · ${timeText(savedAt)}` : '꼼이가 아직 안 골랐어요')
            : save === 'saving' ? '저장 중…'
            : save === 'error' ? <>저장 못 했어요 <button type="button" onClick={() => { void flush(); }} className="underline underline-offset-2">다시 저장</button></>
            : savedAt ? `저장했어요 ✓ ${timeText(savedAt)}` : '누르면 바로 저장돼요'}
        </div>
      </div>
    </SkinScreen>
  );
}
