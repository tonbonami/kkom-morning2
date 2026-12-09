'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import type { ChatEffectKind, LaughLevel } from '@/lib/chatEffect';

// 메시지 효과 — 특정 말이 오면 화면에 잠깐 장식이 지나간다.
//   2026-12-09 우댕 「가루 막 올라가는 거 좀 더 예쁜 걸로. 사랑해 하면 꽃가루, ㅋㅋ 하면 꼼이랑 꿀됑이 좌우에서 튀어나와 웃었다가 사라지게」
//   → 이모지 대신 그림: love 꽃잎 흩날림 · laugh 꿀됑(왼쪽)·꼼이(오른쪽) 깔깔 · party 색종이 · snow 눈송이 · kiss 둘 뽀뽀 그림 + 하트.
//   ⚠️ 버벅이면 안 된다 — 조각 수는 30개 안팎, transform·opacity 만 움직인다.
//   어떤 말에 어떤 효과인지는 lib/chatEffect.ts(effectFor) 한 곳.
export type { ChatEffectKind };
export interface ChatEffect {
  id: string;
  kind: ChatEffectKind;
  /** 웃음 세기(lib/chatEffect laughLevel) — 1 한 명만 작게 · 2 둘 · 3 둘 크게. 없으면 2. */
  level?: LaughLevel;
  /** 보낸 사람 — 웃음 세기 1 일 때 그 사람 캐릭터만 나온다(우댕 = 꿀됑 왼쪽, 꼼이 = 꼼이 오른쪽). */
  who?: '우댕' | '꼼이';
  /** 판 — 웃음 peek·bounce, 크리스마스 santa·rudolph·snowman·tree(lib/chatEffect pickVariant·xmasVariant). */
  variant?: string;
}

/** 효과가 끝나기까지(이 뒤에 ChatPanel 이 effect 를 null 로). */
export const EFFECT_MS: Record<ChatEffectKind, number> = { love: 4200, laugh: 2900, party: 3600, snow: 4400, kiss: 3300, xmas: 3400 };
export const effectMs = (e: ChatEffect) => (e.kind === 'laugh' && e.level === 1 ? 2000 : EFFECT_MS[e.kind]);

// 같은 메시지면 늘 같은 모양(다시 그려도 튀지 않게) — id 로 씨앗을 만든 의사 난수.
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
}

const PETAL_COLORS = ['#F9C5D1', '#F4A7B9', '#FBD3DF', '#FFE1EA', '#F7B6C8', '#FDE8EF'];
const CONFETTI_COLORS = ['#F7B6C8', '#FFD66B', '#A8D8F0', '#C9B6F2', '#B5E3C4', '#FFB38A'];

function Petal({ color, size }: { color: string; size: number }) {
  // 벚꽃 꽃잎 — 끝이 살짝 갈라진 물방울 모양 + 가운데 옅은 결
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 20 23" aria-hidden>
      <path d="M10 22 C3 17 0 11 2 6 C3.5 2.5 6.5 1 8.6 3.2 L10 4.8 L11.4 3.2 C13.5 1 16.5 2.5 18 6 C20 11 17 17 10 22 Z" fill={color} />
      <path d="M10 20 C9 15 9.2 10 10 6.5" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="0.9" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Heart({ color, size }: { color: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 22" aria-hidden>
      <path d="M12 21 C5 15.5 1 11.6 1 7 C1 3.7 3.6 1 6.8 1 C9 1 10.8 2.2 12 4 C13.2 2.2 15 1 17.2 1 C20.4 1 23 3.7 23 7 C23 11.6 19 15.5 12 21 Z" fill={color} />
      <ellipse cx="7" cy="6.2" rx="2.4" ry="1.5" fill="#FFFFFF" opacity="0.5" transform="rotate(-25 7 6.2)" />
    </svg>
  );
}

function Snowflake({ size }: { size: number }) {
  // 꼼톡 바탕이 크림색이라 흰 눈만으론 안 보인다 → 옅은 하늘색 테두리 위에 흰 결
  const arms = 'M10 1.5 V18.5 M2.6 5.8 L17.4 14.2 M2.6 14.2 L17.4 5.8 M10 4.5 L8 2.8 M10 4.5 L12 2.8 M10 15.5 L8 17.2 M10 15.5 L12 17.2';
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden style={{ filter: 'drop-shadow(0 1px 2px rgba(90,130,180,0.35))' }}>
      <path d={arms} stroke="#A9CBEB" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d={arms} stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <circle cx="10" cy="10" r="2" fill="#FFFFFF" stroke="#A9CBEB" strokeWidth="1" />
    </svg>
  );
}

