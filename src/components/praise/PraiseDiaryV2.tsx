'use client';

import React, { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  MessageCircle,
  PenLine,
  Search,
  Send,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';

export type PraiseUser = '우댕' | '꼼이';

/** 쓰는 창 — 보내기 전엔 닫았다 열어도 글이 남고, 보낸 뒤에만 새로 시작한다.
 *  opened() = 방금 열렸나(한 번만 참), fresh() = 지난 글을 보냈나(또는 처음인가). */
function useKeepUntilSent(open: boolean, sending: boolean) {
  const st = useRef({ open: false, sent: true, sending: false });
  useEffect(() => { if (!open) st.current.open = false; }, [open]);
  useEffect(() => {
    if (open && st.current.sending && !sending) st.current.sent = false;   // 보내기가 끝났는데 창이 그대로면 못 보낸 것
    st.current.sending = sending;
  }, [open, sending]);
  return {
    opened: () => { const first = !st.current.open; st.current.open = true; return first; },
    fresh: () => { const f = st.current.sent; st.current.sent = false; return f; },
    sent: () => { st.current.sent = true; },
  };
}

export interface PraiseCardView {
  id: string;
  kind: 'praise' | 'request' | 'memo';
  from: PraiseUser;
  to: PraiseUser;
  reason: string;
  stickerImage?: string;
  stickerLabel: string;
  stickerCount: number;
  createdAt: Date;
  replyCount: number;
  latestReply?: { by?: PraiseUser; text: string }; // 옛 칭찬은 답장 쓴 사람이 저장 안 돼 있어 by 없음(연결 때 더함)
  isNew?: boolean;
}

export interface MonthTab {
  key: string;
  label: string;
  year: number;
  count: number;
}

export interface StickerOption {
  key: string;
  label: string;
  image: string;
  group: 'chars' | 'dojang' | 'classic';
}

export interface ReplyView {
  id: string;
  by: PraiseUser;
  text: string;
  createdAt: Date;
  mine: boolean;
}

const MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;
const WEEKDAY_ABBR = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const WEEKDAY_KR = ['일', '월', '화', '수', '목', '금', '토'] as const;

const COUNT_OPTIONS = [
  { value: 1, label: '한 장' },
  { value: 5, label: '다섯 장' },
  { value: 10, label: '열 장' },
  { value: 20, label: '가득' },
] as const;

function toSafeDate(value: Date | string | number): Date {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function formatShortDate(value: Date | string | number): string {
  const date = toSafeDate(value);
  const nowYear = new Date().getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (date.getFullYear() === nowYear) {
    return `${month}월 ${day}일`;
  }
  return `${date.getFullYear()}년 ${month}월 ${day}일`;
}

function formatReplyTime(value: Date | string | number): string {
  const date = toSafeDate(value);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${formatShortDate(date)} ${hours}:${minutes}`;
}

function formatPaperMonthHeader(activeMonth: string, months: MonthTab[]): string {
  const matched = months.find((m) => m.key === activeMonth);
  const parts = activeMonth.split('-');
  const parsedYear = Number(parts[0]);
  const parsedMonth = Number(parts[1]);

  const year = matched?.year ?? (Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : new Date().getFullYear());
  const monthNum = Number.isFinite(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
    ? parsedMonth
    : Number(matched?.label) || new Date().getMonth() + 1;

  const abbr = MONTH_ABBR[Math.max(0, Math.min(11, monthNum - 1))];
  return `${abbr} · ${year}`;
}

function formatComposeDateLine(date: Date): string {
  const month = MONTH_ABBR[date.getMonth()];
  const day = date.getDate();
  const weekday = WEEKDAY_ABBR[date.getDay()];
  return `${month} ${day} · ${weekday}`;
}

function withSubjectParticle(user: PraiseUser): string {
  return user === '꼼이' ? '꼼이가' : '우댕이가';
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedText({ text, query }: { text: string; query: string }): ReactElement {
  const trimmed = query.trim();
  if (!trimmed) {
    return <>{text}</>;
  }
  const regex = new RegExp(`(${escapeRegExp(trimmed)})`, 'gi');
  const segments = text.split(regex);
  const lowerQuery = trimmed.toLowerCase();

  return (
    <>
      {segments.map((part, index) =>
        part.toLowerCase() === lowerQuery ? (
          <mark
            key={`${index}-${part}`}
            className="rounded bg-[#FCE8A6]/85 px-0.5 font-semibold text-[var(--sd-ink,#2E1D26)]"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={`${index}-${part}`}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

function StickerPile({
  image,
  count,
}: {
  image?: string;
  count: number;
}): ReactElement {
  const safeCount = Math.max(1, Math.min(20, count));
  const layerCount = safeCount >= 10 ? 3 : safeCount >= 2 ? 2 : 1;
  const rotations = ['-rotate-6', 'rotate-3', 'rotate-0'];

  return (
    <div className="inline-flex items-center gap-1.5">
      <div className="flex items-center" aria-hidden="true">
        {Array.from({ length: layerCount }).map((_, idx) => (
          <span
            key={idx}
            className={`relative flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] p-0.5 shadow-sm ${
              idx > 0 ? '-ml-2.5' : ''
            } ${rotations[idx] ?? ''}`}
          >
            {image ? (
              <img src={image} alt="" className="h-full w-full object-contain" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-[var(--sd-muted,#6E5457)]" />
            )}
          </span>
        ))}
      </div>
      <span className="text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
        {safeCount}장
      </span>
    </div>
  );
}

function BottomSheet({
  open,
  label,
  onClose,
  children,
}: {
  open: boolean;
  label: string;
  onClose: () => void;
  children: ReactNode;
}): ReactElement {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#2E1D26]/35"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            initial={prefersReducedMotion ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={prefersReducedMotion ? undefined : { y: '100%' }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }
            }
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-t-[26px] border-t border-[var(--sd-line,#E4D2D2)] bg-[#FAF6EE] px-4 pt-3 pb-[max(18px,env(safe-area-inset-bottom))] text-[var(--sd-ink,#2E1D26)] shadow-xl max-h-[88dvh] flex flex-col"
          >
            <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-[var(--sd-line,#E4D2D2)]" />
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

function PraiseCard({
  item,
  showDirection,
  isNewProminent,
  isHighlighted,
  onOpenReplies,
}: {
  item: PraiseCardView;
  showDirection: boolean;
  isNewProminent: boolean;
  isHighlighted: boolean;
  onOpenReplies: (item: PraiseCardView) => void;
}): ReactElement {
  const dateLabel = formatShortDate(item.createdAt);
  const metaText = showDirection ? `${item.from} → ${item.to} · ${dateLabel}` : `${item.from} · ${dateLabel}`;

  if (item.kind === 'memo') {
    return (
      <div id={`praise-card-${item.id}`} className="relative pt-1.5">
        <button
          type="button"
          onClick={() => onOpenReplies(item)}
          className="relative w-full min-h-[44px] rounded-xl border border-[#E6D89C] bg-[#FFF7D6] px-3.5 py-3 text-left shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-ink,#2E1D26)]"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 left-5 h-3 w-11 -rotate-2 rounded-[2px] bg-[var(--sd-tape,rgba(248,226,210,.58))]"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
              <StickyNote className="h-3.5 w-3.5 shrink-0" />
              옛 메모 · {dateLabel}
            </span>
            {item.replyCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                답장 {item.replyCount}
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words break-keep text-[15px] font-medium leading-[1.55] text-[var(--sd-ink,#2E1D26)]">
            {item.reason}
          </p>
        </button>
      </div>
    );
  }

  if (item.kind === 'request') {
    return (
      <button
        id={`praise-card-${item.id}`}
        type="button"
        onClick={() => onOpenReplies(item)}
        className="w-full min-h-[44px] rounded-2xl border border-dashed border-[var(--sd-line,#E4D2D2)] bg-[#FAF6EE] px-3.5 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-ink,#2E1D26)]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
            <Bell className="h-3.5 w-3.5 shrink-0" />
            조르기 · {metaText}
          </span>
        </div>
        <p className="mt-1.5 whitespace-pre-wrap break-words break-keep text-[15px] font-medium leading-[1.55] text-[var(--sd-ink,#2E1D26)]">
          {item.reason}
        </p>
      </button>
    );
  }

  const cardBorderClass = isHighlighted
    ? 'border-[var(--sd-rel,#E4685E)] ring-2 ring-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_30%,transparent)]'
    : isNewProminent
      ? 'border-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_55%,transparent)]'
      : 'border-[var(--sd-line,#E4D2D2)]';

  return (
    <div id={`praise-card-${item.id}`} className={`relative ${item.stickerImage ? 'mt-5' : ''}`}>
      <button
        type="button"
        onClick={() => onOpenReplies(item)}
        className="group relative w-full min-h-[44px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-ink,#2E1D26)] rounded-2xl"
      >
        {item.stickerImage ? (
          <img
            src={item.stickerImage}
            alt={item.stickerLabel}
            className="pointer-events-none absolute -top-6 right-3 z-20 h-12 w-12 select-none object-contain drop-shadow-sm"
          />
        ) : null}

        <div
          style={{ boxShadow: 'var(--sd-shadow-card, 0 2px 10px rgba(46,29,38,0.06))' }}
          className={`relative z-10 rounded-2xl border bg-[var(--sd-card-solid,#FFFFFF)] transition-colors duration-500 motion-reduce:transition-none ${cardBorderClass} ${
            isNewProminent ? 'px-4 py-4' : 'px-3.5 py-3.5'
          }`}
        >
          <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${item.stickerImage ? 'pr-12' : ''}`}>
            {isNewProminent ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sd-rel-soft,#FDEBE6)] px-2.5 py-0.5 text-[13px] font-semibold text-[var(--sd-ink,#2E1D26)]">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--sd-rel,#E4685E)]" />
                새로 왔어요
              </span>
            ) : null}
            <span className="text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
              {metaText}
            </span>
          </div>

          <p
            className={`mt-2 whitespace-pre-wrap break-words break-keep font-medium text-[var(--sd-ink,#2E1D26)] ${
              isNewProminent ? 'text-[19px] leading-[1.52]' : 'text-[17px] leading-[1.58]'
            }`}
          >
            {item.reason}
          </p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <StickerPile image={item.stickerImage} count={item.stickerCount} />
            <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
              {item.replyCount > 0 ? `답장 ${item.replyCount}개` : '답장 쓰기'}
            </span>
          </div>
        </div>

        {item.latestReply ? (
          <div className="relative z-0 -mt-1.5 ml-4 mr-2 rounded-xl border border-[#E6D89C] bg-[#FFF7D6] px-3.5 pb-2.5 pt-3 shadow-sm">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1.5 left-5 h-3 w-10 -rotate-2 rounded-[2px] bg-[var(--sd-tape,rgba(248,226,210,.58))]"
            />
            <p className="line-clamp-2 break-words break-keep text-[14px] font-medium leading-[1.45] text-[var(--sd-ink,#2E1D26)]">
              {item.latestReply.by ? (
                <span className="font-semibold text-[var(--sd-muted,#6E5457)]">
                  {item.latestReply.by} ·{' '}
                </span>
              ) : null}
              {item.latestReply.text}
            </p>
          </div>
        ) : null}
      </button>
    </div>
  );
}

