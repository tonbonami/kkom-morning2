'use client';

import React from 'react';
import { preloadFx } from '@/lib/fxPreload';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「도리도리」(lib/chatDori) — 보낸 사람 캐릭터가 턱 괴고 잠깐 고민 → 고개를 좌우로 아주 빠르게 도리도리(귀·리본·더듬이가
//   반대쪽으로 휘날림) → 멈추고 휘청휘청 → 어지러워 털썩 주저앉고 머리 위 별 빙빙(3.4초). 12/19 우댕이 숨은 말 효과 후보 36개 중 고름.
// 그림: 젠스파크 R2(art/genspark/R) → public/emo/fx/dori-* — 고민 think·도리 shake·어질 dizzy. 별은 신나와 같은 dizzy-star.
//   도리 그림은 고개를 한쪽으로 돌리고 귀가 반대로 날리는 한 장이라, 좌우로 빠르게 뒤집어 도리도리로 보이게 한다.
// 받는 쪽 크게(180)·털썩 앉을 때 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 다른 말 효과와 같다.

export const DORI_D = 3.4;
export const DORI_MS = 3500;
/** 털썩 앉을 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const DORI_GUARD_MS = 2500;

type Who = 'kkul' | 'kkomi';
type Pose = 'think' | 'shake' | 'dizzy';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const DORI_SRCS = (['kkul', 'kkomi'] as const).flatMap((w) => (['think', 'shake', 'dizzy'] as const).map((p) => src(`dori-${w}-${p}`)))
  .concat(src('dizzy-star'));

const UP_H = 0.731;
/** 꼼이 고민 그림은 다른 두 장보다 작게 그려져(키 551 vs 582) 그 자세만 키운다. */
const POSE_K: Record<Who, Record<Pose, number>> = { kkul: { think: 1, shake: 1, dizzy: 1 }, kkomi: { think: 1.06, shake: 1, dizzy: 1 } };
/** 어질 그림의 머리 꼭대기(캔버스 비율) — 별 자리. */
const DIZZY_TOP: Record<Who, number> = { kkul: 0.26, kkomi: 0.42 };
const SHAKE = 0.85;  // 도리도리 시작
const STOP = 1.95;   // 멈추고 휘청
const SIT = 2.35;    // 털썩

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: DORI_D, times: pts.map((p) => p[0] / DORI_D), ease } };
}
const sample = (a: number, b: number, dt: number) => { const out: number[] = []; for (let t = a; t < b - 1e-6; t += dt) out.push(t); out.push(b); return out; };
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });
function showDuring(a: number, b: number) {
  const pts: Pt[] = a <= 0 ? [[0, 1]] : [[0, 0], [a - 0.01, 0], [a, 1]];
  pts.push(...(b >= DORI_D ? [[DORI_D, 1]] as Pt[] : [[b - 0.01, 1], [b, 0], [DORI_D, 0]] as Pt[]));
  return track(pts, 'linear');
}

