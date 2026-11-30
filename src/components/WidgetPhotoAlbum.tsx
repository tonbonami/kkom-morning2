'use client';

import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Camera, ChevronLeft, RotateCcw } from 'lucide-react';

export type AlbumPhoto = {
  key: string;
  url: string;
  caption: string;
  from: '우댕' | '꼼이';
  atMs: number;
  /** 보낸 사람 브이 캐릭터를 얹나(위젯과 같게 — 「꿀됑도 같이 보내기」). 없으면 켬. */
  withChar?: boolean;
};

export interface WidgetPhotoAlbumProps {
  me: '우댕' | '꼼이' | '';
  photos: AlbumPhoto[];
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onOpen: (key: string, visibleKeys: string[]) => void;
  onSendNew: () => void;
  onRetry: () => void;
}

type FilterTab = 'all' | 'sent' | 'received';

interface MonthGroup {
  monthKey: string;
  label: string;
  items: Array<{ photo: AlbumPhoto; dateLabel: string }>;
}

const CHAR_IMAGE: Record<'우댕' | '꼼이', string> = {
  우댕: '/emo/vpose/kkul-v.webp',
  꼼이: '/emo/vpose/kkom-v.webp',
};

const SEOUL_DATE_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

function getSeoulDateInfo(atMs: number) {
  const safeMs = Number.isFinite(atMs) ? atMs : Date.now();
  const parts = SEOUL_DATE_PARTS.formatToParts(new Date(safeMs));

  let year = '';
  let month = '';
  let day = '';

  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }

  return {
    monthKey: `${year}-${month.padStart(2, '0')}`,
    monthLabel: `${year}년 ${month}월`,
    dateLabel: `${month}/${day}`,
  };
}

const SKELETON_MONTHS = [6, 3];

