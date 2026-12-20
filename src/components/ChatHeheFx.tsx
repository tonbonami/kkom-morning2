'use client';

import React from 'react';
import { preloadFx } from '@/lib/fxPreload';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「헤헤」(lib/chatHehe) — 보낸 사람 캐릭터가 두 손으로 입을 가리고 키득키득 → 볼이 분홍으로 번짐 → 몸을 배배 꼬며 작은 하트 몽글
//   → 부끄러워 콩 움츠렸다 화면 아래로 쏙(3.1초). 12/19 우댕이 숨은 말 효과 후보 36개 중 고름.
// 그림: 젠스파크 R10(art/genspark/R) → public/emo/fx/hehe-* — 입 가리고 키득 giggle·배배 꼬기 twist. 머리 크기는 쓰담 그림(pat-*-up)과 같다.
//   볼 번짐은 그림 위에 분홍 동그라미를 곱하기(multiply)로 겹쳐 진해지게 한다 — 자리는 그림에서 잰 볼 터치 가운데.
// 받는 쪽 크게(180)·쏙 들어갈 때 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 다른 말 효과와 같다.

export const HEHE_D = 3.1;
export const HEHE_MS = 3200;
/** 배배 꼬기가 끝날 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const HEHE_GUARD_MS = 2200;

type Who = 'kkul' | 'kkomi';
type Pose = 'giggle' | 'twist';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const HEHE_SRCS = (['kkul', 'kkomi'] as const).flatMap((w) => (['giggle', 'twist'] as const).map((p) => src(`hehe-${w}-${p}`)));

const UP_H = 0.731;
/** 볼 터치 가운데(캔버스 비율) — 그림에서 잼. */
const CHEEK: Record<Who, Record<Pose, [number, number][]>> = {
  kkul: { giggle: [[0.39, 0.45], [0.62, 0.45]], twist: [[0.397, 0.48], [0.598, 0.449]] },
  kkomi: { giggle: [[0.435, 0.597], [0.579, 0.594]], twist: [[0.427, 0.534], [0.58, 0.555]] },  // 12/20 빼꼼 꼼이로 다시 그린 그림에서 잼
};
/** 머리 꼭대기(하트 나오는 자리). */
const HEAD: Record<Who, number> = { kkul: 0.2, kkomi: 0.3 };
const TWIST = 1.15;  // 키득 → 배배
const DUCK = 2.3;    // 움츠렸다
const GONE = 2.75;   // 쏙(아래로 사라짐)

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: HEHE_D, times: pts.map((p) => p[0] / HEHE_D), ease } };
}
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });
function showDuring(a: number, b: number) {
  const pts: Pt[] = a <= 0 ? [[0, 1]] : [[0, 0], [a - 0.01, 0], [a, 1]];
  pts.push(...(b >= HEHE_D ? [[HEHE_D, 1]] as Pt[] : [[b - 0.01, 1], [b, 0], [HEHE_D, 0]] as Pt[]));
  return track(pts, 'linear');
}

function Heart({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'block' }} aria-hidden>
      <path d="M12 21s-7.5-4.6-9.6-9.1C.9 8.6 2.9 5 6.4 5c2.1 0 3.6 1.2 4.6 2.7h2C14 6.2 15.5 5 17.6 5c3.5 0 5.5 3.6 4 6.9C19.5 16.4 12 21 12 21z"
        fill="#F6A9BC" stroke="#E98AA3" strokeWidth="1" />
    </svg>
  );
}

