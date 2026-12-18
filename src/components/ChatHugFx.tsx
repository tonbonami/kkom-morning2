'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「안아 줘」(lib/chatHug) — 보낸 사람 캐릭터가 팔 벌리고 기다림 → 상대가 화면 밖에서 돌진 → 너무 세게 꼬옥(둘이 찌부) → 포근한 김(3초).
//   12/19 우댕이 숨은 말 효과 후보 36개 중 고름(GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md).
// 그림: 젠스파크 R(art/genspark/R) → public/emo/fx/ — 팔 벌림 piggy-*-arms(어부바와 같이 씀) · 달리기 clap-*-run(짝짜꿍과 같이 씀, 오른쪽을 봄)
//   · 포옹 hug-together(꿀됑 왼쪽·꼼이 오른쪽) · 김 hug-steam. 캐릭터 그림은 모두 같은 캔버스(정사각)·발끝 바닥선 90%라 갈아 끼워도 안 튄다.
//   포옹 그림만 1536×1024 이고 그려진 크기가 한 장 그림의 1.14배라 0.88 로 줄여 맞춘다.
// 받는 쪽 크게(꿀됑 키 180)·안기는 순간 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 빼꼼·까꿍과 같다.

export const HUG_D = 3.0;
export const HUG_MS = 3100;
/** 꼬옥 안길 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const HUG_GUARD_MS = 2000;

type Who = 'kkul' | 'kkomi';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const HUG_SRCS = ['piggy-kkul-arms', 'piggy-kkomi-arms', 'clap-kkul-run', 'clap-kkomi-run', 'hug-together', 'hug-steam'].map(src);

/** 한 장 그림 캔버스(S) 단위 — 포옹 그림 속 자리(가운데에서 몸 가운데까지). 그림 잴 때 art/genspark/R. */
const SPOT: Record<Who, number> = { kkul: -0.153, kkomi: 0.105 };
const HUG_SCALE = 0.88;
const KKUL_ARMS_H = 751 / 1024;   // 꿀됑 팔 벌림 그림 속 키(캔버스 비율) — 화면 키를 여기에 맞춘다
const IMPACT = 1.18;

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: HUG_D, times: pts.map((p) => p[0] / HUG_D), ease } };
}
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
/** 정사각 캔버스 그림 한 장 — 바닥선(90%)이 무대 원점(y=0), 가로 가운데가 x. */
const square = (S: number, x: number): React.CSSProperties => ({ position: 'absolute', left: x - S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });

