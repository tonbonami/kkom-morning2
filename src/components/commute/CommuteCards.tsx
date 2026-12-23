'use client';
// 꼼이 출퇴근 열차 카드 — 제미나이 시안 C 「판단 도우미형」(2026-12-22 우댕 「판단 도우미형으로 해」).
// 시안에서 바꾼 것: 안 고른 A·B안·갤러리 뺌, 실시간 분이 추정일 때 「약」(approx), 저녁 「집 앞역 도착 약 …」 줄(homeArrive),
// JSX.Element → React.JSX.Element(React 19 타입 이름). 계산·데이터는 lib/commute.ts, 홈 연결은 CommuteHomeCard.tsx.
// 12/22 시간표(코레일) 붙이며: 저녁 시간표 갈래(「n분 뒤 출발 · 시간표」·집 도착), 시간표 ITX 도 ITX 갈래로, 「시간표보다 n분 늦게 와요」 줄.

import React, { type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  CalendarOff,
  BellRing,
  Car,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  DoorOpen,
  ExternalLink,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  TrainFront,
} from 'lucide-react';

export type CommutePhase = 'morning' | 'evening' | 'off';

export interface TrainSlot {
  time: string;
  kind: 'local' | 'itx';
  minutesLeft?: number;
  stopsAway?: number;
  towards?: string;
  /** 실시간 남은 분이 정거장 수로 짐작한 값일 때(도착 초가 안 온 경우) — 「약」을 붙인다 */
  approx?: boolean;
}

export interface CommuteCardProps {
  phase: CommutePhase;
  source: 'timetable' | 'live';
  liveState?: 'ok' | 'stale' | 'fail';
  updatedAgoSec?: number;
  stationName: string;
  directionLabel: string;
  leaveAt?: string;
  /** 아침 평소 열차를 놓쳤을 때 그 열차 시각 — 「7:50 놓쳤으면 …」 */
  missed?: string;
  driveMin?: number;
  bufferMin?: number;
  target?: TrainSlot;
  later?: TrainSlot[];
  itx?: { time: string; fasterByMin: number } | null;
  collapsed?: boolean;
  collapsedText?: string;
  onToggle?: () => void;
  onOpenItx?: () => void;
  onOpenSettings?: () => void;
  charImg?: string;
  /** 저녁 — 「(집 앞역) 도착 약 18:50」 같은 한 줄(집 앞역을 설정에 넣었을 때만) */
  homeArrive?: string;
  /** 저녁 실시간 — 시간표보다 늦게 오는 분(3분부터). 시간표가 있을 때만 */
  delayMin?: number;
  /** 「3분 전 알림」 단추 — 'off' 맞추기 전, 'on' 맞춤, 'sent' 보냄. 없으면 단추 없음 */
  timerState?: 'off' | 'on' | 'sent';
  onTimer?: () => void;
  /** 「오늘 쉬기」(우댕 12/22 「쉬기 넣어」) — 연차·재택 날 그날 열차 알림 끄기. 없으면 단추 없음 */
  onDayOff?: () => void;
  /** 「열차 놓쳤어요」(우댕 12/23) — 누르면 확인 창 뒤 다음 열차로. 없으면 단추 없음 */
  onMissed?: () => void;
  /** 놓쳐서 바꾼 뒤 — 「7:50 → 8:02 열차로 바꿨어요 · 되돌리기」 */
  swap?: SwapInfo;
}

export interface SwapInfo { from: string; to: string; onUndo: () => void }

/** 놓쳐서 바꾼 열차 한 줄 + 되돌리기(아침 카드·갈아타기 카드 같이 씀) */
export function SwapRow({ swap }: { swap: SwapInfo }): React.JSX.Element {
  return <UndoRow text={`${swap.from} → ${swap.to} 열차로 바꿨어요`} onUndo={swap.onUndo} />;
}

