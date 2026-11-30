// src/components/WidgetSendSheet.tsx
'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  Check,
  Download,
  ImagePlus,
  Images,
  Loader2,
  Pencil,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';

interface WidgetSendSheetProps {
  open: boolean;
  partner: string;
  from?: string;
  onClose: () => void;
  onSend: (file: Blob, caption: string, withChar: boolean) => Promise<void>;
  onOpenDoodle: () => void;
  onOpenAlbum?: () => void;
  poseAvailable?: boolean;
  poseLeft?: number | null;
  onSendPose?: (file: Blob, caption: string) => Promise<{ url: string }>;
  onSaveImage?: (url: string) => Promise<void>;
}

type SendStatus = 'idle' | 'sending' | 'success' | 'error';
type SendMode = 'photo' | 'pose';
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const MAX_CAPTION = 20;

const SENDER_CHAR: Record<
  string,
  { src: string; label: string; name: string; subject: string }
> = {
  우댕: {
    src: '/emo/vpose/kkul-v.webp',
    label: '꿀됑도 같이 보내기',
    name: '꿀됑',
    subject: '꿀됑이',
  },
  꼼이: {
    src: '/emo/vpose/kkom-v.webp',
    label: '꼼이도 같이 보내기',
    name: '꼼이',
    subject: '꼼이가',
  },
};

const clampChars = (value: string, max: number) =>
  Array.from(value).slice(0, max).join('');

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-rel)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sd-card-solid)]';

