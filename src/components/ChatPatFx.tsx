'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「쓰담쓰담」·「토닥토닥」(lib/chatPat) — 받는 사람 캐릭터가 나와 까치발로 정수리를 내밀면 → 보낸 사람의 큰 앞발이 위에서 내려와
//   쓰담쓰담 → 행복해서 납작 → 앞발이 떠나면 「더 해 줘」 고개를 꾹꾹 들이밂(3.2초).
//   12/19 우댕이 숨은 말 효과 후보 36개 중 고름(GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md).
// 그림: 젠스파크 R5·R5p(art/genspark/R) → public/emo/fx/pat-*.webp — 자세 up·flat·more 는 같은 캔버스(정사각)·발끝 바닥선 90%라 갈아 끼워도 안 튄다.
//   앞발(pat-paw-*)은 캔버스 위 끝에서 팔이 내려오는 그림이라, 위 끝 몇 줄을 위로 길게 늘여 팔이 화면 위에서 이어지게 한다(효과 층이 넘친 곳을 자른다).
// 받는 쪽 크게(꿀됑 키 180)·앞발이 닿는 순간 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 빼꼼·안아 줘와 같다.

export const PAT_D = 3.2;
export const PAT_MS = 3300;
/** 쓰담이 끝날 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const PAT_GUARD_MS = 2000;

export type Who = 'kkul' | 'kkomi';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const PAT_SRCS = (['kkul', 'kkomi'] as const).flatMap((w) => ['up', 'flat', 'more', 'paw'].map((p) => src(p === 'paw' ? `pat-paw-${w}` : `pat-${w}-${p}`)));

/** 캔버스 비율로 잰 값(art/genspark/R) — 정수리(가운데 줄 맨 위 + 앞발이 살짝 묻히는 깊이)·앞발 발바닥 끝. */
const HEAD: Record<Who, { up: number; flat: number }> = { kkul: { up: 0.259 + 0.03, flat: 0.617 + 0.03 }, kkomi: { up: 0.245 + 0.05, flat: 0.557 + 0.04 } };
export const PAD: Record<Who, number> = { kkul: 0.768, kkomi: 0.755 };
const KKUL_UP_H = 0.731;   // 꿀됑 up 그림 속 키(캔버스 비율) — 화면 키를 여기에 맞춘다(꼼이는 저절로 더 작게)
const PAW = 0.95;          // 앞발 캔버스 = 캐릭터 캔버스의 이만큼 — 머리만 한 큰 앞발
const LAND = 0.75, SWAP = 0.95, LIFT = 1.95, MORE = 2.3;
const SLEEVE = 2000;       // 화면 위까지 이어 그리는 팔 길이(px) — 넘친 곳은 효과 층이 자른다

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: PAT_D, times: pts.map((p) => p[0] / PAT_D), ease } };
}
type Track = ReturnType<typeof track>;
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
/** 정사각 캔버스 그림 한 장 — 바닥선(90%)이 무대 원점(y=0). */
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });

function Pose({ name, S, show, sx, sy, y, rot }: { name: string; S: number; show: Track; sx?: Track; sy?: Track; y?: Track; rot?: Track }) {
  const animate: Record<string, number[]> = { opacity: show.v };
  const transition: Record<string, Track['tr']> = { opacity: show.tr };
  if (sx) { animate.scaleX = sx.v; transition.scaleX = sx.tr; }
  if (sy) { animate.scaleY = sy.v; transition.scaleY = sy.tr; }
  if (y) { animate.y = y.v; transition.y = y.tr; }
  if (rot) { animate.rotate = rot.v; transition.rotate = rot.tr; }
  return (
    <motion.div style={square(S)} initial={{ opacity: show.v[0], scaleX: sx?.v[0] ?? 1, scaleY: sy?.v[0] ?? 1, y: y?.v[0] ?? 0, rotate: rot?.v[0] ?? 0 }}
      animate={animate} transition={transition}>
      <img {...imgProps(name)} />
    </motion.div>
  );
}

/** 보낸 사람의 큰 앞발 한 장 + 화면 끝까지 이어 그리는 팔(쓰담쓰담·귀여워 볼 쭉에서 같이 씀). 놓을 자리(P×P 상자)는 부르는 쪽이 정한다.
 *  꿀됑 팔은 꿀벌 조끼 소매 — 조끼와 같은 노랑·갈색 줄(굵기도 조끼와 같게), 양옆은 살짝 어둡게 둥글린다. 꼼이 팔은 맨 위 몇 줄(흰 털)을 늘인다. */
export function PawArm({ giver, P }: { giver: Who; P: number }) {
  const name = `pat-paw-${giver}`;
  return (
    <>
      {giver === 'kkul' ? (
        <div aria-hidden style={{ position: 'absolute', left: P * 0.3203, width: P * 0.3457, top: 2 - SLEEVE, height: SLEEVE,
          background: `linear-gradient(90deg, rgba(150,70,0,0.28), rgba(150,70,0,0) 24%, rgba(150,70,0,0) 76%, rgba(150,70,0,0.28)),
            repeating-linear-gradient(0deg, #FDD25F 0 ${P * 0.039}px, #964222 ${P * 0.039}px ${P * 0.078}px)` }} />
      ) : (
        <div aria-hidden style={{ position: 'absolute', left: 0, top: -2, width: P, height: 4, backgroundImage: `url(${src(name)})`,
          backgroundSize: `${P}px ${P}px`, backgroundPosition: `0 -${Math.ceil(P * 0.004)}px`, backgroundRepeat: 'no-repeat',
          transform: `scaleY(${SLEEVE / 4})`, transformOrigin: '50% 100%' }} />
      )}
      <img {...imgProps(name)} />
    </>
  );
}

