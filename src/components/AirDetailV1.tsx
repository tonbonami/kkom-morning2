'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, Wind, Calendar } from 'lucide-react';

// -----------------------------------------------------------------
// Types
// -----------------------------------------------------------------
export type AirPlace = {
  key: 'home' | 'work';
  label: string;
  station: string;
  grade: string;
  pm10: number | null;
  pm25: number | null;
  dataTime: string | null;
};

export type AirHourlyPoint = {
  time: string;
  pm10: number | null;
  pm25: number | null;
};

export type AirTomorrow = {
  grade: string;
  summary: string;
} | null;

export interface AirDetailV1Props {
  places: AirPlace[];
  selectedKey: 'home' | 'work';
  onSelect: (key: 'home' | 'work') => void;
  hourly: AirHourlyPoint[];
  tomorrow: AirTomorrow;
  casterSrc: string;
  casterMessage: string;
  onBack: () => void;
}

// -----------------------------------------------------------------
// Constants & Standards (Korean AirKorea)
// -----------------------------------------------------------------
type MetricKey = 'pm25' | 'pm10';

const GRADE_STYLES: Record<string, { color: string; tint: string; rank: number | null }> = {
  '좋음': { color: '#10B981', tint: 'rgba(16, 185, 129, 0.12)', rank: 1 },
  '보통': { color: '#0EA5E9', tint: 'rgba(14, 165, 233, 0.12)', rank: 2 },
  '나쁨': { color: '#FB923C', tint: 'rgba(251, 146, 60, 0.14)', rank: 3 },
  '매우 나쁨': { color: '#EF4444', tint: 'rgba(239, 68, 68, 0.14)', rank: 4 },
  '정보 없음': { color: '#94A3B8', tint: 'rgba(148, 163, 184, 0.12)', rank: null },
  '조회 실패': { color: '#94A3B8', tint: 'rgba(148, 163, 184, 0.12)', rank: null },
};

const DEFAULT_GRADE_STYLE = {
  color: '#94A3B8',
  tint: 'rgba(148, 163, 184, 0.12)',
  rank: null as number | null,
};

const GRADE_BANDS: Record<
  MetricKey,
  Array<{ label: string; from: number; to: number; color: string }>
> = {
  pm25: [
    { label: '좋음', from: 0, to: 15, color: '#10B981' },
    { label: '보통', from: 15, to: 35, color: '#0EA5E9' },
    { label: '나쁨', from: 35, to: 75, color: '#FB923C' },
    { label: '매우 나쁨', from: 75, to: Infinity, color: '#EF4444' },
  ],
  pm10: [
    { label: '좋음', from: 0, to: 30, color: '#10B981' },
    { label: '보통', from: 30, to: 80, color: '#0EA5E9' },
    { label: '나쁨', from: 80, to: 150, color: '#FB923C' },
    { label: '매우 나쁨', from: 150, to: Infinity, color: '#EF4444' },
  ],
};

const GRADE_TIPS: Record<string, string> = {
  '좋음': '창문 열어 환기하기 좋고, 가벼운 산책도 편안한 날이에요.',
  '보통': '일상적인 바깥 활동은 무난하지만, 오래 밖에 있을 땐 변화를 한 번 더 봐주세요.',
  '나쁨': '외출할 땐 마스크를 꼭 챙기고, 집 안 환기는 짧게만 해주는 편이 좋아요.',
  '매우 나쁨': '바깥 활동과 환기는 가급적 미루고, 부득이할 땐 마스크를 꼭 착용해 주세요.',
};

const FALLBACK_TIP = '실시간 측정값을 불러오지 못해 잠시 뒤 다시 확인해 주세요.';

// -----------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------
function getGradeStyle(grade: string) {
  return GRADE_STYLES[grade] ?? DEFAULT_GRADE_STYLE;
}

function getMetricGrade(metric: MetricKey, value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '정보 없음';
  if (metric === 'pm25') {
    if (value <= 15) return '좋음';
    if (value <= 35) return '보통';
    if (value <= 75) return '나쁨';
    return '매우 나쁨';
  }
  if (value <= 30) return '좋음';
  if (value <= 80) return '보통';
  if (value <= 150) return '나쁨';
  return '매우 나쁨';
}