export function WidgetSendSheet({
  open,
  partner,
  from,
  onClose,
  onSend,
  onOpenDoodle,
  onOpenAlbum,
  poseAvailable = false,
  poseLeft = null,
  onSendPose,
  onSaveImage,
}: WidgetSendSheetProps) {
  const titleId = useId();
  const prefersReducedMotion = useReducedMotion();

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);
  const requestIdRef = useRef(0);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [withChar, setWithChar] = useState(true);
  const [sendMode, setSendMode] = useState<SendMode>('photo');
  const [status, setStatus] = useState<SendStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [poseResultUrl, setPoseResultUrl] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  const isSending = status === 'sending';
  const isPhotoSending = isSending && sendMode === 'photo';
  const isPoseSending = isSending && sendMode === 'pose';
  const isSuccess = status === 'success';
  const isPoseSuccess = isSuccess && sendMode === 'pose' && Boolean(poseResultUrl);
  const canClose = !isPhotoSending;

  const charCount = Array.from(caption).length;
  const senderChar = from ? SENDER_CHAR[from.trim()] ?? null : null;
  const showPoseOption = Boolean(poseAvailable);
  const isPoseDepleted = poseLeft !== null && poseLeft !== undefined && poseLeft <= 0;
  const canRetryPose = poseLeft === null || poseLeft === undefined || poseLeft > 0;
  const showCharOverlay = Boolean(
    previewUrl && senderChar && withChar && sendMode === 'photo'
  );

  const poseGuideText = senderChar
    ? `${senderChar.subject} 이 장면에 맞춰 포즈를 잡아 그려 줘`
    : '캐릭터가 이 장면에 맞춰 포즈를 잡아 그려 줘';

  const poseDrawingTitle = senderChar
    ? `${senderChar.subject} 그리는 중…`
    : '포즈 그림 그리는 중…';

  // Clean up object URL on change/unmount
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Reset form state whenever sheet opens fresh
  useEffect(() => {
    if (!open) return;
    requestIdRef.current += 1;
    setSelectedFile(null);
    setPreviewUrl(null);
    setCaption('');
    setWithChar(true);
    setSendMode('photo');
    setStatus('idle');
    setErrorMessage(null);
    setPoseResultUrl(null);
    setElapsedSeconds(0);
    setSaveStatus('idle');
  }, [open]);

  // Keep sendMode valid when pose availability or quota changes while idle
  useEffect(() => {
    if (!showPoseOption || (isPoseDepleted && status === 'idle')) {
      setSendMode('photo');
    }
  }, [showPoseOption, isPoseDepleted, status]);

  // Elapsed timer during pose generation
  useEffect(() => {
    if (!open || !isPoseSending) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [open, isPoseSending]);

  // Lock background scroll & handle Escape
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canClose) onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, canClose, onClose]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    requestIdRef.current += 1;
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setStatus('idle');
    setErrorMessage(null);
    setPoseResultUrl(null);
    setSaveStatus('idle');
  };

  const handleCaptionChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setCaption(isComposingRef.current ? next : clampChars(next, MAX_CAPTION));
  };

  const handleCaptionCompositionEnd = (
    e: React.CompositionEvent<HTMLInputElement>
  ) => {
    isComposingRef.current = false;
    setCaption(clampChars(e.currentTarget.value, MAX_CAPTION));
  };

  const handleClearPhoto = () => {
    if (isSending) return;
    requestIdRef.current += 1;
    setSelectedFile(null);
    setPreviewUrl(null);
    setStatus('idle');
    setErrorMessage(null);
    setPoseResultUrl(null);
    setSaveStatus('idle');
    if (isPoseDepleted) setSendMode('photo');
  };

  const sendPhoto = async (file: File, finalCaption: string) => {
    const currentReqId = ++requestIdRef.current;
    setSendMode('photo');
    setStatus('sending');
    setErrorMessage(null);
    setPoseResultUrl(null);

    try {
      await onSend(file, finalCaption, senderChar ? withChar : false);
      if (requestIdRef.current !== currentReqId) return;
      setStatus('success');
    } catch (err) {
      if (requestIdRef.current !== currentReqId) return;
      setStatus('error');
      setErrorMessage(
        err instanceof Error && err.message.trim()
          ? err.message
          : '사진을 보내지 못했어. 잠시 후 다시 시도해 줘.'
      );
    }
  };

  const sendPose = async (file: File, finalCaption: string) => {
    const currentReqId = ++requestIdRef.current;
    setSendMode('pose');
    setStatus('sending');
    setErrorMessage(null);
    setPoseResultUrl(null);
    setSaveStatus('idle');

    try {
      if (!onSendPose) {
        throw new Error('포즈 그림 보내기가 아직 준비되지 않았어.');
      }
      const res = await onSendPose(file, finalCaption);
      if (requestIdRef.current !== currentReqId) return;
      setPoseResultUrl(res.url);
      setStatus('success');
    } catch (err) {
      if (requestIdRef.current !== currentReqId) return;
      setStatus('error');
      setErrorMessage(
        err instanceof Error && err.message.trim()
          ? err.message
          : '포즈 그림을 완성하지 못했어. 잠시 후 다시 시도해 줘.'
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || isSending) return;

    const finalCaption = clampChars(caption.trim(), MAX_CAPTION);
    if (sendMode === 'pose') {
      await sendPose(selectedFile, finalCaption);
    } else {
      await sendPhoto(selectedFile, finalCaption);
    }
  };

  const handleFallbackSendPhoto = async () => {
    if (!selectedFile || isSending) return;
    const finalCaption = clampChars(caption.trim(), MAX_CAPTION);
    await sendPhoto(selectedFile, finalCaption);
  };

  const handleSavePoseImage = async () => {
    if (
      !onSaveImage ||
      !poseResultUrl ||
      saveStatus === 'saving' ||
      saveStatus === 'saved'
    ) {
      return;
    }
    setSaveStatus('saving');
    try {
      await onSaveImage(poseResultUrl);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  };

  const backdropTransition = prefersReducedMotion
    ? { duration: 0.12 }
    : { duration: 0.2 };

  const sheetTransition = prefersReducedMotion
    ? { duration: 0.14 }
    : { type: 'spring' as const, damping: 28, stiffness: 320 };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={backdropTransition}
            onClick={() => {
              if (canClose) onClose();
            }}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          {/* Bottom Sheet */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            transition={sheetTransition}
            className="relative z-10 w-full max-w-[420px] max-h-[92dvh] overflow-x-hidden overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--sd-card-solid)] text-[var(--sd-ink)] shadow-2xl border-t sm:border border-[var(--sd-line)] px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]"
          >
            {/* Grabber */}
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--sd-line)] sm:hidden" />

            {/* Header */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-[17px] font-bold tracking-tight text-[var(--sd-ink)]"
                >
                  우리 사진 보내기
                </h2>
                <p className="text-[12px] text-[var(--sd-muted)] mt-0.5">
                  {partner} 아이폰 홈 화면 위젯에 바로 떠요
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={!canClose}
                aria-label="닫기"
                className={`w-11 h-11 -mr-2 shrink-0 inline-flex items-center justify-center rounded-full text-[var(--sd-muted)] hover:bg-[var(--sd-surface-2)] active:scale-95 transition disabled:opacity-40 ${FOCUS_RING}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Hidden File Inputs */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={albumInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Preview / Picker Area */}
              {previewUrl ? (
                <div className="space-y-3">
                  {/* Square Preview Card */}
                  <div
                    className={`relative mx-auto w-full aspect-square rounded-[22px] overflow-hidden border border-[var(--sd-line)] shadow-md bg-[var(--sd-surface-2)] ${
                      isPoseSuccess ? 'max-w-[272px]' : 'max-w-[252px]'
                    }`}
                  >
                    <img
                      src={isPoseSuccess && poseResultUrl ? poseResultUrl : previewUrl}
                      alt={isPoseSuccess ? '완성된 포즈 그림' : '위젯 미리보기'}
                      className="w-full h-full object-cover"
                    />

                    {/* Widget Chrome (photo mode, or pose idle/error) */}
                    {!isPoseSuccess && !isPoseSending && (
                      <>
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-black/70 via-black/25 to-transparent" />

                        {showCharOverlay && senderChar && (
                          <img
                            src={senderChar.src}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none select-none absolute right-1.5 bottom-0 translate-y-[4%] h-[40%] aspect-square object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.16)]"
                          />
                        )}

                        <div
                          className={`pointer-events-none absolute bottom-3 left-3.5 text-left ${
                            showCharOverlay ? 'right-[44%]' : 'right-3.5'
                          }`}
                        >
                          {caption.trim() && (
                            <p className="text-[13px] font-semibold text-white truncate drop-shadow-sm">
                              {clampChars(caption.trim(), MAX_CAPTION)}
                            </p>
                          )}
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/90 mt-0.5">
                            <span
                              className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: 'var(--sd-rel)' }}
                            />
                            <span>방금 전</span>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Replace photo button */}
                    {!isSuccess && !isSending && (
                      <button
                        type="button"
                        onClick={handleClearPhoto}
                        aria-label="다른 사진 고르기"
                        className="absolute top-2.5 right-2.5 min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 backdrop-blur-md text-white text-[12px] font-medium hover:bg-black/70 active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>다시 고르기</span>
                      </button>
                    )}

                    {/* Pose Drawing Waiting Overlay */}
                    {isPoseSending && (
                      <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--sd-card-solid)_88%,transparent)] backdrop-blur-md flex flex-col items-center justify-center p-4 text-center">
                        {senderChar ? (
                          <motion.img
                            src={senderChar.src}
                            alt=""
                            aria-hidden="true"
                            animate={
                              prefersReducedMotion ? undefined : { y: [0, -6, 0] }
                            }
                            transition={
                              prefersReducedMotion
                                ? undefined
                                : {
                                    duration: 2.2,
                                    repeat: Infinity,
                                    ease: 'easeInOut',
                                  }
                            }
                            className="w-20 h-20 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.12)] mb-2"
                          />
                        ) : (
                          <motion.div
                            animate={
                              prefersReducedMotion ? undefined : { y: [0, -5, 0] }
                            }
                            transition={
                              prefersReducedMotion
                                ? undefined
                                : {
                                    duration: 2.2,
                                    repeat: Infinity,
                                    ease: 'easeInOut',
                                  }
                            }
                            className="w-14 h-14 rounded-full bg-[var(--sd-rel-soft)] text-[var(--sd-rel)] flex items-center justify-center mb-3"
                          >
                            <Sparkles className="w-6 h-6" />
                          </motion.div>
                        )}
                        <p className="text-[14px] font-bold text-[var(--sd-ink)] leading-snug">
                          {poseDrawingTitle}
                        </p>
                        <p className="text-[11.5px] text-[var(--sd-muted)] mt-1 leading-snug">
                          30초쯤 걸려 · 닫아도 다 그리면 보내져
                        </p>
                        <span
                          aria-live="polite"
                          className="mt-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--sd-surface-2)] text-[11px] font-medium tabular-nums text-[var(--sd-muted)]"
                        >
                          {elapsedSeconds}초
                        </span>
                      </div>
                    )}

                    {/* Photo Mode Success Overlay */}
                    {isSuccess && !isPoseSuccess && (
                      <div className="absolute inset-0 bg-black/35 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center">
                        <div
                          className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-lg mb-2.5"
                          style={{ backgroundColor: 'var(--sd-rel)' }}
                        >
                          <Check className="w-6 h-6 stroke-[2.5]" />
                        </div>
                        <p className="text-[14px] font-semibold text-white drop-shadow-sm leading-snug">
                          보냈어! {partner} 홈 화면에 떴을 거야
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Pose Mode Success Caption */}
                  {isPoseSuccess && (
                    <div className="flex items-center justify-center gap-2 pt-0.5">
                      <span
                        className="w-5 h-5 rounded-full inline-flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: 'var(--sd-rel)' }}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </span>
                      <p className="text-[14px] font-semibold text-[var(--sd-ink)]">
                        보냈어! {partner} 홈 화면에 떴을 거야
                      </p>
                    </div>
                  )}

                  {/* Mode Segmented Control */}
                  {showPoseOption && !isSuccess && (
                    <div
                      role="radiogroup"
                      aria-label="보내는 방식"
                      className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[var(--sd-surface-2)] border border-[var(--sd-line)]"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={sendMode === 'photo'}
                        disabled={isSending}
                        onClick={() => {
                          setSendMode('photo');
                          if (status === 'error') {
                            setStatus('idle');
                            setErrorMessage(null);
                          }
                        }}
                        className={`min-h-[48px] px-2.5 py-2 rounded-xl text-[13px] font-semibold flex flex-col items-center justify-center transition ${FOCUS_RING} ${
                          sendMode === 'photo'
                            ? 'bg-[var(--sd-card-solid)] text-[var(--sd-ink)] shadow-sm'
                            : 'text-[var(--sd-muted)] hover:text-[var(--sd-ink)]'
                        } disabled:opacity-50`}
                      >
                        <span>사진 그대로</span>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={sendMode === 'pose'}
                        disabled={isSending || isPoseDepleted}
                        onClick={() => {
                          setSendMode('pose');
                          if (status === 'error') {
                            setStatus('idle');
                            setErrorMessage(null);
                          }
                        }}
                        className={`min-h-[48px] px-2 py-1.5 rounded-xl flex flex-col items-center justify-center transition ${FOCUS_RING} ${
                          sendMode === 'pose'
                            ? 'bg-[var(--sd-card-solid)] text-[var(--sd-ink)] shadow-sm'
                            : 'text-[var(--sd-muted)] hover:text-[var(--sd-ink)]'
                        } disabled:opacity-45 disabled:cursor-not-allowed`}
                      >
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold leading-tight">
                          <Sparkles
                            className={`w-3.5 h-3.5 shrink-0 ${
                              sendMode === 'pose' && !isPoseDepleted
                                ? 'text-[var(--sd-rel)]'
                                : ''
                            }`}
                          />
                          <span>포즈 그림으로</span>
                        </span>
                        <span className="mt-0.5 text-[11px] font-medium leading-tight text-[var(--sd-muted)]">
                          {poseLeft === null || poseLeft === undefined ? (
                            <span className="inline-flex items-center gap-1">
                              <span>오늘</span>
                              <span
                                className="inline-flex items-center gap-0.5"
                                aria-label="남은 횟수 불러오는 중"
                              >
                                <span className="w-1 h-1 rounded-full bg-current opacity-60 animate-pulse" />
                                <span className="w-1 h-1 rounded-full bg-current opacity-60 animate-pulse" />
                                <span className="w-1 h-1 rounded-full bg-current opacity-60 animate-pulse" />
                              </span>
                              <span>남음</span>
                            </span>
                          ) : isPoseDepleted ? (
                            '오늘은 다 썼어 · 내일 또'
                          ) : (
                            `오늘 ${poseLeft}번 남음`
                          )}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Mode-specific sub-row (Character toggle vs Pose guide) */}
                  {!isSuccess && sendMode === 'photo' && senderChar && (
                    <div className="mx-auto w-full max-w-[252px] flex items-center justify-between gap-3 px-1">
                      <span className="text-[13px] font-medium text-[var(--sd-ink)]">
                        {senderChar.label}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={withChar}
                        aria-label={senderChar.label}
                        disabled={isSending}
                        onClick={() => setWithChar((prev) => !prev)}
                        className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-end rounded-xl disabled:opacity-50 ${FOCUS_RING}`}
                      >
                        <span
                          className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                          style={{
                            backgroundColor: withChar
                              ? 'var(--sd-rel)'
                              : 'color-mix(in srgb, var(--sd-muted) 45%, transparent)',
                          }}
                        >
                          <span
                            className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                              withChar ? 'translate-x-[22px]' : 'translate-x-[2px]'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  )}

                  {!isSuccess && sendMode === 'pose' && (
                    <p className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-[var(--sd-muted)] text-center px-1 min-h-[28px]">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--sd-rel)] shrink-0" />
                      <span>{poseGuideText}</span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="mx-auto w-full max-w-[252px] aspect-square rounded-[22px] border border-dashed border-[color-mix(in_srgb,var(--sd-rel)_45%,transparent)] bg-[color-mix(in_srgb,var(--sd-rel-soft)_55%,transparent)] p-4 flex flex-col items-center justify-center gap-2.5">
                  <p className="text-[12px] font-medium text-[var(--sd-muted)] mb-1 text-center">
                    위젯 모양 그대로 미리 볼 수 있어
                  </p>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className={`w-full min-h-[44px] px-4 rounded-2xl bg-[var(--sd-card-solid)] border border-[var(--sd-line)] text-[var(--sd-ink)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition ${FOCUS_RING}`}
                  >
                    <Camera className="w-4 h-4 text-[var(--sd-rel)]" />
                    <span>사진 찍기</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => albumInputRef.current?.click()}
                    className={`w-full min-h-[44px] px-4 rounded-2xl bg-[var(--sd-card-solid)] border border-[var(--sd-line)] text-[var(--sd-ink)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition ${FOCUS_RING}`}
                  >
                    <ImagePlus className="w-4 h-4 text-[var(--sd-rel)]" />
                    <span>앨범에서 고르기</span>
                  </button>
                </div>
              )}

              {/* One-line caption input */}
              {!isSuccess && (
                <div>
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--sd-line)] bg-[var(--sd-surface-2)] px-3.5 focus-within:border-[var(--sd-rel)] focus-within:ring-2 focus-within:ring-[color-mix(in_srgb,var(--sd-rel)_20%,transparent)] transition">
                    <input
                      type="text"
                      value={caption}
                      onChange={handleCaptionChange}
                      onCompositionStart={() => {
                        isComposingRef.current = true;
                      }}
                      onCompositionEnd={handleCaptionCompositionEnd}
                      maxLength={MAX_CAPTION}
                      disabled={isSending}
                      placeholder="한 줄 메모 (선택 · 최대 20자)"
                      aria-label="한 줄 메모"
                      className="w-full min-h-[44px] bg-transparent text-[14px] text-[var(--sd-ink)] placeholder:text-[var(--sd-muted)] focus:outline-none disabled:opacity-60"
                    />
                    <span
                      className="text-[11px] font-medium tabular-nums shrink-0 text-[var(--sd-muted)]"
                      aria-live="polite"
                    >
                      {Math.min(charCount, MAX_CAPTION)}/{MAX_CAPTION}
                    </span>
                  </div>
                </div>
              )}

              {/* Error feedback */}
              {status === 'error' && errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/20 px-3.5 py-2.5 text-[12.5px] text-red-600"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="leading-snug">{errorMessage}</p>
                    {sendMode === 'pose' && (
                      <p className="text-[11.5px] text-[var(--sd-muted)] mt-0.5">
                        횟수는 그대로야
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Save error feedback */}
              {isPoseSuccess && saveStatus === 'error' && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl bg-red-500/10 border border-red-500/20 px-3.5 py-2.5 text-[12.5px] text-red-600"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>저장 못 했어</span>
                </div>
              )}

              {/* Actions */}
              <div className="space-y-1.5 pt-1">
                {isSuccess ? (
                  <>
                    {isPoseSuccess && onSaveImage && (
                      <button
                        type="button"
                        onClick={handleSavePoseImage}
                        disabled={saveStatus === 'saving' || saveStatus === 'saved'}
                        aria-busy={saveStatus === 'saving'}
                        className={`w-full min-h-[48px] px-4 rounded-2xl bg-[var(--sd-surface-2)] border border-[var(--sd-line)] text-[var(--sd-ink)] text-[15px] font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-75 ${FOCUS_RING}`}
                      >
                        {saveStatus === 'saving' ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>저장하는 중…</span>
                          </>
                        ) : saveStatus === 'saved' ? (
                          <>
                            <Check className="w-4 h-4 text-[var(--sd-rel)]" />
                            <span>저장했어</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-4 h-4" />
                            <span>사진 앱에 저장</span>
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className={`w-full min-h-[48px] rounded-2xl text-white text-[15px] font-semibold inline-flex items-center justify-center shadow-sm active:scale-[0.99] transition ${FOCUS_RING}`}
                      style={{ backgroundColor: 'var(--sd-rel)' }}
                    >
                      닫기
                    </button>
                  </>
                ) : status === 'error' && sendMode === 'pose' ? (
                  <>
                    {canRetryPose && (
                      <button
                        type="submit"
                        disabled={!selectedFile}
                        className={`w-full min-h-[48px] px-4 rounded-2xl text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition disabled:opacity-45 disabled:pointer-events-none ${FOCUS_RING}`}
                        style={{ backgroundColor: 'var(--sd-rel)' }}
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>다시 그리기</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleFallbackSendPhoto}
                      disabled={!selectedFile}
                      className={
                        canRetryPose
                          ? `w-full min-h-[48px] px-4 rounded-2xl bg-[var(--sd-surface-2)] border border-[var(--sd-line)] text-[var(--sd-ink)] text-[15px] font-semibold inline-flex items-center justify-center active:scale-[0.99] transition disabled:opacity-45 ${FOCUS_RING}`
                          : `w-full min-h-[48px] px-4 rounded-2xl text-white text-[15px] font-semibold inline-flex items-center justify-center shadow-sm active:scale-[0.99] transition disabled:opacity-45 ${FOCUS_RING}`
                      }
                      style={
                        canRetryPose ? undefined : { backgroundColor: 'var(--sd-rel)' }
                      }
                    >
                      <span>사진 그대로 보내기</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="submit"
                      disabled={!selectedFile || isSending}
                      aria-busy={isSending}
                      className={`w-full min-h-[48px] px-4 rounded-2xl text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition disabled:opacity-45 disabled:pointer-events-none ${FOCUS_RING}`}
                      style={{ backgroundColor: 'var(--sd-rel)' }}
                    >
                      {isSending ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>
                            {sendMode === 'pose' ? '그리는 중…' : '보내는 중...'}
                          </span>
                        </>
                      ) : status === 'error' ? (
                        <>
                          <RotateCcw className="w-4 h-4" />
                          <span>다시 보내기</span>
                        </>
                      ) : sendMode === 'pose' ? (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>포즈 그림으로 보내기</span>
                        </>
                      ) : (
                        <span>{partner} 홈 화면으로 보내기</span>
                      )}
                    </button>

                    {isPoseSending && (
                      <button
                        type="button"
                        onClick={onClose}
                        className={`w-full min-h-[44px] px-4 rounded-2xl bg-[var(--sd-surface-2)] border border-[var(--sd-line)] text-[14px] font-semibold text-[var(--sd-ink)] inline-flex items-center justify-center active:scale-[0.99] transition ${FOCUS_RING}`}
                      >
                        <span>시트 닫기</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onOpenDoodle}
                      disabled={isSending}
                      className={`w-full min-h-[44px] px-4 rounded-2xl text-[14px] font-medium text-[var(--sd-muted)] hover:text-[var(--sd-ink)] hover:bg-[var(--sd-surface-2)] inline-flex items-center justify-center gap-1.5 transition disabled:opacity-45 ${FOCUS_RING}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>낙서로 보내기</span>
                    </button>
                  </>
                )}

                {onOpenAlbum && (
                  <button
                    type="button"
                    onClick={onOpenAlbum}
                    disabled={isSending}
                    className={`w-full min-h-[44px] px-4 rounded-2xl text-[14px] font-medium text-[var(--sd-muted)] hover:text-[var(--sd-ink)] hover:bg-[var(--sd-surface-2)] inline-flex items-center justify-center gap-1.5 transition disabled:opacity-45 ${FOCUS_RING}`}
                  >
                    <Images className="w-3.5 h-3.5" />
                    <span>지금까지 보낸 사진</span>
                  </button>
                )}
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default WidgetSendSheet;
