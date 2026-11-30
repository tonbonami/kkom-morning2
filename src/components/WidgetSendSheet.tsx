// src/components/WidgetSendSheet.tsx
'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  Images,
  Loader2,
  Pencil,
  RotateCcw,
  X,
} from 'lucide-react';

interface WidgetSendSheetProps {
  open: boolean;
  partner: string;                 // "꼼이" | "우댕"
  from?: string;                   // "우댕" | "꼼이" (sender)
  onClose: () => void;
  onSend: (file: Blob, caption: string, withChar: boolean) => Promise<void>;   // parent uploads; throw on failure
  onOpenDoodle: () => void;        // "낙서로 보내기" → opens the doodle board
  onOpenAlbum?: () => void;        // 「지금까지 보낸 사진」 → /photos 모아 보기(우댕 11/30). 모아 보기 화면 안에서 열 땐 안 넘긴다.
}

type SendStatus = 'idle' | 'sending' | 'success' | 'error';

const MAX_CAPTION = 20;

const SENDER_CHAR: Record<string, { src: string; label: string }> = {
  우댕: {
    src: '/emo/vpose/kkul-v.webp',
    label: '꿀됑도 같이 보내기',
  },
  꼼이: {
    src: '/emo/vpose/kkom-v.webp',
    label: '꼼이도 같이 보내기',
  },
};

const clampChars = (value: string, max: number) =>
  Array.from(value).slice(0, max).join('');

