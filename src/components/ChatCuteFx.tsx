'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';
import { PawArm, PAD, type Who } from './ChatPatFx';

// 꼼톡 「귀여워」(lib/chatCute) — 받는 사람 캐릭터가 얌전히 앉아 새침하게 갸웃 → 보낸 사람 앞발 둘이 양옆에서 들어와 볼을 잡고 쭉쭉
//   → 놓으면 띠용 → 어리둥절 갸웃(3.3초). 12/19 우댕이 숨은 말 효과 후보 36개 중 고름(GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md).
// 그림: 젠스파크 R6(art/genspark/R) → public/emo/fx/cute-*.webp — 자세 pose·stretch·dazed 는 같은 캔버스(정사각)·발끝 바닥선 90%.
//   앞발은 쓰담쓰담 앞발(pat-paw-*)을 옆으로 90° 돌려 쓴다(팔은 화면 옆 끝까지 이어 그림, ChatPatFx PawArm).
//   머리 크기를 쓰담쓰담 그림에 맞춰 그렸으니 화면 크기도 쓰담쓰담과 같은 S 를 쓴다.
// 받는 쪽 크게·볼을 잡는 순간 톡 진동, 보낸 쪽 작게·진동 없음 — 빼꼼·안아 줘와 같다.

export const CUTE_D = 3.3;
export const CUTE_MS = 3400;
/** 볼을 놓을 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const CUTE_GUARD_MS = 2000;

const src = (name: string) => `/emo/fx/${name}.webp`;
export const CUTE_SRCS = (['kkul', 'kkomi'] as const).flatMap((w) => ['pose', 'stretch', 'dazed'].map((p) => src(`cute-${w}-${p}`)));

type XY = readonly [number, number];
/** 앞발 발바닥 끝을 댈 자리 — 볼 높이에서 얼굴(꼼이는 귀) 바깥 끝보다 조금 안쪽, 1024 캔버스 픽셀 [왼쪽, 오른쪽].
 *  볼 한가운데에 대면 앞발이 늘어난 볼을 다 가려서, 볼 끝을 집는다. art/genspark/R 그림에서 잼. */
const CHEEK: Record<Who, { pose: readonly [XY, XY]; stretch: readonly [XY, XY] }> = {
  kkul: { pose: [[372, 530], [652, 530]], stretch: [[238, 548], [784, 548]] },
  kkomi: { pose: [[318, 630], [703, 630]], stretch: [[272, 632], [752, 632]] },
};
const KKUL_UP_H = 0.731;   // 쓰담쓰담과 같은 기준(꿀됑 선 키 180)
const PAW = 0.5;           // 앞발 캔버스 = 캐릭터 캔버스의 이만큼
const GRAB = 1.0, REL = 1.9;

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: CUTE_D, times: pts.map((p) => p[0] / CUTE_D), ease } };
}
type Track = ReturnType<typeof track>;
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });

