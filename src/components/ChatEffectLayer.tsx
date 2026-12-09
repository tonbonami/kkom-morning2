'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import type { ChatEffectKind, LaughLevel } from '@/lib/chatEffect';
import { tapHaptic } from '@/lib/nativeHaptics';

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
export const EFFECT_MS: Record<ChatEffectKind, number> = { love: 4200, laugh: 2900, party: 3600, snow: 5200, kiss: 3300, xmas: 3400 };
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

/** 보송한 눈송이 — 우댕 12/10 「결정이 떨어지던데 좀 더 리얼하게」. 진짜 눈은 결정 모양이 안 보이고 동그란 솜뭉치라
 *  흰 속 + 옅은 하늘빛 가장자리(크림 바탕에서도 보이게)로 그린다. 가까운 큰 송이는 살짝 번지게(soft). */
export const SNOW_FLAKE_BG = 'radial-gradient(circle, #FFFFFF 0 48%, rgba(250,252,255,0.96) 58%, rgba(205,221,240,0.85) 72%, rgba(160,186,216,0.4) 86%, rgba(160,186,216,0) 100%)';
/** 크림 바탕에서도 보이게 — 아주 옅은 차가운 그늘 */
export const SNOW_FLAKE_SHADOW = '0 0 0 0.5px rgba(140,168,202,0.35), 0 1px 3px rgba(80,110,150,0.3)';
function SoftFlake({ size, soft }: { size: number; soft?: boolean }) {
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', background: SNOW_FLAKE_BG, boxShadow: SNOW_FLAKE_SHADOW, filter: soft ? 'blur(1px)' : undefined }} />
  );
}

/** 눈덩이 — 꾹 뭉친 공. 위 왼쪽 빛, 아래 오른쪽 그늘, 겉에 눈 알갱이 몇. */
function SnowballArt() {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id="sbBody" cx="38%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#F4F8FC" />
          <stop offset="85%" stopColor="#D9E5F1" />
          <stop offset="100%" stopColor="#C3D3E5" />
        </radialGradient>
      </defs>
      <ellipse cx="62" cy="108" rx="34" ry="6" fill="rgba(80,100,130,0.12)" />
      <path d="M60 8 C84 7 108 25 110 52 C113 80 95 108 64 111 C34 114 10 94 9 64 C8 34 30 9 60 8 Z" fill="url(#sbBody)" stroke="rgba(140,165,198,0.55)" strokeWidth="1.6" />
      {[[34, 40, 4], [74, 30, 3], [86, 70, 5], [48, 82, 3.5], [66, 56, 2.5], [28, 66, 3]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? 'rgba(205,220,236,0.75)' : 'rgba(255,255,255,0.95)'} />
      ))}
    </svg>
  );
}

/** 유리에 붙은 눈 자국 — 퍽 뭉개진 눈. 가운데 꾹 눌린 덩어리 + 사방으로 튄 갈래 + 눈 알갱이 결 + 둘레에 튄 조각.
 *  (얼굴처럼 읽히는 동그라미 두 개 금지 — 12/10 첫 판이 유령 얼굴 같았다.) 필터 없이 점 많은 길로만 울퉁불퉁하게 — 아이폰에서 가볍게. */
