'use client';

import React from 'react';
import { preloadFx } from '@/lib/fxPreload';
import { motion } from 'framer-motion';
import type { PeekVariant } from '@/lib/chatPeek';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 「빼꼼」·「뭐해?」 — 보낸 사람 캐릭터(우댕 = 꿀됑, 꼼이 = 꼼이)가 문 뒤·커튼 틈·상자 안 중 한 곳에 숨어 있다가
//   조심스럽게 내다보고 → 물음표 → 들킨 듯 쏙(2.4초). 12/18 우댕, GPT 회의 art/chat-effects/gpt-1218-ppaekkom-answer.md.
// 그림: 젠스파크 Q(art/genspark/Q, 우댕 12/18 「OK 넣어」) → public/emo/fx/peek-*.webp.
//   캐릭터는 몸 전체 그림이고, 문·커튼·상자 앞판을 그 위에 겹쳐 가린다. 문틀·커튼 자락을 쥔 앞발만 소품 위에 한 번 더 그린다(같은 그림을 잘라서).
// 자리는 모두 「무대 단위」(젠스파크 원본 1024px 기준) — 화면에선 u 를 곱한다. 그림은 각자 테두리까지 잘라 저장했다.
//   좌표 계산은 art/genspark/Q 미리보기 때 쓴 것과 같다(캐릭터 크기: 문 0.95 · 커튼 1 · 상자 0.92).
// 받는 쪽 크게(캐릭터 키 180)·발견하는 순간 톡 진동 한 번, 보낸 쪽 작게(140)·진동 없음 — 까꿍과 같다.

type Rect = readonly [number, number, number, number]; // x, y, 너비, 높이
type Who = 'kkul' | 'kkomi';

export const PPAEK_D = 2.4;
/** 효과가 끝나기까지(ChatPanel 이 이 뒤에 effect 를 null 로) */
export const PPAEK_MS = 2500;
/** 숨기 시작할 때까지는 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const PPAEK_GUARD_MS = 1800;

const DOOR: Record<Who, { W: number; H: number; charH: number; char: Rect; door: Rect; paw: Rect; q: Rect; hide: number }> = {
  kkul: { W: 1074.5, H: 1482, charH: 896.8, char: [22, 580.2, 580.4, 897.8], door: [564.5, 10, 510, 1472], paw: [492.3, 884.2, 95, 152.9], q: [10, 430.2, 146.2, 232.6], hide: 554.5 },
  kkomi: { W: 1040.2, H: 1482, charH: 845.5, char: [23.8, 631.5, 569, 846.4], door: [530.2, 10, 510, 1472], paw: [458, 757.9, 95, 160], q: [10, 481.5, 146.2, 232.6], hide: 518.4 },
};
// 꼼이는 앞발을 얼굴 옆에 든 자세라 앞발 칸을 커튼 위에 겹치면 귀·리본까지 커튼 천을 뚫고 나온 것처럼 보였다
//   (우댕 12/20 「꼼이 손이 커튼을 뚫고 나와」) → 꼼이는 앞발 겹을 안 씀(paw null). 커튼 가장자리 뒤에서 잡고 내다보는 모양이 된다.
const CURTAIN: Record<Who, { W: number; H: number; charH: number; char: Rect; left: Rect; right: Rect; paw: Rect | null; q: Rect }> = {
  kkul: { W: 1062, H: 1511, charH: 940, char: [146.6, 570, 509, 941], left: [0, 0, 522, 1299], right: [502, 0, 522, 1299], paw: [146.6, 737, 110, 308], q: [590, 610, 137.1, 218.1] },
  kkomi: { W: 1062, H: 1511, charH: 919, char: [84.1, 591, 537, 920], left: [0, 0, 522, 1299], right: [502, 0, 522, 1299], paw: null, q: [590, 631, 137.1, 218.1] },
};
const CURTAIN_OPEN = 0.37;   // 왼쪽 폭을 이만큼 걷는다(왼쪽 끝을 잡고 접히듯)
const CURTAIN_RIGHT = 38;    // 오른쪽 폭은 살짝 밀린다
const BOX: Record<Who, { W: number; H: number; charH: number; char: Rect; back: Rect; front: Rect; lid: Rect; q: Rect; hide: number; head: number }> = {
  kkul: { W: 858, H: 1126, charH: 886.9, char: [52.3, 268.9, 541, 887.8], back: [8, 628, 652, 153], front: [6, 781, 656, 345], lid: [-4, 588, 672, 200], q: [600, 378.9, 114.2, 181.8], hide: 522.1, head: 239.5 },
  kkomi: { W: 858, H: 1126, charH: 841.8, char: [72.6, 262.2, 510.6, 842.7], back: [8, 628, 652, 153], front: [6, 781, 656, 345], lid: [-4, 588, 672, 200], q: [600, 372.2, 114.2, 181.8], hide: 528.8, head: 227.3 },
};
const LID_OPEN = { x: 170, y: -500, rotate: 14 };

const src = (name: string) => `/emo/fx/peek-${name}.webp`;
export const PEEK_SRCS = [
  ...(['kkul', 'kkomi'] as const).flatMap((w) => ['door', 'curtain', 'box'].map((v) => src(`${w}-${v}`))),
  ...['prop-door', 'prop-curtain-left', 'prop-curtain-right', 'prop-box-back', 'prop-box-front', 'prop-box-lid', 'mark-question', 'mark-sparkle'].map(src),
];

type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
type Pt = [number, number];
/** [초, 값] 점들 → framer 값 배열 + 전환(times 0→1). 구간마다 ease 를 따로 줄 수 있다. */
function track(pts: Pt[], ease: Ease | Ease[] = 'easeInOut', k = 1) {
  return { v: pts.map((p) => p[1] * k), tr: { duration: PPAEK_D, times: pts.map((p) => p[0] / PPAEK_D), ease } };
}
type Track = ReturnType<typeof track>;

