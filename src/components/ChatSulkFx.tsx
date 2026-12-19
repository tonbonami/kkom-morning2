'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';
import { SULK_KKOMI_READY, type SulkMood } from '@/lib/chatSulk';

// 꼼톡 「삐짐 구조 신호」(lib/chatSulk) — 보낸 사람 캐릭터가 감정마다 첫 박자(삐짐 = 등 홱 · 화남 = 볼 빵빵 쿵쿵·머리에서 김 · 속상 = 축 처짐)
//   → 등 돌려 앉아 작은 빨간 깃발을 몰래 들고 살랑(「달래 줘」) → 상대가 안 오자 더 크게 흔듦 → 들킨 듯 깃발 쏙, 땀 삐질(3.9초).
//   12/19 우댕이 숨은 말 효과 후보 36개 중 고름(GPT 회의 art/chat-effects/gpt-1218-hidden-answer.md 30번).
// 그림: 젠스파크 R14(art/genspark/R) → public/emo/fx/sulk-* — 뒷모습 back·볼 빵빵 puff·축 droop·깃발 flag(back 과 같은 자세)·김 sulk-steam,
//   땀방울은 어부바 소품 piggy-sweat 을 같이 쓴다. 캐릭터 그림은 정사각 캔버스·발끝 바닥선 90%라 갈아 끼워도 안 튄다.
//   깃발은 그림에 붙어 있어(뒷모습과 픽셀이 안 맞아 따로 못 뗌) 몸째 살랑살랑 흔든다.
// 받는 쪽 크게(180)·크게 흔들 때 톡 진동, 보낸 쪽 작게(140)·진동 없음 — 빼꼼·안아 줘와 같다.

export const SULK_D = 3.9;
export const SULK_MS = 4000;
/** 깃발을 크게 흔들 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const SULK_GUARD_MS = 2600;

type Who = 'kkul' | 'kkomi';
type Pose = 'back' | 'puff' | 'droop' | 'flag';
const src = (name: string) => `/emo/fx/${name}.webp`;
export const SULK_SRCS = (SULK_KKOMI_READY ? (['kkul', 'kkomi'] as const) : (['kkul'] as const)).flatMap((w) => (['back', 'puff', 'droop', 'flag'] as const).map((p) => src(`sulk-${w}-${p}`)))
  .concat(src('sulk-steam'), src('piggy-sweat'));

const UP_H = 0.731;
/** 꼼이 삐짐 그림은 머리가 쓰담 그림보다 조금 작게 그려져 키운다(귀 폭 0.88~0.93 — 같은 배율로 나란히 놓고 잼). */
const GROW: Record<Who, number> = { kkul: 1, kkomi: 1.1 };
/** 그림 속 머리 꼭대기(캔버스 비율) — 김·땀 자리. */
const HEAD: Record<Who, Record<'back' | 'puff', number>> = { kkul: { back: 0.207, puff: 0.164 }, kkomi: { back: 0.339, puff: 0.298 } };
const TURN = 1.15;   // 첫 박자 → 등 돌림
const FLAG = 1.6;    // 깃발 몰래
const BIG = 2.35;    // 더 크게
const HIDE = 3.05;   // 들킨 듯 숨김

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: SULK_D, times: pts.map((p) => p[0] / SULK_D), ease } };
}
const imgProps = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
const square = (S: number): React.CSSProperties => ({ position: 'absolute', left: -S / 2, top: -0.9 * S, width: S, height: S, transformOrigin: '50% 90%' });
/** 그 자세가 보이는 구간들 → 투명도 길(구간 경계에서 바로 바뀜). */
function showDuring(spans: [number, number][]) {
  const pts: Pt[] = [];
  for (const [a, b] of spans) {
    if (a <= 0) pts.push([0, 1]); else pts.push(...(pts.length ? [] : [[0, 0] as Pt]), [a - 0.01, 0], [a, 1]);
    if (b >= SULK_D) pts.push([SULK_D, 1]); else pts.push([b - 0.01, 1], [b, 0]);
  }
  if (pts[pts.length - 1][0] < SULK_D) pts.push([SULK_D, 0]);
  return track(pts, 'linear');
}