function SplatArt({ seed }: { seed: string }) {
  const art = useMemo(() => {
    const r = rng(seed + 'splat');
    const CX = 110, CY = 100;
    const blob = (n: number, radius: (a: number) => number, sx = 1, sy = 1) => {
      const pts = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        const rad = radius(a);
        return [CX + Math.cos(a) * rad * sx, CY + Math.sin(a) * rad * sy];
      });
      const mid = (p: number[], q: number[]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      let d = `M${mid(pts[n - 1], pts[0]).map((v) => v.toFixed(1)).join(' ')}`;
      pts.forEach((p, i) => { const m = mid(p, pts[(i + 1) % n]); d += ` Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`; });
      return d + ' Z';
    };
    // 뭉툭하게 퍼진 갈래 8~10개 — 각도·길이 제각각(가늘고 길면 별 모양이 된다)
    const lobes = Array.from({ length: 8 + Math.floor(r() * 3) }, () => ({ a: r() * Math.PI * 2, len: 8 + r() * 20, w: 0.17 + r() * 0.2 }));
    const lobeAt = (a: number) => lobes.reduce((sum, l) => {
      let da = Math.abs(a - l.a); if (da > Math.PI) da = Math.PI * 2 - da;
      return sum + l.len * Math.exp(-((da / l.w) ** 2));
    }, 0);
    const outer = blob(56, (a) => (48 + lobeAt(a)) * (0.9 + r() * 0.18), 1.08, 0.94);
    const core = blob(30, () => 31 + r() * 7, 1.04, 0.96);
    // 가장자리 부스러기 — 둘레를 따라 작은 눈 뭉치를 겹쳐 매끈한 테두리를 깨뜨린다(물웅덩이·젤리처럼 안 보이게)
    const crumbs = Array.from({ length: 30 }, () => {
      const a = r() * Math.PI * 2; const d = (48 + lobeAt(a)) * (0.86 + r() * 0.14);
      return { x: CX + Math.cos(a) * d * 1.08, y: CY + Math.sin(a) * d * 0.94, r: 3.5 + r() * 6 };
    });
    // 눈 알갱이 결 — 덩어리 안쪽 작은 점
    const grains = Array.from({ length: 46 }, () => {
      const a = r() * Math.PI * 2; const d = Math.sqrt(r()) * 44;
      return { x: CX + Math.cos(a) * d * 1.06, y: CY + Math.sin(a) * d * 0.94, r: 0.5 + r() * 1.1, light: r() > 0.5 };
    });
    // 갈래 끝 너머로 튄 조각 — 바깥쪽으로 길쭉하게
    const drops = lobes.flatMap((l) => Array.from({ length: 1 + Math.floor(r() * 2) }, () => {
      const a = l.a + (r() - 0.5) * 0.5; const d = 48 + l.len + 8 + r() * 20;
      return { x: CX + Math.cos(a) * d * 1.08, y: CY + Math.sin(a) * d * 0.94, rx: 2.5 + r() * 4, ry: 1.8 + r() * 2.4, rot: (a * 180) / Math.PI };
    }));
    return { outer, core, crumbs, grains, drops };
  }, [seed]);
  const gid = `spl-${seed.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg viewBox="0 0 220 200" width="100%" height="100%" aria-hidden style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id={gid} cx="48%" cy="44%" r="62%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="60%" stopColor="#FBFCFE" />
          <stop offset="88%" stopColor="#EDF2F8" />
          <stop offset="100%" stopColor="#E2EAF3" />
        </radialGradient>
        <radialGradient id={`${gid}-core`} cx="42%" cy="36%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E6EDF6" />
        </radialGradient>
      </defs>
      <path d={art.outer} fill={`url(#${gid})`} stroke="rgba(118,148,188,0.62)" strokeWidth="1.2" strokeLinejoin="round" />
      {art.crumbs.map((c, i) => (
        <circle key={`c${i}`} cx={c.x} cy={c.y} r={c.r} fill="#FBFCFE" stroke="rgba(118,148,188,0.42)" strokeWidth="0.8" />
      ))}
      {/* 부스러기 테두리 안쪽을 다시 덮어 겹친 선을 숨긴다 */}
      <path d={art.outer} fill={`url(#${gid})`} transform="translate(110 100) scale(0.9) translate(-110 -100)" />
      {/* 꾹 눌린 가운데 — 가장자리로 갈수록 살짝 푸른 그늘(아래 그늘 선을 따로 그으면 웃는 입처럼 읽혀 뺐다) */}
      <path d={art.core} fill={`url(#${gid}-core)`} />
      {art.grains.map((g, i) => (
        <circle key={i} cx={g.x} cy={g.y} r={g.r} fill={g.light ? 'rgba(255,255,255,0.95)' : 'rgba(158,182,212,0.32)'} />
      ))}
      {art.drops.map((p, i) => (
        <ellipse key={`d${i}`} cx={p.x} cy={p.y} rx={p.rx} ry={p.ry} transform={`rotate(${p.rot.toFixed(0)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})`}
          fill="#FFFFFF" stroke="rgba(132,160,196,0.5)" strokeWidth="0.9" />
      ))}
    </svg>
  );
}

