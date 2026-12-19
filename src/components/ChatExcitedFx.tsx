'use client';

import React from 'react';
import { preloadFx } from '@/lib/fxPreload';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「신나」(lib/chatExcited) — 보낸 사람 캐릭터가 발을 동동(좌우 번갈아 콩콩) → 제자리에서 빙글빙글(점점 빨라짐, 회전선이 허리를 감음)
//   → 멈추려다 비틀 → 한 바퀴 더 → 꽈당 대자로, 머리 위에 별 셋이 뱅뱅(3.6초).
//   12/19 우댕이 숨은 말 효과 후보 36개 중 고름(GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md 16번).
// 그림: 젠스파크 R13(art/genspark/R) → public/emo/fx/excited-* — 동동 stomp·빙글 spin(귀·리본이 한쪽으로 휘날림)·꽈당 flop,
//   회전선 excited-swirl·별 dizzy-star. 캐릭터 그림은 정사각 캔버스·발끝 바닥선 90%라 갈아 끼워도 안 튄다.
//   빙글은 그림을 좌우로 납작하게 뒤집어 도는 것처럼 보이게 한다(가로 배율 = cos 각도).
// 받는 쪽 크게(180)·꽈당에 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 빼꼼·안아 줘와 같다.

export const EXCITED_D = 3.6;
export const EXCITED_MS = 3700;
/** 꽈당까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const EXCITED_GUARD_MS = 2600;

type Who = 'kkul' | 'kkomi';
type Pose = 'stomp' | 'spin' | 'flop';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const EXCITED_SRCS = (['kkul', 'kkomi'] as const).flatMap((w) => (['stomp', 'spin', 'flop'] as const).map((p) => src(`excited-${w}-${p}`)))
  .concat(src('excited-swirl'), src('dizzy-star'));

const UP_H = 0.731;
/** 꼼이 신나 그림은 머리가 쓰담 그림보다 조금 작다(리본 폭 85~88 대 93). */
const GROW: Record<Who, number> = { kkul: 1, kkomi: 1.08 };
/** 몸 가운데(회전선 자리)·몸 폭, 꽈당 때 머리 꼭대기(별 자리) — 캔버스 비율. */
const BODY: Record<Who, { y: number; w: number }> = { kkul: { y: 0.66, w: 0.74 }, kkomi: { y: 0.74, w: 0.6 } };
const FLOP_TOP: Record<Who, number> = { kkul: 0.3, kkomi: 0.41 };
const SPIN = 1.05;   // 동동 → 빙글
const STOP = 2.0;    // 멈추려다
const LAST = 2.18;   // 한 바퀴 더
const FLOP = 2.45;   // 꽈당

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: EXCITED_D, times: pts.map((p) => p[0] / EXCITED_D), ease } };
}
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });
/** 그 자세가 보이는 구간 → 투명도 길(구간 경계에서 바로 바뀜). */
function showDuring(a: number, b: number) {
  const pts: Pt[] = a <= 0 ? [[0, 1]] : [[0, 0], [a - 0.01, 0], [a, 1]];
  pts.push(...(b >= EXCITED_D ? [[EXCITED_D, 1]] as Pt[] : [[b - 0.01, 1], [b, 0], [EXCITED_D, 0]] as Pt[]));
  return track(pts, 'linear');
}

/** 빙글 각도(라디안) — 점점 빨라져 세 바퀴, 멈칫, 한 바퀴 더. */
function spinAngle(t: number) {
  if (t <= SPIN) return 0;
  if (t <= STOP) return 6 * Math.PI * Math.pow((t - SPIN) / (STOP - SPIN), 1.6);
  if (t <= LAST) return 6 * Math.PI;
  if (t <= FLOP - 0.03) return 6 * Math.PI + 2 * Math.PI * ((t - LAST) / (FLOP - 0.03 - LAST));
  return 8 * Math.PI;
}
const sample = (a: number, b: number, step = 0.025) => {
  const out: number[] = [];
  for (let t = a; t < b - 1e-6; t += step) out.push(+t.toFixed(3));
  out.push(b);
  return out;
};