const at = (r: Rect, u: number): React.CSSProperties => ({ position: 'absolute', left: r[0] * u, top: r[1] * u, width: r[2] * u, height: r[3] * u });
const img = (name: string) => ({ src: src(name), alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });

/** 캐릭터 한 장 — 움직임은 x·y·rotate(발밑 가운데 축). paw 를 주면 그 네모만 보이는 조각(소품 위에 겹치는 앞발). */
function CharLayer({ name, r, u, x, y, rot, paw, show }: {
  name: string; r: Rect; u: number; x?: Track; y?: Track; rot?: Track; paw?: Rect; show?: Track;
}) {
  const clip = paw
    ? `inset(${Math.max(0, paw[1] - r[1]) * u}px ${Math.max(0, r[0] + r[2] - (paw[0] + paw[2])) * u}px ${Math.max(0, r[1] + r[3] - (paw[1] + paw[3])) * u}px ${Math.max(0, paw[0] - r[0]) * u}px)`
    : undefined;
  const animate: Record<string, number[]> = {};
  const transition: Record<string, Track['tr']> = {};
  if (x) { animate.x = x.v; transition.x = x.tr; }
  if (y) { animate.y = y.v; transition.y = y.tr; }
  if (rot) { animate.rotate = rot.v; transition.rotate = rot.tr; }
  if (show) { animate.opacity = show.v; transition.opacity = show.tr; }
  return (
    <motion.div style={{ ...at(r, u), transformOrigin: '50% 100%', clipPath: clip, WebkitClipPath: clip }}
      initial={{ x: x?.v[0] ?? 0, y: y?.v[0] ?? 0, rotate: rot?.v[0] ?? 0, opacity: show?.v[0] ?? 1 }}
      animate={animate} transition={transition}>
      <img {...img(name)} />
    </motion.div>
  );
}

/** 물음표 통 + 반짝 — from 초에 떠서 1.75초부터 사라진다. */
function Marks({ q, u, from }: { q: Rect; u: number; from: number }) {
  const op = (d: number) => track([[0, 0], [from + d, 0], [from + d + 0.08, 1], [1.75, 1], [1.88, 0], [PPAEK_D, 0]], 'linear');
  const sc = (d: number) => track([[0, 0.3], [from + d, 0.3], [from + d + 0.12, 1.2], [from + d + 0.22, 1], [PPAEK_D, 1]], 'easeOut');
  const fl = track([[0, 0], [from, 0], [1.75, -8], [PPAEK_D, -8]], 'easeOut', u * 4);
  const sw = q[2] * 0.95;
  const sp: Rect = [q[0] + q[2] * 0.78, q[1] - sw * 0.35, sw, sw * 1.08];
  return (
    <>
      {([[q, 'mark-question', 0], [sp, 'mark-sparkle', 0.08]] as const).map(([r, name, d]) => {
        const o = op(d); const s = sc(d);
        return (
          <motion.div key={name} style={{ ...at(r, u), transformOrigin: '30% 90%' }}
            initial={{ opacity: 0, scale: 0.3, y: 0 }}
            animate={{ opacity: o.v, scale: s.v, y: fl.v }} transition={{ opacity: o.tr, scale: s.tr, y: fl.tr }}>
            <img {...img(name)} />
          </motion.div>
        );
      })}
    </>
  );
}

