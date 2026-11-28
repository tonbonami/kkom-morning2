'use client';

// 크리스마스 히어로 — 12/24(이브)·12/25(당일) 홈 최상단.
//   카드 내부 한정 CSS transform 눈 내림 + 상대가 남긴 편지(이브: 예고 / 당일: 모달 열람).
//   ⚠️ 전체화면 오버레이(모달)는 반드시 body로 portal — 홈이 <main z-10> 안이라 하단 바(z-40)에 가리지 않게 함.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  christmasMode, christmasYear, subscribeChristmasLetter, type ChristmasLetter,
} from '@/lib/christmas';

const subj = (n: string) => (n === '우댕' ? '우댕이' : '꼼이');

export default function ChristmasHero({ me, partner }: { me: string; partner: string }) {
  const mode = christmasMode();
  const year = christmasYear();

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [letter, setLetter] = useState<ChristmasLetter | null>(null);
  useEffect(() => {
    if (!mode || !me) return;
    return subscribeChristmasLetter(me, year, setLetter);
  }, [mode, me, year]);

  const [open, setOpen] = useState(false);

  // SSR/CSR 하이드레이션 불일치를 막기 위해 결정적 배치 사용 (20개)
  const snowflakes = useMemo(
    () =>
      Array.from({ length: 20 }, (_, i) => ({
        id: i,
        left: ((i * 43 + 11) % 94) + 3,
        size: 2.5 + (i % 3) * 1.1,
        dur: 6.5 + (i % 5) * 1.1,
        delay: -((i * 1.37) % 7),
        drift: (i % 2 === 0 ? 1 : -1) * (5 + (i % 4) * 3),
        opacity: 0.42 + (i % 4) * 0.14,
      })),
    [],
  );

  if (!mode) return null;

  const isEve = mode === 'eve';
  const isDay = mode === 'day';
  const sender = subj(letter?.from || partner);

  return (
    <>
      <div
        className="relative overflow-hidden rounded-[24px] border border-[#F5D799]/20"
        style={{
          background: 'linear-gradient(175deg, #121A2E 0%, #19223B 60%, #202944 100%)',
          boxShadow: '0 12px 26px -16px rgba(10, 15, 30, 0.75)',
        }}
      >
        {/* 카드 내부 전용 눈 — transform 전용, reduced-motion 시 정지 */}
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
          {snowflakes.map((f) => (
            <span
              key={f.id}
              className="xmas-flake absolute top-0 rounded-full bg-white"
              style={
                {
                  left: `${f.left}%`,
                  width: f.size,
                  height: f.size,
                  opacity: f.opacity,
                  '--xmas-drift': `${f.drift}px`,
                  animation: `xmasSnowfall ${f.dur}s linear ${f.delay}s infinite`,
                } as React.CSSProperties
              }
            />
          ))}
          <style>{`
            @keyframes xmasSnowfall {
              0% { transform: translate3d(0, -14px, 0); }
              50% { transform: translate3d(var(--xmas-drift, 6px), 190px, 0); }
              100% { transform: translate3d(0, 410px, 0); }
            }
            @media (prefers-reduced-motion: reduce) {
              .xmas-flake { animation: none !important; opacity: 0 !important; }
            }
          `}</style>
        </div>

        {/* 상단 장면 이미지 (1200×800, 상단 1/3 조용한 영역에 제목 배치) */}
        <div className="relative aspect-[3/2] w-full overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/emo/xmas/scene.webp"
            alt="눈 오는 크리스마스 밤 거실의 우댕이와 꼼이"
            className="block h-full w-full object-cover"
          />
          {/* 제목 가독성용 상단 은은한 음영 */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[42%]"
            style={{ background: 'linear-gradient(180deg, rgba(12,18,34,0.52) 0%, rgba(12,18,34,0) 100%)' }}
          />
          {/* 하단 카드 영역과 자연스럽게 이어지는 페이드 */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[28%]"
            style={{ background: 'linear-gradient(180deg, rgba(22,31,54,0) 0%, #19223B 100%)' }}
          />

          {/* 제목은 그림 위에 겹쳐 얹는다(시안은 흐름 안이라 그림 아래로 밀려 잘렸음 — Claude 고침) */}
          <div className="absolute inset-x-0 top-0 z-[1] px-5 pt-4 text-center">
            <div className="text-[10.5px] font-bold tracking-[0.14em] text-[#F6D28B]/90">
              {isEve ? '12.24 · CHRISTMAS EVE' : '12.25 · MERRY CHRISTMAS'}
            </div>
            <h2
              className="mt-0.5 text-[20px] font-extrabold tracking-tight text-[#FFF8EC]"
              style={{ textShadow: '0 2px 10px rgba(10, 14, 28, 0.65)' }}
            >
              {isEve ? '메리 크리스마스 이브' : '메리 크리스마스'}
            </h2>
          </div>
        </div>

        {/* 하단 편지 / 메시지 영역 */}
        <div className="relative z-20 px-4 pt-1 pb-4">
          {/* 당일 + 편지 있음 → 개봉 버튼 카드 */}
          {isDay && letter && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex w-full items-center gap-3 rounded-[18px] border border-[#F5D799]/55 px-3.5 py-2.5 text-left transition active:scale-[0.99]"
              style={{ background: 'linear-gradient(135deg, #FFFBF5, #FDF1E6)' }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/emo/xmas/letter.webp"
                alt="크리스마스 편지"
                className="h-14 w-16 shrink-0 object-contain"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-extrabold leading-snug" style={{ color: '#B83952' }}>
                  {sender}가 보낸 크리스마스 편지가 도착했어
                </span>
                <span className="mt-0.5 block text-[12px] font-semibold" style={{ color: 'var(--sd-muted)' }}>
                  톡 눌러서 열어보기
                </span>
              </span>
            </button>
          )}

          {/* 이브 + 편지 있음 → 비밀 예고 카드 (내용 비공개) */}
          {isEve && letter && (
            <div className="flex w-full items-center gap-3 rounded-[18px] border border-[#F5D799]/25 bg-white/[0.08] px-3.5 py-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/emo/xmas/night.webp"
                alt="산타의 선물"
                className="h-14 w-[70px] shrink-0 rounded-[10px] object-contain"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-bold leading-snug text-[#FFF5E4]">
                  산타가 뭔가 두고 갔대…
                </div>
                <div className="mt-0.5 text-[12px] font-semibold text-[#F6D28B]">
                  자정에 열려요 ✨
                </div>
              </div>
            </div>
          )}

          {/* 편지 없음 → 차분한 한 줄 */}
          {!letter && (
            <div className="flex items-center justify-center gap-2 rounded-[16px] border border-[#F5D799]/15 bg-white/[0.06] px-3.5 py-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/emo/xmas/couple.webp"
                alt="산타 꿀됑과 루돌프 꼼이"
                className="h-9 w-10 shrink-0 object-contain"
              />
              <span className="text-[12.5px] font-semibold text-[#EDE2D4]">
                {isEve ? '오늘 밤 산타가 올지도 🎅' : '우리 둘이 맞는 크리스마스 🎄'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 편지 모달 — body로 portal, flex 래퍼로 중앙 정렬 */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && isDay && letter && (
              <>
                <motion.div
                  className="fixed inset-0 z-[80] bg-black/50"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setOpen(false)}
                />
                <div className="pointer-events-none fixed inset-0 z-[81] flex items-center justify-center p-4">
                  <motion.div
                    className="pointer-events-auto flex max-h-[82dvh] w-[min(90vw,400px)] flex-col overflow-hidden rounded-[24px] border border-[#F3D299]/50 bg-[#FFFDF9] p-6 shadow-xl"
                    initial={{ scale: 0.92, opacity: 0, y: 12 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                  >
                    <div className="shrink-0 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/emo/xmas/couple.webp"
                        alt="산타 꿀됑과 루돌프 꼼이"
                        className="mx-auto h-20 w-[88px] object-contain"
                      />
                      <div className="mt-1.5 text-[13.5px] font-extrabold" style={{ color: '#B83952' }}>
                        {sender}가 {subj(me)}에게
                      </div>
                      <div className="mt-0.5 text-[11px] font-semibold" style={{ color: 'var(--sd-muted)' }}>
                        {year} Merry Christmas
                      </div>
                    </div>

                    <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
                      <p className="whitespace-pre-wrap text-[15.5px] leading-[1.85]" style={{ color: '#3B2D30' }}>
                        {letter.text}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="mt-5 h-12 w-full shrink-0 rounded-[16px] text-[14.5px] font-bold text-white transition active:scale-[0.98]"
                      style={{ background: 'linear-gradient(180deg, #E86A8D, #C84569)' }}
                    >
                      고마워 💗
                    </button>
                  </motion.div>
                </div>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