/** 몽글한 눈 뭉치(눈송이 사이사이) */
function SnowPuff({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size * 0.6, height: size * 0.6, borderRadius: '50%',
        background: 'radial-gradient(circle at 40% 35%, #FFFFFF 0 45%, #E3EEF9 75%, rgba(200,220,240,0) 100%)',
        boxShadow: '0 1px 3px rgba(90,130,180,0.3)',
      }}
    />
  );
}

const vh = () => (typeof window !== 'undefined' ? window.innerHeight : 800);

/** 위에서 흩날려 내려오는 조각(꽃잎·색종이·눈) */
function FallingLayer({ effect, kind }: { effect: ChatEffect; kind: 'love' | 'party' | 'snow' }) {
  const items = useMemo(() => {
    const r = rng(effect.id + kind);
    const n = kind === 'love' ? 34 : kind === 'party' ? 34 : 28;
    const H = vh();
    return Array.from({ length: n }, (_, i) => {
      const slow = kind === 'snow' ? 1.35 : 1;
      return {
        key: `${effect.id}-${i}`,
        x: r() * 100,
        delay: r() * (kind === 'party' ? 0.5 : 1.2),
        dur: (2.4 + r() * 1.4) * slow,
        sway: (r() - 0.5) * (kind === 'party' ? 90 : 70),
        spin: (r() - 0.5) * (kind === 'party' ? 720 : 420),
        size: kind === 'love' ? 14 + r() * 13 : kind === 'party' ? 7 + r() * 6 : 13 + r() * 13,
        color: (kind === 'party' ? CONFETTI_COLORS : PETAL_COLORS)[Math.floor(r() * 6)],
        heart: kind === 'love' ? i % 6 === 0 : kind === 'snow' && i % 3 === 0,     // 꽃잎 사이 작은 하트 · 눈송이 사이 눈 뭉치
        fall: H + 80,
        flip: r() > 0.5,
      };
    });
  }, [effect, kind]);

  return (
    <>
      {items.map((p) => (
        <motion.div
          key={p.key}
          className="absolute"
          style={{ left: `${p.x}%`, top: -40 }}
          initial={{ y: 0, x: 0, rotate: 0, opacity: 0 }}
          animate={{
            y: p.fall,
            x: [0, p.sway, -p.sway * 0.6, p.sway * 0.4],
            rotate: p.spin,
            opacity: [0, 1, 1, 1, 0],
          }}
          transition={{ duration: p.dur, delay: p.delay, ease: 'linear', x: { duration: p.dur, delay: p.delay, ease: 'easeInOut' } }}
        >
          {/* 꽃잎·색종이가 뒤집히며 팔랑이게 — 가로 폭을 줄였다 폈다 */}
          <motion.div
            animate={{ scaleX: p.flip ? [1, 0.25, 1, 0.4, 1] : [0.35, 1, 0.3, 1, 0.5] }}
            transition={{ duration: p.dur, delay: p.delay, ease: 'easeInOut' }}
          >
            {kind === 'love' && (p.heart ? <Heart color="#F48FB1" size={p.size} /> : <Petal color={p.color} size={p.size} />)}
            {kind === 'party' && <div style={{ width: p.size, height: p.size * 1.6, background: p.color, borderRadius: 2 }} />}
            {kind === 'snow' && (p.heart ? <SnowPuff size={p.size} /> : <Snowflake size={p.size} />)}
          </motion.div>
        </motion.div>
      ))}
    </>
  );
}

const HEART_PINKS = ['#F48FB1', '#F8A5C2', '#FFB3C7', '#F06292'];

