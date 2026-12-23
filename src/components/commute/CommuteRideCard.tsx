'use client';
// 출근 갈아타기 카드 — 평소 아침 열차가 떠난 뒤(탔다고 보고) 회사까지 갈아탈 열차를 보여 준다.
// 우댕 12/23(8:19 화면) 「지금은 다음 평내호평 열차가 아니라 갈아탈 열차가 나와야 하는 거 아냐?」
// 모양은 같은 카드 묶음(CommuteCards)의 판단 도우미형: 머리 줄 · 왼쪽 막대 + 할 일 큰 줄 · 근거 줄 · 아래 단추.
// 「지금쯤」은 시간표로 짐작한다(실시간 위치는 서울시 키가 들어오면). 시간표가 없는 칸(1호선 등)은 「약」.
// 12/23 퇴근 갈아타기도 같은 카드(우댕 「퇴근길 갈아타기도 진행해」) — label·head·cur·note·actions 로 바꿔 쓴다.
import type { ReactNode } from 'react';
import { ChevronUp, SlidersHorizontal, TrainFront } from 'lucide-react';
import { fmtMin, type MorningRide } from '@/lib/commute';
import { MissedButton, SwapRow, type SwapInfo } from './CommuteCards';

export function CommuteRideCard({ ride, nowMin, train = '', missedNext = null, onToggle, onOpenSettings, onMissed, swap, label, ariaLabel, head, cur: curIn, note, actions, row }: {
  ride: MorningRide;
  /** 지금(KST, 분 — 초는 소수) */
  nowMin: number;
  /** 탄 열차 시각(예: 7:50) */
  train?: string;
  /** 그 열차를 놓쳤을 때 다음 열차 */
  missedNext?: string | null;
  /** 머리 줄(없으면 「출근길 · 7:50 열차 탔으면」) */
  label?: string;
  ariaLabel?: string;
  /** 큰 줄 자리를 통째로(퇴근 「몇 시까지 나서요」) */
  head?: ReactNode;
  /** 지금 구간(-1 이면 아직 안 떠남 — 짚지 않음). 없으면 시간표로 짐작 */
  cur?: number;
  /** 아래 작은 줄(없으면 「놓쳤으면 다음은 …」) */
  note?: string;
  /** 단추 줄 맨 앞(퇴근 「회사에서 나왔어요」) */
  actions?: ReactNode;
  /** 단추 위 한 줄(퇴근 「6:05에 나왔어요 · 되돌리기」) */
  row?: ReactNode;
  onToggle?: () => void;
  onOpenSettings?: () => void;
  /** 「열차 놓쳤어요」 — 확인 창 뒤 다음 열차로(꼼이 화면만) */
  onMissed?: () => void;
  /** 놓쳐서 바꾼 뒤 되돌리기 줄 */
  swap?: SwapInfo;
}) {
  const { steps } = ride;
  // 지금 타고 있을 구간 — 시간표상 아직 안 내린 첫 구간
  const cur = curIn ?? Math.max(0, steps.findIndex((x) => nowMin < x.arr));
  const last = steps[steps.length - 1];
  const nextStep = steps[cur + 1];
  const t = (m: number, approx: boolean) => `${approx ? '약 ' : ''}${fmtMin(m)}`;

  return (
    <section
      aria-label={ariaLabel ?? '출근길 갈아타기 안내'}
      className="w-full overflow-hidden rounded-[26px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] shadow-[var(--sd-shadow-card)]"
    >
      <div className="px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-medium text-[var(--sd-muted)]">
            <TrainFront className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <span className="truncate">{label ?? `출근길 · ${train} 열차 탔으면`}</span>
          </div>
          <span className="shrink-0 rounded-full bg-[var(--sd-surface-2)] px-2.5 py-1 text-[12px] font-semibold text-[var(--sd-muted)]">
            시간표 기준
          </span>
        </div>

        <div className="mt-2.5 flex items-stretch gap-3">
          <span aria-hidden="true" className="w-[3px] shrink-0 rounded-full bg-[var(--sd-rel)]" />
          <div className="min-w-0 flex-1 space-y-1">
            {head ?? (nextStep ? (
              <>
                <p className="break-keep text-[19px] font-bold leading-snug text-[var(--sd-ink)] tabular-nums">
                  {steps[cur].to}에서{' '}
                  <span className="text-[28px] leading-none tracking-tight">{fmtMin(nextStep.dep)}</span>
                  {nextStep.approx ? '쯤' : ''} 갈아타요
                </p>
                <p className="break-keep text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                  {nextStep.line ? `${nextStep.line} · ` : ''}{nextStep.to} 방향
                  {nextStep.alt !== undefined ? ` · 놓치면 ${fmtMin(nextStep.alt)}` : ''}
                </p>
              </>
            ) : (
              <>
                <p className="break-keep text-[19px] font-bold leading-snug text-[var(--sd-ink)] tabular-nums">
                  {last.to} 도착{' '}
                  <span className="text-[28px] leading-none tracking-tight">{t(ride.end, last.approx)}</span>
                </p>
                <p className="break-keep text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                  {last.line ? `${last.line} 타고 가는 중` : '가는 중'}
                </p>
              </>
            ))}
          </div>
        </div>

        {/* 갈아타는 길 전체 — 지난 구간은 흐리게, 지금 구간은 진하게 */}
        <ol className="mt-3.5 space-y-2 rounded-[16px] bg-[var(--sd-surface-2)] px-3.5 py-3">
          {steps.map((x, i) => {
            const done = i < cur;
            const now = i === cur;
            return (
              <li key={`${x.from}-${i}`} className={`flex items-start gap-2.5 tabular-nums ${done ? 'opacity-45' : ''}`}>
                <span
                  aria-hidden="true"
                  className={`mt-[5px] h-2 w-2 shrink-0 rounded-full ${now ? 'bg-[var(--sd-rel)]' : 'bg-[var(--sd-line)]'}`}
                />
                <div className="min-w-0 flex-1">
                  <p className={`break-keep text-[14px] leading-snug ${now ? 'font-bold text-[var(--sd-ink)]' : 'font-semibold text-[var(--sd-muted)]'}`}>
                    {t(x.dep, x.approx)} {x.from} → {x.to} {fmtMin(x.arr)}
                  </p>
                  <p className="text-[12px] font-medium leading-snug text-[var(--sd-faint)]">
                    {x.line}
                    {x.alt !== undefined ? ` · 놓치면 ${fmtMin(x.alt)}` : ''}
                    {now ? ' · 지금쯤' : ''}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        <p className="mt-2.5 break-keep text-[12.5px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
          {note ?? (
            <>
              {missedNext ? `${train} 열차를 놓쳤으면 다음은 ${missedNext}` : `${train} 열차를 놓쳤으면 시간표를 봐 주세요`}
              {last.approx ? ` · ${last.line || '마지막 구간'}은 짐작 시각` : ''}
            </>
          )}
        </p>

        {swap && <SwapRow swap={swap} />}
        {row}

        {(onOpenSettings || onToggle || onMissed || actions) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {actions}
            {onMissed && <MissedButton onClick={onMissed} />}
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-[14px] px-2.5 text-[13px] font-medium text-[var(--sd-muted)] transition-colors hover:bg-[var(--sd-surface-2)] hover:text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-line)]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                설정
              </button>
            )}
            {onToggle && (
              <button
                type="button"
                onClick={onToggle}
                className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-[14px] px-2.5 text-[13px] font-medium text-[var(--sd-muted)] transition-colors hover:bg-[var(--sd-surface-2)] hover:text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-line)]"
              >
                <ChevronUp className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                접기
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
