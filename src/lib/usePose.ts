'use client';
// 보내기 시트(WidgetSendSheet)에 「포즈 그림으로」를 붙이는 값 묶음 — 홈 꼼이Now·「우리 사진」 모아 보기가 같이 쓴다.
import { useCallback, useEffect, useState } from 'react';
import { fetchPoseStatus, sendPosePhoto } from './widgetPhoto';
import { saveMedia, saveToastText } from './saveMedia';

export function usePose(open: boolean, onSent?: () => void) {
  const [available, setAvailable] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 시트를 열 때마다 새로(자정 지나 다시 열면 2번으로)
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLeft(null);
    fetchPoseStatus()
      .then((s) => { if (alive) { setAvailable(s.available); setLeft(s.left); } })
      .catch(() => { if (alive) { setAvailable(false); setLeft(0); } });
    return () => { alive = false; };
  }, [open]);

  const onSendPose = useCallback(async (file: Blob, caption: string) => {
    try {
      const r = await sendPosePhoto(file, caption);
      setLeft(r.left);
      onSent?.();
      return { url: r.url };
    } catch (e) {
      const l = (e as { left?: number }).left;
      if (typeof l === 'number') setLeft(l);
      throw e;
    }
  }, [onSent]);

  const say = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => setToast((t) => (t === text ? null : t)), 2600);
  }, []);

  /** 사진 앱에 저장 — 꼼톡과 같은 길(앱이면 사진첩, 웹이면 내려받기). */
  const onSaveImage = useCallback(async (url: string) => {
    const r = await saveMedia(url, 'image');
    if (r.via === 'native' && r.saved === 0) throw new Error(saveToastText(r) || '저장하지 못했어요');
    const t = saveToastText(r);
    if (t) say(t);
  }, [say]);

  return { poseAvailable: available, poseLeft: left, onSendPose, onSaveImage, toast };
}

/** 화면 아래 짧은 안내 한 줄(크게 보기 창 z-60 보다 위). */
export const TOAST_CLASS = 'fixed left-1/2 -translate-x-1/2 z-[90] max-w-[calc(100vw-32px)] px-4 py-2 rounded-2xl text-[13px] font-medium bg-[var(--sd-ink)] text-white shadow-lg';