/** 한 줄 + 되돌리기(「열차 놓쳤어요」·「회사에서 나왔어요」) */
export function UndoRow({ text, onUndo }: { text: string; onUndo: () => void }): React.JSX.Element {
  return (
    <div className="mt-3 flex items-center justify-between gap-2 rounded-[14px] bg-[var(--sd-rel-soft)] py-1 pl-3.5 pr-1">
      <span className="min-w-0 break-keep text-[13px] font-semibold leading-snug text-[var(--sd-ink)] tabular-nums">
        {text}
      </span>
      <button
        type="button"
        onClick={onUndo}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-[12px] px-2.5 text-[13px] font-semibold text-[var(--sd-rel)] transition-colors hover:bg-[var(--sd-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)]"
      >
        <RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
        되돌리기
      </button>
    </div>
  );
}

/** 「회사에서 나왔어요」 — 퇴근길 카드가 그 시각부터 「지금쯤」을 짚는다 */
export function LeftButton({ onClick }: { onClick: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[16px] border border-[var(--sd-rel)] bg-[var(--sd-rel-soft)] px-3.5 text-[14px] font-semibold text-[var(--sd-ink-btn)] shadow-[var(--sd-shadow-btn)] transition-opacity active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)]"
    >
      <DoorOpen className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
      회사에서 나왔어요
    </button>
  );
}

/** 「열차 놓쳤어요」 단추(아침 카드·갈아타기 카드 같이 씀) */
export function MissedButton({ onClick }: { onClick: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-[14px] px-2.5 text-[13px] font-medium text-[var(--sd-muted)] transition-colors hover:bg-[var(--sd-surface-2)] hover:text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-line)]"
    >
      <SkipForward className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
      열차 놓쳤어요
    </button>
  );
}

interface DerivedCommute {
  isOff: boolean;
  isCollapsed: boolean;
  collapsedLabel: string;
  isLive: boolean;
  isLiveBroken: boolean;
  isLiveOk: boolean;
  showItx: boolean;
  targetTime: string;
  nextTime: string | null;
  leaveTime: string | null;
  minutesLeft: number | undefined;
  approx: boolean;
  stopsAway: number | undefined;
  stopsText: string | null;
  driveMeta: string;
  updatedLabel: string;
  failMessage: string;
  charAlt: string;
}

function fmtTime(t?: string): string {
  if (!t) return '--:--';
  return t.trim().replace(/^0(\d:)/, '$1');
}

function fmtUpdatedAgo(sec?: number): string {
  if (sec === undefined || sec < 60) return '방금';
  return `${Math.floor(sec / 60)}분 전`;
}

