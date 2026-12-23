'use client';
// 꼼TX 2차 「환승 보드형」 카드 + 「꼼TX 상세」 시트 — 우댕 12/23 시안 3안 고름(art/commute/DESIGN_ROUTE.md).
// 제미나이 시안(KkomTxCardBoard·KkomTxDetailSheet)에서 바꾼 것:
//  · 시각은 분 숫자(RideStep)로 받아 막대 길이를 시간 비례로, 노선 이름은 시간표 그대로(색은 이름으로 찾고 모르면 회색).
//  · 큰 문장은 자르지 않고 줄바꿈(2안처럼 「청량리에서 8:…」 잘림 방지). 시안의 1줄 truncate 를 뺐다.
//  · 단추는 둘까지 ReactNode 로(홈 카드의 「열차 놓쳤어요」·「오늘 열차 쉬기」·「회사에서 나왔어요」), 되돌리기 줄은 rows.
//  · 실시간 키(SEOUL_SUBWAY_KEY)가 오기 전엔 띠 없이 「시간표 기준」 점선 배지만 — 띠는 strip 이 올 때만.
//  · 상세 시트는 body 로 portal(홈은 main.z-10 안이라 이모티콘 바 z-40 에 가린다), 「설정」은 기존 설정 시트를 연다.
//  · 반투명 배경은 rgba 로(Tailwind 변수색 + /35 는 안 먹는다).
import React, { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, ArrowRight, Bell, BellOff, BellRing, CalendarOff, Check, ChevronDown, Clock, DoorOpen, Radio, Settings, SkipForward, X } from 'lucide-react';
import { fmtMin, type RideStep } from '@/lib/commute';

export type BoardLegState = 'done' | 'now' | 'next';
export interface BoardLeg extends RideStep { state: BoardLegState }

/** 노선 색 — 이름 일부로 찾는다(경춘선·경의중앙선·1호선·2호선…). 모르는 노선은 회색 */
const LINE_COLORS: { key: string; hex: string }[] = [
  { key: '경춘', hex: '#4FA39A' },
  { key: '경의중앙', hex: '#6FA8D6' },
  { key: '중앙', hex: '#6FA8D6' },
  { key: '1호선', hex: '#4A5FA8' },
  { key: '2호선', hex: '#8DBE4E' },
  { key: '3호선', hex: '#E0894A' },
  { key: '4호선', hex: '#4FA0D8' },
  { key: '5호선', hex: '#8A63C2' },
  { key: '6호선', hex: '#B5793B' },
  { key: '7호선', hex: '#7C8A3A' },
];
export const lineHex = (line: string) => LINE_COLORS.find((c) => line.includes(c.key))?.hex ?? '#A3979A';
/** 막대 아래 짧은 이름 — 「경춘선」→「경춘」, 「경의중앙선」→「경의중앙」, 「1호선」은 그대로 */
const lineShort = (line: string) => (/호선$/.test(line) ? line : line.replace(/선$/, '')) || '구간';

const DELAY_ORANGE = '#E08A3C';
const legMin = (x: RideStep) => Math.max(4, x.arr - x.dep);

function Approx() {
  return (
    <span className="inline-flex items-center rounded-md border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-1.5 text-[12px] font-medium leading-[1.35] text-[var(--sd-muted)]">
      짐작
    </span>
  );
}

function Badges({ basis, delayMin }: { basis: 'live' | 'timetable'; delayMin?: number }) {
  const reduced = useReducedMotion();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {basis === 'live' ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sd-line)] bg-[var(--sd-rel-soft)] px-2.5 py-0.5 text-[13px] font-semibold leading-[1.3] text-[var(--sd-ink)]">
          <motion.span
            className="inline-block h-2 w-2 rounded-full bg-[var(--sd-rel)]"
            animate={reduced ? undefined : { opacity: [1, 0.35, 1] }}
            transition={reduced ? undefined : { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            aria-hidden="true"
          />
          <Radio className="h-3.5 w-3.5 text-[var(--sd-crit)]" aria-hidden="true" />
          실시간
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-2.5 py-0.5 text-[13px] font-medium leading-[1.3] text-[var(--sd-muted)]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          시간표 기준
        </span>
      )}
      {delayMin !== undefined && delayMin > 0 && (
        <span
          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[13px] font-bold leading-[1.3] tabular-nums text-[var(--sd-ink)]"
          style={{ backgroundColor: 'rgba(224, 138, 60, 0.16)', borderColor: DELAY_ORANGE }}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" style={{ color: DELAY_ORANGE }} aria-hidden="true" />
          +{delayMin}분 늦음
        </span>
      )}
    </div>
  );
}