/** 눈 효과 — 눈덩이가 저 멀리서 내 쪽으로 날아와 유리(화면)에 퍽! 붙었다가 스르르 미끄러져 떨어진다.
 *  우댕 12/10 「눈덩이가 내 쪽으로 날아와서 퍽 하고 유리에 맞아 떨어지는 효과」. 둘레로는 보송한 눈이 내린다. */
function SnowballHit({ effect }: { effect: ChatEffect }) {
  const HIT_AT = 0.52;   // 날아오는 시간(초)
  const cfg = useMemo(() => {
    const r = rng(effect.id + 'ball');
    const H = vh();
    const fromX = (r() - 0.5) * 220;
    const hitX = (r() - 0.5) * 110;
    const hitY = (r() - 0.5) * 90;
    const chunks = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 + r() * 0.5;
      const dist = 100 + r() * 80;
      return { key: `${effect.id}-c${i}`, dx: Math.cos(a) * dist, dy: Math.sin(a) * dist * 0.8, fall: H * 0.25 + r() * 120, size: 7 + r() * 11, dur: 1 + r() * 0.5 };
    });
    return { fromX, fromY: -H * 0.42, hitX, hitY, spin: (r() - 0.5) * 120, chunks };
  }, [effect]);

  // 맞는 순간 툭 — 아이폰 앱은 light impact(빌드 85부터), 웹·안드로이드는 짧은 진동. 시연 모드는 조용히.
  React.useEffect(() => {
    const t = window.setTimeout(() => { void tapHaptic(); }, HIT_AT * 1000);
    return () => window.clearTimeout(t);
  }, [effect.id]);

  return (
    <div className="absolute" style={{ left: '50%', top: '44%', width: 0, height: 0 }}>
      {/* 날아오는 눈덩이 — 작게(멀리) → 크게(코앞), 살짝 포물선, 맞는 순간 사라짐 */}
      <motion.div
        className="absolute"
        style={{ left: -60, top: -60, width: 120, height: 120, filter: 'drop-shadow(0 6px 10px rgba(70,95,130,0.25))' }}
        initial={{ x: cfg.fromX, y: cfg.fromY, scale: 0.08, opacity: 0, rotate: 0 }}
        animate={{
          x: [cfg.fromX, (cfg.fromX + cfg.hitX) / 2, cfg.hitX],
          y: [cfg.fromY, cfg.fromY * 0.55 - 30, cfg.hitY],
          scale: [0.08, 0.4, 1.6],
          rotate: cfg.spin,
          opacity: [0, 1, 1, 0],
        }}
        transition={{ duration: HIT_AT, ease: [0.5, 0, 0.95, 0.5], opacity: { duration: HIT_AT + 0.04, times: [0, 0.15, 0.97, 1] } }}
      >
        <SnowballArt />
      </motion.div>

      {/* 맞은 자리 번쩍 — 둥글게 퍼지는 테 */}
      <motion.div
        className="absolute rounded-full"
        style={{ left: cfg.hitX - 120, top: cfg.hitY - 120, width: 240, height: 240, border: '3px solid rgba(255,255,255,0.95)', boxShadow: '0 0 18px rgba(150,180,220,0.7)' }}
        initial={{ scale: 0.3, opacity: 0 }}
        // ⚠️ 첫 값은 꼭 0 — 기다리는 동안(delay) 첫 값이 먼저 칠해져 맞을 자리에 과녁처럼 미리 보였다.
        animate={{ scale: [0.3, 0.32, 1.35], opacity: [0, 0.9, 0] }}
        transition={{ duration: 0.4, delay: HIT_AT, ease: 'easeOut', times: [0, 0.04, 1] }}
      />

      {/* 유리에 붙은 자국 — 퍽 눌렸다가, 잠깐 붙어 있다가, 무거워져 미끄러지며 떨어진다 */}
      <motion.div
        className="absolute"
        style={{ left: cfg.hitX - 160, top: cfg.hitY - 145, width: 320, height: 290, transformOrigin: '50% 30%', willChange: 'transform', filter: 'drop-shadow(0 4px 10px rgba(60,85,120,0.3))' }}
        initial={{ opacity: 0, scaleX: 0.5, scaleY: 0.5, y: 0 }}
        animate={{
          opacity: [0, 1, 1, 1, 0],
          scaleX: [0.5, 1.12, 1, 0.97, 0.9],
          scaleY: [0.5, 0.9, 1, 1.12, 1.3],
          y: [0, 0, 0, 34, 230],
        }}
        transition={{ duration: 3.3, delay: HIT_AT - 0.02, times: [0, 0.05, 0.12, 0.5, 1], ease: 'easeIn' }}
      >
        <SplatArt seed={effect.id} />
      </motion.div>

      {/* 부서져 튄 덩어리 — 바깥으로 튀었다가 아래로 떨어진다 */}
      {cfg.chunks.map((c) => (
        <motion.div
          key={c.key}
          className="absolute"
          style={{ left: cfg.hitX - c.size / 2, top: cfg.hitY - c.size / 2 }}
          initial={{ x: 0, y: 0, opacity: 0 }}
          animate={{ x: [0, 0, c.dx, c.dx * 1.15], y: [0, 0, c.dy, c.dy + c.fall], opacity: [0, 1, 1, 0] }}
          transition={{ duration: c.dur, delay: HIT_AT, times: [0, 0.02, 0.3, 1], ease: 'easeOut' }}
        >
          <div style={{ width: c.size, height: c.size, borderRadius: '45% 55% 50% 50%', background: 'radial-gradient(circle at 40% 35%, #FFFFFF 0 50%, #DDE8F3 100%)', boxShadow: '0 1px 2px rgba(90,120,160,0.3)' }} />
        </motion.div>
      ))}
    </div>
  );
}

