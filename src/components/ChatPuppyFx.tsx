'use client';

import React from 'react';
import { preloadFx } from '@/lib/fxPreload';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「우리 강아지」(lib/chatPuppy) — 누가 보내든 꼼이가 나와 귀 쫑긋 → 꼬리 살랑살랑이 점점 빨라져 → 프로펠러처럼 빙빙 돌아 몸이 붕
//   → 꼬리가 느려지며 사뿐 내려와 → 혀 내밀고 헥헥, 멍(3.8초). 12/19 우댕이 숨은 말 효과 후보 36개 중 고름.
// 그림: 젠스파크 R9(art/genspark/R) → public/emo/fx/puppy-kkomi-* — 쫑긋 perk·붕 float·헥헥 pant(셋 다 꼬리 없음)·꼬리 tail.
//   꼬리 그림은 뿌리가 캔버스 한가운데·위로 뻗음 → 뿌리를 엉덩이 자리에 맞춰 몸 뒤에 깔고 그 점을 축으로 돌린다.
//   앞에서 본 꼼이라 꼬리는 몸 뒤 — 옆으로 기울여 두고, 돌 때 잔상 둘을 같이 돌려 프로펠러처럼 보이게 한다.
// 받는 쪽 크게(180)·착지에 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 다른 말 효과와 같다.

export const PUPPY_D = 3.8;
export const PUPPY_MS = 3900;
/** 착지까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const PUPPY_GUARD_MS = 2800;

type Pose = 'perk' | 'float' | 'pant';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const PUPPY_SRCS = (['perk', 'float', 'pant', 'tail'] as const).map((p) => src(`puppy-kkomi-${p}`));

const UP_H = 0.731;
/** 엉덩이(꼬리 뿌리) 자리 — 캔버스 비율. 몸 가운데보다 조금 오른쪽이라 꼬리가 옆으로 삐져나와 보인다. */
const ROOT: Record<Pose, [number, number]> = { perk: [0.55, 0.84], float: [0.54, 0.8], pant: [0.55, 0.84] };
const TAIL_K = 1.7;   // 꼬리는 신호라 크게
const LIFT = 1.05;    // 꼬리가 돌기 시작 → 붕
const TOP = 1.95;     // 가장 높이
const SLOW = 2.25;    // 꼬리 느려지며 내려옴
const LAND = 2.75;    // 착지 → 헥헥

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: PUPPY_D, times: pts.map((p) => p[0] / PUPPY_D), ease } };
}
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });
function showDuring(a: number, b: number) {
  const pts: Pt[] = a <= 0 ? [[0, 1]] : [[0, 0], [a - 0.01, 0], [a, 1]];
  pts.push(...(b >= PUPPY_D ? [[PUPPY_D, 1]] as Pt[] : [[b - 0.01, 1], [b, 0], [PUPPY_D, 0]] as Pt[]));
  return track(pts, 'linear');
}
const sample = (a: number, b: number, step = 0.025) => {
  const out: number[] = [];
  for (let t = a; t < b - 1e-6; t += step) out.push(+t.toFixed(3));
  out.push(b);
  return out;
};

/** 꼬리 각도(도) — 살랑(점점 빨라짐) → 프로펠러(빨라졌다 느려짐) → 헥헥 땐 천천히 살랑. 0 = 위, 양수 = 오른쪽. */
const REST = 45;
const SPIN_TURNS = 7;
function tailAngle(t: number) {
  if (t < 0.3) return REST;
  if (t < LIFT) {
    // 살랑 — 진폭 30°, 주기가 0.3초 → 0.12초로 짧아짐.
    const u = (t - 0.3) / (LIFT - 0.3);
    const phase = 2 * Math.PI * (u * 2.2 + u * u * 2.8);   // 끝에서 딱 5번째 살랑이 끝나 REST 로 돌아옴
    return REST + 30 * Math.sin(phase);
  }
  if (t < LAND) {
    // 프로펠러 — 각속도가 앞 60% 동안 0→최고로 오르고, 뒤 40% 동안 최고의 15%까지 내려간다(일곱 바퀴 딱 맞춰 끝남).
    const u = (t - LIFT) / (LAND - LIFT);
    const w = u - 0.6;
    const s = u < 0.6 ? (u * u) / 1.2 : 0.3 + w - 1.0625 * w * w;
    return REST + 360 * SPIN_TURNS * (s / 0.53);
  }
  const v = (t - LAND) / 0.36;
  return REST + 360 * SPIN_TURNS + 18 * Math.sin(2 * Math.PI * v);
}