export function WidgetSendSheet({
  open,
  partner,
  from,
  onClose,
  onSend,
  onOpenDoodle,
  onOpenAlbum,
}: WidgetSendSheetProps) {
  const titleId = useId();
  const prefersReducedMotion = useReducedMotion();

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [withChar, setWithChar] = useState(true);
  const [status, setStatus] = useState<SendStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSending = status === 'sending';
  const isSuccess = status === 'success';
  const charCount = Array.from(caption).length;
  const senderChar = from ? SENDER_CHAR[from.trim()] ?? null : null;
  const showCharOverlay = Boolean(previewUrl && senderChar && withChar);

  // Clean up object URL on change/unmount
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Reset form state whenever sheet opens fresh
  useEffect(() => {
    if (!open) return;
    setSelectedFile(null);
    setPreviewUrl(null);
    setCaption('');
    setWithChar(true);
    setStatus('idle');
    setErrorMessage(null);
  }, [open]);

  // Lock background scroll & handle Escape
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSending) onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, isSending, onClose]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setStatus('idle');
    setErrorMessage(null);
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
    setSelectedFile(null);
    setPreviewUrl(null);
    setStatus('idle');
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || isSending) return;

    const finalCaption = clampChars(caption.trim(), MAX_CAPTION);
    setStatus('sending');
    setErrorMessage(null);

    try {
      await onSend(selectedFile, finalCaption, senderChar ? withChar : false);
      setStatus('success');
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error && err.message.trim()
          ? err.message
          : '사진을 보내지 못했어. 잠시 후 다시 시도해 줘.'
      );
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
              if (!isSending) onClose();
            }}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          {/* Bottom Sheet */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            transition={sheetTransition}
            className="relative z-10 w-full max-w-[420px] max-h-[92dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--sd-card-solid)] text-[var(--sd-ink)] shadow-2xl border-t sm:border border-[var(--sd-faint)] px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]"
          >
            {/* Grabber */}
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--sd-faint)] sm:hidden" />

            {/* Header */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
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
                disabled={isSending}
                aria-label="닫기"
                className="w-11 h-11 -mr-2 inline-flex items-center justify-center rounded-full text-[var(--sd-muted)] hover:bg-[var(--sd-faint)] active:scale-95 transition disabled:opacity-40"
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

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Big Preview Area (mimics the partner's square 22px widget) */}
              {previewUrl ? (
                <div className="space-y-2">
                  <div className="relative mx-auto w-full max-w-[252px] aspect-square rounded-[22px] overflow-hidden border border-[var(--sd-faint)] shadow-md bg-black/5">
                    <img
                      src={previewUrl}
                      alt="위젯 미리보기"
                      className="w-full h-full object-cover"
                    />

                    {/* Soft bottom gradient matching KkomPhotoWidgetView */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-black/70 via-black/25 to-transparent" />

                    {/* Sender character V-pose sticker overlay */}
                    {showCharOverlay && senderChar && (
                      <img
                        src={senderChar.src}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none select-none absolute right-1.5 bottom-0 translate-y-[4%] h-[40%] aspect-square object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.16)]"
                      />
                    )}

                    {/* Live widget label preview */}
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

                    {/* Replace photo button (when not sent/sending) */}
                    {!isSuccess && !isSending && (
                      <button
                        type="button"
                        onClick={handleClearPhoto}
                        aria-label="다른 사진 고르기"
                        className="absolute top-2.5 right-2.5 min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-full bg-black/50 backdrop-blur-md text-white text-[12px] font-medium hover:bg-black/65 active:scale-95 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>다시 고르기</span>
                      </button>
                    )}

                    {/* Success overlay */}
                    {isSuccess && (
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

                  {/* Character inclusion toggle */}
                  {senderChar && !isSuccess && (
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
                        className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50"
                        style={{
                          backgroundColor: withChar
                            ? 'var(--sd-rel)'
                            : 'var(--sd-faint)',
                        }}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                            withChar ? 'translate-x-[22px]' : 'translate-x-[2px]'
                          }`}
                        />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mx-auto w-full max-w-[252px] aspect-square rounded-[22px] border border-dashed border-[var(--sd-rel)]/45 bg-[var(--sd-rel-soft)]/45 p-4 flex flex-col items-center justify-center gap-2.5">
                  <p className="text-[12px] font-medium text-[var(--sd-muted)] mb-1 text-center">
                    위젯 모양 그대로 미리 볼 수 있어
                  </p>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="w-full min-h-[44px] px-4 rounded-2xl bg-[var(--sd-card-solid)] border border-[var(--sd-faint)] text-[var(--sd-ink)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
                  >
                    <Camera className="w-4 h-4 text-[var(--sd-rel)]" />
                    <span>사진 찍기</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => albumInputRef.current?.click()}
                    className="w-full min-h-[44px] px-4 rounded-2xl bg-[var(--sd-card-solid)] border border-[var(--sd-faint)] text-[var(--sd-ink)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
                  >
                    <ImagePlus className="w-4 h-4 text-[var(--sd-rel)]" />
                    <span>앨범에서 고르기</span>
                  </button>
                </div>
              )}

              {/* One-line caption input */}
              {!isSuccess && (
                <div>
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--sd-faint)] bg-[var(--sd-faint)]/35 px-3.5 focus-within:border-[var(--sd-rel)] transition">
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
                  className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/20 px-3.5 py-2.5 text-[12.5px] text-red-600 dark:text-red-400"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Actions */}
              <div className="space-y-1.5 pt-1">
                {isSuccess ? (
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full min-h-[48px] rounded-2xl text-white text-[15px] font-semibold inline-flex items-center justify-center shadow-sm active:scale-[0.99] transition"
                    style={{ backgroundColor: 'var(--sd-rel)' }}
                  >
                    닫기
                  </button>
                ) : (
                  <>
                    <button
                      type="submit"
                      disabled={!selectedFile || isSending}
                      aria-busy={isSending}
                      className="w-full min-h-[48px] px-4 rounded-2xl text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition disabled:opacity-45 disabled:pointer-events-none"
                      style={{ backgroundColor: 'var(--sd-rel)' }}
                    >
                      {isSending ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>보내는 중...</span>
                        </>
                      ) : status === 'error' ? (
                        <>
                          <RotateCcw className="w-4 h-4" />
                          <span>다시 보내기</span>
                        </>
                      ) : (
                        <span>{partner} 홈 화면으로 보내기</span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={onOpenDoodle}
                      disabled={isSending}
                      className="w-full min-h-[44px] px-4 rounded-2xl text-[14px] font-medium text-[var(--sd-muted)] hover:text-[var(--sd-ink)] hover:bg-[var(--sd-faint)]/40 inline-flex items-center justify-center gap-1.5 transition disabled:opacity-45"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>낙서로 보내기</span>
                    </button>
                  </>
                )}
                {/* 모아 보기 — 「낙서로 보내기」와 같은 옅은 글자 단추(보낸 뒤에도 남는다) */}
                {onOpenAlbum && (
                  <button
                    type="button"
                    onClick={onOpenAlbum}
                    disabled={isSending}
                    className="w-full min-h-[44px] px-4 rounded-2xl text-[14px] font-medium text-[var(--sd-muted)] hover:text-[var(--sd-ink)] hover:bg-[var(--sd-faint)]/40 inline-flex items-center justify-center gap-1.5 transition disabled:opacity-45"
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