export default function ChatDoriFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const me: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const S = (mine ? 140 : 180) / UP_H;
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, (SIT + 0.04) * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  const pop = track([[0, 0.7], [0.14, 1.06], [0.28, 1], [DORI_D, 1]], 'easeOut');
  // 도리도리 — 0.075초마다 좌우로 뒤집는다(처음·끝은 살짝 느리게). 몸도 같이 살짝 좌우로.
  const flips: number[] = [];
  for (let t = SHAKE, k = 0; t < STOP - 0.02; k++) { flips.push(t); t += k < 2 || t > STOP - 0.25 ? 0.11 : 0.075; }
  const sxPts: Pt[] = [[0, 1], [SHAKE - 0.01, 1]];
  const xPts: Pt[] = [[0, 0], [SHAKE, 0]];
  flips.forEach((t, i) => { const v = i % 2 ? 1 : -1; sxPts.push([t, -v], [t + 0.004, v]); xPts.push([t + 0.004, v * -0.012]); });
  sxPts.push([STOP - 0.004, flips.length % 2 ? -1 : 1], [STOP, 1], [DORI_D, 1]);
  // 휘청휘청 — 좌우로 기우뚱하며 비틀.
  xPts.push([STOP, 0], [STOP + 0.12, 0.03], [STOP + 0.26, -0.025], [SIT, 0], [DORI_D, 0]);
  const sx = track(sxPts, 'linear');
  const x = track(xPts, 'easeInOut', S);
  const rot = track([[0, 0], [0.3, -4], [0.6, 3], [SHAKE, 0], [STOP, 0], [STOP + 0.12, 9], [STOP + 0.26, -7], [SIT - 0.03, 3], [SIT, 0], [DORI_D, 0]]);
  // 털썩 — 찌부 했다가 통.
  const sy = track([[0, 1], [SIT, 1], [SIT + 0.07, 0.86], [SIT + 0.2, 1.05], [SIT + 0.32, 1], [DORI_D, 1]], 'easeOut');
  const y = track([[0, 0], [0.32, 0], [0.5, -0.02], [0.68, 0], [SIT - 0.1, 0], [SIT - 0.04, -0.04], [SIT, 0], [DORI_D, 0]], 'easeInOut', S);
  const shows: Record<Pose, ReturnType<typeof showDuring>> = { think: showDuring(0, SHAKE), shake: showDuring(SHAKE, SIT), dizzy: showDuring(SIT, DORI_D) };

  // 털썩 뒤 머리 위 별 셋이 뱅뱅(신나와 같은 그림·같은 궤도).
  const St = S * 0.13;
  const cx = 0, cy = -0.9 * S + DIZZY_TOP[me] * S - 0.02 * S, rx = 0.17 * S, ry = 0.045 * S;
  const starTimes = sample(SIT + 0.08, DORI_D, 0.06);
  const stars = [0, 1, 2].map((k) => {
    const ph = (t: number) => (k * 2 * Math.PI) / 3 + (t - SIT) * 2 * Math.PI * 1.3;
    return {
      x: track([[0, 0], ...starTimes.map((t) => [t, cx + rx * Math.cos(ph(t))] as Pt)], 'linear'),
      y: track([[0, 0], ...starTimes.map((t) => [t, cy + ry * Math.sin(ph(t))] as Pt)], 'linear'),
      sc: track([[0, 0.8], ...starTimes.map((t) => [t, 0.78 + 0.22 * Math.sin(ph(t))] as Pt)], 'linear'),
      show: track([[0, 0], [SIT + 0.06, 0], [SIT + 0.16, 1], [DORI_D - 0.2, 1], [DORI_D, 0]], 'linear'),
    };
  });
  const fade = track([[0, 0], [0.05, 1], [DORI_D - 0.2, 1], [DORI_D, 0]], 'linear');

  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      <motion.div style={square(S)} initial={{ scale: 0.7, scaleX: 1, scaleY: 1, x: 0, y: 0, rotate: 0 }}
        animate={{ scale: pop.v, scaleX: sx.v, scaleY: sy.v, x: x.v, y: y.v, rotate: rot.v }}
        transition={{ scale: pop.tr, scaleX: sx.tr, scaleY: sy.tr, x: x.tr, y: y.tr, rotate: rot.tr }}>
        {(['think', 'shake', 'dizzy'] as const).map((p) => (
          <motion.div key={p} className="absolute inset-0" style={{ transformOrigin: '50% 90%', scale: POSE_K[me][p] }}
            initial={{ opacity: p === 'think' ? 1 : 0 }} animate={{ opacity: shows[p].v }} transition={{ opacity: shows[p].tr }}>
            <img {...imgProps(`dori-${me}-${p}`)} />
          </motion.div>
        ))}
      </motion.div>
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
export function usePreloadDori() {
  React.useEffect(() => {
    preloadFx(DORI_SRCS);
  }, []);
}