const vh = () => (typeof window !== 'undefined' ? window.innerHeight : 800);

/** 위에서 흩날려 내려오는 조각(꽃잎·색종이·눈) */
function FallingLayer({ effect, kind }: { effect: ChatEffect; kind: 'love' | 'party' | 'snow' }) {
  const items = useMemo(() => {
    const r = rng(effect.id + kind);
    const n = kind === 'love' ? 34 : kind === 'party' ? 34 : 46;
    const H = vh();
    return Array.from({ length: n }, (_, i) => {
      // 눈은 멀고 가까움(depth)으로 크기·속도·흐림을 같이 — 먼 송이는 작고 느리게, 가까운 송이는 크고 빠르게 번진다.
      const depth = kind === 'snow' ? Math.pow(r(), 1.5) : 0;
      const slow = kind === 'snow' ? 1.5 - depth * 0.6 : 1;
      return {
        key: `${effect.id}-${i}`,
        x: r() * 100,
        delay: r() * (kind === 'party' ? 0.5 : 1.2),
        dur: (2.4 + r() * 1.4) * slow,
        sway: (r() - 0.5) * (kind === 'party' ? 90 : kind === 'snow' ? 40 + depth * 40 : 70),
        spin: kind === 'snow' ? 0 : (r() - 0.5) * (kind === 'party' ? 720 : 420),
        size: kind === 'love' ? 14 + r() * 13 : kind === 'party' ? 7 + r() * 6 : 5 + depth * 12,
        soft: kind === 'snow' && depth > 0.72,
        color: (kind === 'party' ? CONFETTI_COLORS : PETAL_COLORS)[Math.floor(r() * 6)],
        heart: kind === 'love' && i % 6 === 0,     // 꽃잎 사이 작은 하트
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
          {/* 꽃잎·색종이가 뒤집히며 팔랑이게 — 가로 폭을 줄였다 폈다. 눈은 둥글어 뒤집지 않는다. */}
          {kind === 'snow' ? <SoftFlake size={p.size} soft={p.soft} /> : (
            <motion.div
              animate={{ scaleX: p.flip ? [1, 0.25, 1, 0.4, 1] : [0.35, 1, 0.3, 1, 0.5] }}
              transition={{ duration: p.dur, delay: p.delay, ease: 'easeInOut' }}
            >
              {kind === 'love' && (p.heart ? <Heart color="#F48FB1" size={p.size} /> : <Petal color={p.color} size={p.size} />)}
              {kind === 'party' && <div style={{ width: p.size, height: p.size * 1.6, background: p.color, borderRadius: 2 }} />}
            </motion.div>
          )}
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
            {effect.kind === 'snow' && <SnowballHit effect={effect} />}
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
