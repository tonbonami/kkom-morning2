'use client';

// 크리스마스 히어로 — 12/24(이브)·12/25(당일) 홈 최상단.
//   카드 내부 한정 CSS transform 눈 내림 + 상대가 남긴 편지(이브: 예고 / 당일: 모달 열람).
//   ⚠️ 전체화면 오버레이(모달)는 반드시 body로 portal — 홈이 <main z-10> 안이라 하단 바(z-40)에 가리지 않게 함.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Gift, X } from 'lucide-react';
import {
  christmasLetterRead, christmasMode, christmasYear, markChristmasLetterRead, subscribeChristmasLetter, subscribeChristmasVideo,
  type ChristmasLetter, type ChristmasVideo,
} from '@/lib/christmas';
import { ChristmasVideoLetter } from '@/components/ChristmasVideoLetter';
import { LetterPaper } from '@/components/letter/LetterPaper';
import { EnvelopeReveal, type OpeningPhase } from '@/components/letter/EnvelopeReveal';
import { envelopeFor } from '@/lib/letterEnvelopes';
import { paperById } from '@/lib/letterPapers';
import { letterMoodById } from '@/lib/letterMoods';
import { splitMini } from '@/lib/miniEmoticons';

// 편지 창 — 우댕 12/24 「사진처럼 보이는 카드가 별로 안 예뻐 보여서. 글씨체를 바꾸거나 진짜 편지처럼 보이게 하자」
//   → 앱 편지함과 같은 봉투(누르면 열림) + 편지지(To./From. 도장). 새 디자인 없이 이미 고른 편지 모양을 그대로 쓴다.
//   편지지는 초록 「세이지」(크리스마스 색), 봉투도 그 편지지 짝. 바탕은 밝게(우댕 「밝은 화면 바탕이 나아」), 본문은 손글씨 개구(「글씨는 b」).
const XMAS_PAPER = 'sage';
const ENVELOPE_MS = 1300;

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

  // 영상 편지(있을 때만) — 편지를 한 번 연 뒤에 카드에 「다시 보기」 줄이 생긴다
  const [video, setVideo] = useState<ChristmasVideo | null>(null);
  useEffect(() => {
    if (mode !== 'day' || !me) return;
    return subscribeChristmasVideo(me, year, setVideo);
  }, [mode, me, year]);
  const [videoOpen, setVideoOpen] = useState(false);
  const [readOnce, setReadOnce] = useState(false);
  useEffect(() => setReadOnce(christmasLetterRead(year)), [year]);

  const [open, setOpen] = useState(false);
  // 처음 열 때만 봉투를 뜯는다 — 닫았다 다시 열면 바로 편지지
  const [gate, setGate] = useState<OpeningPhase>('closed');
  useEffect(() => {
    if (gate !== 'opened') return;
    markChristmasLetterRead(year);
    setReadOnce(true);
  }, [gate, year]);
  const reduceMotion = useReducedMotion();
  const openEnvelope = useCallback(() => setGate((g) => (g === 'closed' ? 'opening' : g)), []);
  const openNow = useCallback(() => setGate('opened'), []);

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

          {/* 당일 + 영상 편지 + 편지를 한 번 읽음 → 다시 보기 줄 */}
          {isDay && letter && video && readOnce && (
            <button
              type="button"
              onClick={() => setVideoOpen(true)}
              className="mt-2 flex w-full items-center gap-2.5 rounded-[16px] border border-[#F5D799]/30 bg-white/[0.08] px-3.5 py-2.5 text-left transition active:scale-[0.99]"
            >
              <Gift className="h-5 w-5 shrink-0 text-[#F6D28B]" />
              <span className="min-w-0 flex-1 text-[13px] font-bold text-[#FFF5E4]">{subj(video.from || partner)}가 보낸 영상 편지</span>
              <span className="shrink-0 text-[12px] font-semibold text-[#F6D28B]">보기</span>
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
                  className="fixed inset-0 z-[80] bg-[#FCFAF7]/90 backdrop-blur-sm"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setOpen(false)}
                />
                <div className="pointer-events-none fixed inset-0 z-[81] flex justify-center"
                  style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
                  <motion.div
                    className="pointer-events-auto relative flex w-full max-w-md flex-col px-4"
                    initial={{ y: 16, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 12, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                  >
                    <div className="flex shrink-0 items-center justify-between pb-1">
                      <span className="pl-1 text-[12px] font-bold tracking-[0.12em] text-[#B83952]">{year} MERRY CHRISTMAS</span>
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label="닫기"
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--sd-ink)] active:scale-95"
                      >
                        <X className="h-6 w-6" />
                      </button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                      {gate !== 'opened' ? (
                        <EnvelopeReveal
                          phase={gate}
                          fromName={(letter.from === '꼼이' ? '꼼이' : '우댕')}
                          toName={me === '꼼이' ? '꼼이' : '우댕'}
                          palette={envelopeFor(XMAS_PAPER, null)}
                          kkulSrc={letterMoodById(null).kkulSrc}
                          kkomSrc={letterMoodById(null).kkomSrc}
                          reducedMotion={!!reduceMotion}
                          durationMs={ENVELOPE_MS}
                          bubbles="opening"
                          onOpen={openEnvelope}
                          onSkip={openNow}
                          onComplete={openNow}
                        />
                      ) : (
                        <div className="xmas-hand relative m-1">
                          {/* 본문만 손글씨(개구) — 우댕 12/24 세 글씨 중 「글씨는 b」. 앱 편지함 글씨는 그대로. */}
                          <style>{`.xmas-hand p.whitespace-pre-wrap{font-family:"Gaegu",var(--font-sans,sans-serif);font-size:20px;line-height:1.75}`}</style>
                          <LetterPaper
                            toName={me}
                            fromName={letter.from || partner}
                            dateText={`${year} Christmas`}
                            parts={splitMini(letter.text, letter.from)}
                            paper={paperById(XMAS_PAPER)}
                          />
                          {video ? (
                            // 편지 다음 선물 — 영상 편지(우댕 12/24). 「고마워」는 영상 창 끝에.
                            <button
                              type="button"
                              onClick={() => { setOpen(false); setVideoOpen(true); }}
                              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-[16px] text-[14.5px] font-bold text-white transition active:scale-[0.98]"
                              style={{ background: 'linear-gradient(180deg, #E86A8D, #C84569)' }}
                            >
                              <Gift className="h-5 w-5" />
                              선물이 하나 더 있어
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setOpen(false)}
                              className="mt-4 h-12 w-full rounded-[16px] text-[14.5px] font-bold text-white transition active:scale-[0.98]"
                              style={{ background: 'linear-gradient(180deg, #E86A8D, #C84569)' }}
                            >
                              고마워 💗
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
                </div>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
      <ChristmasVideoLetter
        open={videoOpen && isDay}
        video={video}
        senderLabel={subj(video?.from || partner)}
        onClose={() => setVideoOpen(false)}
      />
    </>
  );
}
