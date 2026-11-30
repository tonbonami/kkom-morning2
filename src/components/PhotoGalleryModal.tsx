'use client';

// 위시리스트/또갈래 사진 갤러리 — 여러 장 사진 풀스크린 보기 + 좌우 스와이프.
// 단순 단일 컴포넌트, 외부 lib 없음 (Framer Motion swipe만).

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import ZoomableImage from '@/components/ZoomableImage';
import { ChevronLeft, ChevronRight, Download, Loader2, X } from 'lucide-react';

interface Props {
  open: boolean;
  photos: string[];
  startIndex?: number;
  title?: string;
  /** 사진마다 한 줄(메모·날짜 등) — 「우리 사진」 모아 보기. photos 와 같은 순서. */
  captions?: string[];
  /** 사진 오른쪽 아래에 얹을 그림(「우리 사진」 보낸 사람 브이 — 위젯과 같게). photos 와 같은 순서, 없으면 null.
   *  사진에 그려 넣지 않고 화면에서만 얹는다. 1배일 때만 보이고 확대하면 숨긴다(확대는 사진만 움직인다). */
  overlays?: (string | null)[];
  /** 있으면 머리에 「사진 앱에 저장」 단추 — 지금 보는 사진 주소로 부른다(「우리 사진」). */
  onSave?: (url: string) => Promise<void>;
  onClose: () => void;
}

export default function PhotoGalleryModal({ open, photos, startIndex = 0, title, captions, overlays, onSave, onClose }: Props) {
  const [saving, setSaving] = useState(false);
  const [index, setIndex] = useState(startIndex);
  const stageRef = useRef<HTMLDivElement>(null);
  const [zoomed, setZoomed] = useState(false);
  const [photoBox, setPhotoBox] = useState<{ l: number; t: number; w: number; h: number } | null>(null);
  const overlay = open ? overlays?.[Math.max(0, Math.min(index, photos.length - 1))] ?? null : null;
  const currentSrc = open ? photos[Math.max(0, Math.min(index, photos.length - 1))] : undefined;

  useEffect(() => {
    if (open) setIndex(Math.max(0, Math.min(startIndex, photos.length - 1)));
  }, [open, startIndex, photos.length]);

  // 브이를 사진 오른쪽 아래에 맞추려고, 화면에 그려진 사진 칸(object-contain 이라 여백 뺀 크기)을 잰다.
  useEffect(() => {
    setZoomed(false);
    setPhotoBox(null);
    const stage = stageRef.current;
    if (!overlay || !stage) return;
    let img: HTMLImageElement | null = null;
    const measure = () => {
      img = stage.querySelector('img[draggable="false"]');
      if (!img || !img.complete || !img.naturalWidth) return;
      const s = stage.getBoundingClientRect();
      const r = img.getBoundingClientRect();
      setPhotoBox({ l: r.left - s.left, t: r.top - s.top, w: r.width, h: r.height });
    };
    const timer = window.setTimeout(measure, 230); // 넘김 움직임(0.2초) 끝난 뒤
    const onLoad = () => window.setTimeout(measure, 30);
    const found = stage.querySelector('img[draggable="false"]');
    found?.addEventListener('load', onLoad);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(timer);
      found?.removeEventListener('load', onLoad);
      window.removeEventListener('resize', measure);
    };
  }, [overlay, currentSrc]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(photos.length - 1, i + 1));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, photos.length, onClose]);

  if (!open) return null;

  const total = photos.length;
  const safeIdx = Math.max(0, Math.min(index, total - 1));
  const current = photos[safeIdx];

  const handleSwipe = (dir: 'next' | 'prev') => {
    if (dir === 'next' && safeIdx < total - 1) setIndex(safeIdx + 1);
    else if (dir === 'prev' && safeIdx > 0) setIndex(safeIdx - 1);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[60] bg-black/90 flex flex-col"
        onClick={onClose}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between px-5 pt-12 pb-3 text-white">
          <div className="flex-1 min-w-0">
            {title && <p className="text-sm font-bold truncate">{title}</p>}
            {captions?.[safeIdx] && <p className="text-sm font-bold truncate">{captions[safeIdx]}</p>}
            <p className="text-[11px] font-bold text-white/60">{safeIdx + 1} / {total}</p>
          </div>
          <div className="flex items-center gap-2">
            {onSave && (
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (saving) return;
                  setSaving(true);
                  try { await onSave(current); } finally { setSaving(false); }
                }}
                className="h-10 w-10 rounded-full bg-white/10 active:bg-white/20 flex items-center justify-center disabled:opacity-50"
                aria-label="사진 앱에 저장"
                disabled={saving}
              >
                {saving ? <Loader2 size={19} className="animate-spin" /> : <Download size={19} />}
              </button>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); onClose(); }}
              className="h-10 w-10 rounded-full bg-white/10 active:bg-white/20 flex items-center justify-center"
              aria-label="닫기"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* 사진 */}
        <div ref={stageRef} className="flex-1 flex items-center justify-center px-4 relative" onClick={(e) => e.stopPropagation()}>
          {/* 넘기기·확대는 ZoomableImage 한 곳에서(1배일 때 옆으로 밀면 넘김, 두 손가락·두 번 톡이면 확대 — 앱 웹뷰는 화면 확대가 꺼져 있다) */}
          <motion.div
            key={current}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2 }}
            className="w-full h-full"
          >
            <ZoomableImage
              src={current}
              onBackgroundTap={onClose}
              onZoomChange={setZoomed}
              onSwipe={total > 1 ? (dir) => handleSwipe(dir) : undefined}
            />
          </motion.div>

          {/* 보낸 사람 브이 — 위젯처럼 사진 오른쪽 아래(짧은 변의 36%). 확대 중엔 숨김. */}
          {overlay && photoBox && !zoomed && (() => {
            const size = Math.min(photoBox.w, photoBox.h) * 0.36;
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={overlay} alt="" aria-hidden="true"
                className="pointer-events-none select-none absolute object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.2)]"
                style={{ width: size, height: size, left: photoBox.l + photoBox.w - size - photoBox.w * 0.015, top: photoBox.t + photoBox.h - size * 0.96 }} />
            );
          })()}

          {/* 좌우 화살표 (사진 2장 이상일 때) */}
          {total > 1 && safeIdx > 0 && (
            <button
              onClick={(e) => { e.stopPropagation(); setIndex(safeIdx - 1); }}
              className="absolute left-2 top-1/2 -translate-y-1/2 h-12 w-12 rounded-full bg-white/10 active:bg-white/20 flex items-center justify-center text-white"
              aria-label="이전"
            >
              <ChevronLeft size={24} />
            </button>
          )}
          {total > 1 && safeIdx < total - 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setIndex(safeIdx + 1); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-12 w-12 rounded-full bg-white/10 active:bg-white/20 flex items-center justify-center text-white"
              aria-label="다음"
            >
              <ChevronRight size={24} />
            </button>
          )}
        </div>

        {/* 하단 dot 또는 썸네일 row (사진 2장 이상) */}
        {total > 1 && (
          <div className="px-4 pb-8 pt-3 flex gap-2 overflow-x-auto" onClick={(e) => e.stopPropagation()}>
            {photos.map((p, i) => (
              <button
                key={p}
                onClick={() => setIndex(i)}
                className={`shrink-0 w-12 h-12 rounded-lg overflow-hidden ring-2 transition ${
                  i === safeIdx ? 'ring-white' : 'ring-white/20 opacity-60'
                }`}
              >
                <img src={p} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
