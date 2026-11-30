'use client';
// 홈 「오늘 밖 + 미세먼지」 한 장 — 우댕 11/30 「C가 좋은거 아니야?」→「C 시안 OK, 홈에 붙여줘」.
//   피클 검수(미세먼지 카드 309px 중 46.6%가 그림·여백, 마스크 답 없음, 위 83px만 눌림) → 피클 C안 → 안티그래비티가 앱 색에 맞춰 다듬은 것 그대로.
//   위(날씨) 누르면 날씨 상세, 아래(미세먼지) 누르면 미세먼지 상세. 내일 미세먼지 알약은 lib/airTomorrow.ts 의 수도권 한 줄.

import React from 'react';
import { ChevronRight, CloudSun } from 'lucide-react';
import SkyArt from '@/components/SkyArt';
import { AIR_LEVELS, airFamily, airRank, maskAdvice } from '@/lib/airGrade';

export interface AirWeatherCardProps {
  placeLabel: string;
  stationLabel: string;
  measuredAt?: string;
  weather: {
    temp: number | null;
    sky: string | null;
    pty: string | null;
    humidity: number | null;
    high: number | null;
    low: number | null;
    precipProb: number | null;
    tmHigh: number | null;
    tmLow: number | null;
    tmPrecip: number | null;
  } | null;
  air: {
    grade: string | null;
    pm10: number | null;
    pm25: number | null;
  } | null;
  tomorrowAirLine?: string | null;
  onOpenWeather: () => void;
  onOpenAir: () => void;
}

interface GradeStyle {
  label: string;
  maskText: string;
  chipClass: string;
}

const GRADE_STYLES: Record<string, GradeStyle> = {
  좋음: {
    label: '좋음',
    maskText: '마스크 필요 없어요',
    chipClass: 'text-[#0B7A54] bg-[#0B7A54]/[0.11] dark:text-[#34D399] dark:bg-[#34D399]/[0.15]',
  },
  보통: {
    label: '보통',
    maskText: '민감하면 마스크 챙겨요',
    chipClass: 'text-[#265F9E] bg-[#265F9E]/[0.11] dark:text-[#60A5FA] dark:bg-[#60A5FA]/[0.15]',
  },
  나쁨: {
    label: '나쁨',
    maskText: '마스크 챙겨요',
    chipClass: 'text-[#B0571A] bg-[#B0571A]/[0.12] dark:text-[#FB923C] dark:bg-[#FB923C]/[0.16]',
  },
  '매우 나쁨': {
    label: '매우 나쁨',
    maskText: 'KF94 꼭, 밖은 짧게',
    chipClass: 'text-[#B3322F] bg-[#B3322F]/[0.12] dark:text-[#F87171] dark:bg-[#F87171]/[0.16]',
  },
};

// 12/1부터 WHO 8단계(lib/airGrade.ts) — 색은 네 묶음 그대로, 글자·마스크 한 줄은 그 단계 그대로.
function getGradeStyle(rawGrade: string | null | undefined): GradeStyle | null {
  const family = airFamily(rawGrade);
  if (!family) return null;
  const label = AIR_LEVELS[airRank(rawGrade)];
  return { ...GRADE_STYLES[family], label, maskText: maskAdvice(label) ?? GRADE_STYLES[family].maskText };
}

function getSkyLabel(sky: string | null, pty: string | null): string {
  if (pty === '1') return '비';
  if (pty === '2') return '비/눈';
  if (pty === '3') return '눈';
  if (pty === '4') return '소나기';
  if (sky === '1') return '맑음';
  if (sky === '3') return '구름많음';
  if (sky === '4') return '흐림';
  return '';
}