/** 뽀뽀 — 꿀됑이 꼼이 볼에 쪽 하는 그림이 아래 가운데서 퐁 올라오고, 하트가 둘레로 퍼졌다가 떠오른다 */
function KissPop({ effect }: { effect: ChatEffect }) {
  const { burst, rising } = useMemo(() => {
    const r = rng(effect.id + 'kiss');
    const H = vh();
    // 그림 둘레로 팡 퍼지는 하트
    const burst = Array.from({ length: 10 }, (_, i) => {
      const a = (-170 + (160 / 9) * i + (r() - 0.5) * 10) * (Math.PI / 180);   // 위쪽 반원
      const dist = 95 + r() * 45;
      return { key: `${effect.id}-b${i}`, dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, size: 14 + r() * 12, color: HEART_PINKS[Math.floor(r() * 4)], delay: 0.38 + r() * 0.12 };
    });
    // 화면 위로 몽글몽글 떠오르는 하트
    const rising = Array.from({ length: 12 }, (_, i) => ({
      key: `${effect.id}-k${i}`,
      x: 6 + r() * 88,
      delay: 0.5 + r() * 0.9,
      dur: 1.8 + r() * 0.8,
      size: 14 + r() * 16,
      drift: (r() - 0.5) * 70,
      color: HEART_PINKS[Math.floor(r() * 4)],
      rise: H * (0.35 + r() * 0.3),
    }));
    return { burst, rising };
  }, [effect]);

  return (
    <>
      {rising.map((p) => (
        <motion.div
          key={p.key}
          className="absolute"
          style={{ left: `${p.x}%`, bottom: 150 }}
          initial={{ y: 0, opacity: 0, scale: 0.4 }}
          animate={{ y: -p.rise, x: p.drift, opacity: [0, 1, 1, 0], scale: [0.4, 1.1, 1, 0.9] }}
          transition={{ duration: p.dur, delay: p.delay, ease: 'easeOut' }}
        >
          <Heart color={p.color} size={p.size} />
        </motion.div>
      ))}
      {/* 가운데 둘 — 퐁 올라와 쪽, 잠깐 머물다 스르르 */}
      {/* ⚠️ 상자에 폭을 꼭 준다 — 폭 0 상자면 img 의 max-width:100% 에 눌려 그림이 사라진다 */}
      <div className="absolute" style={{ left: '50%', marginLeft: -88, bottom: 130, width: 176, height: 176 }}>
        <motion.img
          src="/emo/uri/21-kiss.webp"
          alt=""
          draggable={false}
          className="absolute inset-0 w-full h-full select-none"
          style={{ filter: 'drop-shadow(0 6px 14px rgba(200,90,130,0.22))' }}
          initial={{ y: 60, scale: 0.4, opacity: 0 }}
          animate={{ y: [60, -6, 0, 0, 10], scale: [0.4, 1.08, 1, 1, 0.92], opacity: [0, 1, 1, 1, 0] }}
          transition={{ duration: 2.7, times: [0, 0.16, 0.24, 0.82, 1], ease: 'easeOut' }}
        />
        {burst.map((b) => (
          <motion.div
            key={b.key}
            className="absolute"
            style={{ left: 88 - b.size / 2, bottom: 80 }}
            initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
            animate={{ x: b.dx, y: b.dy, scale: [0, 1.2, 1], opacity: [0, 1, 0] }}
            transition={{ duration: 1.1, delay: b.delay, ease: 'easeOut' }}
          >
            <Heart color={b.color} size={b.size} />
          </motion.div>
        ))}
      </div>
    </>
  );
}

/** ㅋㅋㅋ — 꿀됑이 왼쪽에서, 꼼이가 오른쪽에서 쏙 나와 깔깔 웃고 다시 쏙.
 *  세기(level): 1 = 보낸 사람 캐릭터 하나만 작게·짧게 · 2 = 둘 · 3 = 둘 크게·더 들썩. */