/** 노선 색 막대(시간 비례) + 구간마다 짧은 이름·출발 시각 */
export function LegBar({ legs, thin = false }: { legs: BoardLeg[]; thin?: boolean }) {
  if (!legs.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className={`flex ${thin ? 'h-2.5' : 'h-3'} w-full items-center gap-1 overflow-hidden rounded-full bg-[var(--sd-surface-2)] p-0.5`} aria-hidden="true">
        {legs.map((leg, i) => (
          <div
            key={`${leg.line}-${i}-bar`}
            style={{ flexGrow: legMin(leg), flexBasis: 0, backgroundColor: lineHex(leg.line), opacity: leg.state === 'done' ? 0.35 : leg.state === 'now' ? 1 : 0.65 }}
            className={`h-full rounded-full ${leg.state === 'now' ? 'ring-1 ring-[var(--sd-ink)]' : ''}`}
          />
        ))}
      </div>
      {!thin && (
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${legs.length}, minmax(0, 1fr))` }}>
          {legs.map((leg, i) => {
            const now = leg.state === 'now';
            const done = leg.state === 'done';
            return (
              <div key={`${leg.line}-${i}-label`} className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: lineHex(leg.line), opacity: done ? 0.45 : 1 }} aria-hidden="true" />
                  <span className={`truncate text-[13px] leading-[1.2] ${now ? 'font-bold text-[var(--sd-ink)]' : done ? 'text-[var(--sd-muted)] line-through' : 'font-medium text-[var(--sd-muted)]'}`}>
                    {lineShort(leg.line)}
                  </span>
                  {done && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sd-muted)]" aria-hidden="true" />}
                </div>
                <div className="mt-0.5 flex items-center gap-1 tabular-nums">
                  <span className={`text-[13px] leading-[1.2] ${now ? 'font-bold text-[var(--sd-ink)]' : 'text-[var(--sd-muted)]'}`}>{fmtMin(leg.dep)}</span>
                  {leg.approx && <Approx />}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** 카드 단추 — 시안 3안 모양(첫째 분홍, 둘째 회색). 둘까지 */
export function BoardButton({ label, icon, onClick, primary = false }: { label: string; icon: 'skip' | 'off' | 'door'; onClick: () => void; primary?: boolean }) {
  const Icon = icon === 'skip' ? SkipForward : icon === 'off' ? CalendarOff : DoorOpen;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--sd-line)] px-3 text-[14px] font-semibold leading-none text-[var(--sd-ink-btn)] transition-transform active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] ${primary ? 'bg-[var(--sd-rel-soft)]' : 'bg-[var(--sd-surface-2)]'}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  );
}
export interface BoardCardProps {
  ariaLabel: string;
  basis: 'live' | 'timetable';
  delayMin?: number;
  /** 큰 문장(숫자는 span 으로 키워도 됨) */
  headline: ReactNode;
  sub?: string;
  /** 진한 작은 줄(「늦으면 18:52 경춘선 …」) */
  nextLine?: string;
  /** 「열차가 들어오는 띠」(실시간·시연일 때만) */
  strip?: ReactNode;
  legs: BoardLeg[];
  /** 단추 둘까지(BoardButton) */
  actions?: ReactNode[];
  /** 단추 위 되돌리기 줄들 */
  rows?: ReactNode;
  /** 종 — 'off' 맞추기 전·'on' 맞춤·'sent' 보냄·'auto' 설정에서 늘 켬(누르면 설정) */
  bell?: { state: 'off' | 'on' | 'sent' | 'auto'; onClick: () => void };
  onCollapse?: () => void;
  onOpen?: () => void;
}

export function KkomTxBoardCard(p: BoardCardProps): React.JSX.Element {
  const actions = (p.actions ?? []).filter(Boolean).slice(0, 2);
  const bellLabel = !p.bell ? '' : p.bell.state === 'off' ? '3분 전 알림 꺼짐, 켜기'
    : p.bell.state === 'on' ? '3분 전 알림 켜짐, 끄기'
    : p.bell.state === 'sent' ? '3분 전 알림 보냄'
    : '3분 전 알림 늘 켜짐, 설정 열기';
  return (
    <section
      aria-label={p.ariaLabel}
      className="w-full rounded-[26px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] shadow-[var(--sd-shadow-card)]"
    >
      <div
        role={p.onOpen ? 'button' : undefined}
        tabIndex={p.onOpen ? 0 : undefined}
        aria-label={p.onOpen ? `${p.ariaLabel} · 눌러서 자세히` : undefined}
        onClick={p.onOpen}
        onKeyDown={(e) => {
          if (p.onOpen && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); p.onOpen(); }
        }}
        className={`flex w-full flex-col gap-2.5 rounded-[26px] p-3.5 text-left ${p.onOpen ? 'cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)]' : ''}`}
      >
        <div className="flex items-start justify-between gap-2">
          <Badges basis={p.basis} delayMin={p.delayMin} />
          <div className="-mr-2 -mt-1.5 flex shrink-0 items-center">
            {p.bell && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); p.bell?.onClick(); }}
                aria-label={bellLabel}
                aria-pressed={p.bell.state === 'off' ? false : p.bell.state === 'auto' ? undefined : true}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition-colors hover:bg-[var(--sd-surface-2)] active:scale-95"
              >
                {p.bell.state === 'off' ? <BellOff className="h-[18px] w-[18px] text-[var(--sd-muted)]" aria-hidden="true" />
                  : p.bell.state === 'sent' ? <BellRing className="h-[18px] w-[18px] text-[var(--sd-muted)]" aria-hidden="true" />
                  : <Bell className="h-[18px] w-[18px] text-[var(--sd-crit)]" aria-hidden="true" />}
              </button>
            )}
            {p.onCollapse && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); p.onCollapse?.(); }}
                aria-label="카드 접기"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--sd-muted)] transition-colors hover:bg-[var(--sd-surface-2)] active:scale-95"
              >
                <ChevronDown className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div>
          <p className="break-keep text-[27px] font-bold leading-[1.18] tracking-[-0.025em] tabular-nums text-[var(--sd-ink)]">{p.headline}</p>
          {p.sub && <p className="mt-1 break-keep text-[14px] font-medium leading-[1.35] tabular-nums text-[var(--sd-muted)]">{p.sub}</p>}
          {p.nextLine && <p className="mt-0.5 break-keep text-[13px] font-semibold leading-[1.35] tabular-nums text-[var(--sd-ink)]">{p.nextLine}</p>}
        </div>

        {p.strip && (
          <div className={`w-full overflow-hidden rounded-2xl border bg-[var(--sd-surface-2)] ${p.basis === 'timetable' ? 'border-dashed' : ''} border-[var(--sd-line)]`}>
            {p.strip}
          </div>
        )}

        <LegBar legs={p.legs} />

        {p.rows && <div onClick={(e) => e.stopPropagation()} className="-mt-1">{p.rows}</div>}

        {actions.length > 0 && (
          <div className={`grid gap-2 ${actions.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>{actions}</div>
        )}
      </div>
    </section>
  );
}