function deriveCommute(p: CommuteCardProps): DerivedCommute {
  const isOff = p.phase === 'off';
  const isCollapsed = isOff || Boolean(p.collapsed);
  const collapsedLabel =
    p.collapsedText ??
    (isOff ? '오늘은 출퇴근 안내 없어요' : '퇴근 무렵에 다시 펼쳐져요');

  const isLive = p.source === 'live';
  const isLiveBroken =
    isLive && (p.liveState === 'fail' || p.liveState === 'stale');
  const isLiveOk = isLive && !isLiveBroken;

  const showItx =
    p.phase === 'evening' &&
    !isLiveBroken &&
    Boolean(p.itx && p.itx.fasterByMin >= 10);

  const targetTime = fmtTime(p.target?.time);
  const nextTime = p.later?.[0]?.time ? fmtTime(p.later[0].time) : null;
  const leaveTime = p.leaveAt ? fmtTime(p.leaveAt) : null;

  const minutesLeft = isLiveOk ? p.target?.minutesLeft : undefined;
  const stopsAway = isLiveOk ? p.target?.stopsAway : undefined;
  const stopsText =
    stopsAway === undefined
      ? null
      : stopsAway <= 0
        ? '진입 중'
        : `${stopsAway}정거장 전`;

  const driveMeta = [
    p.driveMin !== undefined ? `차 ${p.driveMin}분` : null,
    p.bufferMin !== undefined ? `여유 ${p.bufferMin}분` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // 시간표가 있으면 홈 카드가 target 에 시간표 다음 열차를 넣어 준다 — 그때만 「시간표로 보면」
  const failMessage = p.liveState === 'stale'
    ? '실시간이 늦게 오고 있어요 · 잠시 뒤 다시 볼게요'
    : p.target?.time
      ? `지금 정보를 못 받았어요 · 시간표로 보면 ${targetTime}`
      : '지금 정보를 못 받았어요 · 잠시 뒤 다시 볼게요';

  return {
    isOff,
    isCollapsed,
    collapsedLabel,
    isLive,
    isLiveBroken,
    isLiveOk,
    showItx,
    targetTime,
    nextTime,
    leaveTime,
    minutesLeft,
    approx: Boolean(isLiveOk && p.target?.approx),
    stopsAway,
    stopsText,
    driveMeta,
    updatedLabel: fmtUpdatedAgo(p.updatedAgoSec),
    failMessage,
    charAlt: p.phase === 'morning' ? '운전하는 꿀됑' : '기다리는 꼼이',
  };
}

function StatusBadge({
  d,
  liveState,
}: {
  d: DerivedCommute;
  liveState?: CommuteCardProps['liveState'];
}): React.JSX.Element {
  const reduced = useReducedMotion();

  if (d.isLiveOk) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--sd-surface-2)] px-2.5 py-1 text-[13px] font-medium leading-none text-[var(--sd-ink)] tabular-nums">
        <motion.span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full bg-[#5E9E7E]"
          animate={reduced ? undefined : { opacity: [1, 0.35, 1] }}
          transition={
            reduced
              ? undefined
              : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
          }
        />
        실시간 · {d.updatedLabel}
      </span>
    );
  }

  if (d.isLiveBroken) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--sd-surface-2)] px-2.5 py-1 text-[13px] font-medium leading-none text-[var(--sd-ink)]">
        <AlertCircle
          className="h-3.5 w-3.5 shrink-0 text-[var(--sd-crit)]"
          strokeWidth={2}
          aria-hidden="true"
        />
        {liveState === 'stale' ? '정보 늦음' : '못 받음'}
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--sd-surface-2)] px-2.5 py-1 text-[13px] font-medium leading-none text-[var(--sd-muted)]">
      <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      시간표
    </span>
  );
}

function CardHeader({
  p,
  d,
}: {
  p: CommuteCardProps;
  d: DerivedCommute;
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-medium text-[var(--sd-muted)]">
        <TrainFront
          className="h-4 w-4 shrink-0 text-[var(--sd-muted)]"
          strokeWidth={1.9}
          aria-hidden="true"
        />
        <span className="truncate">
          {p.stationName} · {p.directionLabel}
        </span>
      </div>
      <StatusBadge d={d} liveState={p.liveState} />
    </div>
  );
}