/** 문틈 살핌 — 문이 달그락 → 더듬이·리본 끝이 먼저 → 문틀 잡고 얼굴 → 좌우 두리번·물음표 → 쏙, 문 덜컹. */
function DoorPeek({ who, u }: { who: Who; u: number }) {
  const g = DOOR[who];
  const ch = `${who}-door`;
  const x = track([[0, g.hide], [0.15, g.hide], [0.4, g.hide - 70], [0.55, g.hide - 70], [1.05, 0], [1.15, -14], [1.75, -14], [1.95, g.hide], [PPAEK_D, g.hide]],
    ['linear', 'easeOut', 'linear', 'easeOut', 'easeOut', 'linear', 'easeIn', 'linear'], u);
  const rot = track([[0, 0], [1.15, 0], [1.3, -4], [1.45, 4], [1.6, -3], [1.75, 0], [PPAEK_D, 0]]);
  const pawShow = track([[0, 0], [1.04, 0], [1.06, 1], [1.75, 1], [1.77, 0], [PPAEK_D, 0]], 'linear');
  const doorX = track([[0, 0], [0.1, 4], [0.2, -3], [0.3, 2], [0.4, 0], [1.95, 0], [2.0, 6], [2.08, -4], [2.16, 2], [2.24, 0], [PPAEK_D, 0]], 'easeInOut', u);
  return (
    <>
      <CharLayer name={ch} r={g.char} u={u} x={x} rot={rot} />
      <motion.div style={at(g.door, u)} initial={{ x: 0 }} animate={{ x: doorX.v }} transition={{ x: doorX.tr }}><img {...img('prop-door')} /></motion.div>
      <CharLayer name={ch} r={g.char} u={u} x={x} rot={rot} paw={g.paw} show={pawShow} />
      <Marks q={g.q} u={u} from={1.15} />
    </>
  );
}

/** 커튼 몰래보기 — 커튼 밑 발끝이 꼼지락 → 앞발로 자락을 걷고 얼굴 → 갸웃·물음표 → 놓고 쏙, 발끝이 옆으로 도망. */
function CurtainPeek({ who, u }: { who: Who; u: number }) {
  const g = CURTAIN[who];
  const ch = `${who}-curtain`;
  const y = track([[0, 0], [0.1, -10], [0.2, 0], [0.3, -10], [0.4, 0], [PPAEK_D, 0]], 'easeInOut', u);
  const x = track([[0, 0], [1.92, 0], [2.3, 260], [PPAEK_D, 260]], ['linear', 'easeIn', 'linear'], u);
  const rot = track([[0, 0], [1.15, 0], [1.3, -6], [1.6, -6], [1.75, 0], [PPAEK_D, 0]]);
  const pawShow = track([[0, 0], [1.0, 0], [1.05, 1], [1.75, 1], [1.77, 0], [PPAEK_D, 0]], 'linear');
  const leftSx = track([[0, 1], [0.12, 0.97], [0.24, 1], [0.36, 0.97], [0.48, 1], [1.05, CURTAIN_OPEN], [1.75, CURTAIN_OPEN], [1.92, 1.03], [2.0, 1], [PPAEK_D, 1]],
    ['easeInOut', 'easeInOut', 'easeInOut', 'easeInOut', 'easeOut', 'linear', 'easeIn', 'easeOut', 'linear']);
  const rightX = track([[0, 0], [0.48, 0], [1.05, CURTAIN_RIGHT], [1.75, CURTAIN_RIGHT], [1.92, 0], [PPAEK_D, 0]], ['linear', 'easeOut', 'linear', 'easeIn', 'linear'], u);
  return (
    <>
      <CharLayer name={ch} r={g.char} u={u} x={x} y={y} rot={rot} />
      <motion.div style={{ ...at(g.left, u), transformOrigin: '0% 50%' }} initial={{ scaleX: 1 }} animate={{ scaleX: leftSx.v }} transition={{ scaleX: leftSx.tr }}>
        <img {...img('prop-curtain-left')} />
      </motion.div>
      <motion.div style={at(g.right, u)} initial={{ x: 0 }} animate={{ x: rightX.v }} transition={{ x: rightX.tr }}><img {...img('prop-curtain-right')} /></motion.div>
      {g.paw && <CharLayer name={ch} r={g.char} u={u} x={x} y={y} rot={rot} paw={g.paw} show={pawShow} />}
      <Marks q={g.q} u={u} from={1.15} />
    </>
  );
}