function LaughPeek({ effect }: { effect: ChatEffect }) {
  const level = effect.level ?? 2;
  const all = [
    { side: 'left' as const, src: '/emo/kkuldaeng/mood/excited.png', bottom: '30%', tilt: 20, delay: 0, who: '우댕' },   // 꿀됑 > < 눈 깔깔
    { side: 'right' as const, src: '/emo/saidami/hehe.webp', bottom: '44%', tilt: -20, delay: 0.18, who: '꼼이' },      // 꼼이 「헤헤」 입 가리고 웃음
  ];
  // 한 글자면 보낸 사람 캐릭터만(모르면 메시지 id 로 한쪽). 혼자일 땐 기다림 없이 바로.
  const solo = level === 1 ? (all.find((c) => c.who === effect.who) ?? all[effect.id.charCodeAt(effect.id.length - 1) % 2]) : null;
  const sides = solo ? [{ ...solo, delay: 0 }] : all;
  const size = level === 1 ? 120 : level === 3 ? 178 : 156;
  const dur = level === 1 ? 1.7 : 2.5;
  const hop = level === 3 ? 1.5 : level === 1 ? 0.7 : 1;  // 들썩임 크기
  return (
    <>
      {sides.map((c) => {
        const out = c.side === 'left' ? -(size + 14) : size + 14;
        return (
          <motion.div
            key={`${effect.id}-${c.side}`}
            className="absolute"
            style={{ [c.side]: -Math.round(size / 6), bottom: c.bottom, width: size, height: size } as React.CSSProperties}
            initial={{ x: out, rotate: c.tilt * 2 }}
            animate={{ x: [out, 0, 0, 0, out], rotate: [c.tilt * 2, c.tilt, c.tilt, c.tilt, c.tilt * 2] }}
            transition={{ duration: dur, delay: c.delay, times: [0, 0.16, 0.5, 0.8, 1], ease: 'easeInOut' }}
          >
            {/* 깔깔 — 들썩들썩 */}
            <motion.img
              src={c.src}
              alt=""
              draggable={false}
              className="w-full h-full object-contain select-none"
              style={{
                filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))',
                // 얼굴 그림은 어깨에서 반듯하게 잘려 있어 아래를 흐리게(화면 밖에서 나온 것처럼)
                WebkitMaskImage: 'linear-gradient(to bottom, #000 62%, transparent 96%)',
                maskImage: 'linear-gradient(to bottom, #000 62%, transparent 96%)',
              }}
              animate={{
                y: [0, -9, 0, -7, 0, -9, 0, -6, 0].map((v) => v * hop),
                rotate: [0, -5, 4, -5, 4, -4, 3, -2, 0].map((v) => v * hop),
                scale: [1, 1.05, 1, 1.05, 1, 1.04, 1, 1.03, 1].map((v) => 1 + (v - 1) * hop),
              }}
              transition={{ duration: level === 1 ? 0.9 : 1.3, delay: c.delay + (level === 1 ? 0.3 : 0.42), ease: 'easeInOut' }}
            />
            {/* 웃음 반짝이 셋 */}
            {[0, 1, 2].map((k) => (
              <motion.span
                key={k}
                className="absolute block rounded-full"
                style={{
                  width: 7 - k, height: 7 - k, background: k === 1 ? '#FFD66B' : '#F7B6C8',
                  top: 14 + k * 16, [c.side === 'left' ? 'right' : 'left']: -4 - k * 6,
                } as React.CSSProperties}
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: [0, 1, 0], scale: [0, 1.3, 0.6] }}
                transition={{ duration: 0.7, delay: c.delay + 0.5 + k * 0.22, repeat: 1, repeatDelay: 0.15 }}
              />
            ))}
          </motion.div>
        );
      })}
    </>
  );
}

const FX_SHADOW = 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))';

/** ㅋㅋ 새 판 「아래에서 통통」 — 꿀됑(왼쪽 아래)·꼼이(오른쪽 아래)가 앞발 번쩍 들고 튀어 올라 웃고, 작게 한 번 더 뛰고 쏙.
 *  그림 젠스파크 K1(12/9 우댕 OK). 세기 1 = 보낸 사람 하나만 작게 · 3 = 더 크게 더 높이. */