export default function ChatPatFx({ id, who, mine }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean }) {
  const giver: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const r: Who = giver === 'kkul' ? 'kkomi' : 'kkul';   // 쓰다듬어지는 쪽 = 받는 사람 캐릭터
  const S = (mine ? 140 : 180) / KKUL_UP_H;
  const P = S * PAW;
  const stageRef = React.useRef<HTMLDivElement>(null);
  // 앞발이 처음엔 화면 위 밖에 있게 — 무대 바닥선이 화면에서 얼마나 내려와 있는지 잰다.
  const [above, setAbove] = React.useState(S * 2.2);
  React.useLayoutEffect(() => {
    const top = stageRef.current?.getBoundingClientRect().top;
    if (top) setAbove(Math.max(S * 1.2, top + 12));
  }, [S]);
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, LAND * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  // 자세 갈아 끼우기 — up(기대) → flat(납작) → more(더 해 줘)
  const upShow = track([[0, 1], [SWAP - 0.01, 1], [SWAP, 0], [PAT_D, 0]], 'linear');
  const flatShow = track([[0, 0], [SWAP - 0.01, 0], [SWAP, 1], [MORE - 0.01, 1], [MORE, 0], [PAT_D, 0]], 'linear');
  const moreShow = track([[0, 0], [MORE - 0.01, 0], [MORE, 1], [PAT_D, 1]], 'linear');
  // up: 퐁 나와서 까치발 두 번 → 앞발이 닿으면 눌리기 시작
  const upSx = track([[0, 0.6], [0.2, 1.06], [0.32, 1], [0.78, 1], [SWAP, 1.12], [PAT_D, 1.12]], 'easeOut');
  const upSy = track([[0, 0.6], [0.2, 1.06], [0.32, 1], [0.78, 1], [SWAP, 0.82], [PAT_D, 0.82]], 'easeOut');
  const upY = track([[0, 0], [0.32, 0], [0.42, -8], [0.52, 0], [0.62, -8], [0.72, 0], [PAT_D, 0]], 'easeInOut', S / 300);
  // flat: 눌린 반동 → 쓰담 박자에 맞춰 살랑
  const flatSx = track([[0, 0.9], [SWAP, 0.9], [1.07, 1.06], [1.19, 0.98], [1.3, 1], [1.45, 1.04], [1.6, 1], [1.75, 1.04], [1.9, 1], [PAT_D, 1]], 'easeOut');
  const flatSy = track([[0, 1.12], [SWAP, 1.12], [1.07, 0.92], [1.19, 1.03], [1.3, 1], [1.45, 0.97], [1.6, 1], [1.75, 0.97], [1.9, 1], [PAT_D, 1]], 'easeOut');
  const flatRot = track([[0, 0], [1.3, 0], [1.45, -3], [1.6, 3], [1.75, -3], [1.9, 0], [PAT_D, 0]]);
  // more: 꾹꾹 두 번 들이밀기
  const moreSc = track([[0, 0.92], [MORE, 0.92], [2.42, 1.05], [2.52, 1], [2.62, 1.08], [2.74, 1], [PAT_D, 1]], 'easeOut');
  const moreY = track([[0, 0], [MORE, 0], [2.42, -6], [2.52, 0], [2.62, -8], [2.74, 0], [PAT_D, 0]], 'easeOut', S / 300);

  // 앞발 — 캔버스 위 끝(y)이 정수리 높이 - 발바닥 끝을 따라간다.
  const head = (v: number) => (v - 0.9) * S - PAD[giver] * P;
  const hUp = head(HEAD[r].up), hFlat = head(HEAD[r].flat);
  const start = -above - PAD[giver] * P;
  const dip = S * 0.025;
  const pawY = track([[0, start], [0.35, start], [LAND, hUp], [0.78, hUp], [1.0, hFlat], [1.07, hFlat + (HEAD[r].flat - 0.9) * S * -0.08],
    [1.19, hFlat], [1.37, hFlat + dip], [1.45, hFlat], [1.52, hFlat + dip], [1.6, hFlat], [1.67, hFlat + dip], [1.75, hFlat], [1.82, hFlat + dip], [LIFT, hFlat], [2.2, start], [PAT_D, start]],
  ['linear', 'easeOut', 'linear', 'easeIn', 'easeOut', 'easeOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeIn', 'linear']);
  const sw = S * 0.07;
  const pawX = track([[0, 0], [1.0, 0], [1.15, -sw], [1.3, sw], [1.45, -sw], [1.6, sw], [1.75, -sw], [1.9, 0], [PAT_D, 0]]);
  const fade = track([[0, 0], [0.06, 1], [2.9, 1], [PAT_D, 0]], 'linear');

  return (
    <motion.div ref={stageRef} className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      <Pose name={`pat-${r}-up`} S={S} show={upShow} sx={upSx} sy={upSy} y={upY} />
      <Pose name={`pat-${r}-flat`} S={S} show={flatShow} sx={flatSx} sy={flatSy} rot={flatRot} />
      <Pose name={`pat-${r}-more`} S={S} show={moreShow} sx={moreSc} sy={moreSc} y={moreY} />
      {/* 보낸 사람의 큰 앞발 — 팔이 화면 위에서부터 이어진다 */}
      <motion.div style={{ position: 'absolute', left: -P / 2, top: 0, width: P, height: P }}
        initial={{ x: 0, y: start }} animate={{ x: pawX.v, y: pawY.v }} transition={{ x: pawX.tr, y: pawY.tr }}>
        <PawArm giver={giver} P={P} />
      </motion.div>
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 자세를 갈아 끼울 때 빈다. */
export function usePreloadPat() {
  React.useEffect(() => {
    PAT_SRCS.forEach((s) => { const im = new Image(); im.src = s; void im.decode?.().catch(() => {}); });
  }, []);
}