/** 상자 수색 — 상자·뚜껑이 두 번 들썩 → 뚜껑 열리고 얼굴만 올라와 두리번 → 퐁 상반신·물음표 → 쏙, 뚜껑 통. */
function BoxPeek({ who, u }: { who: Who; u: number }) {
  const g = BOX[who];
  const jig = track([[0, 0], [0.1, -6], [0.2, 0], [0.3, -6], [0.4, 0], [PPAEK_D, 0]], 'easeInOut', u);
  const y = track([[0, g.hide], [0.5, g.hide], [1.0, g.head], [1.15, g.head], [1.28, -20], [1.4, 0], [1.75, 0], [1.92, g.hide], [PPAEK_D, g.hide]],
    ['linear', 'easeOut', 'linear', 'easeOut', 'easeInOut', 'linear', 'easeIn', 'linear'], u);
  const rot = track([[0, 0], [0.6, 0], [0.75, -6], [0.9, 6], [1.05, 0], [PPAEK_D, 0]]);
  const lidX = track([[0, 0], [0.45, 0], [0.75, LID_OPEN.x], [1.85, LID_OPEN.x], [2.05, 0], [PPAEK_D, 0]], ['linear', 'easeOut', 'linear', 'easeIn', 'linear'], u);
  const lidY = track([[0, 0], [0.1, -16], [0.2, 0], [0.3, -16], [0.4, 0], [0.45, 0], [0.75, LID_OPEN.y], [1.85, LID_OPEN.y], [2.05, 0], [2.15, -12], [2.25, 0], [PPAEK_D, 0]],
    ['easeOut', 'easeIn', 'easeOut', 'easeIn', 'linear', 'easeOut', 'linear', 'easeIn', 'easeOut', 'easeIn', 'linear'], u);
  const lidR = track([[0, 0], [0.45, 0], [0.75, LID_OPEN.rotate], [1.85, LID_OPEN.rotate], [2.05, 0], [PPAEK_D, 0]], ['linear', 'easeOut', 'linear', 'easeIn', 'linear']);
  return (
    <>
      <motion.div style={at(g.back, u)} initial={{ y: 0 }} animate={{ y: jig.v }} transition={{ y: jig.tr }}><img {...img('prop-box-back')} /></motion.div>
      <CharLayer name={`${who}-box`} r={g.char} u={u} y={y} rot={rot} />
      <motion.div style={at(g.front, u)} initial={{ y: 0 }} animate={{ y: jig.v }} transition={{ y: jig.tr }}><img {...img('prop-box-front')} /></motion.div>
      <motion.div style={at(g.lid, u)} initial={{ x: 0, y: 0, rotate: 0 }}
        animate={{ x: lidX.v, y: lidY.v, rotate: lidR.v }} transition={{ x: lidX.tr, y: lidY.tr, rotate: lidR.tr }}>
        <img {...img('prop-box-lid')} />
      </motion.div>
      <Marks q={g.q} u={u} from={1.28} />
    </>
  );
}

const FX_SHADOW = 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))';

export default function ChatPeekFx({ id, who, variant, mine }: { id: string; who: '우댕' | '꼼이' | undefined; variant: PeekVariant; mine?: boolean }) {
  const w: Who = who === '꼼이' ? 'kkomi' : 'kkul';
  const g = variant === 'door' ? DOOR[w] : variant === 'curtain' ? CURTAIN[w] : BOX[w];
  // 캐릭터 키 기준 — 상자는 배 아래가 가려져서 1.3배
  const u = ((mine ? 140 : 180) / g.charH) * (variant === 'box' ? 1.3 : 1);
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, (variant === 'box' ? 1.28 : 1.15) * 1000);
    return () => window.clearTimeout(t);
  }, [id, mine, variant]);
  const W = g.W * u, H = g.H * u;
  const fade = track([[0, 0], [0.12, 1], [2.2, 1], [PPAEK_D, 0]], 'linear');
  return (
    <div className="absolute" style={{ left: '50%', top: '46%', width: 0, height: 0 }}>
      {/* ⚠️ 무대에 폭을 꼭 준다 — 폭 0 상자면 img 의 max-width:100% 에 눌려 그림이 사라진다. overflow 로 문 오른쪽·상자 바닥 밖을 자른다. */}
      <motion.div className="absolute overflow-hidden" style={{ left: -W / 2, top: -H / 2, width: W, height: H, filter: FX_SHADOW }}
        initial={{ opacity: 0 }} animate={{ opacity: fade.v }} transition={{ opacity: fade.tr }}>
        {variant === 'door' ? <DoorPeek who={w} u={u} /> : variant === 'curtain' ? <CurtainPeek who={w} u={u} /> : <BoxPeek who={w} u={u} />}
      </motion.div>
    </div>
  );
}

/** 그림을 채팅을 열 때 미리 풀어 둔다 — 늦게 뜨면 첫 0.4초(달그락)가 빈다. */
export function usePreloadPeek() {
  React.useEffect(() => {
    preloadFx(PEEK_SRCS);
  }, []);
}