export interface SheetAlt { dep: string; note?: string; arr?: string }

/** 「꼼TX 상세」 — 오늘 구간 순서·놓쳤을 때 다음 열차·계산 근거·설정 */
export function KkomTxDetailSheet(p: {
  open: boolean;
  onClose: () => void;
  title?: string;
  legs: BoardLeg[];
  alternatives: SheetAlt[];
  altTitle?: string;
  basisLines: string[];
  onOpenSettings?: () => void;
}): React.JSX.Element | null {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!p.open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') p.onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [p.open, p.onClose]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {p.open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center" role="dialog" aria-modal="true" aria-label="꼼TX 상세">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            onClick={p.onClose}
            className="absolute inset-0 backdrop-blur-[2px]"
            style={{ backgroundColor: 'rgba(46, 29, 38, 0.35)' }}
          />
          <motion.div
            initial={reduced ? { opacity: 0 } : { y: 36, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { y: 36, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: 'easeOut' }}
            className="relative z-10 max-h-[88dvh] w-full max-w-[480px] overflow-y-auto overscroll-contain rounded-t-[26px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] px-4 pt-2.5 text-left shadow-[var(--sd-shadow-card)]"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[var(--sd-line)]" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2 pb-3">
              <h2 className="truncate text-[18px] font-bold text-[var(--sd-ink)]">{p.title ?? '꼼TX 상세'}</h2>
              <div className="-mr-1 flex shrink-0 items-center gap-1">
                {p.onOpenSettings && (
                  <button
                    type="button"
                    onClick={p.onOpenSettings}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-3 text-[13px] font-semibold text-[var(--sd-ink-btn)] transition-colors hover:bg-[var(--sd-rel-soft)]"
                  >
                    <Settings className="h-4 w-4" aria-hidden="true" />
                    설정
                  </button>
                )}
                <button
                  type="button"
                  onClick={p.onClose}
                  aria-label="닫기"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--sd-muted)] hover:bg-[var(--sd-surface-2)]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {p.legs.length > 0 && (
              <section aria-label="오늘 구간 순서">
                <h3 className="mb-2 text-[14px] font-bold text-[var(--sd-ink)]">오늘 갈아타는 순서</h3>
                <div className="mb-2.5"><LegBar legs={p.legs} thin /></div>
                <ol className="flex flex-col gap-2">
                  {p.legs.map((leg, i) => {
                    const now = leg.state === 'now';
                    const done = leg.state === 'done';
                    return (
                      <li
                        key={`${leg.line}-${i}`}
                        className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 ${now ? 'border-[1.5px] border-[var(--sd-ink)] bg-[var(--sd-surface-2)]' : 'border border-[var(--sd-line)] bg-[var(--sd-card-solid)]'} ${done ? 'opacity-65' : ''}`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: lineHex(leg.line) }} aria-hidden="true" />
                            <span className="text-[14px] font-bold text-[var(--sd-ink)]">{leg.line || '구간'}</span>
                            <span className="rounded-md bg-[var(--sd-surface-2)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--sd-muted)]">
                              {done ? '지남' : now ? '지금' : '다음'}
                            </span>
                            {done && <Check className="h-4 w-4 text-[var(--sd-muted)]" aria-hidden="true" />}
                          </div>
                          <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[14px] font-medium text-[var(--sd-ink)]">
                            <span className="truncate">{leg.from}</span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--sd-muted)]" aria-hidden="true" />
                            <span className="truncate">{leg.to}</span>
                          </div>
                          {leg.alt !== undefined && (
                            <p className="mt-0.5 text-[12px] font-medium text-[var(--sd-faint)] tabular-nums">놓치면 {fmtMin(leg.alt)}</p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
                          <span className="text-[15px] font-bold text-[var(--sd-ink)]">
                            {leg.approx ? '약 ' : ''}{fmtMin(leg.dep)} <span className="text-[var(--sd-muted)]">→</span> {fmtMin(leg.arr)}
                          </span>
                          {leg.approx && <Approx />}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {p.alternatives.length > 0 && (
              <section className="mt-4" aria-label={p.altTitle ?? '놓쳤을 때 다음 열차'}>
                <h3 className="mb-2 text-[14px] font-bold text-[var(--sd-ink)]">{p.altTitle ?? '놓쳤을 때 다음 열차'}</h3>
                <ul className="flex flex-col gap-1.5">
                  {p.alternatives.map((a, i) => (
                    <li key={`${a.dep}-${i}`} className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-3 py-2 tabular-nums">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 text-[15px] font-bold text-[var(--sd-ink)]">{a.dep}</span>
                        {a.note && <span className="truncate text-[13px] font-medium text-[var(--sd-muted)]">{a.note}</span>}
                      </div>
                      {a.arr && <span className="shrink-0 text-[13px] font-semibold text-[var(--sd-ink)]">{a.arr}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {p.basisLines.length > 0 && (
              <section className="mt-4" aria-label="시간 계산 근거">
                <h3 className="mb-1.5 text-[14px] font-bold text-[var(--sd-ink)]">시간 계산 근거</h3>
                <ul className="flex flex-col gap-1 rounded-2xl border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-3 py-2.5">
                  {p.basisLines.map((line) => (
                    <li key={line} className="break-keep text-[13px] leading-[1.45] tabular-nums text-[var(--sd-muted)]">· {line}</li>
                  ))}
                </ul>
              </section>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