function CardFooter({
  p,
  d,
  prominentItx = false,
}: {
  p: CommuteCardProps;
  d: DerivedCommute;
  prominentItx?: boolean;
}): React.JSX.Element | null {
  const hasLeft = Boolean(d.showItx || p.onOpenSettings || p.onToggle || p.onTimer || p.onDayOff || p.onMissed);
  if (!hasLeft && !p.charImg) return null;

  return (
    <div className="mt-2.5 flex items-end justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {d.showItx && (
          <button
            type="button"
            onClick={p.onOpenItx}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[16px] px-4 text-[14px] font-semibold text-[var(--sd-ink-btn)] shadow-[var(--sd-shadow-btn)] transition-opacity active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] ${
              prominentItx
                ? 'border border-[var(--sd-rel)] bg-[var(--sd-rel-soft)]'
                : 'border border-[var(--sd-line)] bg-[var(--sd-rel-soft)]'
            }`}
          >
            <ExternalLink
              className="h-4 w-4 shrink-0"
              strokeWidth={2}
              aria-hidden="true"
            />
            ITX 확인하기
          </button>
        )}

        {p.onTimer && p.timerState && (
          <button
            type="button"
            onClick={p.onTimer}
            aria-pressed={p.timerState !== 'off'}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-[14px] px-2.5 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] ${
              p.timerState === 'off'
                ? 'text-[var(--sd-muted)] hover:bg-[var(--sd-surface-2)] hover:text-[var(--sd-ink)]'
                : 'bg-[var(--sd-rel-soft)] text-[var(--sd-rel)]'
            }`}
          >
            {p.timerState === 'off' ? (
              <Bell className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            ) : (
              <BellRing className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            )}
            {p.timerState === 'off' ? '3분 전 알림' : p.timerState === 'on' ? '3분 전 알림 켬' : '알림 보냄'}
          </button>
        )}

        {p.onMissed && <MissedButton onClick={p.onMissed} />}

        {p.onDayOff && (
          <button
            type="button"
            onClick={p.onDayOff}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-[14px] px-2.5 text-[13px] font-medium text-[var(--sd-muted)] transition-colors hover:bg-[var(--sd-surface-2)] hover:text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-line)]"
          >
            {/* 종 빗금은 옆 「3분 전 알림」 끄기로 읽혀(12/23 뮤즈·듀엣·피클) 달력 빗금 + 「오늘 열차 쉬기」 */}
            <CalendarOff
              className="h-3.5 w-3.5 shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            오늘 열차 쉬기
          </button>
        )}

        {p.onOpenSettings && (
          <button
            type="button"
            onClick={p.onOpenSettings}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-[14px] px-2.5 text-[13px] font-medium text-[var(--sd-muted)] transition-colors hover:bg-[var(--sd-surface-2)] hover:text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-line)]"
          >
            <SlidersHorizontal
              className="h-3.5 w-3.5 shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            설정
          </button>
        )}

        {p.onToggle && (
          <button
            type="button"
            onClick={p.onToggle}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-[14px] px-2.5 text-[13px] font-medium text-[var(--sd-muted)] transition-colors hover:bg-[var(--sd-surface-2)] hover:text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-line)]"
          >
            <ChevronUp
              className="h-4 w-4 shrink-0"
              strokeWidth={2}
              aria-hidden="true"
            />
            접기
          </button>
        )}
      </div>

      {p.charImg && (
        <img
          src={p.charImg}
          alt={d.charAlt}
          className="pointer-events-none h-12 w-12 shrink-0 select-none object-contain object-bottom"
          draggable={false}
        />
      )}
    </div>
  );
}

