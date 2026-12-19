'use client';

import React from 'react';
import { preloadFx } from '@/lib/fxPreload';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「간질간질」(lib/chatTickle) — 분홍 깃털이 살랑살랑 내려와 발바닥으로 → 캐릭터가 불안하게 내려다보며 땀 삐질
//   → 깃털이 간질간질 흔들리면 벌러덩 데굴데굴 구르며 깔깔 → 깃털이 멈춰도 눈만 이리저리 굴리며 경계 → 깃털이 날아감(3.6초).
//   12/19 우댕이 숨은 말 효과 후보 36개 중 고름. 나오는 캐릭터 = 말에 부른 이름(「꼼이 간질간질」→ 꼼이), 없으면 보낸 사람.
// 그림: 젠스파크 R1(art/genspark/R) → public/emo/fx/tickle-* — 불안 worry·벌러덩 roll·경계 wary·깃털 feather. 땀은 어부바 소품 piggy-sweat.
//   경계 그림은 눈이 한쪽을 보고 있어, 좌우로 뒤집어 눈을 굴린다(캐릭터가 좌우 대칭이라 티 안 남).
// 받는 쪽 크게(180)·구르기 시작할 때 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 다른 말 효과와 같다.

export const TICKLE_D = 3.6;
export const TICKLE_MS = 3700;
/** 데굴데굴이 끝날 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const TICKLE_GUARD_MS = 2500;

type Who = 'kkul' | 'kkomi';
type Pose = 'worry' | 'roll' | 'wary';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const TICKLE_SRCS = (['kkul', 'kkomi'] as const).flatMap((w) => (['worry', 'roll', 'wary'] as const).map((p) => src(`tickle-${w}-${p}`)))
  .concat(src('tickle-feather'), src('piggy-sweat'));

const UP_H = 0.731;
/** 꼼이 간지럼 그림은 네 발로 서 있어 머리가 쓰담·헤헤 그림보다 조금 작다(머리 폭 415 vs 438) — 키운다. */
const GROW: Record<Who, number> = { kkul: 1, kkomi: 1.05 };
/** 불안 그림의 머리 꼭대기(캔버스 비율) — 땀 자리. */
const HEAD_TOP: Record<Who, number> = { kkul: 0.24, kkomi: 0.37 };
const ARRIVE = 0.85; // 깃털이 발에 닿음
const ROLL = 1.05;   // 벌러덩
const CALM = 2.35;   // 깃털 멈춤 → 경계
const AWAY = 2.95;   // 깃털 날아가기 시작

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: TICKLE_D, times: pts.map((p) => p[0] / TICKLE_D), ease } };
}
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });
function showDuring(a: number, b: number) {
  const pts: Pt[] = a <= 0 ? [[0, 1]] : [[0, 0], [a - 0.01, 0], [a, 1]];
  pts.push(...(b >= TICKLE_D ? [[TICKLE_D, 1]] as Pt[] : [[b - 0.01, 1], [b, 0], [TICKLE_D, 0]] as Pt[]));
  return track(pts, 'linear');
}

