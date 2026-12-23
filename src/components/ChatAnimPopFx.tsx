'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { tapHaptic } from '@/lib/nativeHaptics';

// 꼼톡 움짤 숨은 말 효과(lib/chatAnimPop) — 둘이 나오는 움짤 한 편이 화면 가운데 톡 떠서 처음부터 끝까지 한 번 재생되고 사라진다.
//   눈사람: 꼼이가 분홍 코 → 꿀됑 얼굴 눈사람 → 꿀됑 깜짝·멍, 꼼이 키득(6.7초)
//   찰떡: 볼 맞대다 쩍 → 쭉 늘어났다 뚝 → 다시 착, 콩가루(7.5초)
// 그림: Flow 영상 → art/emo-anim-1223/make_flow_anim.py → public/emo/fx/*-pop.webp(한 번만 재생 = webp loop 1, 꿀됑 서랍판은 반복).
// ⭐ 움짤은 같은 주소면 브라우저가 재생 위치를 이어서 쓸 수 있다 — 이야기가 중간부터 나오면 안 돼서, 파일을 한 번 받아 두고(blob)
//    뜰 때마다 새 blob 주소를 만들어 붙인다(새 주소 = 첫 장면부터). 받는 건 한 번뿐이다.
// 받는 쪽 크게(290)·결정적 순간에 톡 진동, 보낸 쪽 작게(230)·진동 없음 — 다른 말 효과와 같다.

export type AnimPopKind = 'snowman' | 'tteok';

const SRC: Record<AnimPopKind, string> = {
  snowman: '/emo/fx/snowman-pop.webp',
  tteok: '/emo/fx/tteok-pop.webp',
};
/** 움짤 길이(초) — 67·75장, 초당 10장. */
const PLAY: Record<AnimPopKind, number> = { snowman: 6.7, tteok: 7.5 };
/** 톡 진동 — 꿀됑이 깜짝 놀라는 순간 · 떡이 끊겨 다시 착 붙는 순간. */
const BUMP: Record<AnimPopKind, number> = { snowman: 1.75, tteok: 6.1 };
const IN = 0.3;
const OUT = 0.45;
export const ANIM_POP_MS: Record<AnimPopKind, number> = {
  snowman: Math.round((PLAY.snowman + OUT + 0.1) * 1000),
  tteok: Math.round((PLAY.tteok + OUT + 0.1) * 1000),
};
/** 이야기가 끝날 때까지 다른 말 효과(ㅋㅋ 답장 등)에 안 끊긴다. */
export const ANIM_POP_GUARD_MS: Record<AnimPopKind, number> = {
  snowman: Math.round(PLAY.snowman * 1000),
  tteok: Math.round(PLAY.tteok * 1000),
};

const blobs = new Map<string, Promise<Blob | null>>();
function getBlob(src: string): Promise<Blob | null> {
  let p = blobs.get(src);
  if (!p) {
    p = fetch(src).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
    blobs.set(src, p);
  }
  return p;
}

export default function ChatAnimPopFx({ id, kind, mine }: { id: string; kind: AnimPopKind; mine?: boolean }) {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    let made: string | null = null;
    void getBlob(SRC[kind]).then((b) => {
      if (!alive) return;
      if (b) { made = URL.createObjectURL(b); setUrl(made); } else setUrl(`${SRC[kind]}?p=${encodeURIComponent(id)}`);
    });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [id, kind]);
  React.useEffect(() => {
    if (mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, BUMP[kind] * 1000);
    return () => window.clearTimeout(t);
  }, [id, kind, mine]);

  const D = ANIM_POP_MS[kind] / 1000;
  const size = mine ? 230 : 290;
  return (
    <motion.div className="absolute" style={{ left: '50%', top: '56%', width: 0, height: 0 }}
      initial={{ opacity: 0, scale: 0.82 }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0.82, 1.04, 1, 1] }}
      transition={{
        opacity: { duration: D, times: [0, IN / D, PLAY[kind] / D, (PLAY[kind] + OUT) / D], ease: 'linear' },
        scale: { duration: D, times: [0, IN / D, (IN + 0.18) / D, 1], ease: 'easeOut' },
      }}>
      <div style={{ position: 'absolute', left: -size / 2, top: -size / 2, width: size, height: size }}>
        {url && <img src={url} alt="" draggable={false} className="w-full h-full select-none" />}
      </div>
    </motion.div>
  );
}

/** 꼼톡을 열면 조금 쉬었다가(다른 효과 그림 다음) 두 편을 받아 둔다 — 효과가 뜰 때 첫 장면부터 바로 나오게. */
export function usePreloadAnimPop() {
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      void getBlob(SRC.snowman).then(() => getBlob(SRC.tteok));
    }, 6000);
    return () => window.clearTimeout(t);
  }, []);
}