export default function WidgetPhotoAlbum({
  me,
  photos,
  loading,
  error,
  onBack,
  onOpen,
  onSendNew,
  onRetry,
}: WidgetPhotoAlbumProps) {
  const prefersReducedMotion = useReducedMotion();
  const [filter, setFilter] = useState<FilterTab>('all');

  const counts = useMemo(() => {
    if (!me) {
      return { all: photos.length, sent: 0, received: 0 };
    }
    let sent = 0;
    for (const photo of photos) {
      if (photo.from === me) sent += 1;
    }
    return {
      all: photos.length,
      sent,
      received: photos.length - sent,
    };
  }, [photos, me]);

  const filteredPhotos = useMemo(() => {
    if (filter === 'all') return photos;
    if (!me) return [];
    if (filter === 'sent') return photos.filter((p) => p.from === me);
    return photos.filter((p) => p.from !== me);
  }, [photos, filter, me]);

  const monthGroups = useMemo<MonthGroup[]>(() => {
    const groups: MonthGroup[] = [];
    const groupIndexByKey = new Map<string, number>();

    for (const photo of filteredPhotos) {
      const { monthKey, monthLabel, dateLabel } = getSeoulDateInfo(photo.atMs);
      let idx = groupIndexByKey.get(monthKey);
      if (idx === undefined) {
        idx = groups.length;
        groupIndexByKey.set(monthKey, idx);
        groups.push({
          monthKey,
          label: monthLabel,
          items: [],
        });
      }
      groups[idx].items.push({ photo, dateLabel });
    }

    return groups;
  }, [filteredPhotos]);

  const visibleKeys = useMemo(
    () => monthGroups.flatMap((group) => group.items.map((item) => item.photo.key)),
    [monthGroups]
  );

  const filterTabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'all', label: '전체', count: counts.all },
    { id: 'sent', label: '내가 보낸', count: counts.sent },
    { id: 'received', label: '받은', count: counts.received },
  ];

  const showFloatingCta = !loading && !(error && photos.length === 0) && photos.length > 0;

  return (
    <div className="min-h-dvh w-full overflow-x-hidden bg-[var(--sd-bg)] text-[var(--sd-ink)]">
      <div className="mx-auto w-full max-w-[430px]">
        {/* Sticky Top Header */}
        <header
          className="sticky top-0 z-20 bg-[color-mix(in_srgb,var(--sd-bg)_90%,transparent)] backdrop-blur-md px-4 pb-3"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 20px)' }}
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="뒤로 가기"
              className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--sd-ink)] transition hover:bg-[var(--sd-faint)]/60 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-rel)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sd-bg)]"
            >
              <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
            </button>

            <div className="flex min-w-0 items-baseline gap-2">
              <h1 className="truncate text-[20px] font-bold tracking-tight text-[var(--sd-ink)]">
                우리 사진
              </h1>
              {!loading && !error && (
                <span className="shrink-0 text-[13px] font-medium tabular-nums text-[var(--sd-muted)]">
                  {photos.length}장
                </span>
              )}
            </div>
          </div>

          {/* Filter Chips */}
          <div
            role="tablist"
            aria-label="사진 거르기"
            className="mt-2.5 flex items-center gap-1.5"
          >
            {filterTabs.map((tab) => {
              const selected = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(tab.id)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-rel)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sd-bg)] ${
                    selected
                      ? 'bg-[var(--sd-ink)] text-[var(--sd-bg)]'
                      : 'bg-[var(--sd-card-solid)] text-[var(--sd-muted)] hover:text-[var(--sd-ink)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[12px] tabular-nums ${
                      selected ? 'opacity-80' : 'text-[var(--sd-muted)]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Content */}
        <main className="px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+104px)]">
          {/* Inline Error Banner when cached photos exist */}
          {!loading && error && photos.length > 0 && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between gap-3 rounded-[22px] bg-[var(--sd-card-solid)] px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--sd-ink)]">
                <AlertCircle className="h-4 w-4 shrink-0 text-[var(--sd-rel)]" />
                <span className="truncate">{error}</span>
              </div>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-[var(--sd-rel-soft)] px-3.5 text-[13px] font-semibold text-[var(--sd-rel)] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-rel)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>다시 불러오기</span>
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading ? (
            <div aria-busy="true" aria-label="사진 불러오는 중" className="space-y-6 pt-1">
              {SKELETON_MONTHS.map((tileCount, sectionIdx) => (
                <section key={sectionIdx} className="space-y-2.5">
                  <div
                    className={`h-4 w-24 rounded-md bg-[var(--sd-faint)] ${
                      prefersReducedMotion ? '' : 'animate-pulse'
                    }`}
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {Array.from({ length: tileCount }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`aspect-square rounded-[16px] bg-[var(--sd-faint)] ${
                          prefersReducedMotion ? '' : 'animate-pulse'
                        }`}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : error && photos.length === 0 ? (
            /* Full Error State */
            <div
              role="alert"
              className="mt-10 flex flex-col items-center rounded-[26px] bg-[var(--sd-card-solid)] px-6 py-10 text-center"
            >
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--sd-rel-soft)] text-[var(--sd-rel)]">
                <AlertCircle className="h-6 w-6" />
              </div>
              <p className="text-[15px] font-medium text-[var(--sd-ink)]">
                {error || '사진을 불러오지 못했어'}
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[var(--sd-rel-soft)] px-5 text-[14px] font-semibold text-[var(--sd-rel)] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-rel)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sd-card-solid)]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>다시 불러오기</span>
              </button>
            </div>
          ) : filteredPhotos.length === 0 ? (
            /* Empty State (All or Filtered) */
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="mt-10 flex flex-col items-center rounded-[28px] bg-[var(--sd-card-solid)] px-6 py-12 text-center"
            >
              <div className="mb-4 flex items-end justify-center -space-x-2">
                <img
                  src={CHAR_IMAGE.우댕}
                  alt="우댕 캐릭터"
                  className="h-16 w-16 object-contain"
                />
                <img
                  src={CHAR_IMAGE.꼼이}
                  alt="꼼이 캐릭터"
                  className="h-16 w-16 object-contain"
                />
              </div>

              {photos.length === 0 ? (
                <>
                  <p className="text-[15px] font-semibold text-[var(--sd-ink)]">
                    아직 보낸 사진이 없어
                  </p>
                  <button
                    type="button"
                    onClick={onSendNew}
                    className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold text-white transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-rel)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sd-card-solid)]"
                    style={{ backgroundColor: 'var(--sd-rel)' }}
                  >
                    <Camera className="h-4 w-4" />
                    <span>사진 보내기</span>
                  </button>
                </>
              ) : (
                <p className="text-[15px] font-semibold text-[var(--sd-ink)]">
                  {filter === 'received'
                    ? '받은 사진이 아직 없어'
                    : '내가 보낸 사진이 아직 없어'}
                </p>
              )}
            </motion.div>
          ) : (
            /* Month-Grouped 3-Column Grid */
            <div className="space-y-6 pt-1">
              {monthGroups.map((group) => (
                <section key={group.monthKey} aria-label={group.label}>
                  <h2 className="mb-2.5 px-0.5 text-[14px] font-bold tracking-tight text-[var(--sd-muted)]">
                    {group.label}
                  </h2>

                  <div className="grid grid-cols-3 gap-1.5">
                    {group.items.map(({ photo, dateLabel }) => {
                      const trimmedCaption = photo.caption.trim();
                      const displayLabel = trimmedCaption || dateLabel;

                      return (
                        <button
                          key={photo.key}
                          type="button"
                          onClick={() => onOpen(photo.key, visibleKeys)}
                          aria-label={`${photo.from}, ${dateLabel}${
                            trimmedCaption ? `, ${trimmedCaption}` : ''
                          }`}
                          className="group relative aspect-square w-full min-h-[44px] overflow-hidden rounded-[16px] bg-[var(--sd-faint)] text-left transition-transform active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-rel)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sd-bg)]"
                        >
                          <img
                            src={photo.url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />

                          {/* Bottom readability gradient */}
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-black/65 via-black/20 to-transparent" />

                          {/* 보낸 사람 브이 — 위젯·보내기 미리보기(WidgetSendSheet)와 같은 자리·크기(우댕 11/30 「사진에 꼼이랑 꿀됑이 안 나오네」) */}
                          {photo.withChar !== false ? (
                            <img
                              src={CHAR_IMAGE[photo.from]}
                              alt=""
                              aria-hidden="true"
                              loading="lazy"
                              className="pointer-events-none select-none absolute right-1 bottom-0 translate-y-[4%] h-[40%] aspect-square object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.16)]"
                            />
                          ) : (
                            /* Top-left sender avatar — 브이 없이 보낸 사진만 */
                            <div className="pointer-events-none absolute top-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--sd-card-solid)] p-0.5 shadow-[0_1px_3px_rgba(0,0,0,0.18)]">
                              <img
                                src={CHAR_IMAGE[photo.from]}
                                alt=""
                                aria-hidden="true"
                                className="h-full w-full object-contain"
                              />
                            </div>
                          )}

                          {/* Bottom caption or date */}
                          <div className={`pointer-events-none absolute left-2 bottom-1.5 ${photo.withChar !== false ? 'right-[42%]' : 'right-2'}`}>
                            <p className="truncate text-[11px] font-medium leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                              {displayLabel}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Floating Send CTA */}
      {showFloatingCta && (
        <div
          className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4"
          style={{
            bottom: 'max(20px, calc(env(safe-area-inset-bottom) + 12px))',
          }}
        >
          <motion.button
            type="button"
            onClick={onSendNew}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold text-white transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-rel)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sd-bg)]"
            style={{
              backgroundColor: 'var(--sd-rel)',
              boxShadow:
                '0 8px 20px -4px color-mix(in srgb, var(--sd-rel) 40%, transparent)',
            }}
          >
            <Camera className="h-[18px] w-[18px]" />
            <span>사진 보내기</span>
          </motion.button>
        </div>
      )}
    </div>
  );
}