function formatMeasuredTime(dataTime: string | null): string {
  if (!dataTime) return '측정 시각 확인 중';
  const match = dataTime.match(/(\d{1,2}):(\d{2})/);
  if (!match) return dataTime;
  const h = Number(match[1]);
  const m = match[2];
  if (h === 24) return '24:00 기준';
  return `${String(h).padStart(2, '0')}:${m} 기준`;
}

function formatAxisHour(timeStr: string): string {
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return timeStr;
  const h = Number(match[1]);
  return `${h}시`;
}

function shortPlaceName(label: string): string {
  const trimmed = label.trim();
  if (trimmed.startsWith('서울 ')) return trimmed.slice(3);
  return trimmed;
}

function subjectParticle(word: string): '이' | '가' {
  const lastChar = word.trim().slice(-1);
  if (!lastChar) return '가';
  const code = lastChar.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return '가';
  return (code - 0xac00) % 28 !== 0 ? '이' : '가';
}

function computeTrend(hourly: AirHourlyPoint[]): {
  label: '좋아지는 중 ↘' | '나빠지는 중 ↗' | '그대로';
  color: string;
  tint: string;
} | null {
  const last3 = hourly.slice(-3);
  const pm25Vals = last3
    .map((p) => p.pm25)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  if (pm25Vals.length >= 2) {
    const delta = pm25Vals[pm25Vals.length - 1] - pm25Vals[0];
    if (delta <= -3) return { label: '좋아지는 중 ↘', color: '#10B981', tint: 'rgba(16, 185, 129, 0.12)' };
    if (delta >= 3) return { label: '나빠지는 중 ↗', color: '#FB923C', tint: 'rgba(251, 146, 60, 0.14)' };
    return { label: '그대로', color: 'var(--sd-muted, #64748B)', tint: 'rgba(148, 163, 184, 0.12)' };
  }

  const pm10Vals = last3
    .map((p) => p.pm10)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  if (pm10Vals.length >= 2) {
    const delta = pm10Vals[pm10Vals.length - 1] - pm10Vals[0];
    if (delta <= -6) return { label: '좋아지는 중 ↘', color: '#10B981', tint: 'rgba(16, 185, 129, 0.12)' };
    if (delta >= 6) return { label: '나빠지는 중 ↗', color: '#FB923C', tint: 'rgba(251, 146, 60, 0.14)' };
    return { label: '그대로', color: 'var(--sd-muted, #64748B)', tint: 'rgba(148, 163, 184, 0.12)' };
  }

  return null;
}

function computeComparisonSummary(places: AirPlace[]): string | null {
  if (places.length < 2) return null;
  const [a, b] = places;
  const rankA = getGradeStyle(a.grade).rank;
  const rankB = getGradeStyle(b.grade).rank;

  if (rankA === null && rankB === null) return null;
  if (rankA !== null && rankB === null) {
    const name = shortPlaceName(a.label);
    return `${name}만 확인됐어요`;
  }
  if (rankB !== null && rankA === null) {
    const name = shortPlaceName(b.label);
    return `${name}만 확인됐어요`;
  }

  if (rankA !== null && rankB !== null && rankA !== rankB) {
    const worse = rankA > rankB ? a : b;
    const name = shortPlaceName(worse.label);
    return `${name}${subjectParticle(name)} 더 나빠요`;
  }

  if (a.pm25 !== null && b.pm25 !== null) {
    const diff = Math.abs(a.pm25 - b.pm25);
    if (diff >= 5) {
      const higher = a.pm25 > b.pm25 ? a : b;
      const name = shortPlaceName(higher.label);
      return `${name}${subjectParticle(name)} 조금 더 높아요`;
    }
  } else if (a.pm10 !== null && b.pm10 !== null) {
    const diff = Math.abs(a.pm10 - b.pm10);
    if (diff >= 10) {
      const higher = a.pm10 > b.pm10 ? a : b;
      const name = shortPlaceName(higher.label);
      return `${name}${subjectParticle(name)} 조금 더 높아요`;
    }
  }

  return a.grade === '좋음' ? '두 곳 다 공기가 좋아요' : '두 곳 비슷해요';
}