function LaughBounce({ effect }: { effect: ChatEffect }) {
  const level = effect.level ?? 2;
  const all = [
    { side: 'left' as const, src: '/emo/fx/laugh-bounce-kkul.webp', ratio: 1.384, tilt: 10, delay: 0, who: '우댕' },
    { side: 'right' as const, src: '/emo/fx/laugh-bounce-kkomi.webp', ratio: 1.018, tilt: -10, delay: 0.12, who: '꼼이' },
  ];
  const solo = level === 1 ? (all.find((c) => c.who === effect.who) ?? all[effect.id.charCodeAt(effect.id.length - 1) % 2]) : null;
  const chars = solo ? [{ ...solo, delay: 0 }] : all;
  const w = level === 1 ? 112 : level === 3 ? 158 : 138;
  const jump = level === 3 ? 46 : level === 1 ? 22 : 34;
  const dur = level === 1 ? 1.7 : 2.5;
  return (
    <>
      {chars.map((c) => {
        const h = Math.round(w * c.ratio);
        const out = h + 12;
        return (
          <motion.img
            key={`${effect.id}-${c.side}`}
            src={c.src}
            alt=""
            draggable={false}
            className="absolute select-none"
            style={{ [c.side]: 8, bottom: 0, width: w, height: h, transformOrigin: '50% 100%', filter: FX_SHADOW } as React.CSSProperties}
            initial={{ y: out, rotate: 0 }}
            animate={{ y: [out, -jump, 0, -jump * 0.45, 0, 0, out], rotate: [0, c.tilt, c.tilt, c.tilt * 0.6, c.tilt, c.tilt, 0] }}
            transition={{ duration: dur, delay: c.delay, times: [0, 0.24, 0.38, 0.52, 0.66, 0.78, 1], ease: 'easeInOut' }}
          />
        );
      })}
    </>
  );
}

/** ㅋㅋ 새 판 「위에서 거꾸로」 — 꼼이(왼쪽 위)·꿀됑(오른쪽 위)이 거꾸로 매달려 얼굴부터 쑥, 대롱대롱 웃다가 서로 쪽으로 기울고 쏙.
 *  그림 젠스파크 K2(03 꿀됑 · 04 꼼이 다시 그림). 그림 위끝이 잘린 몸이라 화면 위 가장자리에 붙여 매단다. */
function LaughUpside({ effect }: { effect: ChatEffect }) {
  const level = effect.level ?? 2;
  const all = [
    { side: 'left' as const, src: '/emo/fx/laugh-upside-kkomi.webp', ratio: 1.096, tilt: -8, delay: 0, who: '꼼이' },
    { side: 'right' as const, src: '/emo/fx/laugh-upside-kkul.webp', ratio: 0.927, tilt: 8, delay: 0.15, who: '우댕' },
  ];
  const solo = level === 1 ? (all.find((c) => c.who === effect.who) ?? all[effect.id.charCodeAt(effect.id.length - 1) % 2]) : null;
  const chars = solo ? [{ ...solo, delay: 0 }] : all;
  const w = level === 1 ? 108 : level === 3 ? 150 : 130;
  const sway = level === 3 ? 1.5 : level === 1 ? 0.7 : 1;
  const dur = level === 1 ? 1.8 : 2.7;
  return (
    <>
      {chars.map((c) => {
        const h = Math.round(w * c.ratio);
        const out = -(h + 12);
        return (
          <motion.img
            key={`${effect.id}-${c.side}`}
            src={c.src}
            alt=""
            draggable={false}
            className="absolute select-none"
            style={{ [c.side]: 12, top: 0, width: w, height: h, transformOrigin: '50% 0%', filter: FX_SHADOW } as React.CSSProperties}
            initial={{ y: out, rotate: 0 }}
            animate={{ y: [out, 0, 0, 0, 0, 0, 0, out], rotate: [0, 0, 6 * sway, -6 * sway, 5 * sway, c.tilt, c.tilt, 0] }}
            transition={{ duration: dur, delay: c.delay, times: [0, 0.2, 0.32, 0.44, 0.54, 0.66, 0.8, 1], ease: 'easeInOut' }}
          />
        );
      })}
    </>
  );
}

/** 크리스마스 — 네 판 중 하나가 툭(우댕 12/9 「루돌프나 산타나 트리나 눈사람이나 뭐가 툭 튀어나오게」, GPT 회의, 그림 젠스파크 K3·K4).
 *  santa 산타 꿀됑 + 선물 자루 · rudolph 루돌프 꼼이 옆에서 빼꼼 · snowman 눈사람 뒤에서 둘이 양쪽으로 · tree 트리 + 금별 다섯. */
