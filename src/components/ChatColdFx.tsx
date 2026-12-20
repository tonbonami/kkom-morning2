'use client';

import React from 'react';
import { preloadFx } from '@/lib/fxPreload';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「추워」(lib/chatCold) — 찬바람이 휙 지나가고 눈송이가 내리면, 보낸 사람 캐릭터가 아래에서 덜덜 떨며 올라온다
//   → 이를 딱딱 부딪치며 덜덜 · 입김 호오 두 번 → 몸을 웅크렸다 아래로 쏙(3.3초).
// 그림: 꼼이 = 홈 날씨 카드의 추운 날 꼼이(public/pochacco/sai_cold → cold-kkomi, 꼼이가 「너무 좋아함」 12/20),
//   꿀됑 = 그 짝으로 완전 무장(코덱스 art/restyle/cold-kkul: 줄무늬 패딩·방울모자 위 더듬이·분홍 귀마개·파란 목도리·장갑·털부츠).
// 받는 쪽 크게(180)·올라올 때와 웅크릴 때 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 다른 말 효과와 같다.

export const COLD_D = 3.3;
export const COLD_MS = 3400;
/** 웅크리기 전까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const COLD_GUARD_MS = 2300;

type Who = 'kkul' | 'kkomi';
const src = (name: string) => `/emo/fx/${name}.webp`;
/** 꿀됑 그림 두 안 — A 끌어안고 덜덜(cold-kkul)·B 마이크(cold-kkul-mic). 우댕이 고른 쪽. */
const KKUL_ART = 'cold-kkul';
const ART: Record<Who, string> = { kkomi: 'cold-kkomi', kkul: KKUL_ART };
export const COLD_SRCS = [src(ART.kkomi), src(ART.kkul)];

const UP_H = 0.731;
/** 입 자리(캔버스 비율) — 그림에서 잼. 입김이 여기서 나온다. */
const MOUTH: Record<Who, [number, number]> = { kkomi: [0.49, 0.58], kkul: [0.51, 0.46] };
const UP = 0.45;      // 다 올라옴
const HUDDLE = 2.35;  // 웅크림
const GONE = 2.85;    // 쏙

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: COLD_D, times: pts.map((p) => p[0] / COLD_D), ease } };
}
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });

function Flake({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" style={{ display: 'block' }} aria-hidden>
      <g stroke="#9DC1E8" strokeWidth="2.4" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 1.5px rgba(255,255,255,0.95))' }}>
        {[0, 60, 120].map((r) => (
          <g key={r} transform={`rotate(${r})`}>
            <line x1="0" y1="-10" x2="0" y2="10" />
            <line x1="0" y1="-6" x2="-3" y2="-9" /><line x1="0" y1="-6" x2="3" y2="-9" />
            <line x1="0" y1="6" x2="-3" y2="9" /><line x1="0" y1="6" x2="3" y2="9" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** 입김 — 하얀 뭉게 셋이 겹친 작은 구름. */
function Puff({ size }: { size: number }) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 40 28" style={{ display: 'block' }} aria-hidden>
      <g fill="rgba(255,255,255,0.92)" stroke="rgba(150,180,215,0.55)" strokeWidth="1">
        <circle cx="12" cy="16" r="8" /><circle cx="22" cy="11" r="9" /><circle cx="30" cy="17" r="7" />
      </g>
    </svg>
  );
}

// 눈송이 자리(무대 가운데 기준, S 배율) — 캐릭터 둘레로 고르게.
const FLAKES = [
  { x: -0.62, y: -1.25, s: 0.07, d: 0.0 }, { x: -0.35, y: -1.4, s: 0.05, d: 0.35 }, { x: -0.05, y: -1.32, s: 0.06, d: 0.15 },
  { x: 0.28, y: -1.45, s: 0.05, d: 0.5 }, { x: 0.58, y: -1.3, s: 0.075, d: 0.2 }, { x: -0.48, y: -1.05, s: 0.045, d: 0.8 },
  { x: 0.45, y: -1.1, s: 0.05, d: 0.95 }, { x: 0.1, y: -1.2, s: 0.04, d: 1.2 }, { x: -0.22, y: -1.15, s: 0.055, d: 1.4 },
];

export default function ChatColdFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const me: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const S = (mine ? 140 : 180) / UP_H;
  React.useEffect(() => {
    if (mine) return;
    const ts = [UP, HUDDLE + 0.05].map((t) => window.setTimeout(() => { void tapHaptic(); }, t * 1000));
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, [id, mine]);

  // 아래에서 덜덜 떨며 올라옴 → 웅크림 → 쏙.
  const y = track([[0, 0.55], [UP, 0], [HUDDLE, 0], [HUDDLE + 0.12, 0.03], [GONE, 1.4], [COLD_D, 1.4]], ['easeOut', 'linear', 'easeOut', 'easeIn', 'linear'], S);
  // 덜덜 — 좌우로 아주 빠르게(0.05초마다) 흔들림. 올라올 때부터 웅크릴 때까지.
  const xPts: Pt[] = [[0, 0]];
  for (let t = 0.05, k = 0; t < GONE - 0.02; t += 0.05, k++) xPts.push([t, (k % 2 ? 1 : -1) * (t > HUDDLE ? 0.006 : 0.011)]);
  xPts.push([GONE, 0], [COLD_D, 0]);
  const x = track(xPts, 'linear', S);
  // 이 딱딱 — 세로로 아주 살짝 눌렸다 폈다, 웅크릴 땐 납작.
  const syPts: Pt[] = [[0, 1]];
  for (let t = UP, k = 0; t < HUDDLE - 0.05; t += 0.09, k++) syPts.push([t, k % 2 ? 0.985 : 1.01]);
  syPts.push([HUDDLE, 1], [HUDDLE + 0.12, 0.9], [GONE, 0.95], [COLD_D, 0.95]);
  const sy = track(syPts, 'easeInOut');
  const fade = track([[0, 0], [0.06, 1], [GONE, 1], [COLD_D, 0]], 'linear');

  // 찬바람 — 하늘색 줄 둘이 오른쪽에서 왼쪽으로 휙.
  const wind = [0, 1].map((k) => ({
    x: track([[0, 0.9], [0.05 + k * 0.12, 0.9], [0.55 + k * 0.12, -0.9], [COLD_D, -0.9]], 'easeIn', S),
    o: track([[0, 0], [0.05 + k * 0.12, 0], [0.15 + k * 0.12, 0.9], [0.45 + k * 0.12, 0.9], [0.55 + k * 0.12, 0], [COLD_D, 0]], 'linear'),
    top: (k ? -0.95 : -0.62) * S,
  }));
  // 입김 호오 — 두 번, 입에서 위로 올라가며 커지다 사라짐.
  const [mx, my] = MOUTH[me];
  const P = S * 0.16;
  const puffs = [0.95, 1.7].map((t0) => ({
    o: track([[0, 0], [t0, 0], [t0 + 0.1, 0.95], [t0 + 0.45, 0.7], [t0 + 0.65, 0], [COLD_D, 0]], 'linear'),
    sc: track([[0, 0.3], [t0, 0.3], [t0 + 0.6, 1.25], [COLD_D, 1.25]], 'easeOut'),
    dy: track([[0, 0], [t0, 0], [t0 + 0.65, -0.12], [COLD_D, -0.12]], 'easeOut', S),
    dx: track([[0, 0], [t0, 0], [t0 + 0.65, 0.1], [COLD_D, 0.1]], 'easeOut', S),
  }));

  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0 }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      {wind.map((w, i) => (
        <motion.div key={i} style={{ position: 'absolute', left: -0.35 * S, top: w.top, width: 0.7 * S, height: 0.06 * S }}
          initial={{ x: w.x.v[0], opacity: 0 }} animate={{ x: w.x.v, opacity: w.o.v }} transition={{ x: w.x.tr, opacity: w.o.tr }}>
          <svg width="100%" height="100%" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden style={{ display: 'block' }}>
            <path d="M2 6 C 25 1, 45 9, 70 4 S 92 3, 98 6" fill="none" stroke="#BFD8F2" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </motion.div>
      ))}
      {FLAKES.map((f, i) => {
        const fs = f.s * S;
        const fy = track([[0, 0], [f.d, 0], [COLD_D, 0.9]], 'linear', S);
        const fx = track([[0, 0], [f.d, 0], [f.d + 0.8, 0.04], [f.d + 1.6, -0.03], [COLD_D, 0.02]], 'easeInOut', S);
        const fo = track([[0, 0], [f.d, 0], [f.d + 0.15, 1], [GONE, 1], [COLD_D, 0]], 'linear');
        const fr = track([[0, 0], [COLD_D, 160]], 'linear');
        return (
          <motion.div key={i} style={{ position: 'absolute', left: f.x * S - fs / 2, top: f.y * S, width: fs, height: fs }}
            initial={{ y: 0, x: 0, opacity: 0, rotate: 0 }} animate={{ y: fy.v, x: fx.v, opacity: fo.v, rotate: fr.v }}
            transition={{ y: fy.tr, x: fx.tr, opacity: fo.tr, rotate: fr.tr }}>
            <Flake size={fs} />
          </motion.div>
        );
      })}
      <motion.div style={{ ...square(S), filter: 'drop-shadow(0 4px 10px rgba(80,100,140,0.18))' }}
        initial={{ y: y.v[0], x: 0, scaleY: 1 }} animate={{ y: y.v, x: x.v, scaleY: sy.v }} transition={{ y: y.tr, x: x.tr, scaleY: sy.tr }}>
        <img src={src(ART[me])} alt="" draggable={false} className="absolute inset-0 w-full h-full select-none" />
        {puffs.map((p, i) => (
          <motion.div key={i} style={{ position: 'absolute', left: mx * S + 0.04 * S, top: my * S - P * 0.6, width: P, height: P * 0.7, transformOrigin: '0% 70%' }}
            initial={{ opacity: 0, scale: 0.3, x: 0, y: 0 }} animate={{ opacity: p.o.v, scale: p.sc.v, x: p.dx.v, y: p.dy.v }}
            transition={{ opacity: p.o.tr, scale: p.sc.tr, x: p.dx.tr, y: p.dy.tr }}>
            <Puff size={P} />
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 받아 둔다(줄 세우기, lib/fxPreload). */
export function usePreloadCold() {
  React.useEffect(() => {
    preloadFx(COLD_SRCS);
  }, []);
}