// 1) 첫 화면
export function PraiseAlbumScreen(props: {
  me: PraiseUser;
  partner: PraiseUser;
  tab: 'received' | 'sent';
  onTabChange: (t: 'received' | 'sent') => void;
  months: MonthTab[];
  activeMonth: string;
  onMonthChange: (key: string) => void;
  items: PraiseCardView[];
  waitingRequests: PraiseCardView[];
  crownCount: number;
  highlightId?: string | null;
  toast?: string | null;
  loading?: boolean;
  onBack: () => void;
  onOpenCompose: (fromRequest?: PraiseCardView) => void;
  onOpenRequest: () => void;
  onOpenSearch: () => void;
  onOpenReplies: (item: PraiseCardView) => void;
}): ReactElement {
  const {
    me,
    partner,
    tab,
    onTabChange,
    months,
    activeMonth,
    onMonthChange,
    items,
    waitingRequests,
    crownCount,
    highlightId,
    toast,
    loading,
    onBack,
    onOpenCompose,
    onOpenRequest,
    onOpenSearch,
    onOpenReplies,
  } = props;

  const headerDateText = useMemo(
    () => formatPaperMonthHeader(activeMonth, months),
    [activeMonth, months]
  );

  const orderedItems = useMemo(() => {
    if (tab !== 'received') return items;
    const fresh = items.filter((item) => item.isNew);
    const rest = items.filter((item) => !item.isNew);
    return [...fresh, ...rest];
  }, [items, tab]);

  return (
    <main
      aria-label={`${me === "우댕" ? "우댕과" : "꼼이와"} ${partner}의 칭찬 다이어리`}
      className="min-h-[100dvh] w-full bg-[var(--sd-surface-2,#F1EBEA)] text-[var(--sd-ink,#2E1D26)]"
    >
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col">
        {/* 상단 바 */}
        <header className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-2.5 text-[14px] font-medium text-[var(--sd-muted,#6E5457)] hover:bg-[#FCFAF7]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-ink,#2E1D26)]"
          >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            뒤로
          </button>

          <h1 className="text-[16px] font-bold tracking-tight text-[var(--sd-ink,#2E1D26)]">
            칭찬 다이어리
          </h1>

          <div className="flex min-w-[68px] items-center justify-end">
            {crownCount > 0 ? (
              <div
                aria-label={`받은 왕관 ${crownCount}개`}
                className="inline-flex min-h-[44px] min-w-[44px] -rotate-6 items-center justify-center gap-1 rounded-full border border-dashed border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] px-2.5 text-[13px] font-semibold text-[var(--sd-ink,#2E1D26)] shadow-sm"
              >
                <Crown className="h-4 w-4 shrink-0 text-[var(--sd-muted,#6E5457)]" />
                <span>{crownCount}</span>
              </div>
            ) : null}
          </div>
        </header>

        {/* 종이 앨범 + 오른쪽 달 인덱스 탭 */}
        <div className="flex flex-1 items-start px-2 pb-28">
          <section
            aria-label={`${headerDateText} 종이 장`}
            style={{ boxShadow: 'var(--sd-shadow-card, 0 2px 10px rgba(46,29,38,0.06))' }}
            className="relative flex min-h-[540px] flex-1 min-w-0 flex-col rounded-l-2xl rounded-br-2xl rounded-tr-lg border border-[var(--sd-line,#E4D2D2)] bg-gradient-to-b from-[#FCFAF7] to-[#FAF6EE] pl-8 pr-3.5 pt-4 pb-6"
          >
            {/* 바인더 구멍 3개 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-2.5 flex flex-col justify-between py-12"
            >
              <span className="h-3.5 w-3.5 rounded-full bg-[#E5D7D3] shadow-[inset_0_1px_2px_rgba(46,29,38,0.16)] ring-1 ring-[#D8C7C2]/80" />
              <span className="h-3.5 w-3.5 rounded-full bg-[#E5D7D3] shadow-[inset_0_1px_2px_rgba(46,29,38,0.16)] ring-1 ring-[#D8C7C2]/80" />
              <span className="h-3.5 w-3.5 rounded-full bg-[#E5D7D3] shadow-[inset_0_1px_2px_rgba(46,29,38,0.16)] ring-1 ring-[#D8C7C2]/80" />
            </div>

            {/* 라틴 대문자 머리글 + 받은/보낸 토글 */}
            <div className="border-b border-[color:color-mix(in_srgb,var(--sd-line,#E4D2D2)_80%,transparent)] pb-3.5">
              <p className="text-[14px] font-bold uppercase tracking-[0.22em] text-[var(--sd-ink,#2E1D26)]">
                {headerDateText}
              </p>

              <div
                role="tablist"
                aria-label="칭찬 분류"
                className="mt-3 grid grid-cols-2 rounded-xl border border-[var(--sd-line,#E4D2D2)] bg-[var(--sd-surface-2,#F1EBEA)] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'received'}
                  onClick={() => onTabChange('received')}
                  className={`min-h-[44px] rounded-lg text-[14px] transition-colors ${
                    tab === 'received'
                      ? 'bg-[var(--sd-card-solid,#FFFFFF)] font-semibold text-[var(--sd-ink,#2E1D26)] shadow-sm'
                      : 'font-medium text-[var(--sd-muted,#6E5457)]'
                  }`}
                >
                  받은 칭찬
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'sent'}
                  onClick={() => onTabChange('sent')}
                  className={`min-h-[44px] rounded-lg text-[14px] transition-colors ${
                    tab === 'sent'
                      ? 'bg-[var(--sd-card-solid,#FFFFFF)] font-semibold text-[var(--sd-ink,#2E1D26)] shadow-sm'
                      : 'font-medium text-[var(--sd-muted,#6E5457)]'
                  }`}
                >
                  보낸 칭찬
                </button>
              </div>
            </div>

            {/* 본문 영역 */}
            <div className="mt-4 flex flex-1 flex-col gap-3.5">
              {/* 받은 탭 맨 위: 답을 기다리는 받은 조르기 */}
              {tab === 'received' && waitingRequests.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  {waitingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-2xl border-2 border-dashed border-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_70%,transparent)] bg-[color:color-mix(in_srgb,var(--sd-rel-soft,#FDEBE6)_65%,transparent)] p-3.5"
                    >
                      <p className="break-words break-keep text-[15px] font-semibold leading-[1.5] text-[var(--sd-ink,#2E1D26)]">
                        {withSubjectParticle(req.from)} &lsquo;{req.reason}&rsquo; 칭찬을 기다려요
                      </p>
                      <div className="mt-2.5 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onOpenCompose(req)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--sd-ink-btn,#382830)] px-3.5 text-[14px] font-semibold text-[#FCFAF7]"
                        >
                          <PenLine className="h-4 w-4 shrink-0" />
                          칭찬하기
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* 로딩 / 빈 상태 / 카드 목록 */}
              {loading ? (
                <div className="flex flex-col gap-3" aria-label="불러오는 중">
                  <div className="h-28 rounded-2xl border border-[color:color-mix(in_srgb,var(--sd-line,#E4D2D2)_60%,transparent)] bg-[color:color-mix(in_srgb,var(--sd-surface-2,#F1EBEA)_70%,transparent)]" />
                  <div className="h-24 rounded-2xl border border-[color:color-mix(in_srgb,var(--sd-line,#E4D2D2)_60%,transparent)] bg-[color:color-mix(in_srgb,var(--sd-surface-2,#F1EBEA)_70%,transparent)]" />
                </div>
              ) : orderedItems.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-14 text-center">
                  <BookOpen className="h-7 w-7 text-[var(--sd-faint,#806668)]" />
                  <p className="mt-3 text-[15px] font-medium text-[var(--sd-muted,#6E5457)]">
                    이 달엔 아직 비어 있어요
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenCompose()}
                    style={{ boxShadow: 'var(--sd-shadow-btn, 0 4px 12px rgba(46,29,38,0.14))' }}
                    className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--sd-ink-btn,#382830)] px-4 text-[14px] font-semibold text-[#FCFAF7]"
                  >
                    <PenLine className="h-4 w-4 shrink-0" />
                    칭찬 한 장 쓰기
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3.5">
                  {orderedItems.map((item) => (
                    <PraiseCard
                      key={item.id}
                      item={item}
                      showDirection={tab === 'sent'}
                      isNewProminent={tab === 'received' && Boolean(item.isNew)}
                      isHighlighted={Boolean(highlightId && highlightId === item.id)}
                      onOpenReplies={onOpenReplies}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 오른쪽 달 인덱스 탭 */}
          <nav
            role="tablist"
            aria-label="달 고르기"
            className="-ml-px flex w-[44px] shrink-0 flex-col gap-1.5 pt-7"
          >
            {months.map((m, idx) => {
              const isActive = m.key === activeMonth;
              const prevYear = idx > 0 ? months[idx - 1].year : m.year;
              const showYearTag = idx > 0 && m.year !== prevYear;

              return (
                <React.Fragment key={m.key}>
                  {showYearTag ? (
                    <span className="py-0.5 text-center text-[13px] font-semibold text-[var(--sd-faint,#806668)]">
                      {String(m.year).slice(-2)}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`${m.year}년 ${m.label}월 (${m.count}건)`}
                    onClick={() => onMonthChange(m.key)}
                    className={`relative flex min-h-[44px] w-[44px] items-center justify-center rounded-r-xl border border-l-0 text-[14px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-ink,#2E1D26)] ${
                      isActive
                        ? 'z-10 border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] font-bold text-[var(--sd-ink,#2E1D26)] shadow-sm'
                        : 'border-[color:color-mix(in_srgb,var(--sd-line,#E4D2D2)_80%,transparent)] bg-[#E9DDD9] font-medium text-[var(--sd-muted,#6E5457)] hover:bg-[#F3E9E5]'
                    }`}
                  >
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 top-2 h-1.5 w-1.5 rounded-full bg-[var(--sd-rel,#E4685E)]"
                      />
                    ) : null}
                    <span>{m.label}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* 보낸 직후 확인 문구 (2초) */}
        {toast ? (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 bottom-[82px] z-30 flex justify-center px-4"
          >
            <div className="inline-flex items-center gap-2 rounded-full bg-[var(--sd-ink-btn,#382830)] px-4 py-2.5 text-[14px] font-medium text-[#FCFAF7] shadow-lg">
              <Check className="h-4 w-4 shrink-0 text-[#FCFAF7]" />
              <span>{toast}</span>
            </div>
          </div>
        ) : null}

        {/* 아래 도구줄 */}
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20">
          <div className="pointer-events-auto mx-auto flex w-full max-w-md items-center justify-between gap-2 bg-gradient-to-t from-[var(--sd-surface-2,#F1EBEA)] via-[color:color-mix(in_srgb,var(--sd-surface-2,#F1EBEA)_95%,transparent)] to-transparent px-3 pt-4 pb-[max(12px,env(safe-area-inset-bottom))]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenRequest}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] px-3 text-[13px] font-semibold text-[var(--sd-ink,#2E1D26)] shadow-sm"
              >
                <Bell className="h-4 w-4 shrink-0 text-[var(--sd-muted,#6E5457)]" />
                조르기
              </button>
              <button
                type="button"
                onClick={onOpenSearch}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] px-3 text-[13px] font-semibold text-[var(--sd-ink,#2E1D26)] shadow-sm"
              >
                <Search className="h-4 w-4 shrink-0 text-[var(--sd-muted,#6E5457)]" />
                찾기
              </button>
            </div>

            <button
              type="button"
              onClick={() => onOpenCompose()}
              style={{ boxShadow: 'var(--sd-shadow-btn, 0 4px 12px rgba(46,29,38,0.16))' }}
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-[var(--sd-ink-btn,#382830)] px-4 text-[14px] font-semibold text-[#FCFAF7]"
            >
              <PenLine className="h-4 w-4 shrink-0" />
              칭찬 한 장 쓰기
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

// 2) 칭찬 한 장 쓰기 시트
export function PraiseComposeSheet(props: {
  open: boolean;
  partner: PraiseUser;
  requestReason?: string;
  stickers: StickerOption[];
  recentKeys: string[];
  initialStickerKey: string;
  initialCount: number;
  sending: boolean;
  onClose: () => void;
  onSend: (v: { text: string; stickerKey: string; count: number }) => void;
}): ReactElement {
  const {
    open,
    partner,
    requestReason,
    stickers,
    recentKeys,
    initialStickerKey,
    initialCount,
    sending,
    onClose,
    onSend,
  } = props;

  const [text, setText] = useState('');
  const [stickerKey, setStickerKey] = useState(initialStickerKey);
  const [count, setCount] = useState(initialCount || 20);
  const [stickerTab, setStickerTab] = useState<'chars' | 'dojang' | 'classic' | 'recent'>('chars');
  const [showEmptyNotice, setShowEmptyNotice] = useState(false);

  const keep = useKeepUntilSent(open, sending);
  useEffect(() => {
    if (!open) return;
    if (!keep.opened()) return;            // 쓰는 도중 목록이 새로 와도 글을 비우지 않는다(12/25 점검)
    setShowEmptyNotice(false);
    if (!keep.fresh()) return;             // 보내지 않고 닫았던 글·그림은 그대로
    setText('');
    const resolvedKey = initialStickerKey || stickers[0]?.key || '';
    setStickerKey(resolvedKey);
    setCount(initialCount || 20);
    const initialOption = stickers.find((s) => s.key === resolvedKey);
    setStickerTab(initialOption?.group ?? 'chars');
  }, [open, initialStickerKey, initialCount, stickers]); // eslint-disable-line react-hooks/exhaustive-deps

  const dateLine = useMemo(() => formatComposeDateLine(new Date()), []);

  const visibleStickers = useMemo(() => {
    if (stickerTab === 'recent') {
      return recentKeys
        .map((key) => stickers.find((s) => s.key === key))
        .filter((s): s is StickerOption => Boolean(s));
    }
    return stickers.filter((s) => s.group === stickerTab);
  }, [stickerTab, stickers, recentKeys]);

  const selectedSticker = useMemo(
    () => stickers.find((s) => s.key === stickerKey) ?? stickers[0],
    [stickers, stickerKey]
  );

  const handleSubmit = () => {
    if (sending) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setShowEmptyNotice(true);
      return;
    }
    keep.sent();
    onSend({
      text: trimmed,
      stickerKey: selectedSticker?.key ?? stickerKey,
      count,
    });
  };

  return (
    <BottomSheet open={open} label={`${partner}에게 칭찬 한 장 쓰기`} onClose={onClose}>
      {/* 시트 머리 */}
      <div className="flex shrink-0 items-center justify-between pb-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-xl px-2 text-[15px] font-medium text-[var(--sd-muted,#6E5457)]"
        >
          취소
        </button>
        <h2 className="text-[16px] font-bold text-[var(--sd-ink,#2E1D26)]">
          {partner}에게 한 장
        </h2>
        <span aria-hidden="true" className="w-12" />
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto pb-2">
        {/* 조르기 답장 안내 */}
        {requestReason ? (
          <div className="rounded-xl border border-dashed border-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_65%,transparent)] bg-[color:color-mix(in_srgb,var(--sd-rel-soft,#FDEBE6)_60%,transparent)] px-3.5 py-2.5">
            <p className="text-[13px] font-semibold text-[var(--sd-muted,#6E5457)]">
              {withSubjectParticle(partner)} 기다리는 칭찬
            </p>
            <p className="mt-0.5 break-words break-keep text-[14px] font-medium text-[var(--sd-ink,#2E1D26)]">
              &lsquo;{requestReason}&rsquo;
            </p>
          </div>
        ) : null}

        {/* 종이 쓰기 칸 */}
        <div className="rounded-2xl border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[var(--sd-muted,#6E5457)]">
              {dateLine}
            </span>
            {selectedSticker ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
                <img src={selectedSticker.image} alt="" className="h-5 w-5 object-contain" />
                {selectedSticker.label}
              </span>
            ) : null}
          </div>

          <textarea
            value={text}
            maxLength={200}
            rows={3}
            onChange={(event) => {
              setText(event.target.value);
              if (showEmptyNotice && event.target.value.trim().length > 0) {
                setShowEmptyNotice(false);
              }
            }}
            placeholder={`${partner}에게 남길 칭찬 한 줄을 적어 주세요`}
            aria-label="칭찬 한 줄"
            className="mt-2.5 min-h-[88px] w-full resize-none bg-transparent text-[17px] font-medium leading-[1.55] text-[var(--sd-ink,#2E1D26)] placeholder:text-[var(--sd-faint,#806668)] focus:outline-none"
          />

          <div className="mt-1 flex justify-end">
            <span className="text-[13px] font-medium text-[var(--sd-faint,#806668)]">
              {text.length} / 200
            </span>
          </div>
        </div>

        {/* 스티커 그림 고르기 */}
        <div>
          <div
            role="tablist"
            aria-label="스티커 종류"
            className="grid grid-cols-4 rounded-xl border border-[var(--sd-line,#E4D2D2)] bg-[var(--sd-surface-2,#F1EBEA)] p-1"
          >
            {(
              [
                { id: 'chars', label: '꼼이·꿀됑' },
                { id: 'dojang', label: '도장' },
                { id: 'classic', label: '클래식' },
                { id: 'recent', label: '최근' },
              ] as const
            ).map((groupTab) => (
              <button
                key={groupTab.id}
                type="button"
                role="tab"
                aria-selected={stickerTab === groupTab.id}
                onClick={() => setStickerTab(groupTab.id)}
                className={`min-h-[44px] rounded-lg text-[13px] transition-colors ${
                  stickerTab === groupTab.id
                    ? 'bg-[var(--sd-card-solid,#FFFFFF)] font-semibold text-[var(--sd-ink,#2E1D26)] shadow-sm'
                    : 'font-medium text-[var(--sd-muted,#6E5457)]'
                }`}
              >
                {groupTab.label}
              </button>
            ))}
          </div>

          {visibleStickers.length === 0 ? (
            <p className="py-6 text-center text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
              아직 최근에 쓴 스티커가 없어요
            </p>
          ) : (
            <div className="mt-2.5 grid grid-cols-5 gap-2">
              {visibleStickers.map((sticker) => {
                const isSelected = sticker.key === (selectedSticker?.key ?? stickerKey);
                return (
                  <button
                    key={sticker.key}
                    type="button"
                    aria-label={sticker.label}
                    aria-pressed={isSelected}
                    onClick={() => setStickerKey(sticker.key)}
                    className={`flex min-h-[56px] items-center justify-center rounded-xl p-1.5 transition-colors ${
                      isSelected
                        ? 'border-2 border-[var(--sd-rel,#E4685E)] bg-[color:color-mix(in_srgb,var(--sd-rel-soft,#FDEBE6)_60%,transparent)]'
                        : 'border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7]'
                    }`}
                  >
                    <img
                      src={sticker.image}
                      alt={sticker.label}
                      className="h-10 w-10 object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 몇 장 */}
        <div>
          <p className="mb-2 text-[14px] font-semibold text-[var(--sd-ink,#2E1D26)]">
            몇 장
          </p>
          <div className="grid grid-cols-4 gap-2">
            {COUNT_OPTIONS.map((opt) => {
              const isSelected = count === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setCount(opt.value)}
                  className={`min-h-[44px] rounded-xl text-[13px] transition-colors ${
                    isSelected
                      ? 'border-2 border-[var(--sd-rel,#E4685E)] bg-[var(--sd-rel-soft,#FDEBE6)] font-semibold text-[var(--sd-ink,#2E1D26)]'
                      : 'border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] font-medium text-[var(--sd-muted,#6E5457)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 빈 글 안내 + 보내기 단추 */}
      <div className="shrink-0 pt-3">
        {showEmptyNotice ? (
          <div
            role="alert"
            className="mb-2.5 flex items-center justify-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_60%,transparent)] bg-[var(--sd-rel-soft,#FDEBE6)] px-3 py-2 text-[14px] font-medium text-[var(--sd-ink,#2E1D26)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-[var(--sd-ink,#2E1D26)]" />
            <span>한 줄만 적어 줘</span>
          </div>
        ) : null}

        <button
          type="button"
          disabled={sending}
          onClick={handleSubmit}
          style={{ boxShadow: 'var(--sd-shadow-btn, 0 4px 12px rgba(46,29,38,0.16))' }}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[var(--sd-ink-btn,#382830)] text-[15px] font-semibold text-[#FCFAF7] disabled:opacity-60"
        >
          <Send className="h-4 w-4 shrink-0" />
          <span>{sending ? '붙이는 중...' : '붙여서 보내기'}</span>
        </button>
      </div>
    </BottomSheet>
  );
}

// 3) 찾기 시트
export function PraiseSearchSheet(props: {
  open: boolean;
  onClose: () => void;
  query: string;
  onQueryChange: (q: string) => void;
  results: PraiseCardView[];
  calendar: { year: number; month: number; days: number[] }; // month: 1~12
  onCalendarMonth: (delta: -1 | 1) => void;
  onPickDay: (date: Date) => void;
  onPickResult: (item: PraiseCardView) => void;
}): ReactElement {
  const {
    open,
    onClose,
    query,
    onQueryChange,
    results,
    calendar,
    onCalendarMonth,
    onPickDay,
    onPickResult,
  } = props;

  const trimmedQuery = query.trim();
  const activeDaySet = useMemo(() => new Set(calendar.days), [calendar.days]);

  const calendarGrid = useMemo(() => {
    const firstWeekday = new Date(calendar.year, calendar.month - 1, 1).getDay();
    const totalDays = new Date(calendar.year, calendar.month, 0).getDate();
    const blanks = Array.from({ length: firstWeekday }, () => null);
    const days = Array.from({ length: totalDays }, (_, i) => i + 1);
    return [...blanks, ...days];
  }, [calendar.year, calendar.month]);

  const today = new Date();
  const isCurrentCalendarMonth =
    today.getFullYear() === calendar.year && today.getMonth() + 1 === calendar.month;

  return (
    <BottomSheet open={open} label="칭찬 찾기" onClose={onClose}>
      <div className="flex shrink-0 items-center justify-between pb-3">
        <h2 className="text-[16px] font-bold text-[var(--sd-ink,#2E1D26)]">
          칭찬 찾기
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-[14px] font-medium text-[var(--sd-muted,#6E5457)]"
        >
          <X className="h-4 w-4 shrink-0" />
          닫기
        </button>
      </div>

      {/* 검색 입력창 */}
      <div className="flex min-h-[46px] shrink-0 items-center gap-2 rounded-xl border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] px-3">
        <Search className="h-4 w-4 shrink-0 text-[var(--sd-muted,#6E5457)]" />
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="기억나는 말로 찾아보기"
          aria-label="칭찬 검색어"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--sd-ink,#2E1D26)] placeholder:text-[var(--sd-faint,#806668)] focus:outline-none"
        />
        {query.length > 0 ? (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            className="inline-flex min-h-[44px] items-center gap-1 px-1.5 text-[13px] font-medium text-[var(--sd-muted,#6E5457)]"
          >
            <X className="h-3.5 w-3.5 shrink-0" />
            지우기
          </button>
        ) : null}
      </div>

      {/* 검색어 없으면 달력, 있으면 결과 목록 */}
      <div className="mt-4 flex-1 overflow-y-auto pb-2">
        {trimmedQuery.length === 0 ? (
          <div className="rounded-2xl border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] p-3.5">
            <div className="flex items-center justify-between gap-2 pb-3">
              <button
                type="button"
                onClick={() => onCalendarMonth(-1)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-[13px] font-medium text-[var(--sd-muted,#6E5457)] hover:bg-[var(--sd-surface-2,#F1EBEA)]"
              >
                <ChevronLeft className="h-4 w-4 shrink-0" />
                이전
              </button>

              <span className="text-[15px] font-bold text-[var(--sd-ink,#2E1D26)]">
                {calendar.year}년 {calendar.month}월
              </span>

              <button
                type="button"
                onClick={() => onCalendarMonth(1)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-[13px] font-medium text-[var(--sd-muted,#6E5457)] hover:bg-[var(--sd-surface-2,#F1EBEA)]"
              >
                다음
                <ChevronRight className="h-4 w-4 shrink-0" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 pb-1 text-center">
              {WEEKDAY_KR.map((dayName) => (
                <span
                  key={dayName}
                  className="py-1 text-[13px] font-semibold text-[var(--sd-muted,#6E5457)]"
                >
                  {dayName}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarGrid.map((day, idx) => {
                if (day === null) {
                  return <div key={`blank-${idx}`} className="min-h-[44px]" />;
                }
                const hasPraise = activeDaySet.has(day);
                const isToday = isCurrentCalendarMonth && today.getDate() === day;

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => onPickDay(new Date(calendar.year, calendar.month - 1, day))}
                    aria-label={`${calendar.year}년 ${calendar.month}월 ${day}일${hasPraise ? ', 칭찬 있음' : ''}`}
                    className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl transition-colors ${
                      hasPraise
                        ? 'bg-[color:color-mix(in_srgb,var(--sd-rel-soft,#FDEBE6)_55%,transparent)] font-semibold text-[var(--sd-ink,#2E1D26)]'
                        : 'text-[var(--sd-muted,#6E5457)] hover:bg-[var(--sd-surface-2,#F1EBEA)]'
                    } ${isToday ? 'ring-1 ring-[color:color-mix(in_srgb,var(--sd-ink,#2E1D26)_35%,transparent)]' : ''}`}
                  >
                    <span className="text-[14px] leading-none">{day}</span>
                    <span
                      aria-hidden="true"
                      className={`mt-1 h-1.5 w-1.5 rounded-full ${
                        hasPraise ? 'bg-[var(--sd-rel,#E4685E)]' : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : results.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-[14px] font-medium text-[var(--sd-muted,#6E5457)]">
              &lsquo;{trimmedQuery}&rsquo;에 맞는 칭찬이 없어요
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onPickResult(item)}
                className="w-full min-h-[44px] rounded-2xl border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] p-3.5 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
                    {formatShortDate(item.createdAt)} · {item.from}
                  </span>
                  {item.kind === 'praise' ? (
                    <span className="text-[13px] font-medium text-[var(--sd-faint,#806668)]">
                      {item.stickerCount}장
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 break-words break-keep text-[15px] font-medium leading-[1.55] text-[var(--sd-ink,#2E1D26)]">
                  <HighlightedText text={item.reason} query={trimmedQuery} />
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

// 4) 답장 시트
export function PraiseReplySheet(props: {
  open: boolean;
  item: PraiseCardView | null;
  replies: ReplyView[];
  sending: boolean;
  onClose: () => void;
  onSend: (text: string) => void | Promise<boolean>;   // false = 못 붙였다
  onDelete: (id: string) => void;
}): ReactElement {
  const { open, item, replies, sending, onClose, onSend, onDelete } = props;

  const [draft, setDraftText] = useState('');
  // 카드마다 쓰던 답장을 따로 둔다 — 다른 칭찬을 열면 섞이지 않게
  const drafts = useRef<Record<string, string>>({});
  const itemId = item?.id;
  useEffect(() => { if (itemId) setDraftText(drafts.current[itemId] ?? ''); }, [itemId]);
  const itemRef = useRef(itemId);
  itemRef.current = itemId;
  const setDraft = (v: string) => { if (itemId) drafts.current[itemId] = v; setDraftText(v); };
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const pressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      clearPressTimer();
      setConfirmDeleteId(null);
      setDraft('');
      return;
    }
    setConfirmDeleteId(null);
  }, [open, item?.id]);

  useEffect(() => clearPressTimer, []);

  const handleStartLongPress = (reply: ReplyView, clientX: number, clientY: number) => {
    if (!reply.mine) return;
    clearPressTimer();
    pressOriginRef.current = { x: clientX, y: clientY };
    pressTimerRef.current = window.setTimeout(() => {
      setConfirmDeleteId(reply.id);
      pressTimerRef.current = null;
    }, 520);
  };

  const handleMoveLongPress = (clientX: number, clientY: number) => {
    if (!pressOriginRef.current) return;
    const dx = Math.abs(clientX - pressOriginRef.current.x);
    const dy = Math.abs(clientY - pressOriginRef.current.y);
    if (dx > 8 || dy > 8) {
      clearPressTimer();
    }
  };

  const handleSendReply = () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    void Promise.resolve(onSend(trimmed)).then((ok) => {
      if (ok === false || !itemId) return;   // 못 붙였으면 글을 남긴다
      if (drafts.current[itemId]?.trim() === trimmed) drafts.current[itemId] = '';
      if (itemRef.current === itemId) setDraftText(drafts.current[itemId] ?? '');
    });
  };

  return (
    <BottomSheet open={open} label="답장" onClose={onClose}>
      {/* 시트 머리 */}
      <div className="flex shrink-0 items-center justify-between pb-3">
        <h2 className="text-[16px] font-bold text-[var(--sd-ink,#2E1D26)]">
          답장
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-xl px-3 text-[15px] font-medium text-[var(--sd-muted,#6E5457)]"
        >
          닫기
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto pb-3">
        {/* 원래 칭찬 카드 (작게) */}
        {item ? (
          <div className="rounded-2xl border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
                {item.from} → {item.to} · {formatShortDate(item.createdAt)}
              </span>
              {item.kind === 'praise' ? (
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
                  {item.stickerImage ? (
                    <img
                      src={item.stickerImage}
                      alt={item.stickerLabel}
                      className="h-7 w-7 object-contain"
                    />
                  ) : null}
                  {item.stickerCount}장
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 whitespace-pre-wrap break-words break-keep text-[15px] font-medium leading-[1.55] text-[var(--sd-ink,#2E1D26)]">
              {item.reason}
            </p>
          </div>
        ) : null}

        {/* 답장 목록 */}
        {replies.length === 0 ? (
          <p className="py-8 text-center text-[14px] font-medium text-[var(--sd-muted,#6E5457)]">
            아직 답장이 없어요
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {replies.map((reply) => {
              const isConfirming = confirmDeleteId === reply.id;
              return (
                <div key={reply.id} className="flex flex-col gap-1.5">
                  <div
                    tabIndex={reply.mine ? 0 : undefined}
                    aria-label={
                      reply.mine
                        ? `${reply.by} 답장: ${reply.text}. 길게 누르거나 Delete 키를 누르면 지울 수 있습니다.`
                        : undefined
                    }
                    onPointerDown={(event) =>
                      handleStartLongPress(reply, event.clientX, event.clientY)
                    }
                    onPointerMove={(event) =>
                      handleMoveLongPress(event.clientX, event.clientY)
                    }
                    onPointerUp={clearPressTimer}
                    onPointerCancel={clearPressTimer}
                    onPointerLeave={clearPressTimer}
                    onContextMenu={(event) => {
                      if (!reply.mine) return;
                      event.preventDefault();
                      clearPressTimer();
                      setConfirmDeleteId(reply.id);
                    }}
                    onKeyDown={(event) => {
                      if (!reply.mine) return;
                      if (event.key === 'Delete' || event.key === 'Backspace') {
                        event.preventDefault();
                        setConfirmDeleteId(reply.id);
                      }
                    }}
                    style={reply.mine ? { WebkitTouchCallout: 'none' } : undefined}
                    className={`rounded-2xl border px-3.5 py-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-ink,#2E1D26)] ${
                      reply.mine
                        ? 'select-none border-[#E6D89C] bg-[#FFF7D6]'
                        : 'border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[var(--sd-muted,#6E5457)]">
                        {reply.by}
                      </span>
                      <span className="text-[13px] font-medium text-[var(--sd-faint,#806668)]">
                        {formatReplyTime(reply.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words break-keep text-[15px] font-medium leading-[1.5] text-[var(--sd-ink,#2E1D26)]">
                      {reply.text}
                    </p>
                  </div>

                  {isConfirming ? (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_55%,transparent)] bg-[color:color-mix(in_srgb,var(--sd-rel-soft,#FDEBE6)_80%,transparent)] px-3 py-2"
                    >
                      <span className="text-[14px] font-semibold text-[var(--sd-ink,#2E1D26)]">
                        이 답장 지울까요?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(reply.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[44px] rounded-xl border border-[var(--sd-rel,#E4685E)] bg-[#FCFAF7] px-3.5 text-[14px] font-semibold text-[var(--sd-ink,#2E1D26)]"
                        >
                          지우기
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[44px] rounded-xl border border-[var(--sd-line,#E4D2D2)] bg-[var(--sd-surface-2,#F1EBEA)] px-3.5 text-[14px] font-medium text-[var(--sd-ink,#2E1D26)]"
                        >
                          그대로 두기
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}

            {replies.some((r) => r.mine) ? (
              <p className="pt-1 text-center text-[13px] font-medium text-[var(--sd-faint,#806668)]">
                내 답장을 길게 누르면 지울 수 있어요
              </p>
            ) : null}
          </div>
        )}
      </div>

      {/* 답장 입력창 */}
      <div className="flex shrink-0 items-center gap-2 border-t border-[var(--sd-line,#E4D2D2)] pt-3">
        <input
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              handleSendReply();
            }
          }}
          placeholder="답장 한 줄 적기"
          aria-label="답장 한 줄 적기"
          className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] px-3.5 text-[15px] text-[var(--sd-ink,#2E1D26)] placeholder:text-[var(--sd-faint,#806668)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-ink,#2E1D26)]"
        />
        <button
          type="button"
          disabled={sending || draft.trim().length === 0}
          onClick={handleSendReply}
          className="min-h-[44px] shrink-0 rounded-xl bg-[var(--sd-ink-btn,#382830)] px-4 text-[14px] font-semibold text-[#FCFAF7] disabled:opacity-45"
        >
          보내기
        </button>
      </div>
    </BottomSheet>
  );
}

// 5) 조르기 쓰는 창 — 제미나이 Pro 2026-12-08 두 번째 답(우댕 「조르기 창은 제미나이에 같은 결로 하나 더」)
// 5) 조르기 쓰는 창
export function PraiseRequestSheet(props: {
  open: boolean;
  partner: PraiseUser;
  sending: boolean;
  onClose: () => void;
  onSend: (text: string) => void;
}): ReactElement {
  const { open, partner, sending, onClose, onSend } = props;

  const [text, setText] = useState('');
  const [showEmptyNotice, setShowEmptyNotice] = useState(false);

  const me: PraiseUser = partner === '꼼이' ? '우댕' : '꼼이';
  const examples = [
    '오늘 운동 다녀왔어',
    '설거지 다 해 놨어',
    '오늘 일찍 일어났어',
    '오늘도 열심히 버텼어',
  ] as const;

  const keep = useKeepUntilSent(open, sending);
  useEffect(() => {
    if (!open || !keep.opened()) return;
    if (keep.fresh()) setText('');
    setShowEmptyNotice(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const trimmedText = text.trim();
  const previewLine = trimmedText.replace(/\s*\n+\s*/g, ' ');

  const handleSubmit = () => {
    if (sending) return;
    if (!trimmedText) {
      setShowEmptyNotice(true);
      return;
    }
    keep.sent();
    onSend(trimmedText);
  };

  return (
    <BottomSheet open={open} label={`${partner}에게 칭찬 조르기`} onClose={onClose}>
      {/* 시트 머리 */}
      <div className="flex shrink-0 items-center justify-between pb-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] rounded-xl px-2 text-[15px] font-medium text-[var(--sd-muted,#6E5457)]"
        >
          취소
        </button>
        <h2 className="text-[16px] font-bold text-[var(--sd-ink,#2E1D26)]">
          {partner}에게 조르기
        </h2>
        <span aria-hidden="true" className="w-12" />
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto pb-2">
        {/* 종이 쓰기 칸 */}
        <div className="rounded-2xl border border-dashed border-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_65%,transparent)] bg-[#FCFAF7] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sd-rel,#E4685E)]">
              <Bell className="h-3.5 w-3.5 shrink-0" />
              <span>칭찬 조르기</span>
            </span>
            <span className="text-[13px] font-medium text-[var(--sd-muted,#6E5457)]">
              한 줄 부탁
            </span>
          </div>

          <textarea
            value={text}
            maxLength={160}
            rows={3}
            onChange={(event) => {
              const next = event.target.value;
              setText(next);
              if (showEmptyNotice && next.trim().length > 0) {
                setShowEmptyNotice(false);
              }
            }}
            placeholder={`${partner}에게 칭찬받고 싶은 일을 적어 주세요`}
            aria-label="조를 내용 한 줄"
            className="mt-2.5 min-h-[80px] w-full resize-none break-keep bg-transparent text-[17px] font-medium leading-[1.55] text-[var(--sd-ink,#2E1D26)] placeholder:text-[var(--sd-faint,#806668)] focus:outline-none"
          />

          <div className="mt-1 flex justify-end">
            <span className="text-[13px] font-medium text-[var(--sd-faint,#806668)]">
              {text.length} / 160
            </span>
          </div>
        </div>

        {/* 예시 칩 */}
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sd-muted,#6E5457)]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--sd-rel,#E4685E)]" />
            <span>이런 말도 좋아요</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {examples.map((example) => {
              const isSelected = trimmedText === example;
              return (
                <button
                  key={example}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setText(example);
                    if (showEmptyNotice) {
                      setShowEmptyNotice(false);
                    }
                  }}
                  className={`min-h-[44px] break-keep rounded-full px-3.5 py-2 text-[13px] transition-colors ${
                    isSelected
                      ? 'border border-[var(--sd-rel,#E4685E)] bg-[var(--sd-rel-soft,#FDEBE6)] font-semibold text-[var(--sd-ink,#2E1D26)] ring-1 ring-[var(--sd-rel,#E4685E)]'
                      : 'border border-[var(--sd-line,#E4D2D2)] bg-[#FCFAF7] font-medium text-[var(--sd-muted,#6E5457)]'
                  }`}
                >
                  {example}
                </button>
              );
            })}
          </div>
        </div>

        {/* 상대 화면 미리보기 */}
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-[var(--sd-muted,#6E5457)]">
            {partner} 화면엔 이렇게 보여요
          </p>
          <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_65%,transparent)] bg-[color:color-mix(in_srgb,var(--sd-rel-soft,#FDEBE6)_60%,transparent)] px-3.5 py-3">
            <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sd-rel,#E4685E)]" />
            <p className="min-w-0 flex-1 break-keep break-words text-[14px] leading-[1.5] text-[var(--sd-ink,#2E1D26)]">
              <span className="font-medium">{withSubjectParticle(me)} </span>
              {previewLine ? (
                <span className="font-semibold text-[var(--sd-ink,#2E1D26)]">
                  &lsquo;{previewLine}&rsquo;
                </span>
              ) : (
                <span className="font-medium text-[var(--sd-faint,#806668)]">
                  &lsquo;&hellip;&rsquo;
                </span>
              )}
              <span className="font-medium"> 칭찬을 기다려요</span>
            </p>
          </div>
        </div>
      </div>

      {/* 빈 글 안내 + 보내기 단추 */}
      <div className="shrink-0 pt-3">
        {showEmptyNotice ? (
          <div
            role="alert"
            className="mb-2.5 flex items-center justify-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--sd-rel,#E4685E)_60%,transparent)] bg-[var(--sd-rel-soft,#FDEBE6)] px-3 py-2 text-[14px] font-medium text-[var(--sd-ink,#2E1D26)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-[var(--sd-ink,#2E1D26)]" />
            <span>한 줄만 적어 줘</span>
          </div>
        ) : null}

        <button
          type="button"
          disabled={sending}
          onClick={handleSubmit}
          style={{ boxShadow: 'var(--sd-shadow-btn, 0 4px 12px rgba(46,29,38,0.16))' }}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[var(--sd-ink-btn,#382830)] text-[15px] font-semibold text-[#FCFAF7] disabled:opacity-60"
        >
          <Send className="h-4 w-4 shrink-0" />
          <span>{sending ? '보내는 중...' : '조르기 보내기'}</span>
        </button>
      </div>
    </BottomSheet>
  );
}