function XmasPop({ effect }: { effect: ChatEffect }) {
  const v = effect.variant ?? 'tree';
  const img = (src: string, style: React.CSSProperties) => ({ src, alt: '', draggable: false, className: 'absolute select-none', style: { filter: FX_SHADOW, ...style } });
  if (v === 'santa') {
    const kw = 150, kh = 200, sw = 100, sh = 103;
    return (
      <>
        <motion.img {...img('/emo/fx/xmas-sack.webp', { left: 138, bottom: 0, width: sw, height: sh })}
          initial={{ y: sh + 12 }} animate={{ y: [sh + 12, -14, 0, 0, sh + 12] }}
          transition={{ duration: 2.6, delay: 0.1, times: [0, 0.22, 0.32, 0.74, 1], ease: 'easeInOut' }} />
        <motion.img {...img('/emo/fx/xmas-santa-kkul.webp', { left: 6, bottom: 0, width: kw, height: kh, transformOrigin: '50% 100%' })}
          initial={{ y: kh + 12, rotate: 0 }}
          animate={{ y: [kh + 12, -22, 0, 0, 0, 0, kh + 12], rotate: [0, 0, 0, -9, 7, 0, 0] }}
          transition={{ duration: 2.6, times: [0, 0.2, 0.3, 0.44, 0.58, 0.72, 1], ease: 'easeInOut' }} />
      </>
    );
  }
  if (v === 'rudolph') {
    const w = 140, h = 215;
    return (
      <motion.img {...img('/emo/fx/xmas-rudolph-kkomi.webp', { left: 0, top: '26%', width: w, height: h, transformOrigin: '0% 50%' })}
        initial={{ x: -w, rotate: 0 }}
        animate={{ x: [-w, -w * 0.48, -w * 0.48, 0, 0, 0, 0, 0, -w], rotate: [0, 0, 0, 0, 8, -5, 8, 0, 0] }}
        transition={{ duration: 2.7, times: [0, 0.18, 0.26, 0.38, 0.5, 0.62, 0.72, 0.82, 1], ease: 'easeInOut' }} />
    );
  }
  if (v === 'snowman') {
    const sw = 150, sh = 206;
    const halves = [
      { src: '/emo/fx/xmas-half-kkul.webp', w: 116, h: 123, d: -1 },
      { src: '/emo/fx/xmas-half-kkomi.webp', w: 116, h: 135, d: 1 },
    ];
    return (
      <>
        {halves.map((c) => (
          <motion.img key={c.src} {...img(c.src, { left: '50%', marginLeft: -c.w / 2, bottom: 0, width: c.w, height: c.h, zIndex: 1 })}
            initial={{ x: 0, y: c.h + 12, rotate: 0 }}
            animate={{
              x: [0, 0, c.d * 84, c.d * 76, c.d * 84, c.d * 84, 0, 0],
              y: [c.h + 12, 0, 0, 0, 0, 0, 0, c.h + 12],
              rotate: [0, 0, c.d * 6, -c.d * 3, c.d * 6, 0, 0, 0],
            }}
            transition={{ duration: 3, delay: 0.2, times: [0, 0.24, 0.36, 0.5, 0.64, 0.74, 0.84, 1], ease: 'easeInOut' }} />
        ))}
        <motion.img {...img('/emo/fx/xmas-snowman.webp', { left: '50%', marginLeft: -sw / 2, bottom: 0, width: sw, height: sh, zIndex: 2 })}
          initial={{ y: sh + 12 }} animate={{ y: [sh + 12, -16, 0, 0, sh + 12] }}
          transition={{ duration: 3.2, times: [0, 0.18, 0.28, 0.84, 1], ease: 'easeInOut' }} />
      </>
    );
  }
  // tree
  const tw = 176, th = 250;
  const stars = [[-120, -90], [-70, -150], [10, -175], [85, -140], [125, -80]];
  return (
    <>
      <motion.img {...img('/emo/fx/xmas-tree.webp', { left: '50%', marginLeft: -tw / 2, bottom: 0, width: tw, height: th, transformOrigin: '50% 100%', zIndex: 1 })}
        initial={{ y: th + 12, scale: 1 }}
        animate={{ y: [th + 12, -24, 0, 0, th + 12], scale: [1, 1.06, 1, 1, 1] }}
        transition={{ duration: 2.6, times: [0, 0.22, 0.34, 0.8, 1], ease: 'easeInOut' }} />
      {stars.map(([dx, dy], i) => (
        <motion.img key={i} {...img('/emo/fx/xmas-star.webp', { left: '50%', marginLeft: -18, bottom: th - 24, width: 36, height: 34, zIndex: 2 })}
          initial={{ x: 0, y: 0, scale: 0.3, opacity: 0, rotate: 0 }}
          animate={{
            x: [0, dx * 0.5, dx, dx * 1.1],
            y: [0, dy * 0.5, dy, dy * 1.1 + 30],
            scale: [0.3, 1, 0.8, 0.6],
            opacity: [0, 1, 1, 0],
            rotate: [0, dx > 0 ? 40 : -40, dx > 0 ? 90 : -90, dx > 0 ? 120 : -120],
          }}
          transition={{ duration: 1.5, delay: 0.5 + i * 0.07, times: [0, 0.35, 0.7, 1], ease: 'easeOut' }} />
      ))}
    </>
  );
}