export default function AirWeatherCard({
  placeLabel,
  stationLabel,
  measuredAt,
  weather,
  air,
  tomorrowAirLine,
  onOpenWeather,
  onOpenAir,
}: AirWeatherCardProps) {
  const stationText = stationLabel.endsWith('측정소') ? stationLabel : `${stationLabel} 측정소`;
  const captionText = measuredAt ? `${stationText} · ${measuredAt} 기준` : `${stationText} 기준`;

  const skyText = weather ? getSkyLabel(weather.sky, weather.pty) : '';
  const gradeStyle = getGradeStyle(air?.grade);

  const hasTomorrowWeather =
    weather != null &&
    (weather.tmHigh != null || weather.tmLow != null || weather.tmPrecip != null);
  const showUmbrella = (weather?.tmPrecip ?? 0) >= 50;
  const showTomorrowRow = hasTomorrowWeather || Boolean(tomorrowAirLine);

  const chipClass =
    'text-[11.5px] font-semibold leading-[1.3] rounded-full px-2.5 py-1 whitespace-nowrap';

  return (
    <article
      className="sd-card overflow-hidden w-full flex flex-col"
      style={{ background: 'var(--sd-card-solid)' }}
    >
      {/* 위 날씨 전체 버튼 */}
      <button
        type="button"
        onClick={onOpenWeather}
        aria-label={`${placeLabel} 날씨 상세 보기`}
        className="block w-full text-left px-4 pt-3.5 pb-2.5 transition-colors active:bg-black/[0.03] dark:active:bg-white/[0.04]"
      >
        <span className="flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 text-[15px] font-bold tracking-[-0.02em] whitespace-nowrap"
            style={{ color: 'var(--sd-cardlabel)' }}
          >
            <CloudSun size={15} strokeWidth={2.1} aria-hidden="true" />
            <span>{placeLabel} 오늘</span>
          </span>
          <span
            className="inline-flex items-center gap-1 min-w-0 text-[11.5px] font-medium"
            style={{ color: 'var(--sd-faint)' }}
          >
            <span className="truncate">{weather ? captionText : `${stationText} · 확인 중`}</span>
            <ChevronRight size={14} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />
          </span>
        </span>

        {weather ? (
          <>
            <span className="mt-1 flex items-center justify-between gap-2">
              <span className="flex items-baseline gap-2">
                <span
                  className="text-[34px] font-extrabold leading-none tracking-[-0.04em] tabular-nums"
                  style={{ color: 'var(--sd-ink)' }}
                >
                  {weather.temp ?? '—'}°
                </span>
                {skyText && (
                  <span
                    className="text-[15px] font-semibold tracking-[-0.02em]"
                    style={{ color: 'var(--sd-muted)' }}
                  >
                    {skyText}
                  </span>
                )}
              </span>
              <SkyArt sky={weather.sky} pty={weather.pty} size={56} className="shrink-0 -my-1" />
            </span>

            <span className="mt-2 flex flex-wrap gap-1.5">
              {(weather.high != null || weather.low != null) && (
                <span
                  className={chipClass}
                  style={{ background: 'var(--m-weather-tile)', color: 'var(--sd-muted)' }}
                >
                  {weather.high != null && (
                    <>
                      최고 <b style={{ color: 'var(--sd-ink)' }}>{weather.high}°</b>
                    </>
                  )}
                  {weather.high != null && weather.low != null && ' · '}
                  {weather.low != null && (
                    <>
                      최저 <b style={{ color: 'var(--sd-ink)' }}>{weather.low}°</b>
                    </>
                  )}
                </span>
              )}
              {weather.precipProb != null && (
                <span
                  className={chipClass}
                  style={{ background: 'var(--m-weather-tile)', color: 'var(--sd-muted)' }}
                >
                  비 <b style={{ color: 'var(--sd-ink)' }}>{weather.precipProb}%</b>
                </span>
              )}
              {weather.humidity != null && (
                <span
                  className={chipClass}
                  style={{ background: 'var(--m-weather-tile)', color: 'var(--sd-muted)' }}
                >
                  습도 <b style={{ color: 'var(--sd-ink)' }}>{weather.humidity}%</b>
                </span>
              )}
            </span>
          </>
        ) : (
          <>
            <span className="mt-1 flex items-center justify-between gap-2">
              <span className="flex items-baseline gap-2">
                <span
                  className="text-[34px] font-extrabold leading-none tracking-[-0.04em] tabular-nums"
                  style={{ color: 'var(--sd-faint)' }}
                >
                  --°
                </span>
                <span
                  className="text-[15px] font-semibold tracking-[-0.02em]"
                  style={{ color: 'var(--sd-muted)' }}
                >
                  불러오는 중
                </span>
              </span>
              <span
                className="w-12 h-12 rounded-2xl shrink-0"
                style={{ background: 'var(--m-weather-tile)' }}
                aria-hidden="true"
              />
            </span>
            <span className="mt-2 flex flex-wrap gap-1.5">
              <span
                className={chipClass}
                style={{ background: 'var(--m-weather-tile)', color: 'var(--sd-faint)' }}
              >
                최고 --° · 최저 --°
              </span>
              <span
                className={chipClass}
                style={{ background: 'var(--m-weather-tile)', color: 'var(--sd-faint)' }}
              >
                비 --%
              </span>
              <span
                className={chipClass}
                style={{ background: 'var(--m-weather-tile)', color: 'var(--sd-faint)' }}
              >
                습도 --%
              </span>
            </span>
          </>
        )}
      </button>

      {/* 아래 미세먼지 전체 버튼 */}
      <button
        type="button"
        onClick={onOpenAir}
        aria-label={`${placeLabel} 미세먼지 상세 보기`}
        className="block w-full text-left px-4 pt-2.5 pb-3 border-t border-black/[0.06] dark:border-white/[0.08] transition-colors active:bg-black/[0.03] dark:active:bg-white/[0.04]"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 min-w-0">
            {air && gradeStyle ? (
              <>
                <span
                  className={`text-[15px] font-extrabold leading-[1.25] tracking-[-0.02em] px-2.5 py-0.5 rounded-[9px] whitespace-nowrap shrink-0 ${gradeStyle.chipClass}`}
                >
                  {gradeStyle.label}
                </span>
                <span
                  className="text-[15px] font-semibold leading-[1.3] tracking-[-0.02em] truncate"
                  style={{ color: 'var(--sd-ink)' }}
                >
                  {gradeStyle.maskText}
                </span>
              </>
            ) : (
              <>
                <span
                  className="text-[15px] font-extrabold leading-[1.25] tracking-[-0.02em] px-2.5 py-0.5 rounded-[9px] whitespace-nowrap shrink-0"
                  style={{ background: 'var(--m-weather-tile)', color: 'var(--sd-muted)' }}
                >
                  {air ? '정보 없음' : '확인 중'}
                </span>
                <span
                  className="text-[15px] font-semibold leading-[1.3] tracking-[-0.02em] truncate"
                  style={{ color: 'var(--sd-muted)' }}
                >
                  {air ? '대기질 등급을 확인하지 못했어요' : '대기질 정보를 불러오는 중'}
                </span>
              </>
            )}
          </span>
          <ChevronRight
            size={14}
            strokeWidth={2.2}
            className="shrink-0"
            style={{ color: 'var(--sd-faint)' }}
            aria-hidden="true"
          />
        </span>

        <span
          className="mt-1.5 block text-[11.5px] leading-[1.35]"
          style={{ color: 'var(--sd-muted)' }}
        >
          미세 <b className="tabular-nums" style={{ color: 'var(--sd-ink)' }}>{air?.pm10 ?? '--'}</b> ·
          초미세 <b className="tabular-nums" style={{ color: 'var(--sd-ink)' }}>{air?.pm25 ?? '--'}</b> ㎍/㎥
        </span>

        <span className="mt-2.5 pt-2 block border-t border-black/[0.06] dark:border-white/[0.08]">
          {showTomorrowRow && (
            <span
              className="flex items-center justify-between gap-1.5 flex-wrap text-[11.5px] leading-[1.35] mb-1"
              style={{ color: 'var(--sd-muted)' }}
            >
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                {hasTomorrowWeather && (
                  <>
                    <b style={{ color: 'var(--sd-ink)' }}>내일</b>
                    {(weather.tmHigh != null || weather.tmLow != null) && (
                      <span className="tabular-nums">
                        {weather.tmHigh != null ? `↑${weather.tmHigh}°` : ''}
                        {weather.tmHigh != null && weather.tmLow != null ? ' ' : ''}
                        {weather.tmLow != null ? `↓${weather.tmLow}°` : ''}
                      </span>
                    )}
                    {weather.tmPrecip != null && (
                      <span className="tabular-nums">· 비 {weather.tmPrecip}%</span>
                    )}
                  </>
                )}
              </span>

              {(showUmbrella || tomorrowAirLine) && (
                <span className="inline-flex items-center gap-1.5 flex-wrap">
                  {showUmbrella && (
                    <span className="text-[11.5px] font-bold leading-[1.25] px-2 py-0.5 rounded-full whitespace-nowrap text-[#265F9E] bg-[#265F9E]/[0.11] dark:text-[#60A5FA] dark:bg-[#60A5FA]/[0.15]">
                      우산 챙겨!
                    </span>
                  )}
                  {tomorrowAirLine && (
                    <span className="text-[11.5px] font-bold leading-[1.25] px-2 py-0.5 rounded-full whitespace-nowrap text-[#B0571A] bg-[#B0571A]/[0.12] dark:text-[#FB923C] dark:bg-[#FB923C]/[0.16]">
                      {tomorrowAirLine}
                    </span>
                  )}
                </span>
              )}
            </span>
          )}

          <span
            className="block text-[11.5px] leading-[1.3]"
            style={{ color: 'var(--sd-faint)' }}
          >
            출처 기상청 · 에어코리아
          </span>
        </span>
      </button>
    </article>
  );
}
