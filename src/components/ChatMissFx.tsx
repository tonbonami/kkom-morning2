'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「보고 싶어」(lib/chatMiss) — 보낸 사람 캐릭터가 까치발로 이마에 앞발 대고 먼 곳을 봄 → 발밑에 하트 마음 구름이 몽글
//   → 몸이 풍선처럼 부풀어 둥실 떠오름 → 천장(머리 줄 아랫선)에 머리 콩 → 앞발로 붙잡고 대롱대롱(3.6초).
//   12/19 우댕이 숨은 말 효과 후보 36개 중 고름(GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md 11번).
// 그림: 젠스파크 R7(art/genspark/R) → public/emo/fx/miss-* — 까치발 tiptoe(옆모습, 오른쪽을 봄)·풍선 float·매달림 hang·구름 miss-cloud.
//   tiptoe·float 는 발끝 바닥선 90%, hang 은 앞발이 캔버스 맨 위(0%)에 붙어 있어 천장에 그대로 건다.
//   머리 크기는 쓰담 그림(pat-*-up)에 맞춰 그려져 캔버스 배율을 쓰담과 같게(키 0.731) 쓴다 — 꼼이 까치발·매달림만 머리가 작아 키운다.
// 받는 쪽 크게(180)·콩 하는 순간 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 빼꼼·안아 줘와 같다.
// 이 효과는 ChatEffectLayer 에서 머리 줄 아랫선부터 입력줄 윗선까지인 상자(「위에서 거꾸로」 웃음과 같은 상자) 안에 그린다.

export const MISS_D = 3.6;
export const MISS_MS = 3700;
/** 천장에 콩 할 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const MISS_GUARD_MS = 2400;

type Who = 'kkul' | 'kkomi';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const MISS_SRCS = ['kkul', 'kkomi'].flatMap((w) => ['tiptoe', 'float', 'hang'].map((p) => src(`miss-${w}-${p}`))).concat(src('miss-cloud'));

const UP_H = 0.731;
/** 꼼이 까치발·매달림 그림은 머리가 쓰담 그림보다 작게 그려져 키운다(같은 배율로 나란히 놓고 머리 폭을 잼). */
const GROW: Record<Who, { tiptoe: number; hang: number }> = { kkul: { tiptoe: 1, hang: 1 }, kkomi: { tiptoe: 1.15, hang: 1.15 } };
/** 풍선 그림 속 머리 꼭대기(더듬이·정수리 묶음) — 캔버스 비율. 여기가 천장에 닿는 순간이 「콩」. */
const FLOAT_TOP: Record<Who, number> = { kkul: 0.214, kkomi: 0.422 };
const SWAP = 1.05;   // 까치발 → 풍선
const BONK = 2.35;   // 천장에 콩
/** 구름 크기 = 캐릭터 캔버스의 이만큼 — 꼼이 풍선은 몸이 낮고 동그래서 구름도 작게. */
const LIFT: Record<Who, number> = { kkul: 0.62, kkomi: 0.54 };

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: MISS_D, times: pts.map((p) => p[0] / MISS_D), ease } };
}
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
/** 정사각 캔버스 그림 한 장 — 바닥선(90%)이 무대 원점(y=0), 가로 가운데가 x. */
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });

function Star({ x, y, size, delay }: { x: number; y: number; size: number; delay: number }) {
  const t0 = BONK + delay;
  const show = track([[0, 0], [t0, 0], [t0 + 0.08, 1], [t0 + 0.42, 1], [t0 + 0.6, 0], [MISS_D, 0]], 'linear');
  const sc = track([[0, 0.3], [t0, 0.3], [t0 + 0.14, 1.15], [t0 + 0.3, 1], [MISS_D, 1]], 'easeOut');
  const dy = track([[0, 0], [t0, 0], [t0 + 0.6, -10], [MISS_D, -10]], 'easeOut');
  return (
    <motion.svg viewBox="0 0 24 24" width={size} height={size} style={{ position: 'absolute', left: x - size / 2, top: y - size / 2 }}
      initial={{ opacity: 0, scale: 0.3, y: 0 }} animate={{ opacity: show.v, scale: sc.v, y: dy.v }}
      transition={{ opacity: show.tr, scale: sc.tr, y: dy.tr }}>
      <path d="M12 0 C12.8 7.5 16.5 11.2 24 12 C16.5 12.8 12.8 16.5 12 24 C11.2 16.5 7.5 12.8 0 12 C7.5 11.2 11.2 7.5 12 0 Z" fill="#F3C96B" />
    </motion.svg>
  );
}