export default function ChatExcitedFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const me: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const S = ((mine ? 140 : 180) / UP_H) * GROW[me];
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, FLOP * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  const pop = track([[0, 0.7], [0.14, 1.06], [0.28, 1], [EXCITED_D, 1]], 'easeOut');
  // 동동 — 콩 뛸 때마다 디딤발을 바꾼다(좌우 뒤집기), 빙글은 cos 각도만큼 가로로 납작.
  const lands = [0.23, 0.48, 0.73, 0.98];
  const sxPts: Pt[] = [[0, 1]];
  lands.forEach((t, i) => { const v = i % 2 === 0 ? 1 : -1; sxPts.push([t, v], [t + 0.01, -v]); });
  for (const t of sample(SPIN, FLOP)) sxPts.push([t, Math.cos(spinAngle(t))]);
  sxPts.push([EXCITED_D, 1]);
  const sx = track(sxPts, 'linear');
  // 콩콩(뛰고 내려앉아 찌부) → 빙글 동안 살짝 떠서 흔들 → 꽈당 찌부.
  const yPts: Pt[] = [[0, 0]];
  const syPts: Pt[] = [[0, 1]];
  lands.forEach((t) => { yPts.push([t - 0.13, -0.05], [t, 0]); syPts.push([t - 0.01, 1], [t + 0.05, 0.9], [t + 0.12, 1]); });
  yPts.push([SPIN + 0.15, -0.03], [1.5, -0.04], [STOP, -0.02], [LAST, 0], [LAST + 0.1, -0.03], [FLOP - 0.05, -0.05], [FLOP, 0],
    [FLOP + 0.12, -0.03], [FLOP + 0.24, 0], [EXCITED_D, 0]);
  syPts.push([FLOP - 0.01, 1], [FLOP + 0.06, 0.8], [FLOP + 0.18, 1.06], [FLOP + 0.3, 0.98], [FLOP + 0.4, 1], [EXCITED_D, 1]);
  const y = track(yPts, 'easeInOut', S);
  const sy = track(syPts, 'easeOut');
  // 멈추려다 비틀 · 꽈당 때 휘청.
  const rot = track([[0, 0], [STOP, 0], [STOP + 0.05, -6], [STOP + 0.11, 5], [LAST, 0], [FLOP - 0.02, 0], [FLOP + 0.08, -7], [FLOP + 0.2, 4],
    [FLOP + 0.32, -2], [FLOP + 0.44, 0], [EXCITED_D, 0]]);
  const shows: Record<Pose, ReturnType<typeof showDuring>> = {
    stomp: showDuring(0, SPIN), spin: showDuring(SPIN, FLOP), flop: showDuring(FLOP, EXCITED_D),
  };

  // 회전선 — 허리를 감는 납작한 고리가 빙글 동안 같이 돈다.
  const ringW = S * BODY[me].w;
  const ringShow = track([[0, 0], [SPIN + 0.1, 0], [SPIN + 0.3, 0.9], [FLOP - 0.1, 0.9], [FLOP + 0.05, 0], [EXCITED_D, 0]], 'linear');
  const ringPts: Pt[] = sample(SPIN, FLOP, 0.05).map((t) => [t, -(spinAngle(t) * 180) / Math.PI]);
  const ringRot = track([[0, 0], ...ringPts, [EXCITED_D, -1440]], 'linear');
  // 꽈당 뒤 머리 위 별 셋이 뱅뱅.
  const St = S * 0.13;
  const cx = 0, cy = -0.9 * S + FLOP_TOP[me] * S - 0.02 * S, rx = 0.17 * S, ry = 0.045 * S;
  const starTimes = sample(FLOP + 0.08, EXCITED_D, 0.06);
  const stars = [0, 1, 2].map((k) => {
    const ph = (t: number) => (k * 2 * Math.PI) / 3 + (t - FLOP) * 2 * Math.PI * 1.3;
    const xs: Pt[] = [[0, 0], ...starTimes.map((t) => [t, cx + rx * Math.cos(ph(t))] as Pt)];
    const ys: Pt[] = [[0, 0], ...starTimes.map((t) => [t, cy + ry * Math.sin(ph(t))] as Pt)];
    const sc: Pt[] = [[0, 0.8], ...starTimes.map((t) => [t, 0.78 + 0.22 * Math.sin(ph(t))] as Pt)];
    return {
      x: track(xs, 'linear'), y: track(ys, 'linear'), sc: track(sc, 'linear'),
      show: track([[0, 0], [FLOP + 0.06, 0], [FLOP + 0.16, 1], [3.35, 1], [3.55, 0], [EXCITED_D, 0]], 'linear'),
    };
  });
  const fade = track([[0, 0], [0.05, 1], [3.4, 1], [EXCITED_D, 0]], 'linear');

  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      <motion.div style={square(S)} initial={{ scale: 0.7, scaleX: 1, scaleY: 1, y: 0, rotate: 0 }}
        animate={{ scale: pop.v, scaleX: sx.v, scaleY: sy.v, y: y.v, rotate: rot.v }}
        transition={{ scale: pop.tr, scaleX: sx.tr, scaleY: sy.tr, y: y.tr, rotate: rot.tr }}>
        {(['stomp', 'spin', 'flop'] as const).map((p) => (
          <motion.div key={p} className="absolute inset-0" initial={{ opacity: p === 'stomp' ? 1 : 0 }}
            animate={{ opacity: shows[p].v }} transition={{ opacity: shows[p].tr }}>
            <img {...imgProps(`excited-${me}-${p}`)} />
          </motion.div>
        ))}
      </motion.div>
      {/* 회전선 — 납작하게 눕힌 고리를 돌린다 */}
      <div style={{ position: 'absolute', left: -ringW / 2, top: -0.9 * S + BODY[me].y * S - ringW / 2, width: ringW, height: ringW, transform: 'scaleY(0.32)' }}>
        <motion.div className="absolute inset-0" initial={{ opacity: 0, rotate: 0 }} animate={{ opacity: ringShow.v, rotate: ringRot.v }}
          transition={{ opacity: ringShow.tr, rotate: ringRot.tr }}>
          <img {...imgProps('excited-swirl')} />
        </motion.div>
      </div>
      {/* 꽈당 별 */}
      {stars.map((s, i) => (
        <motion.div key={i} style={{ position: 'absolute', left: -St / 2, top: -St / 2, width: St, height: St }}
          initial={{ opacity: 0, x: 0, y: 0, scale: 0.8 }} animate={{ opacity: s.show.v, x: s.x.v, y: s.y.v, scale: s.sc.v }}
          transition={{ opacity: s.show.tr, x: s.x.tr, y: s.y.tr, scale: s.sc.tr }}>
          <img {...imgProps('dizzy-star')} />
        </motion.div>
      ))}
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 자세가 바뀔 때 한 박자 빈다. */
export function usePreloadExcited() {
  React.useEffect(() => {
    preloadFx(EXCITED_SRCS);
  }, []);
}
