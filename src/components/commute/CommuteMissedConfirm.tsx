'use client';
// 「열차 놓쳤어요」 확인 창(우댕 12/23 「실수로 누를 수도 있으니. 확인 창 띄우고, 되돌리기도」).
// 홈은 main.z-10 안이라 body 로 portal 해야 이모티콘 바(z-40)에 안 가린다(gotcha-home-overlay-portal).

import { useEffect } from 'react';
import { createPortal } from 'react-dom';

export function CommuteMissedConfirm({ from, to, onConfirm, onCancel }: {
  /** 놓친 열차 'H:MM' */
  from: string;
  /** 바꿀 다음 열차 'H:MM' */
  to: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return createPortal(
    <div className="fixed inset-0 z-[96] flex items-center justify-center bg-black/30 px-6" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="commute-missed-title"
        className="w-full max-w-xs rounded-2xl bg-[var(--sd-card-solid)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="commute-missed-title" className="text-[18px] font-bold text-[var(--sd-ink)] tabular-nums">
          {from} 열차를 놓쳤어요?
        </h2>
        <p className="mt-2 break-keep text-[14px] leading-relaxed text-[var(--sd-ink)] tabular-nums">
          다음 <b>{to}</b> 열차로 바꿔서 알려 드릴게요. 오늘만 바뀌고, 잘못 눌렀으면 카드에서 되돌릴 수 있어요.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="min-h-[44px] px-4 text-[14px] text-[var(--sd-muted)] active:opacity-60">
            아니요
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[44px] rounded-xl bg-[var(--sd-rel)] px-4 text-[14px] font-semibold text-white active:scale-[0.98] tabular-nums"
          >
            {to} 열차로 바꾸기
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