export default function ChatMissFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const me: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const S = (mine ? 140 : 180) / UP_H;
  // 상자 높이를 한 박자 뒤에 잰다 — 처음 그릴 땐 머리 줄 아랫선(hangTop)이 아직 0 이라 상자가 더 크다.
  //   높이로 움직임 값을 정하는데, 마운트 뒤 값이 바뀌면 framer 가 처음부터 다시 돌아 엇박이 난다(귀여워 앞발 사고) → 잰 뒤에만 그린다.
  const box = React.useRef<HTMLDivElement>(null);
  const [H, setH] = React.useState(0);
  React.useEffect(() => {
    const r = requestAnimationFrame(() => setH(box.current?.getBoundingClientRect().height ?? 0));
    return () => cancelAnimationFrame(r);
  }, []);
  React.useEffect(() => {
    if (mine || !H) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, BONK * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine, H]);
  if (!H) return <div ref={box} className="absolute inset-0" />;

  // 바닥선 — 상자 아래쪽 22% 위. 너무 낮은 화면이면 캐릭터가 다 보이게.
  const gy = Math.max(Math.min(H * 0.78, H - 20), S * 0.75);
  const kt = GROW[me].tiptoe, Sh = S * GROW[me].hang;
  // 까치발: 퐁 → 목을 쭉 두 번(점점 더 높이).
  const tShow = track([[0, 0], [0.08, 1], [SWAP - 0.01, 1], [SWAP, 0], [MISS_D, 0]], 'linear');
  const tPop = track([[0, 0.7], [0.15, 1.06], [0.28, 1], [MISS_D, 1]], 'easeOut');
  const tY = track([[0, 0], [0.35, 0], [0.45, -0.03], [0.55, 0], [0.7, -0.05], [MISS_D, -0.05]], 'easeInOut', S);
  const tSy = track([[0, 1], [0.35, 1], [0.45, 1.05], [0.55, 1], [0.7, 1.07], [MISS_D, 1.07]], 'easeInOut');
  // 풍선: 펑 부풀고 → 살랑살랑 둥실 → 머리 꼭대기가 천장에 닿을 때까지(점점 빠르게).
  const rise = -gy + (0.9 - FLOAT_TOP[me]) * S;
  const fShow = track([[0, 0], [SWAP - 0.01, 0], [SWAP, 1], [BONK + 0.03, 1], [BONK + 0.04, 0], [MISS_D, 0]], 'linear');
  const fSc = track([[0, 0.82], [SWAP, 0.82], [SWAP + 0.15, 1.12], [SWAP + 0.3, 0.96], [SWAP + 0.42, 1], [MISS_D, 1]], 'easeOut');
  const fY = track([[0, -0.05 * S], [SWAP + 0.3, -0.06 * S], [BONK, rise], [MISS_D, rise]], ['linear', 'easeIn', 'linear']);
  const fRot = track([[0, 0], [SWAP + 0.4, 0], [1.7, -4], [1.95, 4], [2.2, -3], [BONK, 0], [MISS_D, 0]]);
  // 마음 구름: 까치발 끝 무렵 발밑에서 몽글 → 풍선을 태우고 같이 오름 → 콩 하면 퐁 흩어짐.
  const C = S * LIFT[me];
  const cShow = track([[0, 0], [0.72, 0], [0.98, 1], [BONK, 1], [BONK + 0.32, 0], [MISS_D, 0]], 'linear');
  const cSc = track([[0, 0.3], [0.72, 0.3], [1.0, 1.08], [1.15, 1], [BONK, 1], [BONK + 0.32, 1.45], [MISS_D, 1.45]], 'easeOut');
  const cY = track([[0, 0.16 * S], [0.72, 0.16 * S], [SWAP, -0.04 * S], [SWAP + 0.3, -0.06 * S], [BONK, rise], [BONK + 0.32, rise - 0.05 * S], [MISS_D, rise - 0.05 * S]],
    ['linear', 'easeOut', 'linear', 'easeIn', 'easeOut', 'linear']);
  // 매달림: 콩 하고 찌부 → 앞발로 붙잡고 대롱대롱.
  const hShow = track([[0, 0], [BONK + 0.03, 0], [BONK + 0.04, 1], [MISS_D, 1]], 'linear');
  const hSy = track([[0, 0.86], [BONK + 0.04, 0.86], [BONK + 0.14, 1.06], [BONK + 0.26, 0.98], [BONK + 0.36, 1], [MISS_D, 1]], 'easeOut');
  const hRot = track([[0, 0], [BONK + 0.2, 0], [BONK + 0.4, 6], [BONK + 0.62, -5], [BONK + 0.84, 3.5], [BONK + 1.04, -2], [3.55, 0], [MISS_D, 0]]);
  const fade = track([[0, 0], [0.05, 1], [3.3, 1], [MISS_D, 0]], 'linear');
  const flip = me === 'kkomi' ? { transform: 'scaleX(-1)' } : undefined;   // 꼼이는 왼쪽(꿀됑 자리)을 본다

  return (
    <motion.div ref={box} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}
      style={{ filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}>
      <div className="absolute" style={{ left: '50%', top: gy, width: 0, height: 0 }}>
        {/* 까치발로 먼 곳 보기 */}
        <motion.div style={square(S * kt)} initial={{ opacity: 0, scale: 0.7, y: 0 }}
          animate={{ opacity: tShow.v, scale: tPop.v, y: tY.v }} transition={{ opacity: tShow.tr, scale: tPop.tr, y: tY.tr }}>
          <motion.div className="absolute inset-0" style={{ transformOrigin: '50% 90%' }} initial={{ scaleY: 1 }} animate={{ scaleY: tSy.v }} transition={{ scaleY: tSy.tr }}>
            <img {...imgProps(`miss-${me}-tiptoe`)} style={flip} />
          </motion.div>
        </motion.div>
        {/* 풍선처럼 둥실 */}
        <motion.div style={square(S)} initial={{ opacity: 0, scale: 0.82, y: fY.v[0], rotate: 0 }}
          animate={{ opacity: fShow.v, scale: fSc.v, y: fY.v, rotate: fRot.v }}
          transition={{ opacity: fShow.tr, scale: fSc.tr, y: fY.tr, rotate: fRot.tr }}>
          <img {...imgProps(`miss-${me}-float`)} />
        </motion.div>
        {/* 마음 구름 — 하트 가운데 오목한 곳(캔버스 위 25%)이 발 자리 */}
        <motion.div style={{ position: 'absolute', left: -C / 2, top: -0.25 * C, width: C, height: C, transformOrigin: '50% 40%' }}
          initial={{ opacity: 0, scale: 0.3, y: cY.v[0] }} animate={{ opacity: cShow.v, scale: cSc.v, y: cY.v }}
          transition={{ opacity: cShow.tr, scale: cSc.tr, y: cY.tr }}>
          <img {...imgProps('miss-cloud')} />
        </motion.div>
      </div>
      {/* 천장에 매달림 — 앞발이 그림 맨 위라 상자 맨 위에 건다 */}
      <motion.div style={{ position: 'absolute', left: `calc(50% - ${Sh / 2}px)`, top: 0, width: Sh, height: Sh, transformOrigin: '50% 0%' }}
        initial={{ opacity: 0, scaleY: 0.86, rotate: 0 }} animate={{ opacity: hShow.v, scaleY: hSy.v, rotate: hRot.v }}
        transition={{ opacity: hShow.tr, scaleY: hSy.tr, rotate: hRot.tr }}>
        <img {...imgProps(`miss-${me}-hang`)} />
      </motion.div>
      {/* 콩 — 머리 옆 반짝 */}
      <div className="absolute" style={{ left: '50%', top: 0, width: 0, height: 0 }}>
        <Star x={-0.3 * Sh} y={0.2 * Sh} size={S * 0.09} delay={0} />
        <Star x={0.31 * Sh} y={0.16 * Sh} size={S * 0.07} delay={0.06} />
        <Star x={0.22 * Sh} y={0.3 * Sh} size={S * 0.05} delay={0.12} />
      </div>
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 풍선·매달림이 한 박자 비어 보인다. */
export function usePreloadMiss() {
  React.useEffect(() => {
    MISS_SRCS.forEach((s) => { const im = new Image(); im.src = s; void im.decode?.().catch(() => {}); });
  }, []);
}