export default function ChatHugFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const me: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const other: Who = me === 'kkul' ? 'kkomi' : 'kkul';
  const S = (mine ? 140 : 180) / KKUL_ARMS_H;
  // 상대는 자기 자리 쪽 화면 밖에서 달려온다 — 꼼이는 오른쪽에서(그림을 뒤집어 왼쪽을 보게), 꿀됑은 왼쪽에서.
  const side = other === 'kkomi' ? 1 : -1;
  const [far, setFar] = React.useState(S * 1.8);
  React.useEffect(() => { setFar(Math.max(S * 1.8, window.innerWidth / 2 + S * 0.6)); }, [S]);
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, IMPACT * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  const spotMe = SPOT[me] * S, spotOther = SPOT[other] * S;
  // 보낸 쪽: 퐁 나와서 팔 벌리고 「빨리 와」 몸 흔들기 → 안기는 순간 포옹 그림으로 바뀐다.
  const meShow = track([[0, 0], [0.12, 1], [IMPACT - 0.01, 1], [IMPACT, 0], [HUG_D, 0]], 'linear');
  const meScale = track([[0, 0.6], [0.22, 1.08], [0.36, 1], [HUG_D, 1]], 'easeOut');
  const meRot = track([[0, 0], [0.4, 0], [0.55, -5], [0.72, 5], [0.88, -4], [1.04, 3], [IMPACT, 0], [HUG_D, 0]]);
  const meY = track([[0, 0], [0.4, 0], [0.5, -10], [0.6, 0], [0.82, -10], [0.92, 0], [HUG_D, 0]], 'easeInOut', S / 300);
  // 상대: 0.3초부터 통통 뛰며 돌진.
  const runShow = track([[0, 0], [0.3, 0], [0.31, 1], [IMPACT - 0.01, 1], [IMPACT, 0], [HUG_D, 0]], 'linear');
  const runX = track([[0, side * far], [0.3, side * far], [IMPACT, spotOther], [HUG_D, spotOther]], ['linear', 'easeIn', 'linear']);
  const bob: Pt[] = [[0, 0], [0.3, 0]];
  for (let t = 0.3; t < IMPACT - 0.1; t += 0.14) bob.push([t + 0.07, -16], [t + 0.14, 0]);
  bob.push([HUG_D, 0]);
  const runY = track(bob, 'easeInOut', S / 300);
  const runRot = track([[0, 0], [0.3, -side * 6], [IMPACT, -side * 10], [HUG_D, 0]], 'linear');
  // 포옹: 쿵 부딪혀 둘이 찌부(가로로 퍼짐) → 통 → 꼬옥 안고 살랑.
  const hugShow = track([[0, 0], [IMPACT - 0.01, 0], [IMPACT, 1], [HUG_D, 1]], 'linear');
  const hugSx = track([[0, 1.2], [IMPACT, 1.2], [IMPACT + 0.12, 0.94], [IMPACT + 0.26, 1.05], [IMPACT + 0.42, 1], [HUG_D, 1]], 'easeOut');
  const hugSy = track([[0, 0.8], [IMPACT, 0.8], [IMPACT + 0.12, 1.06], [IMPACT + 0.26, 0.97], [IMPACT + 0.42, 1], [HUG_D, 1]], 'easeOut');
  const hugRot = track([[0, 0], [1.7, 0], [1.95, -2.5], [2.25, 2.5], [2.55, -1.5], [2.8, 0], [HUG_D, 0]]);
  // 김: 안긴 뒤 머리 위로 몽글몽글.
  const stShow = track([[0, 0], [1.45, 0], [1.7, 1], [2.55, 1], [2.85, 0], [HUG_D, 0]], 'linear');
  const stY = track([[0, 0], [1.45, 0.12], [2.85, -0.1], [HUG_D, -0.1]], 'easeOut', S);
  const stSc = track([[0, 0.6], [1.45, 0.6], [1.8, 1], [HUG_D, 1.08]], 'easeOut');
  const fade = track([[0, 0], [0.05, 1], [2.75, 1], [HUG_D, 0]], 'linear');

  const hw = 1.5 * S * HUG_SCALE, hh = S * HUG_SCALE;
  const st = S * 0.5;
  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      {/* 보낸 쪽 — 팔 벌리고 기다림 */}
      <motion.div style={square(S, spotMe)} initial={{ opacity: 0, scale: 0.6, rotate: 0, y: 0 }}
        animate={{ opacity: meShow.v, scale: meScale.v, rotate: meRot.v, y: meY.v }}
        transition={{ opacity: meShow.tr, scale: meScale.tr, rotate: meRot.tr, y: meY.tr }}>
        <img {...imgProps(`piggy-${me}-arms`)} />
      </motion.div>
      {/* 상대 — 돌진(그림은 오른쪽을 봐서, 오른쪽에서 오는 꼼이는 뒤집는다) */}
      <motion.div style={square(S, 0)} initial={{ opacity: 0, x: runX.v[0], y: 0, rotate: 0 }}
        animate={{ opacity: runShow.v, x: runX.v, y: runY.v, rotate: runRot.v }}
        transition={{ opacity: runShow.tr, x: runX.tr, y: runY.tr, rotate: runRot.tr }}>
        <img {...imgProps(`clap-${other}-run`)} style={side === 1 ? { transform: 'scaleX(-1)' } : undefined} />
      </motion.div>
      {/* 꼬옥 */}
      <motion.div style={{ position: 'absolute', left: -hw / 2, top: -0.9 * hh, width: hw, height: hh, transformOrigin: '50% 90%' }}
        initial={{ opacity: 0, scaleX: 1.2, scaleY: 0.8, rotate: 0 }}
        animate={{ opacity: hugShow.v, scaleX: hugSx.v, scaleY: hugSy.v, rotate: hugRot.v }}
        transition={{ opacity: hugShow.tr, scaleX: hugSx.tr, scaleY: hugSy.tr, rotate: hugRot.tr }}>
        <img {...imgProps('hug-together')} />
      </motion.div>
      {/* 포근한 김 */}
      <motion.div style={{ position: 'absolute', left: -st / 2, top: -0.72 * S - st * 0.8, width: st, height: st, transformOrigin: '50% 80%' }}
        initial={{ opacity: 0, y: stY.v[0], scale: 0.6 }}
        animate={{ opacity: stShow.v, y: stY.v, scale: stSc.v }}
        transition={{ opacity: stShow.tr, y: stY.tr, scale: stSc.tr }}>
        <img {...imgProps('hug-steam')} />
      </motion.div>
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 달려오는 꼼이가 비거나 포옹이 한 박자 늦는다. */
export function usePreloadHug() {
  React.useEffect(() => {
    HUG_SRCS.forEach((s) => { const im = new Image(); im.src = s; void im.decode?.().catch(() => {}); });
  }, []);
}
