'use client';

import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { moodFromKey, moodImage, type MoodMap, type MoodOption } from '@/lib/moods';
import { formatPresenceRelative, isTogetherNow, isWatchOnlineNow, type Presence } from '@/lib/presence';
import { tapHaptic } from '@/lib/nativeHaptics';

type Person = '우댕' | '꼼이';

interface HeaderFacesProps {
  me: string;
  moods: MoodMap;
  moodsLoaded: boolean;
  partnerPresence: Presence;
  partnerWatchPresence: Presence;
  onChooseMood: () => void;
  onOpenChat: () => void;
}

const PEOPLE: readonly Person[] = ['우댕', '꼼이'];
const FACE_SLOT_WIDTH = 54;
const POPOVER_WIDTH = 228;

function displayName(who: Person): string {
  return who === '우댕' ? '꿀됑' : '꼼이';
}

function moodFor(moods: MoodMap, who: Person): MoodOption | null {
  return moodFromKey(moods[who]?.emoji);
}

function FaceArtwork({ who, mood, size }: { who: Person; mood: MoodOption | null; size: number }) {
  const shownMood = mood ?? moodFromKey('calm');
  if (!shownMood) return null;

  return (
    <>
      {/* 기분 미선택은 기본 얼굴을 보조 배경으로만 보여 주고 점 셋을 뜻으로 남긴다. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={moodImage(shownMood, who)}
        alt=""
        width={size}
        height={size}
        className={`h-full w-full scale-[1.4] object-cover ${who === '우댕' ? 'origin-top' : 'origin-[50%_68%]'}`}
        style={mood ? undefined : { filter: 'grayscale(35%)', opacity: 0.35 }}
      />
      {!mood && (
        <span
          className="absolute inset-0 z-10 grid place-items-center pb-1 text-[18px] font-extrabold leading-none text-[#6E5457]/70"
          aria-hidden="true"
        >
          …
        </span>
      )}
    </>
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export default function HeaderFaces({
  me,
  moods,
  moodsLoaded,
  partnerPresence,
  partnerWatchPresence,
  onChooseMood,
  onOpenChat,
}: HeaderFacesProps) {
  const reduceMotion = useReducedMotion();
  const validMe = me === '우댕' || me === '꼼이';
  const partner = (me === '우댕' ? '꼼이' : '우댕') as Person;
  const partnerMood = moodFor(moods, partner);
  const phoneOnline = isTogetherNow(partnerPresence);
  const watchOnline = !phoneOnline && isWatchOnlineNow(partnerWatchPresence);
  const partnerButtonRef = useRef<HTMLButtonElement | null>(null);
  const partnerFaceRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const chatButtonRef = useRef<HTMLButtonElement | null>(null);
  const bumpControls = useAnimationControls();
  const trackedPartner = useRef<Person | null>(null);
  const previousPartnerMood = useRef<string | null | undefined>(undefined);
  const [partnerOpen, setPartnerOpen] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState({ left: 12, top: 116, originX: 28 });

  // 처음 받은 기분은 기준값으로만 저장하고, 화면을 보는 중 바뀐 뒤부터 한 번 튀긴다.
  useEffect(() => {
    if (!validMe || !moodsLoaded) return;
    if (trackedPartner.current !== partner) {
      trackedPartner.current = partner;
      previousPartnerMood.current = undefined;
    }
    const next = partnerMood?.id ?? null;
    if (previousPartnerMood.current === undefined) {
      previousPartnerMood.current = next;
      return;
    }
    if (previousPartnerMood.current !== next) {
      previousPartnerMood.current = next;
      if (!reduceMotion) {
        void bumpControls.start({
          scale: [1, 1.12, 0.96, 1],
          transition: { duration: 0.4, ease: 'easeOut' },
        });
      }
    }
  }, [bumpControls, moodsLoaded, partner, partnerMood?.id, reduceMotion, validMe]);

  const placePopover = useCallback(() => {
    const face = partnerFaceRef.current?.getBoundingClientRect();
    if (!face || typeof window === 'undefined') return;
    const left = clamp(face.left + face.width / 2 - POPOVER_WIDTH / 2, 12, window.innerWidth - POPOVER_WIDTH - 12);
    const popupHeight = popoverRef.current?.offsetHeight ?? 196;
    const below = face.bottom + 10;
    const top = below + popupHeight <= window.innerHeight - 12
      ? below
      : Math.max(12, face.top - popupHeight - 10);
    setPopoverPosition({
      left,
      top,
      originX: clamp(face.left + face.width / 2 - left, 20, POPOVER_WIDTH - 20),
    });
  }, []);

  useEffect(() => {
    if (!partnerOpen) return;
    const frame = window.requestAnimationFrame(() => {
      placePopover();
      chatButtonRef.current?.focus({ preventScroll: true });
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setPartnerOpen(false);
      partnerButtonRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', placePopover);
    window.addEventListener('scroll', placePopover, true);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', placePopover);
      window.removeEventListener('scroll', placePopover, true);
    };
  }, [partnerOpen, placePopover]);

  const pressFace = (who: Person) => {
    if (!validMe) return;
    void tapHaptic();
    if (who === me) {
      setPartnerOpen(false);
      onChooseMood();
      return;
    }
    if (!partnerOpen) placePopover();
    setPartnerOpen((open) => !open);
  };

  const closeFromCover = (event: React.PointerEvent<HTMLDivElement>) => {
    const button = partnerButtonRef.current?.getBoundingClientRect();
    if (button && event.clientX >= button.left && event.clientX <= button.right
      && event.clientY >= button.top && event.clientY <= button.bottom) {
      void tapHaptic();
    }
    setPartnerOpen(false);
  };

  const partnerStatusForAria = phoneOnline
    ? '지금 보는 중'
    : watchOnline
      ? '워치로 보는 중'
      : formatPresenceRelative(partnerPresence);
  const partnerStatusForPopover = watchOnline
    ? '⌚ 워치로 보는 중'
    : formatPresenceRelative(partnerPresence);

  const popover = typeof document === 'undefined' ? null : createPortal(
    <AnimatePresence>
      {partnerOpen && (
        <motion.div
          key="header-face-layer"
          className="pointer-events-none fixed inset-0 z-[90]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
        >
          {/* main의 쌓임 맥락을 벗어난 전면 덮개가 바깥 누르기를 확실히 받는다. */}
          <div
            className="pointer-events-auto absolute inset-0 bg-transparent"
            onPointerDown={closeFromCover}
            aria-hidden="true"
          />
          <motion.div
            ref={popoverRef}
            role="dialog"
            aria-label={`${displayName(partner)} 기분과 접속 상태`}
            className="pointer-events-auto fixed z-[1] rounded-[22px] border border-white/80 bg-[#FFFDFC]/95 p-4 text-center shadow-[0_16px_45px_rgba(84,58,63,0.22)] backdrop-blur-xl"
            style={{
              left: popoverPosition.left,
              top: popoverPosition.top,
              width: POPOVER_WIDTH,
              transformOrigin: `${popoverPosition.originX}px top`,
            }}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -4 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -3 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <div className={`relative mx-auto h-16 w-16 overflow-visible rounded-full ${partner === '우댕' ? 'bg-[#FFE4E8]' : 'bg-[#FDE8D7]'}`}>
              <div className="absolute inset-0 overflow-hidden rounded-full border-[2.5px] border-[#FCFAF7] shadow-sm">
                <FaceArtwork who={partner} mood={partnerMood} size={64} />
              </div>
              {watchOnline && (
                <span className="absolute -bottom-0.5 -right-1 z-20 grid h-4 w-4 place-items-center rounded-full bg-white text-[9px] shadow-sm" aria-hidden="true">⌚</span>
              )}
            </div>
            <p className={`mt-2 text-[13px] ${partnerMood ? 'font-extrabold text-[#6E5457]' : 'font-normal text-[#6E5457]/55'}`}>
              {partnerMood?.label ?? '아직 안 고름'}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#6E5457]/70">{partnerStatusForPopover}</p>
            <button
              ref={chatButtonRef}
              type="button"
              onClick={() => {
                void tapHaptic();
                setPartnerOpen(false);
                onOpenChat();
              }}
              className="mt-3 h-10 w-full rounded-full bg-[#E4685E] text-[13px] font-extrabold text-white shadow-sm transition-transform active:scale-[0.97]"
            >
              꼼톡 열기
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );

  return (
    <>
      <div className="flex shrink-0 items-start" style={{ width: FACE_SLOT_WIDTH * 2 }}>
        {PEOPLE.map((who) => {
          const isMe = who === me;
          const mood = moodFor(moods, who);
          const isPartner = validMe && who === partner;
          const onlineClass = isPartner && phoneOnline ? 'header-face-online' : 'border-[2.5px] border-[#FCFAF7] shadow-sm';
          const ariaStatus = isMe ? '기분 고르기' : partnerStatusForAria;
          return (
            <button
              key={who}
              ref={isPartner ? partnerButtonRef : undefined}
              type="button"
              aria-label={`${displayName(who)}, 기분 ${mood?.label ?? '아직 안 고름'}, ${ariaStatus}`}
              aria-haspopup={isPartner ? 'dialog' : undefined}
              aria-expanded={isPartner ? partnerOpen : undefined}
              onClick={() => pressFace(who)}
              disabled={!validMe}
              className="flex min-h-[58px] shrink-0 flex-col items-center gap-0.5 whitespace-nowrap transition-transform active:scale-[0.97]"
              style={{ width: FACE_SLOT_WIDTH }}
            >
              <motion.div
                ref={isPartner ? partnerFaceRef : undefined}
                className={`relative h-11 w-11 overflow-visible rounded-full ${who === '우댕' ? 'bg-[#FFE4E8]' : 'bg-[#FDE8D7]'}`}
                animate={isPartner ? bumpControls : undefined}
              >
                <div className={`absolute inset-0 overflow-hidden rounded-full ${onlineClass}`}>
                  <FaceArtwork who={who} mood={mood} size={44} />
                </div>
                {isPartner && watchOnline && (
                  <span className="absolute -bottom-0.5 -right-1 z-20 grid h-4 w-4 place-items-center rounded-full bg-white text-[9px] shadow-sm" aria-hidden="true">⌚</span>
                )}
              </motion.div>
              <span className={`max-w-[54px] text-[10px] leading-3 tracking-[-0.055em] ${mood ? 'font-extrabold text-[#6E5457]' : 'font-normal text-[#6E5457]/50'}`}>
                {mood?.label ?? '아직 안 고름'}
              </span>
            </button>
          );
        })}
      </div>
      {popover}
    </>
  );
}
