'use client';
// 앱 안 1분 설문 — 홈 카드 한 장 + 한 화면에 한 문항씩 넘기는 시트(12/23, 꼼TX 2차를 위한 꼼이 출퇴근 설문).
//  · 문항은 Firestore surveys/{id} 에만(lib/survey.ts). open 이고 for 가 나일 때, 다 끝내기 전까지만 카드가 뜬다.
//  · 한 화면에 하나·누르기 위주·건너뛰기·진행 띠(기관사 꿀됑이 선로를 따라 감) — 회의 안(art/commute/survey) 그대로.
//  · 문항마다 「왜 물어요?」 한 줄(why) — 우댕 12/23 「왜 이걸 묻나. 이런것도 표시해줘야해」.
//  · 답은 넘길 때마다 저장(중간에 닫아도 이어서). 미리보기(?surveyPreview=id)·연습 모드는 저장 안 함.
//  · 홈은 main.z-10 안이라 시트는 body 로 portal(gotcha-home-overlay-portal).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronLeft, X } from 'lucide-react';

import { activeQuestions, useSurvey, type SurveyAnswer } from '@/lib/survey';

const DRIVER = '/emo/kkuldaeng/kkomtx/driver.webp';
const FONT = "system-ui, -apple-system, 'Apple SD Gothic Neo', 'Pretendard', 'Noto Sans KR', sans-serif";
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)]';

export default function SurveyCard({ me, surveyId = 'commute1' }: { me: '우댕' | '꼼이'; surveyId?: string }) {
  const [mounted, setMounted] = useState(false);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    setMounted(true);
    try { setPreview(new URLSearchParams(window.location.search).get('surveyPreview') === surveyId); } catch { /* */ }
  }, [surveyId]);

  const { survey, reply, save } = useSurvey(surveyId, mounted ? me : null, preview);
  const [open, setOpen] = useState(false);

  if (!mounted || !survey) return null;
  const mine = preview || (survey.open && survey.for === me);
  const done = reply?.done === true;
  if (!mine || (done && !open)) return null;
  const started = !!reply && Object.keys(reply.answers).length > 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`mb-4 flex w-full items-center gap-3 rounded-[22px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] p-3 pr-4 text-left shadow-[var(--sd-shadow-card)] transition-transform active:scale-[0.99] ${FOCUS}`}
        style={{ fontFamily: FONT }}
      >
        <img src={DRIVER} alt="" draggable={false} className="h-14 w-14 shrink-0 select-none object-contain" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold leading-snug tracking-[-0.01em] text-[var(--sd-ink)]">{survey.title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-[var(--sd-muted)]">
            {started ? '하던 데서 이어서 해요' : survey.cardSub ?? '1분이면 끝나요 · 누르기만 하면 돼요'}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-[var(--sd-rel-soft)] px-3.5 py-2 text-[14px] font-semibold text-[var(--sd-rel)]">
          {started ? '이어서' : '시작'}
        </span>
      </button>
      {createPortal(
        <SurveySheet
          open={open}
          onClose={() => setOpen(false)}
          title={survey.title}
          intro={survey.intro}
          outro={survey.outro}
          survey={survey}
          initial={reply?.answers ?? {}}
          save={save}
        />,
        document.body,
      )}
    </>
  );
}

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  intro: string;
  outro: string;
  survey: NonNullable<ReturnType<typeof useSurvey>['survey']>;
  initial: Record<string, SurveyAnswer>;
  save: (a: Record<string, SurveyAnswer>, done: boolean) => Promise<boolean>;
};