export default function ChatSulkFx({ id, who, mine, mood }: { id: string; who: '우댕' | '꼼이' | undefined; mine?: boolean; mood: SulkMood }) {
  const me: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const S = ((mine ? 140 : 180) / UP_H) * GROW[me];
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, BIG * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine]);

  const first: Pose = mood === 'angry' ? 'puff' : mood === 'sad' ? 'droop' : 'back';
  // 자세마다 보이는 구간. 삐짐은 처음부터 뒷모습이라 등 돌림이 첫 박자.
  const spans: Record<Pose, [number, number][]> = {
    puff: first === 'puff' ? [[0, TURN]] : [],
    droop: first === 'droop' ? [[0, TURN]] : [],
    back: first === 'back' ? [[0, FLAG], [HIDE, SULK_D]] : [[TURN, FLAG], [HIDE, SULK_D]],
    flag: [[FLAG, HIDE]],
  };
  // 몸 전체(모든 자세가 같이 탐): 퐁 나옴 → (감정 박자) → 홱 → 깃발 살랑 → 크게 → 숨김 흠칫.
  const turnAt = first === 'back' ? 0.12 : TURN;
  const pop = track([[0, 0.7], [0.14, 1.06], [0.28, 1], [SULK_D, 1]], 'easeOut');
  // 홱 — 가로로 납작했다 펴짐(뒤로 도는 느낌).
  const sx = track([[0, 1], [turnAt, 1], [turnAt + 0.06, 0.55], [turnAt + 0.16, 1.08], [turnAt + 0.28, 1],
    [HIDE, 1], [HIDE + 0.08, 1.1], [HIDE + 0.2, 0.97], [HIDE + 0.32, 1], [SULK_D, 1]], 'easeOut');
  const sy = track([[0, 1], [turnAt, 1], [turnAt + 0.06, 1.04], [turnAt + 0.16, 0.95], [turnAt + 0.28, 1],
    [HIDE, 1], [HIDE + 0.08, 0.86], [HIDE + 0.2, 1.04], [HIDE + 0.32, 1], [SULK_D, 1]], 'easeOut');
  // 감정 박자 + 깃발 흔들기(몸째 살랑 → 크게) + 숨길 때 깡충.
  const beat: Pt[] = mood === 'angry'
    ? [[0, 0], [0.32, 0], [0.38, 0.03], [0.46, 0], [0.62, 0], [0.68, 0.03], [0.76, 0]]   // 쿵 쿵
    : mood === 'sad'
      ? [[0, 0], [0.4, 0], [0.9, 0.02]]                                                // 축 내려앉음
      : [[0, 0], [0.12, 0], [0.2, -0.05], [0.32, 0]];                                   // 홱 하며 콩
  const y = track([...beat, [TURN, 0], [BIG, 0], [BIG + 0.15, -0.04], [BIG + 0.3, 0], [BIG + 0.45, -0.04], [BIG + 0.6, 0],
    [HIDE, 0], [HIDE + 0.1, -0.06], [HIDE + 0.24, 0], [SULK_D, 0]], 'easeInOut', S);
  const rot = track([[0, 0], ...(mood === 'sad' ? [[0.5, -3], [0.9, 2], [TURN, 0]] as Pt[] : [[TURN, 0]] as Pt[]),
    [FLAG, 0], [FLAG + 0.15, -2.5], [FLAG + 0.3, 2.5], [FLAG + 0.45, -2.5], [FLAG + 0.6, 2], [BIG, 0],
    [BIG + 0.12, -6], [BIG + 0.24, 6], [BIG + 0.36, -6], [BIG + 0.48, 6], [BIG + 0.6, -5], [HIDE, 0], [SULK_D, 0]]);
  // 속상: 축 — 세로로 살짝 내려앉음.
  const droopSy = track([[0, 1], [0.4, 1], [0.9, 0.95], [TURN, 0.95], [SULK_D, 0.95]], 'easeOut');
  // 화남: 머리에서 김 두 번.
  const headTop = (p: 'back' | 'puff') => -0.9 * S + HEAD[me][p] * S;
  const St = S * 0.42;
  const steam = (t0: number) => ({
    show: track([[0, 0], [t0, 0], [t0 + 0.1, 1], [t0 + 0.45, 1], [t0 + 0.65, 0], [SULK_D, 0]], 'linear'),
    sc: track([[0, 0.5], [t0, 0.5], [t0 + 0.3, 1], [t0 + 0.65, 1.15], [SULK_D, 1.15]], 'easeOut'),
    y: track([[0, 0], [t0, 0], [t0 + 0.65, -0.12], [SULK_D, -0.12]], 'easeOut', S),
  });
  const steams = mood === 'angry' ? [steam(0.3), steam(0.62)] : [];
  // 들킨 듯 숨길 때 땀 삐질.
  const Sw = S * 0.36;
  const swShow = track([[0, 0], [HIDE + 0.05, 0], [HIDE + 0.12, 1], [3.6, 1], [3.8, 0], [SULK_D, 0]], 'linear');
  const swY = track([[0, 0], [HIDE + 0.05, 0], [3.8, 0.06], [SULK_D, 0.06]], 'easeIn', S);
  const fade = track([[0, 0], [0.05, 1], [3.6, 1], [SULK_D, 0]], 'linear');

  return (
    <motion.div className="absolute" style={{ left: '50%', top: '64%', width: 0, height: 0, filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))' }}
      initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
      <motion.div style={square(S)} initial={{ scale: 0.7, scaleX: 1, scaleY: 1, y: 0, rotate: 0 }}
        animate={{ scale: pop.v, scaleX: sx.v, scaleY: sy.v, y: y.v, rotate: rot.v }}
        transition={{ scale: pop.tr, scaleX: sx.tr, scaleY: sy.tr, y: y.tr, rotate: rot.tr }}>
        {(['puff', 'droop', 'back', 'flag'] as const).filter((p) => spans[p].length).map((p) => {
          const show = showDuring(spans[p]);
          return (
            <motion.div key={p} className="absolute inset-0" style={{ transformOrigin: '50% 90%' }} initial={{ opacity: 0, scaleY: 1 }}
              animate={p === 'droop' ? { opacity: show.v, scaleY: droopSy.v } : { opacity: show.v }}
              transition={p === 'droop' ? { opacity: show.tr, scaleY: droopSy.tr } : { opacity: show.tr }}>
              <img {...imgProps(`sulk-${me}-${p}`)} />
            </motion.div>
          );
        })}
      </motion.div>
      {/* 화남 김 — 머리 오른쪽 위로 뿜뿜 */}
      {steams.map((s, i) => (
        <motion.div key={i} style={{ position: 'absolute', left: -0.02 * S, top: headTop('puff') - 0.78 * St, width: St, height: St, transformOrigin: '30% 80%' }}
          initial={{ opacity: 0, scale: 0.5, y: 0 }} animate={{ opacity: s.show.v, scale: s.sc.v, y: s.y.v }}
          transition={{ opacity: s.show.tr, scale: s.sc.tr, y: s.y.tr }}>
          <img {...imgProps('sulk-steam')} />
        </motion.div>
      ))}
      {/* 들킨 듯 땀 삐질 */}
      <motion.div style={{ position: 'absolute', left: 0.08 * S, top: headTop('back') - 0.12 * Sw, width: Sw, height: Sw }}
        initial={{ opacity: 0, y: 0 }} animate={{ opacity: swShow.v, y: swY.v }} transition={{ opacity: swShow.tr, y: swY.tr }}>
        <img {...imgProps('piggy-sweat')} />
      </motion.div>
    </motion.div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 자세가 바뀔 때 한 박자 빈다. */
export function usePreloadSulk() {
  React.useEffect(() => {
    SULK_SRCS.forEach((s) => { const im = new Image(); im.src = s; void im.decode?.().catch(() => {}); });
  }, []);
}