export default function ChatHeheFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const me: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const S = (mine ? 140 : 180) / UP_H;
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, (DUCK + 0.12) * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  const pop = track([[0, 0.7], [0.14, 1.06], [0.28, 1], [HEHE_D, 1]], 'easeOut');
  // 키득키득 — 어깨가 빠르게 들썩(콩콩) · 배배 — 좌우로 기울며 비틀 · 움츠렸다 쏙.
  const gig: Pt[] = [];
  for (let k = 0; k < 6; k++) { const t0 = 0.3 + k * 0.13; gig.push([t0, 0], [t0 + 0.06, -0.018]); }
  const y = track([[0, 0], ...gig, [TWIST - 0.05, 0], [DUCK, 0], [DUCK + 0.12, 0.03], [DUCK + 0.24, -0.05], [GONE, 1.45], [HEHE_D, 1.45]],
    'easeInOut', S);
  const syPts: Pt[] = [[0, 1], [0.28, 1]];
  for (let k = 0; k < 6; k++) { const t0 = 0.3 + k * 0.13; syPts.push([t0 + 0.06, 1.02], [t0 + 0.12, 0.98]); }
  syPts.push([TWIST, 1], [DUCK, 1], [DUCK + 0.12, 0.86], [DUCK + 0.24, 1.06], [GONE, 1.06], [HEHE_D, 1.06]);
  const sy = track(syPts, 'easeOut');
  const rot = track([[0, 0], [TWIST, 0], [TWIST + 0.18, -7], [TWIST + 0.4, 6], [TWIST + 0.62, -7], [TWIST + 0.84, 6], [TWIST + 1.0, -3], [DUCK, 0],
    [GONE, 0], [HEHE_D, 0]]);
  const skew = track([[0, 0], [TWIST, 0], [TWIST + 0.18, 6], [TWIST + 0.4, -5], [TWIST + 0.62, 6], [TWIST + 0.84, -5], [TWIST + 1.0, 2], [DUCK, 0],
    [HEHE_D, 0]]);
  const shows: Record<Pose, ReturnType<typeof showDuring>> = { giggle: showDuring(0, TWIST), twist: showDuring(TWIST, HEHE_D) };
  // 볼 번짐 — 키득거리는 사이 점점 진해지고 커진다.
  const blush = track([[0, 0], [0.4, 0], [1.0, 1], [HEHE_D, 1]], 'easeOut');
  const blushSc = track([[0, 0.5], [0.4, 0.5], [1.0, 1.15], [1.3, 1], [HEHE_D, 1]], 'easeOut');
  const B = S * (me === 'kkul' ? 0.15 : 0.13);
  // 배배 꼴 때 머리 위로 작은 하트 셋이 몽글.
  const Hs = S * 0.09;
  const hearts = [0, 1, 2].map((k) => {
    const t0 = TWIST + 0.15 + k * 0.28;
    const dx = [-0.13, 0.12, -0.02][k] * S;
    return {
      dx,
      show: track([[0, 0], [t0, 0], [t0 + 0.08, 1], [t0 + 0.55, 1], [t0 + 0.75, 0], [HEHE_D, 0]], 'linear'),
      y: track([[0, 0], [t0, 0], [t0 + 0.75, -0.16], [HEHE_D, -0.16]], 'easeOut', S),
      sc: track([[0, 0.4], [t0, 0.4], [t0 + 0.15, 1.1], [t0 + 0.3, 1], [HEHE_D, 1]], 'easeOut'),
    };
  });
  const fade = track([[0, 0], [0.05, 1], [GONE, 1], [HEHE_D, 0]], 'linear');

  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      <motion.div style={square(S)} initial={{ scale: 0.7, scaleY: 1, y: 0, rotate: 0, skewX: 0 }}
        animate={{ scale: pop.v, scaleY: sy.v, y: y.v, rotate: rot.v, skewX: skew.v }}
        transition={{ scale: pop.tr, scaleY: sy.tr, y: y.tr, rotate: rot.tr, skewX: skew.tr }}>
        {(['giggle', 'twist'] as const).map((p) => (
          <motion.div key={p} className="absolute inset-0" style={{ isolation: 'isolate' }} initial={{ opacity: p === 'giggle' ? 1 : 0 }}
            animate={{ opacity: shows[p].v }} transition={{ opacity: shows[p].tr }}>
            <img {...imgProps(`hehe-${me}-${p}`)} />
            {CHEEK[me][p].map(([cx, cy], i) => (
              <motion.div key={i} style={{ position: 'absolute', left: cx * S - B / 2, top: cy * S - B / 2, width: B, height: B, borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(255,120,150,0.75) 0%, rgba(255,140,165,0.45) 45%, rgba(255,160,180,0) 72%)', mixBlendMode: 'multiply' }}
                initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: blush.v, scale: blushSc.v }} transition={{ opacity: blush.tr, scale: blushSc.tr }} />
            ))}
          </motion.div>
        ))}
      </motion.div>
      {hearts.map((h, i) => (
        <motion.div key={i} style={{ position: 'absolute', left: h.dx - Hs / 2, top: -0.9 * S + HEAD[me] * S - Hs, width: Hs, height: Hs }}
          initial={{ opacity: 0, y: 0, scale: 0.4 }} animate={{ opacity: h.show.v, y: h.y.v, scale: h.sc.v }}
          transition={{ opacity: h.show.tr, y: h.y.tr, scale: h.sc.tr }}>
          <Heart size={Hs} />
        </motion.div>
      ))}
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 자세가 바뀔 때 한 박자 빈다. */
export function usePreloadHehe() {
  React.useEffect(() => {
    preloadFx(HEHE_SRCS);
  }, []);
}