function SurveySheet({ open, onClose, title, intro, outro, survey, initial, save }: Props) {
  const reduce = useReducedMotion();
  const [answers, setAnswers] = useState<Record<string, SurveyAnswer>>(initial);
  const [step, setStep] = useState(-1); // -1 = 여는 말, qs.length = 끝내는 말
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const advanceRef = useRef<number | null>(null);

  // 열 때마다 저장된 답에서 시작 — 답이 있으면 첫 빈 문항으로
  useEffect(() => {
    if (!open) return;
    setAnswers(initial);
    const qs0 = activeQuestions(survey, initial);
    const first = qs0.findIndex((q) => initial[q.id] === undefined);
    setStep(Object.keys(initial).length ? (first < 0 ? qs0.length - 1 : first) : -1);
    setFailed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; if (advanceRef.current) window.clearTimeout(advanceRef.current); };
  }, [open]);

  const qs = useMemo(() => activeQuestions(survey, answers), [survey, answers]);
  const q = step >= 0 && step < qs.length ? qs[step] : null;
  const cur = q ? answers[q.id] : undefined;
  const list = Array.isArray(cur) ? cur : cur ? [cur] : [];

  useEffect(() => { if (q?.type === 'text') setText(typeof cur === 'string' ? cur : ''); }, [q?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = async (next: Record<string, SurveyAnswer>, to: number) => {
    const qsNext = activeQuestions(survey, next);
    // 앞 답이 바뀌어 더는 묻지 않는 문항의 답은 지운다
    const keep: Record<string, SurveyAnswer> = {};
    for (const x of qsNext) if (next[x.id] !== undefined) keep[x.id] = next[x.id];
    setAnswers(keep);
    const finished = to >= qsNext.length;
    setStep(Math.min(to, qsNext.length));
    const ok = await save(keep, finished);
    setFailed(!ok);
  };

  const pickSingle = (opt: string) => {
    if (!q) return;
    const next = { ...answers, [q.id]: opt };
    setAnswers(next);
    if (advanceRef.current) window.clearTimeout(advanceRef.current);
    advanceRef.current = window.setTimeout(() => { void go(next, step + 1); }, reduce ? 0 : 260);
  };
  const toggleMulti = (opt: string) => {
    if (!q) return;
    const has = list.includes(opt);
    // 「기준은 없어요·잘 모르겠어요·그때그때 달라요·갈아타지 않아요」는 혼자만 — 고르면 나머지를 풀고, 다른 걸 고르면 이것을 푼다(12/23 피클·듀엣)
    const alone = (x: string) => /없어요|모르겠어요|달라요|않아요/.test(x);
    const nextList = has ? list.filter((x) => x !== opt) : alone(opt) ? [opt] : [...list.filter((x) => !alone(x)), opt];
    const next = { ...answers };
    if (nextList.length) next[q.id] = nextList; else delete next[q.id];
    setAnswers(next);
  };
  const skip = () => {
    if (!q) return;
    const next = { ...answers };
    delete next[q.id];
    void go(next, step + 1);
  };

  const progress = qs.length ? Math.max(0, Math.min(1, (step < 0 ? 0 : step) / qs.length)) : 0;
  const canNext = !!q && (q.type === 'text' ? text.trim().length > 0 || !q.required : list.length > 0);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ fontFamily: FONT }}>
          <motion.div
            aria-hidden="true"
            onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 0.44 }} exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.2 }}
            style={{ filter: 'brightness(0)' }}
            className="fixed inset-0 bg-[var(--sd-ink)]"
          />
          <motion.div
            role="dialog" aria-modal="true" aria-label={title}
            initial={reduce ? { opacity: 1 } : { y: '100%' }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={reduce ? { duration: 0 } : { type: 'spring', damping: 34, stiffness: 380, mass: 0.9 }}
            className="relative z-10 flex h-[86vh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[28px] bg-[var(--sd-card-solid)] text-[var(--sd-ink)] shadow-[var(--sd-shadow-card)] supports-[height:100dvh]:h-[86dvh]"
          >
            {/* 머리 — 이전 · 진행 띠(선로 위 기관사) · 닫기 */}
            <div className="shrink-0 px-4 pt-2.5">
              <div className="mx-auto mb-1.5 h-1 w-9 rounded-full bg-[var(--sd-line)]" aria-hidden="true" />
              <div className="flex min-h-[48px] items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(-1, Math.min(s, qs.length) - 1))}
                  disabled={step < 0}
                  aria-label="이전 문항"
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--sd-muted)] disabled:opacity-0 ${FOCUS}`}
                >
                  <ChevronLeft className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
                </button>
                <div className="relative mx-1 h-9 flex-1" aria-hidden="true">
                  <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[var(--sd-line)]" />
                  <motion.div
                    className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[var(--sd-rel)]"
                    animate={{ width: `${progress * 100}%` }}
                    transition={reduce ? { duration: 0 } : { duration: 0.35 }}
                  />
                  <motion.img
                    src={DRIVER} alt="" draggable={false}
                    className="absolute top-1/2 h-8 w-8 -translate-y-1/2 select-none object-contain"
                    animate={{ left: `calc(${progress * 100}% - 16px)` }}
                    transition={reduce ? { duration: 0 } : { duration: 0.35 }}
                  />
                </div>
                <button
                  type="button" onClick={onClose} aria-label="닫기"
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--sd-muted)] ${FOCUS}`}
                >
                  <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              {/* 「3 / 10」 숫자는 안 둔다 — 고른 답에 따라 문항 수가 바뀌어(10→12) 숫자가 튐. 선로 위 기관사만(회의 안) */}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
              {step < 0 && (
                <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                  <img src={DRIVER} alt="" draggable={false} className="h-28 w-28 select-none object-contain" />
                  <h2 className="break-keep text-[20px] font-bold leading-snug tracking-[-0.02em] [text-wrap:balance]">{title}</h2>
                  {intro && <p className="max-w-[300px] whitespace-pre-line text-[15px] leading-relaxed text-[var(--sd-muted)]">{intro}</p>}
                </div>
              )}

              {q && (
                <div className="pt-3">
                  <h2 className="break-keep text-[19px] font-bold leading-snug tracking-[-0.02em] [text-wrap:balance]">{q.text}</h2>
                  {q.why && (
                    <p className="mt-2.5 break-keep rounded-[12px] bg-[var(--sd-surface-2)] px-3 py-2 text-[13px] leading-snug text-[var(--sd-muted)]">
                      <span className="mr-1.5 font-bold text-[var(--sd-rel)]">왜 물어요?</span>{q.why}
                    </p>
                  )}
                  <p className="mt-2 min-h-[20px] text-[13px] leading-snug text-[var(--sd-muted)]">
                    {q.hint ?? (q.type === 'multi' ? '여러 개 골라도 돼요' : '')}
                  </p>
                  {q.type === 'text' ? (
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value.slice(0, 500))}
                      placeholder={q.placeholder ?? '편하게 적어 주세요'}
                      rows={4}
                      className={`mt-4 w-full resize-none rounded-[16px] border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-4 py-3 text-[16px] leading-relaxed text-[var(--sd-ink)] placeholder:text-[var(--sd-faint)] ${FOCUS}`}
                    />
                  ) : (
                    <div className="mt-4 flex flex-col gap-2.5">
                      {(q.options ?? []).map((opt) => {
                        const on = list.includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => (q.type === 'multi' ? toggleMulti(opt) : pickSingle(opt))}
                            aria-pressed={on}
                            className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[16px] border px-4 py-3 text-left text-[16px] font-semibold leading-snug transition-colors active:scale-[0.99] ${FOCUS} ${
                              on
                                ? 'border-[var(--sd-rel)] bg-[var(--sd-rel-soft)] text-[var(--sd-rel)]'
                                : 'border-[var(--sd-line)] bg-[var(--sd-card-solid)] text-[var(--sd-ink)]'
                            }`}
                          >
                            <span className="min-w-0 break-keep">{opt}</span>
                            <span
                              aria-hidden="true"
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center border ${q.type === 'single' ? 'rounded-full' : 'rounded-[7px]'} ${
                                on ? 'border-[var(--sd-rel)] bg-[var(--sd-rel)] text-[var(--sd-card-solid)]' : 'border-[var(--sd-line)]'
                              }`}
                            >
                              {on && <Check className="h-4 w-4" strokeWidth={3} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {step >= qs.length && qs.length > 0 && (
                <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                  <img src={DRIVER} alt="" draggable={false} className="h-28 w-28 select-none object-contain" />
                  <p className="max-w-[300px] whitespace-pre-line text-[17px] font-semibold leading-relaxed">{outro || '고마워요!'}</p>
                </div>
              )}
            </div>

            {/* 아래 단추 */}
            <div className="shrink-0 border-t border-[var(--sd-line)] px-5 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
              {failed && (
                <p className="mb-2 text-center text-[13px] font-medium text-[var(--sd-muted)]">저장이 잠깐 안 됐어요. 인터넷이 이어지면 다시 눌러 주세요.</p>
              )}
              {step < 0 && (
                <button type="button" onClick={() => setStep(0)}
                  className={`min-h-[52px] w-full rounded-[16px] bg-[var(--sd-rel)] text-[16px] font-bold text-[var(--sd-card-solid)] active:scale-[0.99] ${FOCUS}`}>
                  시작할게요
                </button>
              )}
              {q && (
                <div className="flex items-center gap-2">
                  {!q.required && (
                    <button type="button" onClick={skip}
                      className={`min-h-[52px] shrink-0 rounded-[16px] px-4 text-[15px] font-medium text-[var(--sd-muted)] ${FOCUS}`}>
                      건너뛰기
                    </button>
                  )}
                  {(q.type !== 'single' || list.length > 0) && (
                    <button
                      type="button"
                      disabled={!canNext}
                      onClick={() => {
                        const next = { ...answers };
                        if (q.type === 'text') { if (text.trim()) next[q.id] = text.trim(); else delete next[q.id]; }
                        void go(next, step + 1);
                      }}
                      className={`min-h-[52px] flex-1 rounded-[16px] bg-[var(--sd-rel)] text-[16px] font-bold text-[var(--sd-card-solid)] transition-opacity active:scale-[0.99] disabled:opacity-35 ${FOCUS}`}
                    >
                      {step === qs.length - 1 ? '다 했어요' : '다음'}
                    </button>
                  )}
                </div>
              )}
              {step >= qs.length && (
                <button type="button" onClick={onClose}
                  className={`min-h-[52px] w-full rounded-[16px] bg-[var(--sd-rel)] text-[16px] font-bold text-[var(--sd-card-solid)] active:scale-[0.99] ${FOCUS}`}>
                  닫기
                </button>
              )}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