function CommuteShell({
  p,
  d,
  children,
}: {
  p: CommuteCardProps;
  d: DerivedCommute;
  children: ReactNode;
}): React.JSX.Element {
  const reduced = useReducedMotion();
  const transition = {
    duration: reduced ? 0 : 0.22,
    ease: 'easeInOut' as const,
  };

  return (
    <section
      aria-label={`${p.stationName} ${p.directionLabel} 열차 안내`}
      className="w-full overflow-hidden rounded-[26px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] shadow-[var(--sd-shadow-card)]"
    >
      <AnimatePresence initial={false} mode="wait">
        {d.isCollapsed ? (
          <motion.div
            key="collapsed"
            initial={reduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduced ? undefined : { opacity: 0, height: 0 }}
            transition={transition}
            className="overflow-hidden"
          >
            {p.onToggle && !d.isOff ? (
              <button
                type="button"
                onClick={p.onToggle}
                className="flex min-h-[52px] w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--sd-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--sd-line)]"
              >
                <span className="flex min-w-0 items-center gap-2 text-[14px] font-medium text-[var(--sd-muted)]">
                  <TrainFront
                    className="h-4 w-4 shrink-0 text-[var(--sd-muted)]"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                  <span className="truncate">{d.collapsedLabel}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-medium text-[var(--sd-muted)]">
                  보기
                  <ChevronDown
                    className="h-4 w-4 shrink-0"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </span>
              </button>
            ) : (
              <div className="flex min-h-[52px] w-full items-center gap-2 px-4 py-3 text-[14px] font-medium text-[var(--sd-muted)]">
                <Clock
                  className="h-4 w-4 shrink-0 text-[var(--sd-muted)]"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <span className="truncate">{d.collapsedLabel}</span>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="expanded"
            initial={reduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduced ? undefined : { opacity: 0, height: 0 }}
            transition={transition}
            className="overflow-hidden"
          >
            <div className="px-4 py-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/** C 판단 도우미형 (기획 추천): 할 일 문장 + 근거 + 필요할 때 단추 */
export function CommuteCardHelper(p: CommuteCardProps): React.JSX.Element {
  const d = deriveCommute(p);

  const barColor = d.isLiveBroken
    ? 'bg-[var(--sd-line)]'
    : p.phase === 'morning' || d.showItx
      ? 'bg-[var(--sd-rel)]'
      : 'bg-[#5E9E7E]';

  return (
    <CommuteShell p={p} d={d}>
      <CardHeader p={p} d={d} />

      <div className="mt-2.5 flex items-stretch gap-3">
        <span
          aria-hidden="true"
          className={`w-[3px] shrink-0 rounded-full ${barColor}`}
        />

        <div className="min-w-0 flex-1">
          {d.isLiveBroken ? (
            <div className="space-y-1">
              <p className="break-keep text-[15px] font-semibold leading-snug text-[var(--sd-ink)] tabular-nums">
                {d.failMessage}
              </p>
              {d.nextTime && (
                <p className="text-[13px] font-medium text-[var(--sd-muted)] tabular-nums">
                  다음 시간표 {d.nextTime} 출발 예정
                </p>
              )}
            </div>
          ) : p.phase === 'evening' && !d.isLive && !d.showItx ? (
            <div className="space-y-1">
              <p className="break-keep text-[19px] font-bold leading-snug text-[var(--sd-ink)] tabular-nums">
                <span className="text-[28px] leading-none tracking-tight">{d.targetTime}</span> 열차예요
              </p>
              <p className="break-keep text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                {p.target?.minutesLeft !== undefined
                  ? p.target.minutesLeft <= 0 ? '곧 출발' : `${p.target.minutesLeft}분 뒤 출발`
                  : '출발 예정'}
                {' · 시간표 기준'}
              </p>
              {d.nextTime && (
                <p className="text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                  다음 열차 {d.nextTime}
                </p>
              )}
              {p.homeArrive && (
                <p className="text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                  {p.homeArrive}
                </p>
              )}
            </div>
          ) : p.phase === 'morning' ? (
            <div className="space-y-1">
              <p className="break-keep text-[19px] font-bold leading-snug text-[var(--sd-ink)] tabular-nums">
                {d.leaveTime ? (
                  <>
                    <span className="text-[28px] leading-none tracking-tight">
                      {d.leaveTime}
                    </span>
                    에 나가요
                  </>
                ) : (
                  <>
                    <span className="text-[28px] leading-none tracking-tight">
                      {d.targetTime}
                    </span>{' '}
                    열차예요
                  </>
                )}
              </p>
              <p className="break-keep text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                {/* 12/22 피클·듀엣: 「노릴 수 있어요」가 무슨 뜻인지 안 읽힘 */}
                {d.leaveTime
                  ? `${d.targetTime} 열차${d.driveMeta ? ` · ${d.driveMeta}` : ''}`
                  : p.swap
                    ? '오늘만 바꾼 열차 · 시간표 기준'
                    : p.missed
                    ? `${p.missed} 열차를 놓쳤으면 · 시간표 기준`
                    : `나갈 시각이 지났어요${d.driveMeta ? ` · ${d.driveMeta}` : ''}`}
              </p>
              {d.nextTime && (
                <p className="text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                  다음 열차 {d.nextTime} 출발 예정
                </p>
              )}
            </div>
          ) : d.showItx && p.itx ? (
            <div className="space-y-1">
              <p className="break-keep text-[19px] font-bold leading-snug text-[var(--sd-ink)] tabular-nums">
                {d.minutesLeft !== undefined ? (
                  <>
                    일반 열차는{d.approx ? ' 약' : ''}{' '}
                    <span className="text-[28px] leading-none tracking-tight">
                      {d.minutesLeft}
                    </span>
                    분 뒤예요
                  </>
                ) : (
                  <>
                    일반 열차는{' '}
                    <span className="text-[28px] leading-none tracking-tight">
                      {d.targetTime}
                    </span>{' '}
                    출발이에요
                  </>
                )}
              </p>
              <p className="break-keep text-[14px] font-semibold leading-snug text-[var(--sd-muted)] tabular-nums">
                ITX {fmtTime(p.itx.time)} · 일반보다 {p.itx.fasterByMin}분 빨라요
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="break-keep text-[19px] font-bold leading-snug text-[var(--sd-ink)] tabular-nums">
                {d.minutesLeft !== undefined ? (
                  d.minutesLeft <= 0 ? (
                    '열차가 곧 도착해요'
                  ) : (
                    <>
                      {d.approx ? '약 ' : ''}
                      <span className="text-[28px] leading-none tracking-tight">
                        {d.minutesLeft}
                      </span>
                      분 뒤 도착해요
                    </>
                  )
                ) : (
                  <>
                    <span className="text-[28px] leading-none tracking-tight">
                      {d.targetTime}
                    </span>{' '}
                    도착 예정
                  </>
                )}
              </p>
              <p className="text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                {/* 「3정거장 전 · 18:19 출발」이 3정거장 전 역 출발로 읽힘(12/23 뮤즈) → 열차 위치와 내 역 출발 시각을 나눠 씀 */}
                {d.stopsText ? `열차는 ${d.stopsText} · ` : ''}
                {p.stationName} {d.targetTime} 출발
              </p>
              {p.delayMin !== undefined && p.delayMin >= 3 && (
                <p className="flex items-center gap-1 text-[13px] font-semibold leading-snug text-[var(--sd-crit)] tabular-nums">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                  시간표보다 {p.delayMin}분 늦게 와요
                </p>
              )}
              {d.nextTime && (
                <p className="text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                  다음 열차 {d.nextTime}
                </p>
              )}
              {p.homeArrive && (
                <p className="text-[13px] font-medium leading-snug text-[var(--sd-muted)] tabular-nums">
                  {p.homeArrive}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {p.swap && <SwapRow swap={p.swap} />}
      <CardFooter p={p} d={d} prominentItx />
    </CommuteShell>
  );
}

/** 우댕(데려다주는 사람) 홈에 들어갈 한 줄 — 세 안 공통 */
export function UdaengDriveLine(p: {
  departAt: string;
  targetTime: string;
  onOpen?: () => void;
}): React.JSX.Element {
  const depart = fmtTime(p.departAt);
  const target = fmtTime(p.targetTime);
  const content = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-[14px] font-medium text-[var(--sd-ink)] tabular-nums">
        <Car
          className="h-4 w-4 shrink-0 text-[var(--sd-rel)]"
          strokeWidth={2}
          aria-hidden="true"
        />
        <span className="truncate">
          <strong className="font-bold">{depart}</strong>에 출발하면 돼요 · 목표{' '}
          {target}
        </span>
      </span>
      {p.onOpen && (
        <ChevronRight
          className="h-4 w-4 shrink-0 text-[var(--sd-muted)]"
          strokeWidth={2}
          aria-hidden="true"
        />
      )}
    </>
  );

  if (p.onOpen) {
    return (
      <button
        type="button"
        onClick={p.onOpen}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-[20px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] px-4 py-2.5 text-left shadow-[var(--sd-shadow-card)] transition-colors hover:bg-[var(--sd-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)]"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-[20px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] px-4 py-2.5 shadow-[var(--sd-shadow-card)]">
      {content}
    </div>
  );
}
