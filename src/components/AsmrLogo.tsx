'use client';
// AS꼼R 로고(우댕 2026-12-08 「3번」) — 콧방울 불며 자는 꼼이(saidami/sleepy.webp) + 「AS꼼R」 글씨.
// 꿀닥터 로고(skin/KkulDoctorLogo)와 같은 방식: 그림은 이모티콘 그대로, 글씨는 진짜 글자(동글 700 + 갈색 테두리)라
// 어떤 크기에서도 선명하다. 「꼼」만 분홍, AS·R은 밤하늘 파랑. 동글은 layout.tsx에서 이미 불러온다.
import React from 'react';

const SLEEPY = '/emo/saidami/sleepy.webp'; // 256x256 정지컷, 흰 푸들 꼼이 + zzz

export default function AsmrLogo({ height = 40, text = 0.78, className = '' }: {
  height?: number;  // 꼼이 그림 높이(px)
  text?: number;    // 글씨 크기(그림 높이 대비 font-size 비율)
  className?: string;
}) {
  const h = height;
  const f = Math.round(h * text);
  const stroke = Math.max(1.5, f * 0.07);
  return (
    <span className={`inline-flex items-center select-none ${className}`} style={{ height: h }} role="img" aria-label="AS꼼R">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SLEEPY} alt="" aria-hidden draggable={false} style={{ height: h, width: h, maxWidth: 'none' }} />
      <span aria-hidden className="font-bold whitespace-nowrap"
        style={{
          fontFamily: "'Dongle', sans-serif", fontSize: f, lineHeight: 1, marginLeft: Math.round(f * 0.18),
          marginTop: Math.round(f * 0.28), letterSpacing: Math.round(f * 0.02),
          WebkitTextStroke: `${stroke}px #6B3F1D`, paintOrder: 'stroke fill',
        }}>
        <span style={{ color: '#A9C1F0' }}>AS</span>
        <span style={{ color: '#F7A3B5' }}>꼼</span>
        <span style={{ color: '#A9C1F0' }}>R</span>
      </span>
    </span>
  );
}