function Pose({ name, S, show, sx, sy, rot }: { name: string; S: number; show: Track; sx: Track; sy: Track; rot?: Track }) {
  const animate: Record<string, number[]> = { opacity: show.v, scaleX: sx.v, scaleY: sy.v };
  const transition: Record<string, Track['tr']> = { opacity: show.tr, scaleX: sx.tr, scaleY: sy.tr };
  if (rot) { animate.rotate = rot.v; transition.rotate = rot.tr; }
  return (
    <motion.div style={{ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' }}
      initial={{ opacity: show.v[0], scaleX: sx.v[0], scaleY: sy.v[0], rotate: rot?.v[0] ?? 0 }} animate={animate} transition={transition}>
      <img {...imgProps(name)} />
    </motion.div>
  );
}

export default function ChatCuteFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const giver: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const r: Who = giver === 'kkul' ? 'kkomi' : 'kkul';   // 볼을 잡히는 쪽 = 받는 사람 캐릭터
  const S = (mine ? 140 : 180) / KKUL_UP_H;
  const P = S * PAW;
  // 앞발이 처음엔 화면 옆 밖에 — 그릴 때 바로 잰다(나중에 바꾸면 framer 가 키프레임을 처음부터 다시 돌려 앞발이 늦는다).
  const far = Math.max(S * 1.2, (typeof window === 'undefined' ? 400 : window.innerWidth) / 2 + 12);
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, GRAB * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  const at = (p: XY) => [(p[0] / 1024 - 0.5) * S, (p[1] / 1024 - 0.9) * S] as const;
  // 자세 — pose(새침) → stretch(볼 쭉) → dazed(띠용 뒤 어리둥절)
  const poseShow = track([[0, 1], [GRAB - 0.01, 1], [GRAB, 0], [CUTE_D, 0]], 'linear');
  const stretchShow = track([[0, 0], [GRAB - 0.01, 0], [GRAB, 1], [REL - 0.01, 1], [REL, 0], [CUTE_D, 0]], 'linear');
  const dazedShow = track([[0, 0], [REL - 0.01, 0], [REL, 1], [CUTE_D, 1]], 'linear');
  const posePop = track([[0, 0.6], [0.2, 1.06], [0.32, 1], [CUTE_D, 1]], 'easeOut');
  const poseRot = track([[0, 0], [0.35, 0], [0.5, -4], [0.66, 4], [0.82, -2], [0.95, 0], [CUTE_D, 0]]);
  // 당기는 박자 — 앞발과 얼굴 폭이 같은 값으로 움직인다.
  const tug: Pt[] = [[0, 0.9], [GRAB, 0.9], [1.22, 1], [1.4, 1.06], [1.55, 1], [1.7, 1.06], [1.85, 1], [CUTE_D, 1]];
  const stretchSx = track(tug, 'easeOut');
  const stretchSy = track([[0, 1], [CUTE_D, 1]], 'linear');
  const dazedSx = track([[0, 1.15], [REL, 1.15], [2.02, 0.92], [2.14, 1.05], [2.26, 1], [CUTE_D, 1]], 'easeOut');
  const dazedSy = track([[0, 0.9], [REL, 0.9], [2.02, 1.06], [2.14, 0.97], [2.26, 1], [CUTE_D, 1]], 'easeOut');
  const dazedRot = track([[0, 0], [2.3, 0], [2.55, 8], [CUTE_D, 8]], 'easeOut');
  const fade = track([[0, 0], [0.06, 1], [3.0, 1], [CUTE_D, 0]], 'linear');

  const paws = ([0, 1] as const).map((side) => {
    const sgn = side === 0 ? -1 : 1;
    const [px, py] = at(CHEEK[r].pose[side]);
    const [sx, sy] = at(CHEEK[r].stretch[side]);
    const x = track([[0, sgn * far], [0.5, sgn * far], [0.95, px], [GRAB - 0.01, px], ...tug.slice(1, -1).map(([t, k]) => [t, sx * k] as Pt), [2.02, sgn * far], [CUTE_D, sgn * far]],
      ['linear', 'easeOut', 'linear', 'linear', 'easeOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeOut', 'linear']);   // 놓을 땐 휙
    const y = track([[0, py], [GRAB - 0.01, py], [GRAB, sy], [CUTE_D, sy]], 'linear');
    return { side, x, y, rot: sgn * 90 };   // 왼쪽 앞발은 -90°(팔이 왼쪽으로), 오른쪽은 +90°
  });

  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      <Pose name={`cute-${r}-pose`} S={S} show={poseShow} sx={posePop} sy={posePop} rot={poseRot} />
      <Pose name={`cute-${r}-stretch`} S={S} show={stretchShow} sx={stretchSx} sy={stretchSy} />
      <Pose name={`cute-${r}-dazed`} S={S} show={dazedShow} sx={dazedSx} sy={dazedSy} rot={dazedRot} />
      {/* 보낸 사람 앞발 둘 — 발바닥 끝을 볼에 대고, 팔은 화면 옆 끝까지 */}
      {paws.map((p) => (
        <motion.div key={p.side} style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0 }}
          initial={{ x: p.x.v[0], y: p.y.v[0] }} animate={{ x: p.x.v, y: p.y.v }} transition={{ x: p.x.tr, y: p.y.tr }}>
          <div style={{ position: 'absolute', left: -P / 2, top: -PAD[giver] * P, width: P, height: P,
            transform: `rotate(${p.rot}deg)`, transformOrigin: `50% ${PAD[giver] * 100}%` }}>
            <PawArm giver={giver} P={P} />
          </div>
        </motion.div>
      ))}
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 볼을 잡는 순간 얼굴이 빈다. */
export function usePreloadCute() {
  React.useEffect(() => {
    CUTE_SRCS.forEach((s) => { const im = new Image(); im.src = s; void im.decode?.().catch(() => {}); });
  }, []);
}