export default function ChatPuppyFx({ id, mine }: { id: string; mine?: boolean }) {
  const S = (mine ? 140 : 180) / UP_H;
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, LAND * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  const pop = track([[0, 0.7], [0.14, 1.06], [0.28, 1], [PUPPY_D, 1]], 'easeOut');
  // 쫑긋 깡충 → 꼬리 돌며 붕 떠올라 둥실 → 내려와 착지 찌부 → 헥헥(가슴이 빠르게 들썩).
  const y = track([[0, 0], [0.22, 0], [0.32, -0.04], [0.42, 0], [LIFT, 0], [LIFT + 0.12, 0.01], [TOP, -0.36], [TOP + 0.15, -0.34], [SLOW, -0.33],
    [LAND, 0], [LAND + 0.1, -0.02], [LAND + 0.2, 0], [PUPPY_D, 0]], ['linear', 'easeOut', 'easeIn', 'linear', 'easeOut', 'easeInOut', 'easeInOut', 'easeIn', 'easeOut', 'easeIn', 'linear', 'linear'], S);
  const pantPts: Pt[] = [];
  for (let k = 0; k < 6; k++) { const t0 = LAND + 0.3 + k * 0.13; pantPts.push([t0, 1], [t0 + 0.065, 0.965]); }
  const sy = track([[0, 1], [0.4, 1], [0.44, 0.92], [0.52, 1.04], [0.6, 1], [LIFT, 1], [LIFT + 0.08, 0.94], [LIFT + 0.2, 1.05], [LIFT + 0.35, 1],
    [LAND - 0.01, 1], [LAND + 0.06, 0.84], [LAND + 0.18, 1.05], [LAND + 0.28, 1], ...pantPts, [PUPPY_D, 1]], 'easeOut');
  // 떠 있는 동안 살짝 흔들 · 프로펠러 반동으로 미세 회전.
  const rot = track([[0, 0], [LIFT, 0], [LIFT + 0.25, -4], [1.55, 3], [TOP, -3], [SLOW, 2], [LAND - 0.15, -1], [LAND, 0], [PUPPY_D, 0]]);
  const shows: Record<Pose, ReturnType<typeof showDuring>> = { perk: showDuring(0, LIFT), float: showDuring(LIFT, LAND), pant: showDuring(LAND, PUPPY_D) };

  // 꼬리 — 뿌리 자리(자세마다)로 옮기고 그 점을 축으로 돈다. 잔상 둘은 돌 때만.
  const rootX = track([[0, ROOT.perk[0]], [LIFT - 0.01, ROOT.perk[0]], [LIFT, ROOT.float[0]], [LAND - 0.01, ROOT.float[0]], [LAND, ROOT.pant[0]], [PUPPY_D, ROOT.pant[0]]], 'linear', S);
  const rootY = track([[0, ROOT.perk[1]], [LIFT - 0.01, ROOT.perk[1]], [LIFT, ROOT.float[1]], [LAND - 0.01, ROOT.float[1]], [LAND, ROOT.pant[1]], [PUPPY_D, ROOT.pant[1]]], 'linear', S);
  const times = sample(0, PUPPY_D);
  const angle = (lag: number) => track(times.map((t) => [t, tailAngle(Math.max(0, t - lag))] as Pt), 'linear');
  const ghost = (o: number) => track([[0, 0], [LIFT + 0.15, 0], [LIFT + 0.35, o], [SLOW, o], [LAND - 0.05, 0], [PUPPY_D, 0]], 'linear');
  const tails = [
    { rot: angle(0.05), show: ghost(0.22) },
    { rot: angle(0.025), show: ghost(0.4) },
    { rot: angle(0), show: track([[0, 1], [PUPPY_D, 1]], 'linear') },
  ];
  const T = S * TAIL_K;
  const fade = track([[0, 0], [0.05, 1], [3.6, 1], [PUPPY_D, 0]], 'linear');

  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      <motion.div style={square(S)} initial={{ scale: 0.7, scaleY: 1, y: 0, rotate: 0 }}
        animate={{ scale: pop.v, scaleY: sy.v, y: y.v, rotate: rot.v }}
        transition={{ scale: pop.tr, scaleY: sy.tr, y: y.tr, rotate: rot.tr }}>
        {/* 꼬리 — 몸 뒤. 뿌리점(0×0)을 옮기고, 꼬리 캔버스 한가운데를 그 점에 맞춘다. */}
        <motion.div style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0 }} initial={{ x: rootX.v[0], y: rootY.v[0] }}
          animate={{ x: rootX.v, y: rootY.v }} transition={{ x: rootX.tr, y: rootY.tr }}>
          {tails.map((tl, i) => (
            <motion.div key={i} style={{ position: 'absolute', left: -T / 2, top: -T / 2, width: T, height: T, transformOrigin: '50% 50%' }}
              initial={{ rotate: REST, opacity: i === 2 ? 1 : 0 }} animate={{ rotate: tl.rot.v, opacity: tl.show.v }}
              transition={{ rotate: tl.rot.tr, opacity: tl.show.tr }}>
              <img {...imgProps('puppy-kkomi-tail')} />
            </motion.div>
          ))}
        </motion.div>
        {(['perk', 'float', 'pant'] as const).map((p) => (
          <motion.div key={p} className="absolute inset-0" initial={{ opacity: p === 'perk' ? 1 : 0 }}
            animate={{ opacity: shows[p].v }} transition={{ opacity: shows[p].tr }}>
            <img {...imgProps(`puppy-kkomi-${p}`)} />
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 자세가 바뀔 때 한 박자 빈다. */
export function usePreloadPuppy() {
  React.useEffect(() => {
    preloadFx(PUPPY_SRCS);
  }, []);
}
