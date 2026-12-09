'use client';
// 잔잔히 내리는 눈 — 진짜 눈 오는 날·크리스마스에만(lib/snowNow). 손가락은 그대로 통과(pointer-events-none).
// fixed: 앱 모든 화면 위(SnowEverywhere, z-65 — 꼼톡 창 z-60 보다 위, 홈 이모티콘 바 z-40 위).
// 무게: 그림 파일 없이 동그란 점 52개 + CSS 움직임만. 열 때부터 이미 내리고 있게 시작 시점을 흩뜨린다.
// 멀고 가까움(depth): 먼 송이는 작고 느리고 옅게, 가까운 송이는 크고 빠르고 살짝 번지게 — 결정 모양 대신 보송한 솜.

import { useMemo } from 'react';
import { SNOW_FLAKE_BG, SNOW_FLAKE_SHADOW } from './ChatEffectLayer';

function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

export default function ChatSnowfall({ fixed = false }: { fixed?: boolean }) {
  const flakes = useMemo(() => {
    const r = rng(20261210);
    return Array.from({ length: 52 }, (_, i) => {
      const depth = Math.pow(r(), 1.6);              // 0 먼 쪽 … 1 코앞
      const dur = 15 - depth * 7 + r() * 3;           // 8~18초에 화면을 다 내려옴
      return {
        id: i,
        left: r() * 100,
        size: 4 + depth * 8,
        dur,
        delay: -r() * dur,                            // 이미 내리는 중
        sway: 10 + depth * 22,
        swayDur: 3 + r() * 3,
        opacity: 0.75 + depth * 0.25,
        blur: depth > 0.75,
      };
    });
  }, []);

  return (
    <div className={`kkom-snowfall pointer-events-none inset-0 overflow-hidden ${fixed ? 'fixed z-[65]' : 'absolute z-[64]'}`} aria-hidden>
      {flakes.map((f) => (
        <span key={f.id} className="kkom-snow-fall absolute top-0"
          style={{ left: `${f.left}%`, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }}>
          <span className="kkom-snow-sway block"
            style={{
              width: f.size, height: f.size, borderRadius: '50%', background: SNOW_FLAKE_BG, opacity: f.opacity, boxShadow: SNOW_FLAKE_SHADOW,
              filter: f.blur ? 'blur(1px)' : undefined,
              ['--sway' as string]: `${f.sway}px`, animationDuration: `${f.swayDur}s`, animationDelay: `${f.delay}s`,
            }} />
        </span>
      ))}
      <style>{`
        .kkom-snow-fall { animation-name: kkomSnowFall; animation-timing-function: linear; animation-iteration-count: infinite; will-change: transform; }
        .kkom-snow-sway { animation-name: kkomSnowSway; animation-timing-function: ease-in-out; animation-iteration-count: infinite; animation-direction: alternate; }
        @keyframes kkomSnowFall { from { transform: translate3d(0, -24px, 0); } to { transform: translate3d(0, 110vh, 0); } }
        @keyframes kkomSnowSway { from { transform: translate3d(calc(var(--sway) * -1), 0, 0); } to { transform: translate3d(var(--sway), 0, 0); } }
        @media (prefers-reduced-motion: reduce) { .kkom-snowfall { display: none; } }
      `}</style>
    </div>
  );
}