// -----------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------
export default function AirDetailV1({
  places,
  selectedKey,
  onSelect,
  hourly,
  tomorrow,
  casterSrc,
  casterMessage,
  onBack,
}: AirDetailV1Props) {
  const shouldReduceMotion = useReducedMotion();
  const [metric, setMetric] = useState<MetricKey>('pm25');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [casterSrc]);

  const selectedPlace = useMemo(
    () => places.find((p) => p.key === selectedKey) ?? places[0],
    [places, selectedKey]
  );

  const gradeStyle = getGradeStyle(selectedPlace?.grade ?? '정보 없음');
  const trend = useMemo(() => computeTrend(hourly), [hourly]);
  const comparisonSummary = useMemo(() => computeComparisonSummary(places), [places]);
  const tipText = GRADE_TIPS[selectedPlace?.grade ?? ''] ?? FALLBACK_TIP;

  const anim = (delay = 0, initialY = 10) =>
    shouldReduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: initialY },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.35, delay },
        };

  return (
    <div
      className="min-h-app max-w-md mx-auto relative font-sans pb-12 transition-colors duration-500"
      style={{
        backgroundColor: 'var(--sd-bg, #F7F9F9)',
        color: 'var(--sd-ink, #1E293B)',
      }}
    >
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[var(--sd-bg,#F7F9F9)]/90 backdrop-blur-md pt-safe">
        <div className="flex items-center justify-between px-4 py-3">
          <motion.button
            type="button"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.92 }}
            onClick={onBack}
            aria-label="뒤로 가기"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full"
            style={{ color: 'var(--sd-ink, #1E293B)' }}
          >
            <ChevronLeft size={26} />
          </motion.button>

          <h1
            className="text-[17px] font-extrabold tracking-tight"
            style={{ color: 'var(--sd-ink, #1E293B)' }}
          >
            {selectedPlace ? `${selectedPlace.label} 미세먼지` : '미세먼지'}
          </h1>

          <div className="w-[44px] h-[44px]" aria-hidden="true" />
        </div>
      </header>

      <main className="flex flex-col gap-5 px-5 pt-2">
        {/* 1. Hero: Character + Speech Bubble + Current Grade Card */}
        <motion.section {...anim(0, 10)} aria-label="현재 미세먼지 상태">
          <div className="flex items-end gap-3 px-1 mb-4">
            <div className="w-28 h-28 shrink-0 relative drop-shadow-[0_8px_16px_rgba(0,0,0,0.08)]">
              {!imgError && casterSrc ? (
                <img
                  src={casterSrc}
                  alt="미세먼지 안내 캐릭터"
                  className="w-full h-full object-contain"
                  onError={() => setImgError(true)}
                />
              ) : (
                <div
                  className="w-full h-full rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--sd-card-solid, #FFFFFF)',
                    color: gradeStyle.color,
                  }}
                >
                  <Wind size={36} strokeWidth={1.8} />
                </div>
              )}
            </div>

            <div
              className="flex-1 p-4 rounded-[24px] rounded-bl-none shadow-[0_4px_16px_rgba(0,0,0,0.04)] mb-3"
              style={{ backgroundColor: 'var(--sd-card-solid, #FFFFFF)' }}
            >
              <p
                className="text-[14.5px] font-bold leading-snug break-keep"
                style={{ color: 'var(--sd-ink, #1E293B)' }}
              >
                {casterMessage}
              </p>
            </div>
          </div>

          {/* Hero Card */}
          <div
            className="rounded-[32px] p-6 shadow-[0_4px_20px_rgba(0,0,0,0.04)] border"
            style={{
              backgroundColor: 'var(--sd-card-solid, #FFFFFF)',
              borderColor: 'var(--sd-border, rgba(148,163,184,0.14))',
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="min-w-0">
                <p
                  className="text-[13px] font-bold truncate"
                  style={{ color: 'var(--sd-cardlabel, #475569)' }}
                >
                  {selectedPlace ? `${selectedPlace.label} · ${selectedPlace.station} 측정소` : '측정소 정보 없음'}
                </p>
                <p
                  className="text-[12px] font-medium mt-0.5"
                  style={{ color: 'var(--sd-faint, #94A3B8)' }}
                >
                  {formatMeasuredTime(selectedPlace?.dataTime ?? null)}
                </p>
              </div>

              {trend && (
                <span
                  className="shrink-0 px-3 py-1.5 rounded-full text-[12px] font-bold tracking-tight"
                  style={{ backgroundColor: trend.tint, color: trend.color }}
                >
                  {trend.label}
                </span>
              )}
            </div>

            <div className="flex items-baseline gap-3 mt-1 mb-5">
              <span
                className="text-[46px] font-black tracking-tight leading-none break-keep"
                style={{ color: gradeStyle.color }}
              >
                {selectedPlace?.grade || '정보 없음'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <MetricBox
                label="초미세먼지"
                subLabel="PM2.5"
                value={selectedPlace?.pm25 ?? null}
                grade={getMetricGrade('pm25', selectedPlace?.pm25 ?? null)}
              />
              <MetricBox
                label="미세먼지"
                subLabel="PM10"
                value={selectedPlace?.pm10 ?? null}
                grade={getMetricGrade('pm10', selectedPlace?.pm10 ?? null)}
              />
            </div>
          </div>
        </motion.section>

        {/* 2. Two-place Comparison */}
        <motion.section {...anim(0.06, 10)} aria-label="두 곳 미세먼지 비교">
          <div className="flex items-center justify-between px-1 mb-2.5">
            <h2
              className="text-[15px] font-extrabold"
              style={{ color: 'var(--sd-ink, #1E293B)' }}
            >
              두 곳 비교
            </h2>
            {comparisonSummary && (
              <span
                className="text-[12.5px] font-bold px-2.5 py-1 rounded-full"
                style={{
                  backgroundColor: 'var(--sd-chip-bg, rgba(148,163,184,0.12))',
                  color: 'var(--sd-cardlabel, #475569)',
                }}
              >
                {comparisonSummary}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {places.map((place) => {
              const isSelected = place.key === selectedPlace?.key;
              const pStyle = getGradeStyle(place.grade);
              return (
                <motion.button
                  key={place.key}
                  type="button"
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
                  onClick={() => onSelect(place.key)}
                  aria-pressed={isSelected}
                  className="min-h-[44px] text-left rounded-[26px] p-4 transition-shadow shadow-[0_4px_16px_rgba(0,0,0,0.03)] border-2 focus:outline-none focus-visible:ring-2"
                  style={{
                    backgroundColor: 'var(--sd-card-solid, #FFFFFF)',
                    borderColor: isSelected
                      ? pStyle.color
                      : 'var(--sd-border, rgba(148,163,184,0.14))',
                    opacity: isSelected ? 1 : 0.88,
                  }}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className="text-[14px] font-extrabold truncate"
                      style={{ color: 'var(--sd-ink, #1E293B)' }}
                    >
                      {place.label}
                    </span>
                    {isSelected && (
                      <span
                        className="shrink-0 text-[10.5px] font-extrabold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: pStyle.tint, color: pStyle.color }}
                      >
                        선택
                      </span>
                    )}
                  </div>

                  <p
                    className="text-[11px] font-medium mb-2.5 truncate"
                    style={{ color: 'var(--sd-faint, #94A3B8)' }}
                  >
                    {place.station} 측정소
                  </p>

                  <div
                    className="text-[20px] font-black tracking-tight leading-tight mb-2"
                    style={{ color: pStyle.color }}
                  >
                    {place.grade}
                  </div>

                  <div
                    className="flex flex-col gap-0.5 text-[11.5px] font-semibold tabular-nums"
                    style={{ color: 'var(--sd-muted, #64748B)' }}
                  >
                    <span>
                      PM2.5 {place.pm25 !== null ? `${place.pm25}㎍/㎥` : '—'}
                    </span>
                    <span>
                      PM10 {place.pm10 !== null ? `${place.pm10}㎍/㎥` : '—'}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </motion.section>

        {/* 3. 24-hour Chart */}
        <motion.section {...anim(0.12, 10)} aria-label="24시간 미세먼지 추이">
          <div className="flex items-center justify-between px-1 mb-2.5">
            <h2
              className="text-[15px] font-extrabold"
              style={{ color: 'var(--sd-ink, #1E293B)' }}
            >
              24시간 흐름
            </h2>

            <div
              className="inline-flex p-1 rounded-full border"
              style={{
                backgroundColor: 'var(--sd-card-solid, #FFFFFF)',
                borderColor: 'var(--sd-border, rgba(148,163,184,0.16))',
              }}
              role="tablist"
              aria-label="차트 항목 선택"
            >
              {([
                { key: 'pm25', label: '초미세 PM2.5' },
                { key: 'pm10', label: '미세 PM10' },
              ] as const).map((tab) => {
                const active = metric === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMetric(tab.key)}
                    className="min-h-[36px] min-w-[44px] px-3 py-1.5 rounded-full text-[12px] font-bold transition-colors"
                    style={{
                      backgroundColor: active
                        ? 'var(--sd-ink, #1E293B)'
                        : 'transparent',
                      color: active
                        ? 'var(--sd-card-solid, #FFFFFF)'
                        : 'var(--sd-muted, #64748B)',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="rounded-[28px] p-4 shadow-[0_4px_16px_rgba(0,0,0,0.03)] border"
            style={{
              backgroundColor: 'var(--sd-card-solid, #FFFFFF)',
              borderColor: 'var(--sd-border, rgba(148,163,184,0.14))',
            }}
          >
            <DustHourlyChart hourly={hourly} metric={metric} />
          </div>
        </motion.section>

        {/* 4. Tomorrow Forecast Card */}
        <motion.section {...anim(0.18, 10)} aria-label="내일 미세먼지 예보">
          <div
            className="rounded-[28px] p-5 shadow-[0_4px_16px_rgba(0,0,0,0.03)] border"
            style={{
              backgroundColor: 'var(--sd-card-solid, #FFFFFF)',
              borderColor: 'var(--sd-border, rgba(148,163,184,0.14))',
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <Calendar
                  size={16}
                  strokeWidth={2.2}
                  style={{ color: 'var(--sd-muted, #64748B)' }}
                />
                <h2
                  className="text-[15px] font-extrabold"
                  style={{ color: 'var(--sd-ink, #1E293B)' }}
                >
                  내일 예보
                </h2>
              </div>

              {tomorrow && tomorrow.grade.trim() !== '' && (
                <span
                  className="px-3 py-1 rounded-full text-[12.5px] font-extrabold"
                  style={{
                    backgroundColor: getGradeStyle(tomorrow.grade).tint,
                    color: getGradeStyle(tomorrow.grade).color,
                  }}
                >
                  {tomorrow.grade}
                </span>
              )}
            </div>

            {tomorrow && (tomorrow.grade.trim() !== '' || tomorrow.summary.trim() !== '') ? (
              <p
                className="text-[13.5px] font-medium leading-relaxed break-keep line-clamp-3"
                style={{ color: 'var(--sd-cardlabel, #475569)' }}
              >
                {tomorrow.summary.trim() || '세부 예보 내용이 아직 올라오지 않았어요.'}
              </p>
            ) : (
              <p
                className="text-[13.5px] font-semibold"
                style={{ color: 'var(--sd-faint, #94A3B8)' }}
              >
                아직 예보 전이에요
              </p>
            )}
          </div>
        </motion.section>

        {/* 5. One-line Practical Tip */}
        <motion.section {...anim(0.24, 10)} aria-label="오늘의 생활 팁">
          <div
            className="rounded-[24px] px-5 py-4 border flex items-start gap-3"
            style={{
              backgroundColor: gradeStyle.tint,
              borderColor: 'transparent',
            }}
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
              style={{ backgroundColor: gradeStyle.color }}
              aria-hidden="true"
            />
            <p
              className="text-[13.5px] font-bold leading-snug break-keep"
              style={{ color: 'var(--sd-ink, #1E293B)' }}
            >
              {tipText}
            </p>
          </div>
        </motion.section>

        {/* 6. Footer */}
        <footer className="pt-2 pb-4 text-center">
          <p
            className="text-[11.5px] font-medium leading-relaxed break-keep"
            style={{ color: 'var(--sd-faint, #94A3B8)' }}
          >
            출처: 한국환경공단 에어코리아 · 실시간 측정값은 확정 전 자료예요
          </p>
        </footer>
      </main>
    </div>
  );
}

// -----------------------------------------------------------------
// Sub-Component: Hero Metric Box
// -----------------------------------------------------------------
function MetricBox({
  label,
  subLabel,
  value,
  grade,
}: {
  label: string;
  subLabel: string;
  value: number | null;
  grade: string;
}) {
  const gStyle = getGradeStyle(grade);

  return (
    <div
      className="rounded-[22px] px-4 py-3.5"
      style={{ backgroundColor: 'var(--sd-chip-bg, rgba(148,163,184,0.08))' }}
    >
      <div className="flex items-center justify-between gap-1 mb-1">
        <span
          className="text-[12px] font-bold"
          style={{ color: 'var(--sd-cardlabel, #475569)' }}
        >
          {label}
        </span>
        <span
          className="text-[11px] font-bold"
          style={{ color: gStyle.color }}
        >
          {subLabel}
        </span>
      </div>

      <div className="flex items-baseline gap-1">
        <span
          className="text-[26px] font-black tracking-tight tabular-nums leading-none"
          style={{ color: 'var(--sd-ink, #1E293B)' }}
        >
          {value !== null && Number.isFinite(value) ? value : '—'}
        </span>
        <span
          className="text-[11.5px] font-bold"
          style={{ color: 'var(--sd-faint, #94A3B8)' }}
        >
          ㎍/㎥
        </span>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------
// Sub-Component: 24h Inline SVG Chart
// -----------------------------------------------------------------
function DustHourlyChart({
  hourly,
  metric,
}: {
  hourly: AirHourlyPoint[];
  metric: MetricKey;
}) {
  const values = useMemo(
    () =>
      hourly.map((pt) => {
        const raw = metric === 'pm25' ? pt.pm25 : pt.pm10;
        return raw !== null && Number.isFinite(raw) ? raw : null;
      }),
    [hourly, metric]
  );

  const nonNullValues = useMemo(
    () => values.filter((v): v is number => v !== null),
    [values]
  );

  if (hourly.length === 0 || nonNullValues.length === 0) {
    return (
      <div className="h-[164px] flex flex-col items-center justify-center text-center px-4">
        <Wind
          size={24}
          strokeWidth={1.8}
          className="mb-2"
          style={{ color: 'var(--sd-faint, #94A3B8)' }}
        />
        <p
          className="text-[13px] font-bold"
          style={{ color: 'var(--sd-muted, #64748B)' }}
        >
          최근 24시간 측정 기록이 아직 없어요
        </p>
      </div>
    );
  }

  const maxDataVal = Math.max(...nonNullValues);
  const yMax =
    metric === 'pm25'
      ? Math.max(40, Math.ceil((maxDataVal * 1.18) / 5) * 5)
      : Math.max(90, Math.ceil((maxDataVal * 1.18) / 10) * 10);

  const svgW = 320;
  const svgH = 160;
  const padLeft = 8;
  const padRight = 32;
  const padTop = 22;
  const padBottom = 24;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;

  const getX = (idx: number) =>
    hourly.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (hourly.length - 1)) * plotW;

  const getY = (val: number) => {
    const clamped = Math.min(Math.max(val, 0), yMax);
    return padTop + (1 - clamped / yMax) * plotH;
  };

  // Build contiguous polyline segments to leave clean gaps on nulls
  const segments: Array<Array<{ idx: number; x: number; y: number; val: number }>> = [];
  let currentSeg: Array<{ idx: number; x: number; y: number; val: number }> = [];

  values.forEach((val, idx) => {
    if (val === null) {
      if (currentSeg.length > 0) {
        segments.push(currentSeg);
        currentSeg = [];
      }
      return;
    }
    currentSeg.push({ idx, x: getX(idx), y: getY(val), val });
  });
  if (currentSeg.length > 0) segments.push(currentSeg);

  // Emphasize the latest non-null point
  let latestIdx = -1;
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] !== null) {
      latestIdx = i;
      break;
    }
  }
  const latestVal = latestIdx >= 0 ? (values[latestIdx] as number) : 0;
  const latestGrade = getMetricGrade(metric, latestVal);
  const latestColor = getGradeStyle(latestGrade).color;
  const latestX = getX(latestIdx);
  const latestY = getY(latestVal);
  const labelAnchorX = Math.min(Math.max(latestX, padLeft + 24), padLeft + plotW - 18);
  const labelAnchorY = latestY - 12 < padTop - 4 ? latestY + 18 : latestY - 10;

  const bands = GRADE_BANDS[metric];
  const thresholds = metric === 'pm25' ? [15, 35, 75] : [30, 80, 150];

  // X-axis ticks every 6 hours anchored at the newest point
  const xTickIndices: number[] = [];
  hourly.forEach((_, idx) => {
    if (hourly.length === 1) {
      xTickIndices.push(0);
    } else if (idx === hourly.length - 1 || (hourly.length - 1 - idx) % 6 === 0) {
      xTickIndices.push(idx);
    }
  });

  return (
    <div>
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label={`${metric === 'pm25' ? '초미세먼지' : '미세먼지'} 24시간 그래프`}
      >
        {/* Grade background bands */}
        {bands.map((band) => {
          const low = Math.max(0, band.from);
          const high = Math.min(yMax, band.to);
          if (high <= low) return null;
          const topY = getY(high);
          const bottomY = getY(low);
          return (
            <rect
              key={band.label}
              x={padLeft}
              y={topY}
              width={plotW}
              height={Math.max(0, bottomY - topY)}
              fill={band.color}
              fillOpacity={0.08}
            />
          );
        })}

        {/* Threshold guide lines & right-axis values */}
        {thresholds.map((th) => {
          if (th > yMax) return null;
          const yPos = getY(th);
          return (
            <g key={th}>
              <line
                x1={padLeft}
                y1={yPos}
                x2={padLeft + plotW}
                y2={yPos}
                stroke="var(--sd-faint, #94A3B8)"
                strokeOpacity={0.28}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text
                x={padLeft + plotW + 5}
                y={yPos + 3.5}
                fontSize="10"
                fontWeight="700"
                fill="var(--sd-faint, #94A3B8)"
              >
                {th}
              </text>
            </g>
          );
        })}

        {/* Line segments */}
        {segments.map((seg, sIdx) => {
          if (seg.length === 1) {
            const pt = seg[0];
            if (pt.idx === latestIdx) return null;
            return (
              <circle
                key={`iso-${sIdx}`}
                cx={pt.x}
                cy={pt.y}
                r={3}
                fill={getGradeStyle(getMetricGrade(metric, pt.val)).color}
              />
            );
          }
          const pointsAttr = seg.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
          return (
            <polyline
              key={`seg-${sIdx}`}
              fill="none"
              stroke={latestColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={pointsAttr}
            />
          );
        })}

        {/* Subtle dots for intermediate points */}
        {values.map((val, idx) => {
          if (val === null || idx === latestIdx) return null;
          return (
            <circle
              key={`pt-${idx}`}
              cx={getX(idx)}
              cy={getY(val)}
              r={2}
              fill={getGradeStyle(getMetricGrade(metric, val)).color}
              fillOpacity={0.7}
            />
          );
        })}

        {/* Emphasized latest point */}
        {latestIdx >= 0 && (
          <g>
            <circle
              cx={latestX}
              cy={latestY}
              r={9}
              fill={latestColor}
              fillOpacity={0.22}
            />
            <circle
              cx={latestX}
              cy={latestY}
              r={4.5}
              fill={latestColor}
              stroke="var(--sd-card-solid, #FFFFFF)"
              strokeWidth={2}
            />
            <text
              x={labelAnchorX}
              y={labelAnchorY}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              fill={latestColor}
            >
              {latestVal}
            </text>
          </g>
        )}

        {/* X-axis labels every 6 hours */}
        {xTickIndices.map((idx) => {
          const x = getX(idx);
          const isLast = idx === hourly.length - 1;
          return (
            <text
              key={`tick-${idx}`}
              x={x}
              y={svgH - 4}
              textAnchor={isLast ? 'end' : idx === 0 ? 'start' : 'middle'}
              fontSize="10.5"
              fontWeight={isLast ? '800' : '600'}
              fill={isLast ? 'var(--sd-ink, #1E293B)' : 'var(--sd-faint, #94A3B8)'}
            >
              {formatAxisHour(hourly[idx].time)}
            </text>
          );
        })}
      </svg>

      {/* Korean standard legend */}
      <div className="flex items-center justify-between gap-2 mt-2.5 pt-2.5 border-t text-[10.5px] font-bold"
        style={{
          borderColor: 'var(--sd-border, rgba(148,163,184,0.14))',
          color: 'var(--sd-muted, #64748B)',
        }}
      >
        {(metric === 'pm25'
          ? [
              { label: '좋음 ~15', color: '#10B981' },
              { label: '보통 ~35', color: '#0EA5E9' },
              { label: '나쁨 ~75', color: '#FB923C' },
              { label: '매우나쁨 76+', color: '#EF4444' },
            ]
          : [
              { label: '좋음 ~30', color: '#10B981' },
              { label: '보통 ~80', color: '#0EA5E9' },
              { label: '나쁨 ~150', color: '#FB923C' },
              { label: '매우나쁨 151+', color: '#EF4444' },
            ]
        ).map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