export default function ChatTickleFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const me: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const S = ((mine ? 140 : 180) / UP_H) * GROW[me];
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, (ROLL + 0.05) * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  const pop = track([[0, 0.7], [0.14, 1.06], [0.28, 1], [TICKLE_D, 1]], 'easeOut');
  // 불안 — 깃털이 다가오면 오들오들 떨며 뒤로 살짝 젖힘. 벌러덩 — 좌우로 데굴데굴(끝마다 콩).
  const trem: Pt[] = [];
  for (let k = 0; k < 6; k++) { const t0 = 0.5 + k * 0.08; trem.push([t0, k % 2 ? 0.008 : -0.008]); }
  const swings: [number, number][] = [[0.13, 20], [0.39, -17], [0.65, 19], [0.91, -15], [1.14, 9]];
  const x = track([[0, 0], [0.45, 0], ...trem, [0.98, -0.02], [ROLL, 0], ...swings.map(([dt, a]) => [ROLL + dt, a * 0.0035] as Pt), [CALM, 0], [TICKLE_D, 0]],
    'easeInOut', S);
  const rot = track([[0, 0], [0.55, 0], [0.95, -5], [ROLL, 0], ...swings.map(([dt, a]) => [ROLL + dt, a] as Pt), [CALM, 0], [TICKLE_D, 0]], 'easeInOut');
  const yPts: Pt[] = [[0, 0], [ROLL, 0]];
  swings.forEach(([dt], i) => { const prev = i ? swings[i - 1][0] : 0; yPts.push([ROLL + (prev + dt) / 2, -0.035], [ROLL + dt, 0]); });
  yPts.push([CALM, 0], [TICKLE_D, 0]);
  const y = track(yPts, 'easeOut', S);
  // 경계 — 눈만 이리저리(그림을 좌우로 뒤집는다).
  const flipAt = [CALM + 0.3, CALM + 0.62, CALM + 0.9, CALM + 1.1];
  const fx: Pt[] = [[0, 1]];
  flipAt.forEach((t, i) => fx.push([t - 0.01, i % 2 ? -1 : 1], [t, i % 2 ? 1 : -1]));
  fx.push([TICKLE_D, 1]);
  const flip = track(fx, 'linear');
  const shows: Record<Pose, ReturnType<typeof showDuring>> = { worry: showDuring(0, ROLL), roll: showDuring(ROLL, CALM), wary: showDuring(CALM, TICKLE_D) };

  // 깃털 — 오른쪽 위에서 살랑살랑 내려와 발끝에 닿고(깃 끝을 축으로) 간질간질 흔들다 멈춘 뒤 날아간다.
  const Fs = S * 0.46;
  const tipX = 0.14 * S;
  const tipY = -0.05 * S;
  const fxPts: Pt[] = [[0, 0.6], [0.45, 0.32], [ARRIVE, 0]];
  const fyPts: Pt[] = [[0, -0.75], [0.45, -0.4], [ARRIVE, 0]];
  // 깃털은 늘 몸 바깥쪽(시계 방향)으로 기울여 흔든다 — 안쪽으로 돌면 구르는 얼굴을 가린다.
  const frPts: Pt[] = [[0, -30], [0.3, 22], [0.6, 2], [ARRIVE, 15]];
  for (let t = ARRIVE + 0.09, k = 0; t < CALM - 0.05; t += 0.09, k++) {
    frPts.push([t, k % 2 ? 2 : 30]);
    fxPts.push([t, k % 2 ? -0.02 : 0.02]);
    fyPts.push([t, k % 3 === 0 ? -0.02 : 0]);
  }
  frPts.push([CALM, 15], [AWAY, 15], [TICKLE_D - 0.15, -25], [TICKLE_D, -25]);
  fxPts.push([CALM, 0.07], [AWAY, 0.07], [TICKLE_D - 0.15, 0.55], [TICKLE_D, 0.55]);
  fyPts.push([CALM, -0.1], [AWAY, -0.1], [TICKLE_D - 0.15, -0.65], [TICKLE_D, -0.65]);
  const fX = track(fxPts, 'easeInOut', S);
  const fY = track(fyPts, 'easeInOut', S);
  const fR = track(frPts, 'easeInOut');
  const fO = track([[0, 0], [0.15, 1], [AWAY + 0.2, 1], [TICKLE_D - 0.15, 0], [TICKLE_D, 0]], 'linear');

  // 불안할 때 머리 옆 땀 삐질.
  const Sw = S * 0.22;
  const swShow = track([[0, 0], [0.45, 0], [0.52, 1], [ROLL - 0.02, 1], [ROLL, 0], [TICKLE_D, 0]], 'linear');
  const swY = track([[0, 0], [0.45, 0], [ROLL, 0.05], [TICKLE_D, 0.05]], 'easeIn', S);
  const fade = track([[0, 0], [0.05, 1], [TICKLE_D - 0.2, 1], [TICKLE_D, 0]], 'linear');

  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      <motion.div style={square(S)} initial={{ scale: 0.7, x: 0, y: 0, rotate: 0 }}
        animate={{ scale: pop.v, x: x.v, y: y.v, rotate: rot.v }}
        transition={{ scale: pop.tr, x: x.tr, y: y.tr, rotate: rot.tr }}>
        {(['worry', 'roll', 'wary'] as const).map((p) => (
          <motion.div key={p} className="absolute inset-0" initial={{ opacity: p === 'worry' ? 1 : 0, scaleX: 1 }}
            animate={p === 'wary' ? { opacity: shows[p].v, scaleX: flip.v } : { opacity: shows[p].v }}
            transition={p === 'wary' ? { opacity: shows[p].tr, scaleX: flip.tr } : { opacity: shows[p].tr }}>
            <img {...imgProps(`tickle-${me}-${p}`)} />
          </motion.div>
        ))}
      </motion.div>
      <motion.div style={{ position: 'absolute', left: 0.12 * S, top: -(0.9 - HEAD_TOP[me]) * S + 0.02 * S, width: Sw, height: Sw }}
        initial={{ opacity: 0, y: 0 }} animate={{ opacity: swShow.v, y: swY.v }} transition={{ opacity: swShow.tr, y: swY.tr }}>
        <img {...imgProps('piggy-sweat')} />
      </motion.div>
      {/* 깃털: 그림은 깃 끝이 오른쪽 위 → 180° 돌려 깃 끝(캔버스 15.5%, 88.9%)이 발끝에 오게. */}
      <motion.div style={{ position: 'absolute', left: tipX - 0.155 * Fs, top: tipY - 0.889 * Fs, width: Fs, height: Fs, transformOrigin: '15.5% 88.9%' }}
        initial={{ opacity: 0, x: 0.6 * S, y: -0.75 * S, rotate: -30 }} animate={{ opacity: fO.v, x: fX.v, y: fY.v, rotate: fR.v }}
        transition={{ opacity: fO.tr, x: fX.tr, y: fY.tr, rotate: fR.tr }}>
        <img {...imgProps('tickle-feather')} style={{ transform: 'rotate(180deg)' }} />
      </motion.div>
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 자세가 바뀔 때 한 박자 빈다. */
export function usePreloadTickle() {
  React.useEffect(() => {
    preloadFx(TICKLE_SRCS);
  }, []);
}