/** bottomRef = 입력줄. 효과 층 아래끝을 그 윗선에 맞춘다 — 키보드가 올라와도 웃음판이 입력칸·키보드 뒤로 잘리지 않게
 *  (우댕 12/9 실기기 「여기 약간 잘려 보이네」: 층이 패널 전체라 꿀됑 bottom 30% 가 키보드 밑이었다). */
/*  topRef = 머리 줄(이름·단추). 「위에서 거꾸로」는 그 아랫선을 잡고 매달린다 — 화면 맨 위면 폰 시계·배터리 밑으로 발이 숨는다. */
export default function ChatEffectLayer({ effect, bottomRef, topRef }: {
  effect: ChatEffect | null; bottomRef?: React.RefObject<HTMLElement | null>; topRef?: React.RefObject<HTMLElement | null>;
}) {
  const reduce = useReducedMotion();
  const hostRef = useRef<HTMLDivElement>(null);
  const [bottom, setBottom] = useState(0);
  const [hangTop, setHangTop] = useState(0);
  useLayoutEffect(() => {
    if (!effect) return;
    const measure = () => {
      const host = (hostRef.current?.offsetParent ?? hostRef.current?.parentElement)?.getBoundingClientRect();
      const bar = bottomRef?.current?.getBoundingClientRect();
      const head = topRef?.current?.getBoundingClientRect();
      setBottom(host && bar ? Math.max(0, Math.round(host.bottom - bar.top)) : 0);
      setHangTop(host && head ? Math.max(0, Math.round(head.bottom - host.top)) : 0);
    };
    measure();
    // 효과가 도는 사이 키보드가 오르내려도 따라간다.
    const vv = window.visualViewport;
    vv?.addEventListener('resize', measure);
    const t = window.setTimeout(measure, 320);
    return () => { vv?.removeEventListener('resize', measure); window.clearTimeout(t); };
  }, [effect?.id, bottomRef, topRef]);
  if (reduce) return null;
  return (
    <div ref={hostRef} className="pointer-events-none absolute inset-x-0 top-0 z-[68] overflow-hidden" style={{ bottom }}>
      <AnimatePresence>
        {effect && (
          <motion.div key={effect.id} className="absolute inset-0" exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
            {(effect.kind === 'love' || effect.kind === 'party' || effect.kind === 'snow') && <FallingLayer effect={effect} kind={effect.kind} />}
            {effect.kind === 'kiss' && <KissPop effect={effect} />}
            {effect.kind === 'laugh' && (effect.variant === 'bounce' ? <LaughBounce effect={effect} />
              : effect.variant === 'upside'
                ? <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: hangTop }}><LaughUpside effect={effect} /></div>
                : <LaughPeek effect={effect} />)}
            {effect.kind === 'xmas' && <XmasPop effect={effect} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
