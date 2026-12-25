'use client';
// 출퇴근 열차 설정 시트 — 제미나이 시안(2026-12-22). 바꾼 것: 「역 이름」 구역(집 앞역·저녁에 타는 역) 추가,
// 설정 모양은 lib/commute.ts 로 옮김, 미리보기 기본 내보내기 뺌. 홈에선 CommuteHomeCard 가 body 로 portal 해서 연다.
// 12/22 더함: 시간표가 있으면 「시각 더하기」에서 시간표 열차를 눌러 고름(choices), 「꼼이 폰 알림」 구역(열차 알림 창·코레일 소식).

import type React from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Loader2, Minus, Plus, X } from 'lucide-react';

import type { CommuteSettings } from '@/lib/commute';
export type { CommuteSettings };

const DRIVE_MIN = 1;
const DRIVE_MAX = 40;
const BUFFER_MIN = 0;
const BUFFER_MAX = 20;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

const SYSTEM_FONT_STACK =
  "system-ui, -apple-system, 'Apple SD Gothic Neo', 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif";

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function isValidTime(value: string): boolean {
  return TIME_RE.test(value);
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function formatShortTime(time: string): string {
  if (!isValidTime(time)) return time;
  const [h, m] = time.split(':');
  return `${Number(h)}:${m}`;
}

function minutesToShortTime(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

function normalizeTrains(list: string[]): string[] {
  const unique = new Set<string>();
  for (const item of list) {
    if (isValidTime(item)) unique.add(item);
  }
  return Array.from(unique).sort();
}

// 「청량리역」→「청량리」. 서울시 실시간은 역 이름에 「역」을 안 붙인다.
function cleanStation(v?: string): string {
  return (v ?? '').trim().replace(/\s+/g, '').replace(/역$/, '').slice(0, 12);
}

function normalizeSettings(input: CommuteSettings): CommuteSettings {
  return {
    ...input,
    enabled: Boolean(input.enabled),
    morningTrains: normalizeTrains(input.morningTrains),
    driveMin: clamp(Math.round(input.driveMin), DRIVE_MIN, DRIVE_MAX),
    bufferMin: clamp(Math.round(input.bufferMin), BUFFER_MIN, BUFFER_MAX),
    eveningFrom: input.eveningFrom,
    eveningTo: input.eveningTo,
    homeStation: cleanStation(input.homeStation),
    eveningStation: cleanStation(input.eveningStation),
  };
}

function isSameSettings(a: CommuteSettings, b: CommuteSettings): boolean {
  if (
    a.enabled !== b.enabled ||
    a.driveMin !== b.driveMin ||
    a.bufferMin !== b.bufferMin ||
    a.eveningFrom !== b.eveningFrom ||
    a.eveningTo !== b.eveningTo ||
    cleanStation(a.homeStation) !== cleanStation(b.homeStation) ||
    cleanStation(a.eveningStation) !== cleanStation(b.eveningStation) ||
    a.pushOn !== b.pushOn ||
    a.pushMorningFrom !== b.pushMorningFrom ||
    a.pushMorningTo !== b.pushMorningTo ||
    a.pushEveningFrom !== b.pushEveningFrom ||
    a.pushEveningTo !== b.pushEveningTo ||
    a.newsOn !== b.newsOn ||
    a.preAlertOn !== b.preAlertOn ||
    a.morningTrains.length !== b.morningTrains.length
  ) {
    return false;
  }
  return a.morningTrains.every((t, i) => t === b.morningTrains[i]);
}

function suggestNextTime(trains: string[]): string {
  if (trains.length === 0) return '07:58';
  const candidate = '08:00';
  if (!trains.includes(candidate)) return candidate;
  const last = trains[trains.length - 1];
  const nextMin = Math.min(toMinutes(last) + 20, 23 * 60 + 59);
  const h = Math.floor(nextMin / 60);
  const m = nextMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

interface PreviewResult {
  tone: 'active' | 'off' | 'warn';
  text: string;
  target?: string;
  leave?: string;
}

function buildPreview(settings: CommuteSettings, isEveningValid: boolean): PreviewResult {
  if (!settings.enabled) {
    return {
      tone: 'off',
      text: '지금은 홈에서 출퇴근 카드를 숨겨 두었어요',
    };
  }
  if (!isEveningValid) {
    return {
      tone: 'warn',
      text: '저녁 끝 시각을 시작 시각보다 늦게 골라 주세요',
    };
  }
  if (settings.morningTrains.length === 0) {
    return {
      tone: 'off',
      text: '아침 열차를 넣으면 나갈 시각을 보여 드려요',
    };
  }
  const targetRaw = settings.morningTrains[Math.floor(settings.morningTrains.length / 2)];
  const leaveMin = toMinutes(targetRaw) - settings.driveMin - settings.bufferMin;
  const target = formatShortTime(targetRaw);
  const leave = minutesToShortTime(leaveMin);
  return {
    tone: 'active',
    text: `이대로면 ${target} 열차는 ${leave}에 나가요`,
    target,
    leave,
  };
}

function ToggleRow(p: { label: string; on: boolean; reduced: boolean; onToggle: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={p.on}
      onClick={p.onToggle}
      className="mt-2 flex min-h-[44px] w-full items-center justify-between gap-4 rounded-[12px] py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="text-[15px] font-medium text-[var(--sd-ink)]">{p.label}</span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 ${
          p.on ? 'bg-[var(--sd-rel)]' : 'bg-[var(--sd-line)]'
        }`}
      >
        <motion.span
          animate={{ x: p.on ? 20 : 0 }}
          transition={p.reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 34 }}
          className="block h-6 w-6 rounded-full bg-[var(--sd-card-solid)] shadow-[var(--sd-shadow-btn)]"
        />
      </span>
    </button>
  );
}

function RangeRow(p: { label: string; from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }): React.JSX.Element {
  const cls = 'min-h-[44px] w-full min-w-0 rounded-[12px] border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-2.5 text-[15px] font-semibold tabular-nums text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed';
  return (
    <div className="grid grid-cols-[40px_1fr_auto_1fr] items-center gap-2">
      <span className="text-[14px] font-medium text-[var(--sd-muted)]">{p.label}</span>
      <input type="time" aria-label={`${p.label} 알림 시작`} value={p.from} onChange={(e) => p.onFrom(e.target.value)} className={cls} />
      <span aria-hidden="true" className="text-[15px] text-[var(--sd-muted)]">~</span>
      <input type="time" aria-label={`${p.label} 알림 끝`} value={p.to} onChange={(e) => p.onTo(e.target.value)} className={cls} />
    </div>
  );
}

interface MinutesStepperProps {
  sectionLabel: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}

function MinutesStepper({
  sectionLabel,
  description,
  value,
  min,
  max,
  disabled = false,
  onChange,
}: MinutesStepperProps): React.JSX.Element {
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--sd-cardlabel)]">
          {sectionLabel}
        </h3>
        {description ? (
          <p className="mt-1 text-[13px] leading-snug text-[var(--sd-muted)]">{description}</p>
        ) : (
          <p className="mt-1 text-[13px] leading-snug text-[var(--sd-faint)] tabular-nums">
            {min}~{max}분 사이
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(clamp(value - 1, min, max))}
          disabled={!canDecrease}
          aria-label={`${sectionLabel} 1분 줄이기`}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--sd-line)] bg-[var(--sd-surface-2)] text-[var(--sd-ink)] shadow-[var(--sd-shadow-btn)] transition-opacity active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Minus className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
        </button>

        <div
          aria-live="polite"
          className="flex min-w-[68px] items-baseline justify-center gap-0.5 tabular-nums"
        >
          <span className="text-[24px] font-bold leading-none tracking-[-0.02em] text-[var(--sd-ink)]">
            {value}
          </span>
          <span className="text-[14px] font-medium text-[var(--sd-muted)]">분</span>
        </div>

        <button
          type="button"
          onClick={() => onChange(clamp(value + 1, min, max))}
          disabled={!canIncrease}
          aria-label={`${sectionLabel} 1분 늘리기`}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--sd-line)] bg-[var(--sd-surface-2)] text-[var(--sd-ink)] shadow-[var(--sd-shadow-btn)] transition-opacity active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Plus className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function CommuteSettingsSheet(p: {
  open: boolean;
  value: CommuteSettings;
  onClose: () => void;
  onSave: (next: CommuteSettings) => void | Promise<void>;
  saving?: boolean;
  /** 시간표 아침 열차('HH:MM') — 있으면 「시각 더하기」에서 눌러 고른다 */
  choices?: string[];
  /** 시간표 출처 한 줄 */
  choicesNote?: string;
  /** choices 중 ITX 인 시각 — 칩에 「ITX」를 붙인다 */
  itxChoices?: string[];
  /** 쉬는 날(우댕 12/22 「쉬기 넣어」) — label 은 오늘·내일·월요일. 누르면 바로 적용(저장 단추와 따로) */
  dayOff?: { label: string; on: boolean; onToggle: () => void };
}): React.JSX.Element {
  const { open, value, onClose, onSave, saving = false, choices = [], choicesNote, itxChoices = [] } = p;
  const shouldReduceMotion = useReducedMotion();

  const titleId = useId();
  const eveningFromId = useId();
  const eveningToId = useId();
  const addTimeInputId = useId();
  const homeStationId = useId();
  const eveningStationId = useId();

  const sheetRef = useRef<HTMLDivElement>(null);
  const addTimeInputRef = useRef<HTMLInputElement>(null);
  const prevOpenRef = useRef(false);
  const prevValueKeyRef = useRef('');

  const baseline = useMemo(() => normalizeSettings(value), [value]);
  const baselineKey = useMemo(() => JSON.stringify(baseline), [baseline]);

  const [draft, setDraft] = useState<CommuteSettings>(baseline);
  const [isAddingTime, setIsAddingTime] = useState(false);
  const [pendingTime, setPendingTime] = useState(() => suggestNextTime(baseline.morningTrains));
  const [timeError, setTimeError] = useState<string | null>(null);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    const valueChanged = baselineKey !== prevValueKeyRef.current;
    if (justOpened || (open && valueChanged)) {
      setDraft(baseline);
      setIsAddingTime(false);
      setPendingTime(suggestNextTime(baseline.morningTrains));
      setTimeError(null);
    }
    prevOpenRef.current = open;
    prevValueKeyRef.current = baselineKey;
  }, [open, baseline, baselineKey]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      sheetRef.current?.focus({ preventScroll: true });
    }, 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (isAddingTime) {
      addTimeInputRef.current?.focus();
    }
  }, [isAddingTime]);

  const isEveningValid =
    isValidTime(draft.eveningFrom) &&
    isValidTime(draft.eveningTo) &&
    toMinutes(draft.eveningFrom) < toMinutes(draft.eveningTo);
  const rangeOk = (a: string, b: string) => isValidTime(a) && isValidTime(b) && toMinutes(a) < toMinutes(b);
  const isPushValid = !draft.pushOn || (rangeOk(draft.pushMorningFrom, draft.pushMorningTo) && rangeOk(draft.pushEveningFrom, draft.pushEveningTo));
  const openChoices = choices.filter((c) => !draft.morningTrains.includes(c));

  const isDirty = !isSameSettings(draft, baseline);
  const canSave = isDirty && isEveningValid && isPushValid && !saving;
  const preview = useMemo(() => buildPreview(draft, isEveningValid), [draft, isEveningValid]);

  // 저장하는 중에도 닫힌다 — 끊긴 곳(지하철)에서 저장을 누르면 창에 갇혔다(12/25 점검). 저장은 뒤에서 계속된다.
  const handleClose = () => onClose();

  const handleRemoveTrain = (target: string) => {
    setDraft((prev) => ({
      ...prev,
      morningTrains: prev.morningTrains.filter((item) => item !== target),
    }));
  };

  const handleOpenAddTime = () => {
    setPendingTime(suggestNextTime(draft.morningTrains));
    setTimeError(null);
    setIsAddingTime(true);
  };

  const handleConfirmAddTime = () => {
    if (!isValidTime(pendingTime)) {
      setTimeError('시각을 골라 주세요.');
      return;
    }
    if (draft.morningTrains.includes(pendingTime)) {
      setTimeError('이미 넣어 둔 시각이에요.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      morningTrains: normalizeTrains([...prev.morningTrains, pendingTime]),
    }));
    setTimeError(null);
    setIsAddingTime(false);
  };

  const handleSave = () => {
    if (!canSave) return;
    onSave(normalizeSettings(draft));
  };

  const sheetTransition = shouldReduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, damping: 34, stiffness: 380, mass: 0.9 };

  const backdropTransition = shouldReduceMotion ? { duration: 0 } : { duration: 0.2 };

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          style={{ fontFamily: SYSTEM_FONT_STACK }}
        >
          {/* 반투명 어두운 뒤 배경 (주어진 CSS 변수만 사용, 다크 모드에서도 항상 어둡게 처리) */}
          <motion.div
            aria-hidden="true"
            onClick={handleClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.44 }}
            exit={{ opacity: 0 }}
            transition={backdropTransition}
            style={{ filter: 'brightness(0)' }}
            className="fixed inset-0 bg-[var(--sd-ink)]"
          />

          {/* 아래에서 올라오는 설정 시트 */}
          <motion.div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0, y: 0 } : { y: '100%' }}
            transition={sheetTransition}
            className="relative z-10 flex max-h-[88vh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[28px] bg-[var(--sd-card-solid)] text-[var(--sd-ink)] shadow-[var(--sd-shadow-card)] outline-none supports-[height:100dvh]:max-h-[88dvh]"
          >
            {/* 손잡이 막대 + 머리 */}
            <div className="shrink-0 px-5 pt-2.5">
              <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-[var(--sd-line)]" aria-hidden="true" />
              <div className="flex min-h-[48px] items-center justify-between gap-3 pb-2">
                <h2
                  id={titleId}
                  className="text-[18px] font-bold leading-tight tracking-[-0.02em] text-[var(--sd-ink)]"
                >
                  출퇴근 열차 설정
                </h2>
                <button
                  type="button"
                  onClick={handleClose}
                  className="-mr-2 inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-3 text-[14px] font-medium text-[var(--sd-muted)] transition-colors hover:bg-[var(--sd-surface-2)] hover:text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] disabled:opacity-40"
                >
                  <X className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  <span>닫기</span>
                </button>
              </div>
            </div>

            {/* 스크롤 본문 */}
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain border-t border-[var(--sd-line)] px-5">
              {/* 0. 쉬는 날 — 연차·재택 날 그날 열차 알림 끄기. 밤엔 다음 출근날(연차 날 아침 알림에 안 깨게). 저장 단추와 따로 바로 적용. */}
              {p.dayOff && (
                <section className="border-b border-[var(--sd-line)] py-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--sd-cardlabel)]">
                        쉬는 날
                      </h3>
                      <p className="mt-1 text-[13px] leading-snug text-[var(--sd-muted)]">
                        {p.dayOff.on
                          ? `${p.dayOff.label}은 기차 알림을 쉬어요. 그날이 지나면 저절로 다시 켜져요.`
                          : `연차·재택처럼 기차를 안 타면 ${p.dayOff.label} 하루 기차 알림을 꺼요.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={p.dayOff.onToggle}
                      aria-pressed={p.dayOff.on}
                      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[14px] px-3.5 text-[14px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] ${
                        p.dayOff.on
                          ? 'border border-[var(--sd-line)] bg-[var(--sd-card-solid)] text-[var(--sd-ink)]'
                          : 'bg-[var(--sd-rel-soft)] text-[var(--sd-rel)]'
                      }`}
                    >
                      {p.dayOff.on ? '다시 켜기' : `${p.dayOff.label} 쉬기`}
                    </button>
                  </div>
                </section>
              )}
              {/* 꺼짐 상태일 때 세부 설정 구역이 흐려짐 */}
              <fieldset
                disabled={!draft.enabled || saving}
                className={`m-0 min-w-0 border-0 p-0 transition-opacity duration-200 ${
                  draft.enabled ? 'opacity-100' : 'opacity-45'
                }`}
              >
                {/* 1. 역 이름 — 코드(공개 저장소)엔 역 이름을 안 적고 여기에만 둔다 */}
                <section className="py-5">
                  <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--sd-cardlabel)]">
                    역 이름
                  </h3>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label htmlFor={homeStationId} className="mb-1.5 block text-[13px] font-medium text-[var(--sd-muted)]">
                        집 앞역
                      </label>
                      <input
                        id={homeStationId}
                        type="text"
                        inputMode="text"
                        autoComplete="off"
                        maxLength={13}
                        placeholder="아침에 타는 역"
                        value={draft.homeStation ?? ''}
                        onChange={(e) => setDraft((prev) => ({ ...prev, homeStation: e.target.value }))}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-3 text-[15px] font-semibold text-[var(--sd-ink)] placeholder:font-medium placeholder:text-[var(--sd-faint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed"
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={eveningStationId} className="mb-1.5 block text-[13px] font-medium text-[var(--sd-muted)]">
                        {/* 12/23 꼼이가 이 칸에 회사 앞 지하철역을 넣음(「저녁에 타는 역」이 회사 앞역으로 읽힘) → 경춘선 타는 역이라고 못 박음 */}
                        퇴근길 경춘선 타는 역
                      </label>
                      <input
                        id={eveningStationId}
                        type="text"
                        inputMode="text"
                        autoComplete="off"
                        maxLength={13}
                        placeholder="경춘선 갈아타는 역"
                        value={draft.eveningStation ?? ''}
                        onChange={(e) => setDraft((prev) => ({ ...prev, eveningStation: e.target.value }))}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-3 text-[15px] font-semibold text-[var(--sd-ink)] placeholder:font-medium placeholder:text-[var(--sd-faint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>
                  <p className="mt-2.5 text-[13px] leading-snug text-[var(--sd-muted)]">
                    회사 앞역이 아니라 경춘선으로 갈아타는 역이에요. 저녁 실시간·열차 시각이 이 역 기준이에요.
                  </p>
                </section>

                {/* 2. 아침 — 평소 타는 열차 */}
                <section className="border-t border-[var(--sd-line)] py-5">
                  <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--sd-cardlabel)]">
                    아침 — 평소 타는 열차
                  </h3>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {draft.morningTrains.length > 0 ? (
                      draft.morningTrains.map((train) => {
                        const short = formatShortTime(train);
                        return (
                          <span
                            key={train}
                            className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--sd-line)] bg-[var(--sd-surface-2)] pl-3.5 text-[15px] font-semibold tabular-nums text-[var(--sd-ink)]"
                          >
                            <span>{train}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveTrain(train)}
                              aria-label={`${short} 열차 지우기`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--sd-muted)] transition-colors hover:text-[var(--sd-crit)] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed"
                            >
                              <X className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                            </button>
                          </span>
                        );
                      })
                    ) : (
                      <p className="py-2 text-[14px] text-[var(--sd-faint)]">
                        넣어 둔 열차 시각이 없어요.
                      </p>
                    )}

                    {!isAddingTime ? (
                      <button
                        type="button"
                        onClick={handleOpenAddTime}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--sd-rel-soft)] px-4 text-[14px] font-semibold text-[var(--sd-rel)] transition-opacity active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed"
                      >
                        <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
                        <span>시각 더하기</span>
                      </button>
                    ) : null}
                  </div>

                  {isAddingTime ? (
                    <div className="mt-3 rounded-[16px] border border-[var(--sd-line)] bg-[var(--sd-surface-2)] p-3">
                      {openChoices.length > 0 ? (
                        <div className="mb-3">
                          <p className="text-[13px] font-medium text-[var(--sd-muted)]">시간표에서 누르면 바로 넣어요</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {openChoices.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setDraft((prev) => ({ ...prev, morningTrains: normalizeTrains([...prev.morningTrains, c]) }))}
                                aria-label={`${formatShortTime(c)} 열차 넣기`}
                                className="inline-flex min-h-[40px] min-w-[56px] items-center justify-center rounded-full border border-[var(--sd-line)] bg-[var(--sd-card-solid)] px-3 text-[14px] font-semibold tabular-nums text-[var(--sd-ink)] transition-colors active:scale-[0.97] hover:border-[var(--sd-rel)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--sd-rel)]"
                              >
                                {formatShortTime(c)}
                                {itxChoices.includes(c) ? <span className="ml-1 text-[12px] font-bold text-[var(--sd-rel)]">ITX</span> : null}
                              </button>
                            ))}
                          </div>
                          {choicesNote ? (
                            <p className="mt-2 text-[12px] text-[var(--sd-faint)]">{choicesNote}</p>
                          ) : null}
                        </div>
                      ) : null}
                      <label
                        htmlFor={addTimeInputId}
                        className="block text-[13px] font-medium text-[var(--sd-muted)]"
                      >
                        {openChoices.length > 0 ? '시간표에 없으면 직접 넣기' : '탈 열차 시각을 골라 주세요'}
                      </label>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          ref={addTimeInputRef}
                          id={addTimeInputId}
                          type="time"
                          value={pendingTime}
                          onChange={(e) => {
                            setPendingTime(e.target.value);
                            if (timeError) setTimeError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleConfirmAddTime();
                            }
                          }}
                          className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] px-3 text-[15px] font-semibold tabular-nums text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--sd-rel)]"
                        />
                        <button
                          type="button"
                          onClick={handleConfirmAddTime}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--sd-ink-btn)] px-4 text-[14px] font-semibold text-[var(--sd-card-solid)] shadow-[var(--sd-shadow-btn)] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)]"
                        >
                          추가
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingTime(false);
                            setTimeError(null);
                          }}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[12px] px-3 text-[14px] font-medium text-[var(--sd-muted)] hover:text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)]"
                        >
                          취소
                        </button>
                      </div>
                      {timeError ? (
                        <p
                          role="alert"
                          className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[var(--sd-crit)]"
                        >
                          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                          <span>{timeError}</span>
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <p className="mt-3 text-[13px] leading-relaxed text-[var(--sd-muted)]">
                    역 시간표에서 평소 타는 열차만 넣어 주세요. 이 시각으로 나갈 시간을 계산해요.
                  </p>
                </section>

                {/* 3. 역까지 차 시간 */}
                <section className="border-t border-[var(--sd-line)] py-5">
                  <MinutesStepper
                    sectionLabel="역까지 차 시간"
                    value={draft.driveMin}
                    min={DRIVE_MIN}
                    max={DRIVE_MAX}
                    disabled={!draft.enabled || saving}
                    onChange={(driveMin) => setDraft((prev) => ({ ...prev, driveMin }))}
                  />
                </section>

                {/* 4. 여유 */}
                <section className="border-t border-[var(--sd-line)] py-5">
                  <MinutesStepper
                    sectionLabel="여유"
                    description="주차·계단 걷는 시간이에요"
                    value={draft.bufferMin}
                    min={BUFFER_MIN}
                    max={BUFFER_MAX}
                    disabled={!draft.enabled || saving}
                    onChange={(bufferMin) => setDraft((prev) => ({ ...prev, bufferMin }))}
                  />
                </section>

                {/* 5. 저녁 — 퇴근 무렵 */}
                <section className="border-t border-[var(--sd-line)] py-5">
                  <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--sd-cardlabel)]">
                    저녁 — 퇴근 무렵
                  </h3>

                  <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                    <div className="min-w-0">
                      <label
                        htmlFor={eveningFromId}
                        className="mb-1.5 block text-[13px] font-medium text-[var(--sd-muted)]"
                      >
                        시작 시각
                      </label>
                      <input
                        id={eveningFromId}
                        type="time"
                        value={draft.eveningFrom}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, eveningFrom: e.target.value }))
                        }
                        aria-invalid={!isEveningValid}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-3 text-[15px] font-semibold tabular-nums text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed"
                      />
                    </div>

                    <div
                      aria-hidden="true"
                      className="flex h-[44px] items-center justify-center text-[15px] font-medium text-[var(--sd-muted)]"
                    >
                      ~
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor={eveningToId}
                        className="mb-1.5 block text-[13px] font-medium text-[var(--sd-muted)]"
                      >
                        끝 시각
                      </label>
                      <input
                        id={eveningToId}
                        type="time"
                        value={draft.eveningTo}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, eveningTo: e.target.value }))
                        }
                        aria-invalid={!isEveningValid}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-3 text-[15px] font-semibold tabular-nums text-[var(--sd-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {!isEveningValid ? (
                    <p
                      role="alert"
                      className="mt-2.5 flex items-center gap-1.5 text-[13px] font-medium text-[var(--sd-crit)]"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>끝 시각은 시작 시각보다 늦게 정해 주세요.</span>
                    </p>
                  ) : (
                    <p className="mt-2.5 text-[13px] leading-snug text-[var(--sd-muted)]">
                      이 시간 사이에 퇴근 카드가 펼쳐져요.
                    </p>
                  )}
                </section>

                {/* 6. 꼼이 폰 알림 — 우댕 12/22 「출근 7:30~7:50, 퇴근 6:00~6:30 사이 꼼이 폰에 기차 알림 · 연착·파업 소식도」 */}
                <section className="border-t border-[var(--sd-line)] py-5">
                  <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--sd-cardlabel)]">
                    꼼이 폰 알림
                  </h3>
                  <ToggleRow
                    label="열차 알림"
                    on={draft.pushOn}
                    reduced={Boolean(shouldReduceMotion)}
                    onToggle={() => setDraft((prev) => ({ ...prev, pushOn: !prev.pushOn }))}
                  />
                  {draft.pushOn ? (
                    <div className="mt-1 space-y-2">
                      <RangeRow
                        label="아침"
                        from={draft.pushMorningFrom}
                        to={draft.pushMorningTo}
                        onFrom={(v) => setDraft((prev) => ({ ...prev, pushMorningFrom: v }))}
                        onTo={(v) => setDraft((prev) => ({ ...prev, pushMorningTo: v }))}
                      />
                      <RangeRow
                        label="저녁"
                        from={draft.pushEveningFrom}
                        to={draft.pushEveningTo}
                        onFrom={(v) => setDraft((prev) => ({ ...prev, pushEveningFrom: v }))}
                        onTo={(v) => setDraft((prev) => ({ ...prev, pushEveningTo: v }))}
                      />
                      <ToggleRow
                        label="아침 탈 열차 3분 전 알림"
                        on={draft.preAlertOn}
                        reduced={Boolean(shouldReduceMotion)}
                        onToggle={() => setDraft((prev) => ({ ...prev, preAlertOn: !prev.preAlertOn }))}
                      />
                    </div>
                  ) : null}
                  <ToggleRow
                    label="연착·파업 소식"
                    on={draft.newsOn}
                    reduced={Boolean(shouldReduceMotion)}
                    onToggle={() => setDraft((prev) => ({ ...prev, newsOn: !prev.newsOn }))}
                  />
                  {!isPushValid ? (
                    <p role="alert" className="mt-2.5 flex items-center gap-1.5 text-[13px] font-medium text-[var(--sd-crit)]">
                      <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>알림 끝 시각은 시작 시각보다 늦게 정해 주세요.</span>
                    </p>
                  ) : (
                    <p className="mt-2.5 text-[13px] leading-snug text-[var(--sd-muted)]">
                      평일, 시작 시각에 꼼이 폰으로 탈 열차를 한 번 알려요. 아침 탈 열차는 3분 전에 한 번 더, 저녁엔 카드의 「3분 전 알림」을 누른 열차만 알려요. 실시간이 시간표보다 5분 넘게 늦거나 코레일이 파업·경춘선 운행 소식을 올리면 그때도 알려요.
                    </p>
                  )}
                </section>
              </fieldset>

              {/* 6. 카드 켜기 */}
              <section className="border-t border-[var(--sd-line)] py-5">
                <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--sd-cardlabel)]">
                  카드 켜기
                </h3>

                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.enabled}
                  disabled={saving}
                  onClick={() => {
                    setDraft((prev) => {
                      const nextEnabled = !prev.enabled;
                      if (!nextEnabled) {
                        setIsAddingTime(false);
                        setTimeError(null);
                      }
                      return { ...prev, enabled: nextEnabled };
                    });
                  }}
                  className="mt-2 flex min-h-[44px] w-full items-center justify-between gap-4 rounded-[12px] py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="text-[15px] font-medium text-[var(--sd-ink)]">
                    홈에 출퇴근 카드 보이기
                  </span>

                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 ${
                      draft.enabled ? 'bg-[var(--sd-rel)]' : 'bg-[var(--sd-line)]'
                    }`}
                  >
                    <motion.span
                      animate={{ x: draft.enabled ? 20 : 0 }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 520, damping: 34 }
                      }
                      className="block h-6 w-6 rounded-full bg-[var(--sd-card-solid)] shadow-[var(--sd-shadow-btn)]"
                    />
                  </span>
                </button>
              </section>
            </div>

            {/* 8. 미리보기 한 줄 + 7. 저장 단추 (하단 고정 영역) */}
            <div className="shrink-0 border-t border-[var(--sd-line)] bg-[var(--sd-card-solid)] px-5 pt-3.5 pb-[max(20px,env(safe-area-inset-bottom))]">
              <div
                aria-live="polite"
                className={`mb-3 flex min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] px-3.5 py-2.5 text-center text-[14px] leading-snug transition-opacity duration-200 ${
                  preview.tone === 'active'
                    ? 'bg-[var(--sd-rel-soft)] font-medium text-[var(--sd-ink)]'
                    : preview.tone === 'warn'
                      ? 'bg-[var(--sd-surface-2)] font-medium text-[var(--sd-crit)]'
                      : 'bg-[var(--sd-surface-2)] font-medium text-[var(--sd-muted)] opacity-75'
                }`}
              >
                {preview.tone === 'warn' ? (
                  <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                ) : null}
                {preview.tone === 'active' && preview.target && preview.leave ? (
                  <span>
                    이대로면{' '}
                    <strong className="font-bold tabular-nums text-[var(--sd-rel)]">
                      {preview.target}
                    </strong>{' '}
                    열차는{' '}
                    <strong className="font-bold tabular-nums text-[var(--sd-rel)]">
                      {preview.leave}
                    </strong>
                    에 나가요
                  </span>
                ) : (
                  <span>{preview.text}</span>
                )}
              </div>

              <button
                type="button"
                onClick={handleSave}
                disabled={!canSave}
                className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[16px] bg-[var(--sd-ink-btn)] px-5 text-[16px] font-semibold tracking-[-0.01em] text-[var(--sd-card-solid)] shadow-[var(--sd-shadow-btn)] transition-opacity active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sd-rel)] ${
                  saving
                    ? 'cursor-wait opacity-80'
                    : canSave
                      ? 'cursor-pointer opacity-100'
                      : 'cursor-not-allowed opacity-35'
                }`}
              >
                {saving ? (
                  <>
                    <Loader2
                      className={`h-[18px] w-[18px] ${
                        shouldReduceMotion ? '' : 'animate-spin'
                      }`}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span>저장 중...</span>
                  </>
                ) : (
                  <span>저장</span>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

export default CommuteSettingsSheet;
