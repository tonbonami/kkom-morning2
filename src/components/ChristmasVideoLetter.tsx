'use client';

// 크리스마스 영상 편지 창 — 편지를 다 읽고 「선물 하나 더」를 누르면(우댕 12/24 「카드 끝나고 나서 영상 편지」).
//   크리스마스 카드와 같은 밤 색. 소리 나는 재생은 누른 손짓 안에서 바로 play() 해야 iOS 가 막지 않아서 큰 재생 단추를 둔다.
//   ⚠️ 홈이 <main z-10> 안이라 body 로 portal(메모리 gotcha-home-overlay-portal).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, RotateCcw, X } from 'lucide-react';
import type { ChristmasVideo } from '@/lib/christmas';

export function ChristmasVideoLetter({
  open, video, senderLabel, onClose,
}: { open: boolean; video: ChristmasVideo | null; senderLabel: string; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);

  // 닫으면 멈추고 처음 모습으로
  useEffect(() => {
    if (open) return;
    ref.current?.pause();
    setStarted(false);
    setEnded(false);
    setFailed(false);
  }, [open]);

  const play = () => {
    const v = ref.current;
    if (!v) return;
    if (ended) v.currentTime = 0;
    setEnded(false);
    setStarted(true);
    v.play().catch(() => setStarted(false));
  };

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && video && (
        <>
          <motion.div
            className="fixed inset-0 z-[82]"
            style={{ background: 'linear-gradient(175deg, #0E1424 0%, #141C33 60%, #1A2340 100%)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            className="fixed inset-0 z-[83] flex flex-col items-center"
            style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
            initial={{ y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 10, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            role="dialog"
            aria-modal="true"
            aria-label={`${senderLabel}가 보낸 영상 편지`}
          >
            <div className="flex w-full max-w-md shrink-0 items-center justify-between px-4">
              <div className="pl-1">
                <div className="text-[10.5px] font-bold tracking-[0.14em] text-[#F6D28B]/90">12.25 · VIDEO LETTER</div>
                <div className="mt-0.5 text-[16px] font-extrabold text-[#FFF8EC]">{senderLabel}가 보낸 영상 편지</div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="닫기"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#FFF8EC] active:scale-95"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="flex min-h-0 w-full max-w-md flex-1 items-center justify-center px-4 py-3">
              <div className="relative flex max-h-full w-full items-center justify-center">
                <video
                  ref={ref}
                  // #t=0.1 — 재생 전에도 첫 장면이 보이게(iOS 는 poster 없으면 검은 상자)
                  src={video.poster ? video.url : `${video.url}#t=0.1`}
                  poster={video.poster ?? undefined}
                  playsInline
                  preload="metadata"
                  controls={started && !ended}
                  onEnded={() => setEnded(true)}
                  onError={() => setFailed(true)}
                  className="max-h-[calc(100dvh-220px)] w-full rounded-[18px] bg-black object-contain"
                  style={{ boxShadow: '0 18px 40px -18px rgba(0,0,0,0.8)' }}
                />
                {(!started || ended) && !failed && (
                  <button
                    type="button"
                    onClick={play}
                    aria-label={ended ? '다시 보기' : '재생'}
                    className="absolute inset-0 flex items-center justify-center rounded-[18px] bg-black/25 active:bg-black/35"
                  >
                    <span
                      className="flex h-[72px] w-[72px] items-center justify-center rounded-full text-[#B83952]"
                      style={{ background: 'linear-gradient(135deg, #FFFBF5, #FDF1E6)', boxShadow: '0 10px 24px -8px rgba(0,0,0,0.6)' }}
                    >
                      {ended ? <RotateCcw className="h-8 w-8" /> : <Play className="ml-1 h-8 w-8" fill="currentColor" />}
                    </span>
                  </button>
                )}
                {failed && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-[18px] bg-black/60 px-6 text-center text-[13.5px] font-semibold text-[#FFF5E4]">
                    영상을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.
                  </div>
                )}
              </div>
            </div>

            <div className="w-full max-w-md shrink-0 px-4">
              <button
                type="button"
                onClick={onClose}
                className="h-12 w-full rounded-[16px] text-[14.5px] font-bold text-white transition active:scale-[0.98]"
                style={{ background: 'linear-gradient(180deg, #E86A8D, #C84569)' }}
              >
                고마워 💗
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
