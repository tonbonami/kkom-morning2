'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import type { ChatEffectKind, LaughLevel } from '@/lib/chatEffect';
import type { ArriveWho } from '@/lib/chatArrive';
import { xmasGiftsOpen } from '@/lib/chatXmasGift';
import { tapHaptic } from '@/lib/nativeHaptics';
import { preloadFx } from '@/lib/fxPreload';
import ChatPeekFx, { PPAEK_GUARD_MS, PPAEK_MS, usePreloadPeek } from './ChatPeekFx';
import ChatHugFx, { HUG_GUARD_MS, HUG_MS, usePreloadHug } from './ChatHugFx';
import ChatPatFx, { PAT_GUARD_MS, PAT_MS, usePreloadPat } from './ChatPatFx';
import ChatCuteFx, { CUTE_GUARD_MS, CUTE_MS, usePreloadCute } from './ChatCuteFx';
import ChatMissFx, { MISS_GUARD_MS, MISS_MS, usePreloadMiss } from './ChatMissFx';
import ChatSulkFx, { SULK_GUARD_MS, SULK_MS, usePreloadSulk } from './ChatSulkFx';
import type { SulkMood } from '@/lib/chatSulk';
import ChatExcitedFx, { EXCITED_GUARD_MS, EXCITED_MS, usePreloadExcited } from './ChatExcitedFx';
import ChatPuppyFx, { PUPPY_GUARD_MS, PUPPY_MS, usePreloadPuppy } from './ChatPuppyFx';
import ChatHeheFx, { HEHE_GUARD_MS, HEHE_MS, usePreloadHehe } from './ChatHeheFx';
import ChatTickleFx, { TICKLE_GUARD_MS, TICKLE_MS, usePreloadTickle } from './ChatTickleFx';
import ChatDoriFx, { DORI_GUARD_MS, DORI_MS, usePreloadDori } from './ChatDoriFx';
import ChatColdFx, { COLD_GUARD_MS, COLD_MS, usePreloadCold } from './ChatColdFx';
import ChatAnimPopFx, { ANIM_POP_GUARD_MS, ANIM_POP_MS, usePreloadAnimPop } from './ChatAnimPopFx';
import type { PeekVariant } from '@/lib/chatPeek';

// 메시지 효과 — 특정 말이 오면 화면에 잠깐 장식이 지나간다.
//   2026-12-09 우댕 「가루 막 올라가는 거 좀 더 예쁜 걸로. 사랑해 하면 꽃가루, ㅋㅋ 하면 꼼이랑 꿀됑이 좌우에서 튀어나와 웃었다가 사라지게」
//   → 이모지 대신 그림: love 꽃잎 흩날림 · laugh 꿀됑(왼쪽)·꼼이(오른쪽) 깔깔 · party 색종이 · snow 눈송이 · kiss 둘 뽀뽀 그림 + 하트.
//   ⚠️ 버벅이면 안 된다 — 조각 수는 30개 안팎, transform·opacity 만 움직인다.
//   어떤 말에 어떤 효과인지는 lib/chatEffect.ts(effectFor) 한 곳.
export type { ChatEffectKind };
/** 효과 종류 — 사이담과 같이 쓰는 말 효과(ChatEffectKind) + 꼼모닝에만 있는 「꿀됑온다·꼼이온다」(arrive, lib/chatArrive)·「빼꼼·뭐해?」(ppaekkom, lib/chatPeek). */
export type FxKind = ChatEffectKind | 'arrive' | 'ppaekkom' | 'hug' | 'pat' | 'cute' | 'miss' | 'sulk' | 'excited' | 'puppy' | 'hehe' | 'tickle' | 'dori' | 'cold' | 'snowman' | 'tteok';
export interface ChatEffect {
  id: string;
  kind: FxKind;
  /** 웃음 세기(lib/chatEffect laughLevel) — 1 한 명만 작게 · 2 둘 · 3 둘 크게. 없으면 2. */
  level?: LaughLevel;
  /** 보낸 사람 — 웃음 세기 1 일 때 그 사람 캐릭터만 나온다(우댕 = 꿀됑 왼쪽, 꼼이 = 꼼이 오른쪽). */
  who?: '우댕' | '꼼이';
  /** 판 — 웃음 peek·bounce, 크리스마스 santa·rudolph·snowman·tree(lib/chatEffect pickVariant·xmasVariant), 달려오기 kkul·kkomi(말에 적힌 캐릭터), 빼꼼 door·curtain·box, 삐짐 sulk·angry·sad(첫 박자 감정). */
  variant?: string;
  /** 내가 보낸 말인지 — 까꿍은 받는 쪽만 크게(200)·진동, 보낸 쪽은 작게(130)·진동 없음. */
  mine?: boolean;
}

/** 효과가 끝나기까지(이 뒤에 ChatPanel 이 effect 를 null 로). */
export const EFFECT_MS: Record<ChatEffectKind, number> = { love: 4200, laugh: 2900, party: 3600, snow: 5200, kiss: 3300, xmas: 3400, peekaboo: 2300, rain: 10000 };
export const effectMs = (e: ChatEffect) => (e.kind === 'arrive' ? ARRIVE_D[e.variant === 'kkomi' ? 'kkomi' : 'kkul'] * 1000
  : e.kind === 'ppaekkom' ? PPAEK_MS
  : e.kind === 'hug' ? HUG_MS
  : e.kind === 'pat' ? PAT_MS
  : e.kind === 'cute' ? CUTE_MS
  : e.kind === 'miss' ? MISS_MS
  : e.kind === 'sulk' ? SULK_MS
  : e.kind === 'excited' ? EXCITED_MS
  : e.kind === 'puppy' ? PUPPY_MS
  : e.kind === 'hehe' ? HEHE_MS
  : e.kind === 'tickle' ? TICKLE_MS
  : e.kind === 'dori' ? DORI_MS
  : e.kind === 'cold' ? COLD_MS
  : e.kind === 'snowman' || e.kind === 'tteok' ? ANIM_POP_MS[e.kind]
  : e.kind === 'laugh' && e.level === 1 ? 2000 : isXmasGifts(e) ? GIFT_D * 1000 : EFFECT_MS[e.kind]);
/** 이 시간 동안은 다른 말 효과가 와도 바꾸지 않는다 — 꿀됑 쿵·주르륵, 꼼이 톡톡, 선물 펑을 답장(ㅋㅋ)이 끊지 않게. */
export const effectGuardMs = (e: ChatEffect) => (e.kind === 'arrive' ? ARRIVE_GUARD_MS[e.variant === 'kkomi' ? 'kkomi' : 'kkul'] : e.kind === 'ppaekkom' ? PPAEK_GUARD_MS
  : e.kind === 'hug' ? HUG_GUARD_MS
  : e.kind === 'pat' ? PAT_GUARD_MS
  : e.kind === 'cute' ? CUTE_GUARD_MS
  : e.kind === 'miss' ? MISS_GUARD_MS
  : e.kind === 'sulk' ? SULK_GUARD_MS
  : e.kind === 'excited' ? EXCITED_GUARD_MS
  : e.kind === 'puppy' ? PUPPY_GUARD_MS
  : e.kind === 'hehe' ? HEHE_GUARD_MS
  : e.kind === 'tickle' ? TICKLE_GUARD_MS
  : e.kind === 'dori' ? DORI_GUARD_MS
  : e.kind === 'cold' ? COLD_GUARD_MS
  : e.kind === 'snowman' || e.kind === 'tteok' ? ANIM_POP_GUARD_MS[e.kind]
  : isXmasGifts(e) ? XMAS_GIFTS_GUARD_MS : 0);

/** 크리스마스 「트리 옆 선물 열기」(12/11 우댕, GPT 회의 art/chat-effects/gpt-1211-xmas-gifts-answer.md) — 판 이름 'gifts'.
 *  12/12 우댕 「크리스마스는 22일부터 열자. "크리스마스" "메리크리스마스" "메리 크리스마스" 라고 하면 나오게」
 *  → 언제·어떤 말에 뜨는지는 lib/chatXmasGift(12/22 아침 6시부터 인사말). 그림 public/emo/fx/xmas-{give|open|wow}-{kkul|kkomi}.webp · xmas-gift-base/lid.webp.
 *  트리 판(tree)은 예전처럼 트리 + 금별. */
const GIFT_D = 5.2;
/** 이 효과가 선물 열기 장면인지 — ChatPanel 이 앞 2.2초를 다른 효과에 안 끊기게 지킬 때도 쓴다. */
export const isXmasGifts = (e: ChatEffect) => e.kind === 'xmas' && e.variant === 'gifts';
/** 선물이 열려 반응이 끝나는 때 — 이때까지는 다른 말 효과가 와도 바꾸지 않는다. */
export const XMAS_GIFTS_GUARD_MS = 2200;

/** 꿀됑온다·꼼이온다(12/11 우댕, GPT 회의 art/chat-effects/gpt-1211-coming-answer.md) — 말에 적힌 캐릭터가 달려온다.
 *  ⚠️ 젠스파크 O 그림(public/emo/fx/arrive-{kkul|kkomi}-*.webp)이 우댕 OK 받으면 그 캐릭터만 true. 꿀됑 먼저. */
export const ARRIVE_READY: Record<ArriveWho, boolean> = { kkul: true, kkomi: true };
const ARRIVE_D: Record<ArriveWho, number> = { kkul: 5.6, kkomi: 5.2 };
const ARRIVE_GUARD_MS: Record<ArriveWho, number> = { kkul: 4700, kkomi: 4300 };

// 같은 메시지면 늘 같은 모양(다시 그려도 튀지 않게) — id 로 씨앗을 만든 의사 난수.
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
}

const PETAL_COLORS = ['#F9C5D1', '#F4A7B9', '#FBD3DF', '#FFE1EA', '#F7B6C8', '#FDE8EF'];
const CONFETTI_COLORS = ['#F7B6C8', '#FFD66B', '#A8D8F0', '#C9B6F2', '#B5E3C4', '#FFB38A'];

function Petal({ color, size }: { color: string; size: number }) {
  // 벚꽃 꽃잎 — 끝이 살짝 갈라진 물방울 모양 + 가운데 옅은 결
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 20 23" aria-hidden>
      <path d="M10 22 C3 17 0 11 2 6 C3.5 2.5 6.5 1 8.6 3.2 L10 4.8 L11.4 3.2 C13.5 1 16.5 2.5 18 6 C20 11 17 17 10 22 Z" fill={color} />
      <path d="M10 20 C9 15 9.2 10 10 6.5" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="0.9" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Heart({ color, size }: { color: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 22" aria-hidden>
      <path d="M12 21 C5 15.5 1 11.6 1 7 C1 3.7 3.6 1 6.8 1 C9 1 10.8 2.2 12 4 C13.2 2.2 15 1 17.2 1 C20.4 1 23 3.7 23 7 C23 11.6 19 15.5 12 21 Z" fill={color} />
      <ellipse cx="7" cy="6.2" rx="2.4" ry="1.5" fill="#FFFFFF" opacity="0.5" transform="rotate(-25 7 6.2)" />
    </svg>
  );
}

/** 보송한 눈송이 — 우댕 12/10 「결정이 떨어지던데 좀 더 리얼하게」. 진짜 눈은 결정 모양이 안 보이고 동그란 솜뭉치라
 *  흰 속 + 옅은 하늘빛 가장자리(크림 바탕에서도 보이게)로 그린다. 가까운 큰 송이는 살짝 번지게(soft). */
export const SNOW_FLAKE_BG = 'radial-gradient(circle, #FFFFFF 0 48%, rgba(250,252,255,0.96) 58%, rgba(205,221,240,0.85) 72%, rgba(160,186,216,0.4) 86%, rgba(160,186,216,0) 100%)';
/** 크림 바탕에서도 보이게 — 아주 옅은 차가운 그늘 */
export const SNOW_FLAKE_SHADOW = '0 0 0 0.5px rgba(140,168,202,0.35), 0 1px 3px rgba(80,110,150,0.3)';
function SoftFlake({ size, soft }: { size: number; soft?: boolean }) {
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', background: SNOW_FLAKE_BG, boxShadow: SNOW_FLAKE_SHADOW, filter: soft ? 'blur(1px)' : undefined }} />
  );
}

/** 눈덩이 — 꾹 뭉친 공. 위 왼쪽 빛, 아래 오른쪽 그늘, 겉에 눈 알갱이 몇. */
function SnowballArt() {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id="sbBody" cx="38%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#F4F8FC" />
          <stop offset="85%" stopColor="#D9E5F1" />
          <stop offset="100%" stopColor="#C3D3E5" />
        </radialGradient>
      </defs>
      <ellipse cx="62" cy="108" rx="34" ry="6" fill="rgba(80,100,130,0.12)" />
      <path d="M60 8 C84 7 108 25 110 52 C113 80 95 108 64 111 C34 114 10 94 9 64 C8 34 30 9 60 8 Z" fill="url(#sbBody)" stroke="rgba(140,165,198,0.55)" strokeWidth="1.6" />
      {[[34, 40, 4], [74, 30, 3], [86, 70, 5], [48, 82, 3.5], [66, 56, 2.5], [28, 66, 3]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? 'rgba(205,220,236,0.75)' : 'rgba(255,255,255,0.95)'} />
      ))}
    </svg>
  );
}

/** 유리에 붙은 눈 자국 — 단단히 뭉친 가운데 + 사방으로 뾰족하게 튄 자국 + 끝에 맺힌 방울.
 *  우댕 12/10 「무슨 눈이 아니라 구름 같아」: 둥글게 부푼 테두리(뭉게뭉게)는 구름으로 읽힌다 → 튄 자국은 뾰족하게, 가운데는 납작 눌린 덩어리로.
 *  (얼굴처럼 읽히는 큰 점 두 개 · 웃는 입 같은 그늘 선 금지.) 필터 없이 길로만 — 아이폰에서 가볍게. */
function SplatArt({ seed }: { seed: string }) {
  const art = useMemo(() => {
    const r = rng(seed + 'splat2');
    const CX = 160, CY = 145;
    const p1 = r() * 6.28, p2 = r() * 6.28, p3 = r() * 6.28;
    const coreR = (a: number) => 60 * (1 + 0.1 * Math.sin(2 * a + p1) + 0.07 * Math.sin(3 * a + p2) + 0.05 * Math.sin(5 * a + p3));
    const pt = (a: number, d: number) => [CX + Math.cos(a) * d * 1.05, CY + Math.sin(a) * d];
    const f = (v: number[]) => `${v[0].toFixed(1)} ${v[1].toFixed(1)}`;
    // 가운데 덩어리 — 매끈한 곡선(울퉁불퉁 뭉게 X)
    const n = 60;
    const cp = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return pt(a, coreR(a) * (0.97 + r() * 0.06)); });
    const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let core = `M${f(mid(cp[n - 1], cp[0]))}`;
    cp.forEach((p, i) => { core += ` Q${f(p)} ${f(mid(p, cp[(i + 1) % n]))}`; });
    core += ' Z';
    // 튄 자국 — 짧고 뭉툭하게, 끝은 둥근 방울(가늘고 길면 성게·별로 읽힌다 · 12/10 둘째 판)
    const spikeCount = 18 + Math.floor(r() * 7);
    const spikes: string[] = [];
    const tips: { x: number; y: number; r: number }[] = [];
    const drops: { x: number; y: number; rx: number; ry: number; rot: number }[] = [];
    let a = r() * Math.PI * 2;
    for (let i = 0; i < spikeCount; i++) {
      a += ((Math.PI * 2) / spikeCount) * (0.55 + r() * 0.9);   // 간격도 들쭉날쭉
      const base = coreR(a) * 0.84;
      const len = 8 + Math.pow(r(), 1.9) * 40;
      const w = 7 + r() * 8;                       // 뿌리 반폭(px)
      const tw = Math.max(2.4, w * (0.3 + r() * 0.2));   // 끝 반폭 — 둥근 방울
      const tip = base + len;
      const bl = pt(a - w / base, base), br = pt(a + w / base, base);
      const ml = pt(a - (w * 0.55) / (base + len * 0.5), base + len * 0.5), mr = pt(a + (w * 0.55) / (base + len * 0.5), base + len * 0.5);
      const tl = pt(a - tw / tip, tip), tr = pt(a + tw / tip, tip);
      spikes.push(`M${f(bl)} Q${f(ml)} ${f(tl)} L${f(tr)} Q${f(mr)} ${f(br)} Z`);
      const tp = pt(a, tip);
      tips.push({ x: tp[0], y: tp[1], r: tw * 1.15 });
      if (r() < 0.45) {
        const dd = tip + tw + 5 + r() * 12; const dp = pt(a + (r() - 0.5) * 0.08, dd);
        drops.push({ x: dp[0], y: dp[1], rx: 2.2 + r() * 3, ry: 1.8 + r() * 1.8, rot: (a * 180) / Math.PI });
      }
    }
    // 둘레에 흩뿌린 작은 조각
    for (let i = 0; i < 20; i++) {
      const aa = r() * Math.PI * 2; const d = 78 + r() * 80; const p = pt(aa, d);
      drops.push({ x: p[0], y: p[1], rx: 1.2 + r() * 2.6, ry: 1 + r() * 1.8, rot: (aa * 180) / Math.PI });
    }
    // 꾹 눌린 눈 결 — 잔 알갱이만(옅은 얼룩은 얼굴처럼 읽혀 뺐다)
    const grains = Array.from({ length: 70 }, () => { const ga = r() * 6.28; const d = Math.sqrt(r()) * 56; const p = pt(ga, d); return { x: p[0], y: p[1], r: 0.45 + r() * 0.9, light: r() > 0.5 }; });
    return { core, spikes, tips, drops, grains };
  }, [seed]);
  const gid = `spl-${seed.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const EDGE = 'rgba(112,140,180,0.62)';
  return (
    <svg viewBox="0 0 320 290" width="100%" height="100%" aria-hidden style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id={gid} cx="44%" cy="40%" r="62%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="78%" stopColor="#FCFDFF" />
          <stop offset="100%" stopColor="#EEF3F9" />
        </radialGradient>
      </defs>
      {/* 테두리는 바깥 윤곽에만 — 먼저 굵은 선으로 다 그리고, 그 위를 흰색으로 덮는다 */}
      <g fill={EDGE} stroke={EDGE} strokeWidth="2.6" strokeLinejoin="round">
        {art.spikes.map((d, i) => <path key={`se${i}`} d={d} />)}
        {art.tips.map((t, i) => <circle key={`te${i}`} cx={t.x} cy={t.y} r={t.r} />)}
        <path d={art.core} />
      </g>
      <g fill="#FCFDFF">
        {art.spikes.map((d, i) => <path key={`s${i}`} d={d} />)}
        {art.tips.map((t, i) => <circle key={`t${i}`} cx={t.x} cy={t.y} r={t.r} />)}
      </g>
      <path d={art.core} fill={`url(#${gid})`} />
      {art.grains.map((g, i) => (
        <circle key={`g${i}`} cx={g.x} cy={g.y} r={g.r} fill={g.light ? '#FFFFFF' : 'rgba(150,175,206,0.3)'} />
      ))}
      {art.drops.map((p, i) => (
        <ellipse key={`d${i}`} cx={p.x} cy={p.y} rx={p.rx} ry={p.ry} transform={`rotate(${p.rot.toFixed(0)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})`}
          fill="#FFFFFF" stroke={EDGE} strokeWidth="1" />
      ))}
    </svg>
  );
}

/** 눈 효과 — 눈덩이가 저 멀리서 내 쪽으로 날아와 유리(화면)에 퍽! 붙었다가 스르르 미끄러져 떨어진다.
 *  우댕 12/10 「눈덩이가 내 쪽으로 날아와서 퍽 하고 유리에 맞아 떨어지는 효과」「퍽하는 느낌이 들었으면」.
 *  퍽 = 맞는 순간 화면이 덜컹(onImpact 로 꼼톡 전체를 흔든다) + 하얀 번쩍임 + 충격선 + 자국이 튀어나왔다 자리 잡음 + 진동. */
function SnowballHit({ effect, onImpact }: { effect: ChatEffect; onImpact?: () => void }) {
  const HIT_AT = 0.5;   // 날아오는 시간(초)
  const cfg = useMemo(() => {
    const r = rng(effect.id + 'ball');
    const H = vh();
    const fromX = (r() - 0.5) * 220;
    const hitX = (r() - 0.5) * 100;
    const hitY = (r() - 0.5) * 80;
    const chunks = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2 + r() * 0.5;
      const dist = 90 + r() * 90;
      return { key: `${effect.id}-c${i}`, dx: Math.cos(a) * dist, dy: Math.sin(a) * dist * 0.8, fall: H * 0.3 + r() * 140, size: 6 + r() * 10, dur: 0.9 + r() * 0.5 };
    });
    const lines = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 + (r() - 0.5) * 0.3;
      return { a, r1: 150 + r() * 15, r2: 178 + r() * 26 };
    });
    return { fromX, fromY: -H * 0.42, hitX, hitY, spin: (r() - 0.5) * 120, chunks, lines };
  }, [effect]);

  // 맞는 순간 — 아이폰 앱 진동(시연 모드는 조용히) + 화면 덜컹
  const impactRef = useRef(onImpact);
  impactRef.current = onImpact;
  React.useEffect(() => {
    const t = window.setTimeout(() => { void tapHaptic(); impactRef.current?.(); }, HIT_AT * 1000);
    return () => window.clearTimeout(t);
  }, [effect.id]);

  return (
    <div className="absolute" style={{ left: '50%', top: '44%', width: 0, height: 0 }}>
      {/* 날아오는 눈덩이 — 작게(멀리) → 크게(코앞), 살짝 포물선, 맞는 순간 사라짐 */}
      <motion.div
        className="absolute"
        style={{ left: -60, top: -60, width: 120, height: 120, filter: 'drop-shadow(0 6px 10px rgba(70,95,130,0.25))' }}
        initial={{ x: cfg.fromX, y: cfg.fromY, scale: 0.08, opacity: 0, rotate: 0 }}
        animate={{
          x: [cfg.fromX, (cfg.fromX + cfg.hitX) / 2, cfg.hitX],
          y: [cfg.fromY, cfg.fromY * 0.55 - 30, cfg.hitY],
          scale: [0.08, 0.4, 1.7],
          rotate: cfg.spin,
          opacity: [0, 1, 1, 0],
        }}
        transition={{ duration: HIT_AT, ease: [0.5, 0, 0.95, 0.5], opacity: { duration: HIT_AT + 0.03, times: [0, 0.15, 0.97, 1] } }}
      >
        <SnowballArt />
      </motion.div>

      {/* 번쩍 — 맞은 자리에서 하얗게 터졌다 사라짐 */}
      {/* ⚠️ delay 가 있는 키프레임은 첫 값을 꼭 0 — 기다리는 동안 첫 값이 먼저 칠해져 과녁처럼 미리 보였다. */}
      <motion.div
        className="absolute rounded-full"
        style={{ left: cfg.hitX - 150, top: cfg.hitY - 150, width: 300, height: 300, background: 'radial-gradient(circle, rgba(255,255,255,0.98) 0 28%, rgba(240,246,252,0.7) 46%, rgba(240,246,252,0) 70%)' }}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: [0.4, 0.45, 1.25], opacity: [0, 1, 0] }}
        transition={{ duration: 0.3, delay: HIT_AT, ease: 'easeOut', times: [0, 0.08, 1] }}
      />

      {/* 충격선 — 짧은 선들이 바깥으로 탁 퍼졌다 사라짐 */}
      <motion.svg
        className="absolute overflow-visible"
        style={{ left: cfg.hitX, top: cfg.hitY, width: 1, height: 1 }}
        initial={{ scale: 0.75, opacity: 0 }}
        animate={{ scale: [0.75, 0.8, 1.15], opacity: [0, 1, 0] }}
        transition={{ duration: 0.32, delay: HIT_AT + 0.02, ease: 'easeOut', times: [0, 0.1, 1] }}
      >
        {cfg.lines.map((l, i) => (
          <line key={i} x1={Math.cos(l.a) * l.r1} y1={Math.sin(l.a) * l.r1} x2={Math.cos(l.a) * l.r2} y2={Math.sin(l.a) * l.r2}
            stroke="rgba(112,140,180,0.85)" strokeWidth="3.2" strokeLinecap="round" />
        ))}
      </motion.svg>

      {/* 유리에 붙은 자국 — 바깥 상자는 붙어 있다 미끄러져 떨어지고, 안쪽은 맞는 순간 튀어나왔다 자리 잡는다 */}
      <motion.div
        className="absolute"
        style={{ left: cfg.hitX - 160, top: cfg.hitY - 145, width: 320, height: 290, transformOrigin: '50% 30%', willChange: 'transform', filter: 'drop-shadow(0 4px 10px rgba(60,85,120,0.3))' }}
        initial={{ opacity: 0, y: 0, scaleX: 1, scaleY: 1 }}
        animate={{ opacity: [0, 1, 1, 0], y: [0, 0, 30, 250], scaleX: [1, 1, 0.97, 0.9], scaleY: [1, 1, 1.1, 1.28] }}
        transition={{ duration: 3.4, delay: HIT_AT - 0.01, times: [0, 0.01, 0.45, 1], ease: 'easeIn' }}
      >
        <motion.div
          className="w-full h-full"
          initial={{ scale: 0.3 }}
          animate={{ scale: [0.3, 1.16, 0.96, 1] }}
          transition={{ duration: 0.26, delay: HIT_AT - 0.01, times: [0, 0.4, 0.72, 1], ease: 'easeOut' }}
        >
          <SplatArt seed={effect.id} />
        </motion.div>
      </motion.div>

      {/* 부서져 튄 덩어리 — 바깥으로 탁 튀었다가 아래로 떨어진다 */}
      {cfg.chunks.map((c) => (
        <motion.div
          key={c.key}
          className="absolute"
          style={{ left: cfg.hitX - c.size / 2, top: cfg.hitY - c.size / 2 }}
          initial={{ x: 0, y: 0, opacity: 0 }}
          animate={{ x: [0, 0, c.dx, c.dx * 1.15], y: [0, 0, c.dy, c.dy + c.fall], opacity: [0, 1, 1, 0] }}
          transition={{ duration: c.dur, delay: HIT_AT, times: [0, 0.02, 0.22, 1], ease: 'easeOut' }}
        >
          <div style={{ width: c.size, height: c.size, borderRadius: '45% 55% 50% 50%', background: 'radial-gradient(circle at 40% 35%, #FFFFFF 0 50%, #DDE8F3 100%)', boxShadow: '0 0 0 1px rgba(112,140,180,0.45)' }} />
        </motion.div>
      ))}
    </div>
  );
}

const vh = () => (typeof window !== 'undefined' ? window.innerHeight : 800);
const vw = () => (typeof window !== 'undefined' ? Math.min(window.innerWidth, 480) : 390);

/** 위에서 흩날려 내려오는 조각(꽃잎·색종이·눈) */
function FallingLayer({ effect, kind }: { effect: ChatEffect; kind: 'love' | 'party' | 'snow' }) {
  const items = useMemo(() => {
    const r = rng(effect.id + kind);
    const n = kind === 'love' ? 34 : kind === 'party' ? 34 : 46;
    const H = vh();
    return Array.from({ length: n }, (_, i) => {
      // 눈은 멀고 가까움(depth)으로 크기·속도·흐림을 같이 — 먼 송이는 작고 느리게, 가까운 송이는 크고 빠르게 번진다.
      const depth = kind === 'snow' ? Math.pow(r(), 1.5) : 0;
      const slow = kind === 'snow' ? 1.5 - depth * 0.6 : 1;
      return {
        key: `${effect.id}-${i}`,
        x: r() * 100,
        delay: r() * (kind === 'party' ? 0.5 : 1.2),
        dur: (2.4 + r() * 1.4) * slow,
        sway: (r() - 0.5) * (kind === 'party' ? 90 : kind === 'snow' ? 40 + depth * 40 : 70),
        spin: kind === 'snow' ? 0 : (r() - 0.5) * (kind === 'party' ? 720 : 420),
        size: kind === 'love' ? 14 + r() * 13 : kind === 'party' ? 7 + r() * 6 : 5 + depth * 12,
        soft: kind === 'snow' && depth > 0.72,
        color: (kind === 'party' ? CONFETTI_COLORS : PETAL_COLORS)[Math.floor(r() * 6)],
        heart: kind === 'love' && i % 6 === 0,     // 꽃잎 사이 작은 하트
        fall: H + 80,
        flip: r() > 0.5,
      };
    });
  }, [effect, kind]);

  return (
    <>
      {items.map((p) => (
        <motion.div
          key={p.key}
          className="absolute"
          style={{ left: `${p.x}%`, top: -40 }}
          initial={{ y: 0, x: 0, rotate: 0, opacity: 0 }}
          animate={{
            y: p.fall,
            x: [0, p.sway, -p.sway * 0.6, p.sway * 0.4],
            rotate: p.spin,
            opacity: [0, 1, 1, 1, 0],
          }}
          transition={{ duration: p.dur, delay: p.delay, ease: 'linear', x: { duration: p.dur, delay: p.delay, ease: 'easeInOut' } }}
        >
          {/* 꽃잎·색종이가 뒤집히며 팔랑이게 — 가로 폭을 줄였다 폈다. 눈은 둥글어 뒤집지 않는다. */}
          {kind === 'snow' ? <SoftFlake size={p.size} soft={p.soft} /> : (
            <motion.div
              animate={{ scaleX: p.flip ? [1, 0.25, 1, 0.4, 1] : [0.35, 1, 0.3, 1, 0.5] }}
              transition={{ duration: p.dur, delay: p.delay, ease: 'easeInOut' }}
            >
              {kind === 'love' && (p.heart ? <Heart color="#F48FB1" size={p.size} /> : <Petal color={p.color} size={p.size} />)}
              {kind === 'party' && <div style={{ width: p.size, height: p.size * 1.6, background: p.color, borderRadius: 2 }} />}
            </motion.div>
          )}
        </motion.div>
      ))}
    </>
  );
}

const HEART_PINKS = ['#F48FB1', '#F8A5C2', '#FFB3C7', '#F06292'];

/** 뽀뽀 — 꿀됑이 꼼이 볼에 쪽 하는 그림이 아래 가운데서 퐁 올라오고, 하트가 둘레로 퍼졌다가 떠오른다 */
function KissPop({ effect }: { effect: ChatEffect }) {
  const { burst, rising } = useMemo(() => {
    const r = rng(effect.id + 'kiss');
    const H = vh();
    // 그림 둘레로 팡 퍼지는 하트
    const burst = Array.from({ length: 10 }, (_, i) => {
      const a = (-170 + (160 / 9) * i + (r() - 0.5) * 10) * (Math.PI / 180);   // 위쪽 반원
      const dist = 95 + r() * 45;
      return { key: `${effect.id}-b${i}`, dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, size: 14 + r() * 12, color: HEART_PINKS[Math.floor(r() * 4)], delay: 0.38 + r() * 0.12 };
    });
    // 화면 위로 몽글몽글 떠오르는 하트
    const rising = Array.from({ length: 12 }, (_, i) => ({
      key: `${effect.id}-k${i}`,
      x: 6 + r() * 88,
      delay: 0.5 + r() * 0.9,
      dur: 1.8 + r() * 0.8,
      size: 14 + r() * 16,
      drift: (r() - 0.5) * 70,
      color: HEART_PINKS[Math.floor(r() * 4)],
      rise: H * (0.35 + r() * 0.3),
    }));
    return { burst, rising };
  }, [effect]);

  return (
    <>
      {rising.map((p) => (
        <motion.div
          key={p.key}
          className="absolute"
          style={{ left: `${p.x}%`, bottom: 150 }}
          initial={{ y: 0, opacity: 0, scale: 0.4 }}
          animate={{ y: -p.rise, x: p.drift, opacity: [0, 1, 1, 0], scale: [0.4, 1.1, 1, 0.9] }}
          transition={{ duration: p.dur, delay: p.delay, ease: 'easeOut' }}
        >
          <Heart color={p.color} size={p.size} />
        </motion.div>
      ))}
      {/* 가운데 둘 — 퐁 올라와 쪽, 잠깐 머물다 스르르 */}
      {/* ⚠️ 상자에 폭을 꼭 준다 — 폭 0 상자면 img 의 max-width:100% 에 눌려 그림이 사라진다 */}
      <div className="absolute" style={{ left: '50%', marginLeft: -88, bottom: 130, width: 176, height: 176 }}>
        <motion.img
          src="/emo/uri/21-kiss.webp"
          alt=""
          draggable={false}
          className="absolute inset-0 w-full h-full select-none"
          style={{ filter: 'drop-shadow(0 6px 14px rgba(200,90,130,0.22))' }}
          initial={{ y: 60, scale: 0.4, opacity: 0 }}
          animate={{ y: [60, -6, 0, 0, 10], scale: [0.4, 1.08, 1, 1, 0.92], opacity: [0, 1, 1, 1, 0] }}
          transition={{ duration: 2.7, times: [0, 0.16, 0.24, 0.82, 1], ease: 'easeOut' }}
        />
        {burst.map((b) => (
          <motion.div
            key={b.key}
            className="absolute"
            style={{ left: 88 - b.size / 2, bottom: 80 }}
            initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
            animate={{ x: b.dx, y: b.dy, scale: [0, 1.2, 1], opacity: [0, 1, 0] }}
            transition={{ duration: 1.1, delay: b.delay, ease: 'easeOut' }}
          >
            <Heart color={b.color} size={b.size} />
          </motion.div>
        ))}
      </div>
    </>
  );
}

/** ㅋㅋㅋ — 꿀됑이 왼쪽에서, 꼼이가 오른쪽에서 쏙 나와 깔깔 웃고 다시 쏙.
 *  세기(level): 1 = 보낸 사람 캐릭터 하나만 작게·짧게 · 2 = 둘 · 3 = 둘 크게·더 들썩. */
function LaughPeek({ effect }: { effect: ChatEffect }) {
  const level = effect.level ?? 2;
  const all = [
    { side: 'left' as const, src: '/emo/kkuldaeng/mood/excited.png', bottom: '30%', tilt: 20, delay: 0, who: '우댕' },   // 꿀됑 > < 눈 깔깔
    { side: 'right' as const, src: '/emo/saidami/hehe.webp', bottom: '44%', tilt: -20, delay: 0.18, who: '꼼이' },      // 꼼이 「헤헤」 입 가리고 웃음
  ];
  // 한 글자면 보낸 사람 캐릭터만(모르면 메시지 id 로 한쪽). 혼자일 땐 기다림 없이 바로.
  const solo = level === 1 ? (all.find((c) => c.who === effect.who) ?? all[effect.id.charCodeAt(effect.id.length - 1) % 2]) : null;
  const sides = solo ? [{ ...solo, delay: 0 }] : all;
  const size = level === 1 ? 120 : level === 3 ? 178 : 156;
  const dur = level === 1 ? 1.7 : 2.5;
  const hop = level === 3 ? 1.5 : level === 1 ? 0.7 : 1;  // 들썩임 크기
  return (
    <>
      {sides.map((c) => {
        const out = c.side === 'left' ? -(size + 14) : size + 14;
        return (
          <motion.div
            key={`${effect.id}-${c.side}`}
            className="absolute"
            style={{ [c.side]: -Math.round(size / 6), bottom: c.bottom, width: size, height: size } as React.CSSProperties}
            initial={{ x: out, rotate: c.tilt * 2 }}
            animate={{ x: [out, 0, 0, 0, out], rotate: [c.tilt * 2, c.tilt, c.tilt, c.tilt, c.tilt * 2] }}
            transition={{ duration: dur, delay: c.delay, times: [0, 0.16, 0.5, 0.8, 1], ease: 'easeInOut' }}
          >
            {/* 깔깔 — 들썩들썩 */}
            <motion.img
              src={c.src}
              alt=""
              draggable={false}
              className="w-full h-full object-contain select-none"
              style={{
                filter: 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))',
                // 얼굴 그림은 어깨에서 반듯하게 잘려 있어 아래를 흐리게(화면 밖에서 나온 것처럼)
                WebkitMaskImage: 'linear-gradient(to bottom, #000 62%, transparent 96%)',
                maskImage: 'linear-gradient(to bottom, #000 62%, transparent 96%)',
              }}
              animate={{
                y: [0, -9, 0, -7, 0, -9, 0, -6, 0].map((v) => v * hop),
                rotate: [0, -5, 4, -5, 4, -4, 3, -2, 0].map((v) => v * hop),
                scale: [1, 1.05, 1, 1.05, 1, 1.04, 1, 1.03, 1].map((v) => 1 + (v - 1) * hop),
              }}
              transition={{ duration: level === 1 ? 0.9 : 1.3, delay: c.delay + (level === 1 ? 0.3 : 0.42), ease: 'easeInOut' }}
            />
            {/* 웃음 반짝이 셋 */}
            {[0, 1, 2].map((k) => (
              <motion.span
                key={k}
                className="absolute block rounded-full"
                style={{
                  width: 7 - k, height: 7 - k, background: k === 1 ? '#FFD66B' : '#F7B6C8',
                  top: 14 + k * 16, [c.side === 'left' ? 'right' : 'left']: -4 - k * 6,
                } as React.CSSProperties}
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: [0, 1, 0], scale: [0, 1.3, 0.6] }}
                transition={{ duration: 0.7, delay: c.delay + 0.5 + k * 0.22, repeat: 1, repeatDelay: 0.15 }}
              />
            ))}
          </motion.div>
        );
      })}
    </>
  );
}

const FX_SHADOW = 'drop-shadow(0 4px 10px rgba(120,80,60,0.18))';

/** ㅋㅋ 새 판 「아래에서 통통」 — 꿀됑(왼쪽 아래)·꼼이(오른쪽 아래)가 앞발 번쩍 들고 튀어 올라 웃고, 작게 한 번 더 뛰고 쏙.
 *  그림 젠스파크 K1(12/9 우댕 OK). 세기 1 = 보낸 사람 하나만 작게 · 3 = 더 크게 더 높이. */
function LaughBounce({ effect }: { effect: ChatEffect }) {
  const level = effect.level ?? 2;
  const all = [
    { side: 'left' as const, src: '/emo/fx/laugh-bounce-kkul.webp', ratio: 1.384, tilt: 10, delay: 0, who: '우댕' },
    { side: 'right' as const, src: '/emo/fx/laugh-bounce-kkomi.webp', ratio: 1.018, tilt: -10, delay: 0.12, who: '꼼이' },
  ];
  const solo = level === 1 ? (all.find((c) => c.who === effect.who) ?? all[effect.id.charCodeAt(effect.id.length - 1) % 2]) : null;
  const chars = solo ? [{ ...solo, delay: 0 }] : all;
  const w = level === 1 ? 112 : level === 3 ? 158 : 138;
  const jump = level === 3 ? 46 : level === 1 ? 22 : 34;
  const dur = level === 1 ? 1.7 : 2.5;
  return (
    <>
      {chars.map((c) => {
        const h = Math.round(w * c.ratio);
        const out = h + 12;
        return (
          <motion.img
            key={`${effect.id}-${c.side}`}
            src={c.src}
            alt=""
            draggable={false}
            className="absolute select-none"
            style={{ [c.side]: 8, bottom: 0, width: w, height: h, transformOrigin: '50% 100%', filter: FX_SHADOW } as React.CSSProperties}
            initial={{ y: out, rotate: 0 }}
            animate={{ y: [out, -jump, 0, -jump * 0.45, 0, 0, out], rotate: [0, c.tilt, c.tilt, c.tilt * 0.6, c.tilt, c.tilt, 0] }}
            transition={{ duration: dur, delay: c.delay, times: [0, 0.24, 0.38, 0.52, 0.66, 0.78, 1], ease: 'easeInOut' }}
          />
        );
      })}
    </>
  );
}

/** ㅋㅋ 새 판 「위에서 거꾸로」 — 꼼이(왼쪽 위)·꿀됑(오른쪽 위)이 거꾸로 매달려 얼굴부터 쑥, 대롱대롱 웃다가 서로 쪽으로 기울고 쏙.
 *  그림 젠스파크 K2(03 꿀됑 · 04 꼼이 다시 그림). 그림 위끝이 잘린 몸이라 화면 위 가장자리에 붙여 매단다. */
function LaughUpside({ effect }: { effect: ChatEffect }) {
  const level = effect.level ?? 2;
  const all = [
    { side: 'left' as const, src: '/emo/fx/laugh-upside-kkomi.webp', ratio: 1.096, tilt: -8, delay: 0, who: '꼼이' },
    { side: 'right' as const, src: '/emo/fx/laugh-upside-kkul.webp', ratio: 0.927, tilt: 8, delay: 0.15, who: '우댕' },
  ];
  const solo = level === 1 ? (all.find((c) => c.who === effect.who) ?? all[effect.id.charCodeAt(effect.id.length - 1) % 2]) : null;
  const chars = solo ? [{ ...solo, delay: 0 }] : all;
  const w = level === 1 ? 108 : level === 3 ? 150 : 130;
  const sway = level === 3 ? 1.5 : level === 1 ? 0.7 : 1;
  const dur = level === 1 ? 1.8 : 2.7;
  return (
    <>
      {chars.map((c) => {
        const h = Math.round(w * c.ratio);
        const out = -(h + 12);
        return (
          <motion.img
            key={`${effect.id}-${c.side}`}
            src={c.src}
            alt=""
            draggable={false}
            className="absolute select-none"
            style={{ [c.side]: 12, top: 0, width: w, height: h, transformOrigin: '50% 0%', filter: FX_SHADOW } as React.CSSProperties}
            initial={{ y: out, rotate: 0 }}
            animate={{ y: [out, 0, 0, 0, 0, 0, 0, out], rotate: [0, 0, 6 * sway, -6 * sway, 5 * sway, c.tilt, c.tilt, 0] }}
            transition={{ duration: dur, delay: c.delay, times: [0, 0.2, 0.32, 0.44, 0.54, 0.66, 0.8, 1], ease: 'easeInOut' }}
          />
        );
      })}
    </>
  );
}

/** 크리스마스 — 네 판 중 하나가 툭(우댕 12/9 「루돌프나 산타나 트리나 눈사람이나 뭐가 툭 튀어나오게」, GPT 회의, 그림 젠스파크 K3·K4).
 *  santa 산타 꿀됑 + 선물 자루 · rudolph 루돌프 꼼이 옆에서 빼꼼 · snowman 눈사람 뒤에서 둘이 양쪽으로 · tree 트리 + 금별 다섯. */
/** 까꿍 — 보낸 사람 캐릭터(우댕 = 꿀됑, 꼼이 = 꼼이)가 가운데서 퐁 나와 앞발로 눈 가리고 꼼지락 → 움츠렸다 활짝 → 갸웃 → 쏙.
 *  우댕 12/10 「꼼이가 까꿍 놀이 좋아하니까」, GPT 회의 A안. 받는 쪽은 크게(200)·바뀌는 순간 톡 진동, 보낸 쪽은 작게(130)·진동 없음.
 *  그림은 젠스파크 수채(art/genspark/L) — 눈 가림·활짝 두 장을 같은 상자로 잘라서 겹쳐 바꿔도 자리가 안 튄다. */
const PEEK_D = 2.1;      // 전체 길이(초)
const PEEK_SWAP = 0.4;   // 활짝으로 바뀌는 순간(비율)
function PeekabooPop({ effect }: { effect: ChatEffect }) {
  const who = effect.who === '꼼이' ? 'kkomi' : 'kkul';
  const size = effect.mine ? 130 : 200;
  React.useEffect(() => {
    if (effect.mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, PEEK_D * PEEK_SWAP * 1000);
    return () => window.clearTimeout(t);
  }, [effect.id, effect.mine]);
  // ⚠️ times 는 꼭 1 로 끝낸다 — 0.405 에서 끝내면 브라우저 애니메이션이 1 자리에 원래 값(눈 가림 1)을 채워 넣어 서서히 되돌아간다.
  const swap = { duration: PEEK_D, times: [0, PEEK_SWAP, PEEK_SWAP + 0.005, 1], ease: 'linear' as const };
  const pic = (kind: 'hide' | 'reveal') => ({
    src: `/emo/fx/peekaboo-${who}-${kind}.webp`, alt: '', draggable: false,
    className: 'absolute inset-0 w-full h-full select-none',
  });
  return (
    <div className="absolute" style={{ left: '50%', top: '44%', width: 0, height: 0 }}>
      {/* 활짝 순간 퍼지는 분홍 동그라미 */}
      <motion.div
        className="absolute rounded-full"
        style={{ left: -size * 0.6, top: -size * 0.6, width: size * 1.2, height: size * 1.2, border: '3px solid #F8A5C2' }}
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: [0, 0, 0.8, 0, 0], scale: [0.5, 0.5, 0.6, 1.2, 1.2] }}
        transition={{ duration: PEEK_D, times: [0, 0.39, 0.41, 0.58, 1], ease: 'easeOut' }}
      />
      {/* ⚠️ 상자에 폭을 꼭 준다 — 폭 0 상자면 img 의 max-width:100% 에 눌려 그림이 사라진다 */}
      <motion.div
        className="absolute"
        style={{ left: -size / 2, top: -size / 2, width: size, height: size, filter: FX_SHADOW }}
        initial={{ opacity: 0, y: 26, scale: 0.6, rotate: 0 }}
        animate={{
          opacity: [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
          y: [26, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 34],
          scale: [0.6, 1, 1, 1, 0.96, 0.75, 1.15, 1, 1, 1, 1, 0.6],
          rotate: [0, 0, -3, 3, -2, 0, 0, 0, -6, 6, 0, 0],
        }}
        transition={{ duration: PEEK_D, times: [0, 0.12, 0.2, 0.28, 0.36, PEEK_SWAP, 0.5, 0.58, 0.64, 0.7, 0.76, 1], ease: 'easeOut' }}
      >
        <motion.img {...pic('hide')} initial={{ opacity: 1 }} animate={{ opacity: [1, 1, 0, 0] }} transition={swap} />
        <motion.img {...pic('reveal')} initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1, 1] }} transition={swap} />
      </motion.div>
    </div>
  );
}

/** 비 — 보낸 사람 캐릭터(우댕 = 꿀됑, 꼼이 = 꼼이)가 10초 동안 빗속에서 우산 들고 춤추며 화면을 가로지른다.
 *  우댕 12/11 「우산 들고 춤추는 것 같은 형태, 비 살짝 내리고 10초 동안」. 그림은 젠스파크 M(step 걷기·twirl 빙글·splash 첨벙, 같은 바닥선).
 *  빗줄기는 OROM 관제탑 Mine 마을 하늘(village-sky.tsx)과 같은 방식 — 가는 줄 스무 남짓, 비스듬히, 바깥쪽에 많이(가운데 말풍선을 덜 가리게).
 *  10초라 다른 효과(ㅋㅋ 등)와 겹친다 — ChatPanel 이 따로 들고 있어서 웃음판이 와도 비는 끊기지 않는다.
 *  받는 쪽만 첨벙 착지 때 톡 진동(까꿍과 같이). 크기도 받는 쪽 크게(170)·보낸 쪽 작게(130). */
/** 젠스파크 M 그림 — 우댕 12/11 「너무 좋다 올려」로 켬. false 로 두면 비 말이 와도 아무것도 안 뜬다. */
export const RAIN_ART_READY = true;
const RAIN_D = 10;
type RainPose = 'step' | 'twirl' | 'splash';
const RAIN_POSES: RainPose[] = ['step', 'twirl', 'splash'];
const RAIN_PLAN: [number, RainPose][] = [
  [0, 'step'], [1.1, 'twirl'], [2.2, 'step'], [2.8, 'splash'], [3.8, 'twirl'],
  [5, 'step'], [5.6, 'splash'], [6.6, 'twirl'], [7.8, 'step'],
];
const RAIN_LAND = [3.4, 6.2];   // 첨벙 착지(초) — 물보라·진동
/** 춤 — 걷기는 0.25초마다 통통·갸웃, 빙글은 좌우 뒤집기(돌아 보이게), 첨벙은 높이 뛰었다 착지. */
function rainDanceKeys() {
  const pts: { t: number; y: number; r: number; sx: number }[] = [];
  const steps = (a: number, b: number) => { for (let t = a, k = 0; t < b - 0.01; t += 0.25, k++) pts.push({ t, y: k % 2 ? -9 : 0, r: k % 2 ? 4 : -4, sx: 1 }); };
  const twirl = (a: number, b: number) => {
    pts.push({ t: a, y: -2, r: -6, sx: 1 }, { t: a + 0.3, y: -10, r: -10, sx: -1 }, { t: a + 0.65, y: -10, r: 10, sx: -1 }, { t: a + 0.95, y: -2, r: 0, sx: 1 });
    if (b - a > 1.05) pts.push({ t: b - 0.05, y: 0, r: 0, sx: 1 });
  };
  const splash = (a: number) => pts.push({ t: a, y: 0, r: 0, sx: 1 }, { t: a + 0.3, y: -50, r: -5, sx: 1 }, { t: a + 0.6, y: 0, r: 0, sx: 1 }, { t: a + 0.72, y: -6, r: 0, sx: 1 }, { t: a + 0.84, y: 0, r: 0, sx: 1 });
  steps(0, 1.1); twirl(1.1, 2.2); steps(2.2, 2.8); splash(2.8); twirl(3.8, 5); steps(5, 5.6); splash(5.6); twirl(6.6, 7.8); steps(7.8, RAIN_D);
  pts.push({ t: RAIN_D, y: 0, r: 0, sx: 1 });
  return {
    times: pts.map((p) => p.t / RAIN_D), y: pts.map((p) => p.y), rotate: pts.map((p) => p.r), scaleX: pts.map((p) => p.sx),
  };
}
const RAIN_KEYS = rainDanceKeys();
function RainDance({ effect }: { effect: ChatEffect }) {
  const who = effect.who === '꼼이' ? 'kkomi' : 'kkul';
  const size = effect.mine ? 130 : 170;
  const boxRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  useLayoutEffect(() => { const el = boxRef.current; if (el) setW(el.getBoundingClientRect().width || 360); }, []);
  const [pose, setPose] = useState<RainPose>('step');
  React.useEffect(() => {
    const ts = RAIN_PLAN.map(([t, p]) => window.setTimeout(() => setPose(p), t * 1000));
    if (!effect.mine) RAIN_LAND.forEach((t) => ts.push(window.setTimeout(() => { void tapHaptic(); }, t * 1000)));
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, [effect.id, effect.mine]);
  const drops = useMemo(() => {
    const r = rng(effect.id + '#rain');
    const n = 22;
    const outer = Math.round(n * 0.6);   // Mine 처럼 바깥쪽에 60%
    return Array.from({ length: n }, (_, i) => ({
      left: i < outer ? (i % 2 === 0 ? r() * 25 : 100 - r() * 25) : 28 + r() * 44,
      h: 14 + Math.round(r() * 10), delay: -r() * 6, dur: 1.0 + r() * 0.4,
    }));
  }, [effect.id]);
  const puddles = useMemo(() => {
    const r = rng(effect.id + '#pud');
    return Array.from({ length: 6 }, () => ({ left: 6 + r() * 88, delay: r() * 1.6, w: 18 + r() * 16 }));
  }, [effect.id]);
  // 가운데 자리(화면 폭 비율) — 왼쪽 밖에서 들어와 가운데서 놀다가 오른쪽 밖으로.
  const xs = [-0.3, 0.22, 0.35, 0.5, 0.62, 0.74, 1.3].map((c) => c * w - size / 2);
  const notes = [0.7, 2.4, 4.3, 7.1];
  return (
    <motion.div ref={boxRef} className="absolute inset-0"
      initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: RAIN_D, times: [0, 0.05, 0.93, 1], ease: 'linear' }}>
      <style>{`@keyframes kkomRainFall { 0% { transform: translate3d(0,0,0) rotate(12deg); opacity: 0; } 10% { opacity: 1; } 100% { transform: translate3d(-22px,112vh,0) rotate(12deg); opacity: .9; } }
@keyframes kkomRainRing { 0% { transform: scale(.3); opacity: 0; } 20% { opacity: .55; } 100% { transform: scale(1); opacity: 0; } }`}</style>
      {/* 흐린 날 막 — Mine 처럼 아주 옅게(빗줄기만으로는 비 오는 줄 모른다) */}
      <div className="absolute inset-0" style={{ background: 'rgba(118,138,172,.10)' }} />
      {drops.map((d, i) => (
        <div key={i} className="absolute" style={{
          top: '-10%', left: `${d.left}%`, width: 2, height: d.h, borderRadius: 2, background: 'rgba(96,126,170,.5)',
          animation: `kkomRainFall ${d.dur}s linear ${d.delay}s infinite`,
        }} />
      ))}
      {/* 바닥에 톡톡 떨어지는 빗방울 동그라미 */}
      {puddles.map((p, i) => (
        <div key={i} className="absolute rounded-[50%]" style={{
          bottom: 6, left: `${p.left}%`, width: p.w, height: p.w * 0.32, border: '1.5px solid rgba(110,145,190,.55)',
          animation: `kkomRainRing 1.4s ease-out ${p.delay}s infinite`,
        }} />
      ))}
      {/* 춤추는 캐릭터 — 바깥 상자는 옆으로만, 안 상자가 통통·빙글·첨벙 */}
      <motion.div className="absolute" style={{ left: 0, bottom: 10, width: size, height: size }}
        initial={{ x: xs[0] }} animate={{ x: xs }}
        transition={{ duration: RAIN_D, times: [0, 0.1, 0.28, 0.5, 0.72, 0.9, 1], ease: 'easeInOut' }}>
        <div className="absolute rounded-[50%]" style={{ left: size * 0.2, right: size * 0.2, bottom: -4, height: 12, background: 'rgba(110,140,180,.22)', filter: 'blur(3px)' }} />
        {RAIN_LAND.map((t) => (
          <React.Fragment key={t}>
            <motion.div className="absolute rounded-[50%]" style={{ left: size * 0.1, right: size * 0.1, bottom: -8, height: 22, border: '2px solid rgba(120,160,210,.7)' }}
              initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: [0, 0.9, 0], scale: [0.3, 1, 1.4] }}
              transition={{ duration: 0.7, delay: t, ease: 'easeOut' }} />
            {[-1, -0.6, -0.25, 0.25, 0.6, 1].map((d) => (
              <motion.div key={d} className="absolute rounded-full" style={{ left: size / 2 - 3, bottom: 0, width: 6, height: 6, background: 'rgba(140,180,225,.9)' }}
                initial={{ opacity: 0, x: 0, y: 0 }}
                animate={{ opacity: [0, 1, 0], x: [0, d * 34, d * 46], y: [0, -26 - Math.abs(d) * 8, 4] }}
                transition={{ duration: 0.55, delay: t, ease: 'easeOut' }} />
            ))}
          </React.Fragment>
        ))}
        {notes.map((t, i) => (
          <motion.span key={t} className="absolute font-bold select-none" style={{ left: i % 2 ? size * 0.78 : size * 0.08, top: size * 0.12, fontSize: 20, color: i % 2 ? '#8FB4E8' : '#F4A7B9' }}
            initial={{ opacity: 0, y: 0, x: 0 }} animate={{ opacity: [0, 1, 0], y: [0, -46], x: [0, i % 2 ? 14 : -14] }}
            transition={{ duration: 1.6, delay: t, ease: 'easeOut' }}>♪</motion.span>
        ))}
        <motion.div className="absolute inset-0" style={{ transformOrigin: '50% 100%', filter: FX_SHADOW }}
          initial={{ y: 0, rotate: 0, scaleX: 1 }} animate={{ y: RAIN_KEYS.y, rotate: RAIN_KEYS.rotate, scaleX: RAIN_KEYS.scaleX }}
          transition={{ duration: RAIN_D, times: RAIN_KEYS.times, ease: 'easeInOut' }}>
          {RAIN_POSES.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p} src={`/emo/fx/rain-${who}-${p}.webp`} alt="" draggable={false}
              className="absolute inset-0 w-full h-full select-none" style={{ opacity: pose === p ? 1 : 0 }} />
          ))}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

function XmasPop({ effect }: { effect: ChatEffect }) {
  const v = effect.variant ?? 'tree';
  const img = (src: string, style: React.CSSProperties) => ({ src, alt: '', draggable: false, className: 'absolute select-none', style: { filter: FX_SHADOW, ...style } });
  if (v === 'santa') {
    const kw = 150, kh = 200, sw = 100, sh = 103;
    return (
      <>
        <motion.img {...img('/emo/fx/xmas-sack.webp', { left: 138, bottom: 0, width: sw, height: sh })}
          initial={{ y: sh + 12 }} animate={{ y: [sh + 12, -14, 0, 0, sh + 12] }}
          transition={{ duration: 2.6, delay: 0.1, times: [0, 0.22, 0.32, 0.74, 1], ease: 'easeInOut' }} />
        <motion.img {...img('/emo/fx/xmas-santa-kkul.webp', { left: 6, bottom: 0, width: kw, height: kh, transformOrigin: '50% 100%' })}
          initial={{ y: kh + 12, rotate: 0 }}
          animate={{ y: [kh + 12, -22, 0, 0, 0, 0, kh + 12], rotate: [0, 0, 0, -9, 7, 0, 0] }}
          transition={{ duration: 2.6, times: [0, 0.2, 0.3, 0.44, 0.58, 0.72, 1], ease: 'easeInOut' }} />
      </>
    );
  }
  if (v === 'rudolph') {
    const w = 140, h = 215;
    return (
      <motion.img {...img('/emo/fx/xmas-rudolph-kkomi.webp', { left: 0, top: '26%', width: w, height: h, transformOrigin: '0% 50%' })}
        initial={{ x: -w, rotate: 0 }}
        animate={{ x: [-w, -w * 0.48, -w * 0.48, 0, 0, 0, 0, 0, -w], rotate: [0, 0, 0, 0, 8, -5, 8, 0, 0] }}
        transition={{ duration: 2.7, times: [0, 0.18, 0.26, 0.38, 0.5, 0.62, 0.72, 0.82, 1], ease: 'easeInOut' }} />
    );
  }
  if (v === 'snowman') {
    const sw = 150, sh = 206;
    const halves = [
      { src: '/emo/fx/xmas-half-kkul.webp', w: 116, h: 123, d: -1 },
      { src: '/emo/fx/xmas-half-kkomi.webp', w: 116, h: 135, d: 1 },
    ];
    return (
      <>
        {halves.map((c) => (
          <motion.img key={c.src} {...img(c.src, { left: '50%', marginLeft: -c.w / 2, bottom: 0, width: c.w, height: c.h, zIndex: 1 })}
            initial={{ x: 0, y: c.h + 12, rotate: 0 }}
            animate={{
              x: [0, 0, c.d * 84, c.d * 76, c.d * 84, c.d * 84, 0, 0],
              y: [c.h + 12, 0, 0, 0, 0, 0, 0, c.h + 12],
              rotate: [0, 0, c.d * 6, -c.d * 3, c.d * 6, 0, 0, 0],
            }}
            transition={{ duration: 3, delay: 0.2, times: [0, 0.24, 0.36, 0.5, 0.64, 0.74, 0.84, 1], ease: 'easeInOut' }} />
        ))}
        <motion.img {...img('/emo/fx/xmas-snowman.webp', { left: '50%', marginLeft: -sw / 2, bottom: 0, width: sw, height: sh, zIndex: 2 })}
          initial={{ y: sh + 12 }} animate={{ y: [sh + 12, -16, 0, 0, sh + 12] }}
          transition={{ duration: 3.2, times: [0, 0.18, 0.28, 0.84, 1], ease: 'easeInOut' }} />
      </>
    );
  }
  // tree
  const tw = 176, th = 250;
  const stars = [[-120, -90], [-70, -150], [10, -175], [85, -140], [125, -80]];
  return (
    <>
      <motion.img {...img('/emo/fx/xmas-tree.webp', { left: '50%', marginLeft: -tw / 2, bottom: 0, width: tw, height: th, transformOrigin: '50% 100%', zIndex: 1 })}
        initial={{ y: th + 12, scale: 1 }}
        animate={{ y: [th + 12, -24, 0, 0, th + 12], scale: [1, 1.06, 1, 1, 1] }}
        transition={{ duration: 2.6, times: [0, 0.22, 0.34, 0.8, 1], ease: 'easeInOut' }} />
      {stars.map(([dx, dy], i) => (
        <motion.img key={i} {...img('/emo/fx/xmas-star.webp', { left: '50%', marginLeft: -18, bottom: th - 24, width: 36, height: 34, zIndex: 2 })}
          initial={{ x: 0, y: 0, scale: 0.3, opacity: 0, rotate: 0 }}
          animate={{
            x: [0, dx * 0.5, dx, dx * 1.1],
            y: [0, dy * 0.5, dy, dy * 1.1 + 30],
            scale: [0.3, 1, 0.8, 0.6],
            opacity: [0, 1, 1, 0],
            rotate: [0, dx > 0 ? 40 : -40, dx > 0 ? 90 : -90, dx > 0 ? 120 : -120],
          }}
          transition={{ duration: 1.5, delay: 0.5 + i * 0.07, times: [0, 0.35, 0.7, 1], ease: 'easeOut' }} />
      ))}
    </>
  );
}

/** 선물 열기 장면 — 꿀됑은 늘 왼쪽·꼼이는 늘 오른쪽, 가운데 뒤에 트리, 가운데 앞에 선물.
 *  보낸 사람 캐릭터가 선물을 밀어 건네고(give) → 받는 사람이 상자를 들여다보다(open) → 뚜껑 펑 → 두 팔 번쩍(wow).
 *  받는 폰은 크게·뚜껑 펑에 톡 진동, 보낸 폰은 78%·진동 없음. 위에 「Merry Christmas」(Alex Brush) + 금빛 별 다섯이 하나씩 반짝.
 *  시간표는 GPT 회의 그대로(초): 트리 0~0.35 · 둘 0.2~0.85 · 흔들 0.85~1.35 · 멈칫 ~1.52 · 펑 1.52 · 반응 1.55~2.15 · 글자 1.85~ · 여운 ~4.2 · 퇴장 4.55~5.2.
 *  그림은 캐릭터마다 세 장을 발끝·발 가운데 맞춰 같은 상자로 잘랐다(art/genspark/out/N/web) — open→wow 가 바뀌어도 서 있는 자리는 그대로. */
const GIFT_STAGE_W = 343;
const GIFT_STAGE_H = 300;
const GIFT_TREE = { w: 128, h: 182 };
const GIFT_BOX = 74;                       // 상자 그림(정사각, 아래 맞춤) 한 변
const GIFT_LID = { w: 80, h: 42, bottom: 44 }; // 뚜껑(젠스파크 lid_3, 320×170) — 이 자리면 상자 위에 얹혀 닫힌 상자로 보이고, 펑 때 튄다.
const GIFT_CHAR = { kkul: 140, kkomi: 124 };
const GIFT_POP = 1.52;
const GIFT_SRC = ['give-kkul', 'open-kkul', 'wow-kkul', 'give-kkomi', 'open-kkomi', 'wow-kkomi', 'gift-base', 'gift-lid'].map((n) => `/emo/fx/xmas-${n}.webp`);
const t5 = (s: number) => s / GIFT_D;
const GIFT_BOX_TIMES = [0, 0.2, 0.45, 0.85, 0.9, 0.98, 1.06, 1.14, 1.22, 1.3, 1.35, GIFT_D].map(t5);
const GIFT_LID_TIMES = [0, GIFT_POP, 1.78, 2.0, 2.3, GIFT_D].map(t5);
const GIFT_TEXT_TIMES = [0, 1.85, 2.25, 4.2, 4.6, GIFT_D].map(t5);
function GiftStar({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 0 C12.8 7.5 16.5 11.2 24 12 C16.5 12.8 12.8 16.5 12 24 C11.2 16.5 7.5 12.8 0 12 C7.5 11.2 11.2 7.5 12 0 Z" fill="#F3C96B" />
    </svg>
  );
}
function XmasGifts({ effect }: { effect: ChatEffect }) {
  const giver: 'kkul' | 'kkomi' = effect.who === '꼼이' ? 'kkomi' : 'kkul';
  const scale = effect.mine ? 0.78 : 1;
  const stageRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    // 키보드가 올라와 효과 층이 낮으면(480 미만) 한 번 더 줄여 말풍선을 덜 가린다.
    const h = stageRef.current?.parentElement?.clientHeight ?? 600;
    setFit(h < 480 ? 0.82 : 1);
  }, []);
  React.useEffect(() => {
    if (effect.mine) return;
    const t = window.setTimeout(() => { void tapHaptic(); }, GIFT_POP * 1000);
    return () => window.clearTimeout(t);
  }, [effect.id, effect.mine]);
  const r = useMemo(() => rng(effect.id + '#gift'), [effect.id]);
  const sparks = useMemo(() => Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI * (0.12 + 0.76 * (i / 9)) + (r() - 0.5) * 0.25;
    const d = 46 + r() * 30;
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, s: 7 + r() * 6, c: i % 3 === 0 ? '#F7B6C8' : '#F3C96B' };
  }), [r]);
  const stars = [
    { x: -150, y: 2, s: 16, at: 2.55 }, { x: -78, y: -26, s: 12, at: 2.85 }, { x: 18, y: -32, s: 18, at: 3.15 },
    { x: 104, y: -22, s: 13, at: 3.45 }, { x: 150, y: 8, s: 15, at: 3.75 },
  ];
  // 무대 전체: 트리 예고와 함께 나타나 4.55~5.2 에 가라앉으며 사라진다.
  const exitY = { y: [0, 0, 18], opacity: [1, 1, 0] };
  const exitT = { duration: GIFT_D, times: [0, t5(4.55), 1], ease: 'easeIn' as const };
  const chars = (['kkul', 'kkomi'] as const).map((c) => {
    const isGiver = c === giver;
    const side = c === 'kkul' ? -1 : 1;           // 왼쪽 -1 · 오른쪽 +1
    const lean = -side;                            // 가운데 쪽으로 기우는 방향
    const size = GIFT_CHAR[c];
    return { c, isGiver, side, lean, size };
  });
  const pic = (src: string) => ({ src, alt: '', draggable: false, className: 'absolute inset-0 w-full h-full select-none' });
  const gx = (giver === 'kkul' ? -1 : 1) * 40;   // 선물이 처음 놓인 자리 — 보낸 사람 쪽
  // ⚠️ 투명도(opacity)는 브라우저가 따로 돌리는데, 그때 ease 한 줄이 구간마다가 아니라 전체에 한 번만 걸린다(easeInOut 이면 0.85초에 나올 게 1.5초에야 보였다).
  //    그래서 투명도는 늘 linear 로 따로 준다.
  const linear = (times: number[]) => ({ duration: GIFT_D, times, ease: 'linear' as const });
  return (
    <div ref={stageRef} className="absolute" style={{ left: '50%', bottom: 8, width: GIFT_STAGE_W, height: GIFT_STAGE_H, marginLeft: -GIFT_STAGE_W / 2, transform: `scale(${scale * fit})`, transformOrigin: '50% 100%' }}>
      <motion.div className="absolute inset-0" initial={{ y: 0, opacity: 1 }} animate={exitY} transition={{ ...exitT, opacity: linear(exitT.times) }}>
        {/* 트리 — 가운데 뒤, 아래에서 18 올라오며 */}
        <motion.img src="/emo/fx/xmas-tree.webp" alt="" draggable={false} className="absolute select-none"
          style={{ left: (GIFT_STAGE_W - GIFT_TREE.w) / 2, bottom: 13, width: GIFT_TREE.w, height: GIFT_TREE.h, transformOrigin: '50% 100%', filter: FX_SHADOW }}
          initial={{ y: 18, scale: 0.94, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ duration: 0.35, ease: 'easeOut' }} />
        {/* 둘 — 양옆에서 35 안으로. 보낸 사람은 give, 받는 사람은 open → (펑) wow */}
        {chars.map(({ c, isGiver, side, lean, size }) => (
          <motion.div key={c} className="absolute" style={{ [side < 0 ? 'left' : 'right']: 0, bottom: 0, width: size, height: size, transformOrigin: '50% 100%', filter: FX_SHADOW } as React.CSSProperties}
            initial={{ x: side * 35, opacity: 0, y: 0, rotate: 0 }}
            // ⚠️ times 는 0 에서 시작해 1 로 끝낸다(1 로 안 끝내면 브라우저가 원래 값으로 되돌린다).
            animate={isGiver
              ? { x: [side * 35, side * 35, 0, 0, 0, 0, 0], opacity: [0, 0, 1, 1, 1, 1, 1], y: [0, 0, 0, 0, -8, 0, 0], rotate: [0, 0, lean * 4, 0, 0, 0, 0] }
              : { x: [side * 35, side * 35, 0, 0, 0, 0, 0, 0, 0, 0], opacity: [0, 0, 1, 1, 1, 1, 1, 1, 1, 1],
                  y: [0, 0, 0, 0, 0, -24, 0, -5, 0, 0], rotate: [0, 0, 0, lean * 5, lean * 5, 0, 0, -lean * 3, 0, 0] }}
            transition={isGiver
              ? { duration: GIFT_D, times: [0, t5(0.2), t5(0.85), t5(1.3), t5(1.7), t5(1.95), 1], ease: 'easeInOut', opacity: linear([0, t5(0.2), t5(0.85), t5(1.3), t5(1.7), t5(1.95), 1]) }
              : { duration: GIFT_D, times: [0, t5(0.2), t5(0.85), t5(1.1), t5(GIFT_POP), t5(1.8), t5(2.15), t5(2.35), t5(2.55), 1], ease: 'easeOut',
                  opacity: linear([0, t5(0.2), t5(0.85), t5(1.1), t5(GIFT_POP), t5(1.8), t5(2.15), t5(2.35), t5(2.55), 1]) }}>
            {isGiver
              ? <img {...pic(`/emo/fx/xmas-give-${c}.webp`)} />
              : (
                <>
                  <motion.img {...pic(`/emo/fx/xmas-open-${c}.webp`)} initial={{ opacity: 1 }} animate={{ opacity: [1, 1, 0, 0] }} transition={linear([0, t5(1.55), t5(1.62), 1])} />
                  <motion.img {...pic(`/emo/fx/xmas-wow-${c}.webp`)} initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1, 1] }} transition={linear([0, t5(1.55), t5(1.62), 1])} />
                </>
              )}
          </motion.div>
        ))}
        {/* 선물 — 보낸 사람 쪽에서 밀려 가운데로 → 세 번 흔들 → 멈칫 */}
        <motion.div className="absolute" style={{ left: (GIFT_STAGE_W - GIFT_BOX) / 2, bottom: 13, width: GIFT_BOX, height: GIFT_BOX + GIFT_LID.h }}
          initial={{ x: gx, opacity: 0 }}
          animate={{ x: [gx, gx, gx, 0, 0, 3, -3, 3, -3, 3, 0, 0], opacity: [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] }}
          transition={{ duration: GIFT_D, times: GIFT_BOX_TIMES, ease: 'easeInOut', opacity: linear(GIFT_BOX_TIMES) }}>
          <img src="/emo/fx/xmas-gift-base.webp" alt="" draggable={false} className="absolute left-0 bottom-0 select-none" style={{ width: GIFT_BOX, height: GIFT_BOX, filter: FX_SHADOW }} />
          {/* 펑 — 금·분홍 빛 조각 열 개 */}
          {sparks.map((p, i) => (
            <motion.div key={i} className="absolute rounded-full" style={{ left: GIFT_BOX / 2 - p.s / 2, bottom: GIFT_LID.bottom, width: p.s, height: p.s, background: p.c }}
              initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
              animate={{ opacity: [0, 1, 0], x: [0, p.dx * 0.8, p.dx], y: [0, p.dy * 0.8, p.dy + 14], scale: [0.4, 1, 0.6] }}
              transition={{ duration: 0.65, delay: GIFT_POP, ease: 'easeOut', opacity: { duration: 0.65, delay: GIFT_POP, times: [0, 0.2, 1], ease: 'linear' } }} />
          ))}
          {/* 뚜껑 — 닫힌 자리에서 위로 55 튀며 18도, 그리고 살짝 떨어지며 사라짐 */}
          <motion.img src="/emo/fx/xmas-gift-lid.webp" alt="" draggable={false} className="absolute select-none"
            style={{ left: (GIFT_BOX - GIFT_LID.w) / 2, bottom: GIFT_LID.bottom, width: GIFT_LID.w, height: GIFT_LID.h, filter: FX_SHADOW }}
            initial={{ y: 0, rotate: 0, opacity: 1 }}
            animate={{ y: [0, 0, -55, -44, -30, -30], x: [0, 0, gx * 0.15, gx * 0.25, gx * 0.35, gx * 0.35], rotate: [0, 0, 18, 24, 30, 30], opacity: [1, 1, 1, 1, 0, 0] }}
            transition={{ duration: GIFT_D, times: GIFT_LID_TIMES, ease: 'easeOut', opacity: linear(GIFT_LID_TIMES) }} />
        </motion.div>
        {/* Merry Christmas — 한 덩어리로 올라오고, 별 다섯이 차례로 한 번씩 반짝, 4.2~4.6 에 먼저 사라진다 */}
        <motion.div className="absolute inset-x-0 flex justify-center" style={{ top: 0 }}
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: [0, 0, 1, 1, 0, 0], y: [8, 8, 0, 0, 0, 0], scale: [0.96, 0.96, 1, 1, 1, 1] }}
          transition={{ duration: GIFT_D, times: GIFT_TEXT_TIMES, ease: 'easeOut', opacity: linear(GIFT_TEXT_TIMES) }}>
          <div className="relative select-none whitespace-nowrap" style={{ fontFamily: '"Alex Brush", cursive', fontSize: 44, lineHeight: 1.2, color: '#B95462', textShadow: '0 1px 0 rgba(255,255,255,.9), 0 2px 6px rgba(116,58,65,.18)' }}>
            Merry Christmas
            {stars.map((s, i) => (
              <motion.div key={i} className="absolute" style={{ left: '50%', top: '50%', marginLeft: s.x - s.s / 2, marginTop: s.y - s.s / 2 }}
                initial={{ opacity: 0, scale: 0, rotate: 0 }}
                animate={{ opacity: [0, 1, 0], scale: [0, 1.2, 0], rotate: [0, 12, 25] }}
                transition={{ duration: 0.55, delay: s.at, ease: 'easeInOut' }}>
                <GiftStar size={s.s} />
              </motion.div>
            ))}
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** 선물 열기 그림을 채팅을 열 때 미리 풀어 둔다 — 효과가 시작된 뒤 불러오면 뚜껑·반응 그림이 한 박자 늦게 뜬다(12월만). */
function usePreloadXmasGifts() {
  React.useEffect(() => {
    if (!xmasGiftsOpen()) return;
    const kst = new Date(Date.now() + 9 * 3600_000);
    if (kst.getUTCMonth() !== 11) return;
    preloadFx(GIFT_SRC);
  }, []);
}

/* ───────── 꿀됑온다·꼼이온다 (12/11 우댕, GPT 회의 art/chat-effects/gpt-1211-coming-answer.md) ─────────
 *  꿀됑: 저 멀리서 정면으로 달려와 → 화면 유리에 코 쿵(받는 폰만 진동 + 약한 덜컹) → 1초 붙은 채 정적(2.75초에 움찔)
 *        → 코는 붙은 채 몸이 늘어지며 주르륵 → 코가 떨어지며 아래로 쏙 → 유리에 코 김 자국이 잠깐.
 *  꼼이: 같은 달리기 → 유리 바로 앞 급정거(앞으로 쏠렸다 통 돌아옴) → 앞발로 유리 톡톡(받는 폰만 진동) → 갸웃 → 통통 물러나며 작아짐.
 *  두 폰 같은 크기(GPT 「크기 말고 진동만 다르게」). 움직임 값은 초 단위 점 [초, 값] 으로 적고, 투명도는 늘 linear(gotcha-framer-opacity-ease). */
const ARRIVE_POSES: Record<ArriveWho, readonly string[]> = { kkul: ['run-a', 'run-b', 'squish', 'slide'], kkomi: ['run-a', 'run-b', 'tap-a', 'tap-b'] };
const arriveSrc = (w: ArriveWho, pose: string) => `/emo/fx/arrive-${w}-${pose}.webp`;
/** 꿀됑 코 김 자국 — 붙은 그림 한가운데에서 얼마나(그림 한 변 비율). ⚠️ 그림 오면 코 자리에 맞춘다. */
const KKUL_NOSE = { x: -0.042, y: -0.035, w: 0.24, h: 0.15 };  // 젠스파크 O1 squish_2 코 자리(12/11 잼)
/** 꼼이 톡 자리 — tap-a 는 그림 기준 왼쪽 앞발(−x), tap-b 는 오른쪽(+x). ⚠️ 그림 오면 발바닥 자리에 맞춘다. */
const KKOMI_PAW = { x: 0.22, y: -0.055 };  // 젠스파크 O2 tap-a·b 발바닥 자리(12/11 잼)
type Pt = [number, number];
/** [초, 값] 점들 → framer 값 배열 + 전환(times 0→1). 첫 점은 0초, 끝 점은 D 초여야 한다. */
function track(pts: Pt[], D: number, ease: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' = 'easeInOut') {
  return { v: pts.map((p) => p[1]), tr: { duration: D, times: pts.map((p) => p[0] / D), ease } };
}
/** 바로 바뀌는 보이기/숨기기 — [시작, 끝] 동안만 1. */
function showBetween(from: number, to: number, D: number) {
  const e = 0.01;
  const pts: Pt[] = from <= 0 ? [[0, 1]] : [[0, 0], [from - e, 0], [from, 1]];
  pts.push(...(to >= D ? [[D, 1]] as Pt[] : [[to - e, 1], [to, 0], [D, 0]] as Pt[]));
  return track(pts, D, 'linear');
}
/** 달리기 동안 몸 좌우 씰룩 — 0.15초마다 ±deg. */
function wobble(from: number, to: number, deg: number): Pt[] {
  const pts: Pt[] = [];
  for (let s = from + 0.15, i = 0; s < to - 0.05; s += 0.15, i++) pts.push([s, i % 2 ? -deg : deg]);
  return pts;
}

function ArriveRun({ effect, onImpact }: { effect: ChatEffect; onImpact?: (power: number) => void }) {
  const who: ArriveWho = effect.variant === 'kkomi' ? 'kkomi' : 'kkul';
  const D = ARRIVE_D[who];
  const S = Math.round(Math.min(300, vw() * 0.78));   // 유리 앞에 왔을 때 그림 한 변
  const H = vh();
  const y0 = -H * 0.2;                                  // 저 멀리 — 화면 위쪽 가운데

  // 쿵(꿀됑)·톡톡(꼼이) — 받는 폰만 진동, 덜컹은 두 폰 다(눈덩이보다 약하게)
  const impactRef = useRef(onImpact);
  impactRef.current = onImpact;
  React.useEffect(() => {
    const at = who === 'kkul' ? [2150] : [2650, 3100];
    const ts = at.map((ms, i) => window.setTimeout(() => {
      if (!effect.mine) void tapHaptic();
      if (who === 'kkul' && i === 0) impactRef.current?.(0.45);
    }, ms));
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, [effect.id, effect.mine, who]);

  const cfg = useMemo(() => {
    if (who === 'kkul') {
      return {
        y: track([[0, y0], [0.4, y0], [1.9, -H * 0.05], [2.15, 0], [3.25, 0], [3.95, 26], [4.65, H * 0.8], [D, H * 0.8]], D, 'easeIn'),
        scale: track([[0, 0.1], [0.4, 0.12], [1.9, 0.5], [2.15, 1.02], [2.3, 1], [D, 1]], D, 'easeIn'),
        opacity: track([[0, 0], [0.4, 1], [D, 1]], D, 'linear'),
        // 쿵 — 옆으로 퍼졌다 돌아옴 / 정적 중 움찔 / 미끄러질 땐 코 쪽(위)을 잡고 아래로 늘어짐
        sx: track([[0, 1], [2.15, 1], [2.22, 1.1], [2.32, 0.97], [2.45, 1], [3.25, 1], [3.95, 0.95], [4.05, 1], [D, 1]], D),
        sy: track([[0, 1], [2.15, 1], [2.22, 0.9], [2.32, 1.03], [2.45, 1], [3.25, 1], [3.95, 1.08], [4.05, 1], [D, 1]], D),
        rot: track([[0, 0], ...wobble(0.4, 2.15, 5), [2.15, 0], [2.72, 0], [2.8, -2.5], [2.88, 2], [2.96, 0], [D, 0]], D),
        shows: [showBetween(0, 2.15, D), showBetween(2.15, 3.25, D), showBetween(3.25, D, D)],
      };
    }
    return {
      y: track([[0, y0], [0.4, y0], [1.9, -H * 0.05], [2.1, 6], [2.25, 0], [2.42, -9], [2.65, 0], [4.3, 0], [D, H * 0.3]], D, 'easeIn'),
      scale: track([[0, 0.1], [0.4, 0.12], [1.9, 0.5], [2.1, 0.97], [2.25, 0.92], [2.65, 0.92],
        [2.72, 0.96], [2.84, 0.92], [3.17, 0.96], [3.29, 0.92], [4.3, 0.92], [D, 0.42]], D, 'easeInOut'),
      opacity: track([[0, 0], [0.4, 1], [4.4, 1], [D, 0]], D, 'linear'),
      // 급정거 — 앞으로 납작 쏠렸다 통 돌아옴
      sx: track([[0, 1], [1.9, 1], [2.1, 1.06], [2.25, 0.98], [2.4, 1], [D, 1]], D),
      sy: track([[0, 1], [1.9, 1], [2.1, 0.92], [2.25, 1.03], [2.4, 1], [D, 1]], D),
      rot: track([[0, 0], ...wobble(0.4, 2.1, 4), [2.1, 0], [3.55, 0], [3.75, 5], [4.0, -3], [4.3, 0], [D, 0]], D),
      shows: [showBetween(0, 2.25, D), showBetween(2.25, 3.1, D), showBetween(3.1, 3.55, D), showBetween(3.55, D, D)],
    };
  }, [who, D, H, y0]);

  const poses = ARRIVE_POSES[who];
  // 그림 순서: [달리기 둘(번갈아)] → 꿀됑 [붙음, 미끄럼] · 꼼이 [톡 왼, 톡 오른, 톡 왼(인사·퇴장)]
  const layers = who === 'kkul' ? [poses[2], poses[3]] : [poses[2], poses[3], poses[2]];
  const pic = (pose: string, style?: React.CSSProperties) => (
    <img src={arriveSrc(who, pose)} alt="" draggable={false} className="absolute inset-0 w-full h-full select-none" style={style} />
  );
  return (
    <div className="absolute" style={{ left: '50%', top: '46%', width: 0, height: 0 }}>
      <style>{'@keyframes kmArriveSwap{0%,49.9%{opacity:1}50%,100%{opacity:0}}'}</style>
      <motion.div className="absolute" style={{ left: -S / 2, top: -S / 2, width: S, height: S, filter: FX_SHADOW, willChange: 'transform' }}
        initial={{ y: y0, scale: 0.1, opacity: 0 }}
        animate={{ y: cfg.y.v, scale: cfg.scale.v, opacity: cfg.opacity.v }}
        transition={{ y: cfg.y.tr, scale: cfg.scale.tr, opacity: cfg.opacity.tr }}>
        <motion.div className="absolute inset-0" style={{ transformOrigin: '50% 30%' }}
          initial={{ scaleX: 1, scaleY: 1, rotate: 0 }}
          animate={{ scaleX: cfg.sx.v, scaleY: cfg.sy.v, rotate: cfg.rot.v }}
          transition={{ scaleX: cfg.sx.tr, scaleY: cfg.sy.tr, rotate: cfg.rot.tr }}>
          {/* 달리기 두 장을 0.15초마다 번갈아 */}
          <motion.div className="absolute inset-0" initial={{ opacity: 1 }} animate={{ opacity: cfg.shows[0].v }} transition={cfg.shows[0].tr}>
            {pic(poses[0], { animation: 'kmArriveSwap .3s steps(1,end) infinite' })}
            {pic(poses[1], { animation: 'kmArriveSwap .3s steps(1,end) -.15s infinite' })}
          </motion.div>
          {layers.map((pose, i) => (
            <motion.div key={i} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: cfg.shows[i + 1].v }} transition={cfg.shows[i + 1].tr}>
              {pic(pose)}
            </motion.div>
          ))}
        </motion.div>
      </motion.div>
      {/* 꿀됑 — 코가 떨어진 자리에 김 자국(작은 타원 + 콧구멍 둘), 0.9초 */}
      {who === 'kkul' && (
        <motion.svg className="absolute overflow-visible" viewBox="-50 -32 100 64"
          style={{ left: KKUL_NOSE.x * S - (KKUL_NOSE.w * S) / 2, top: KKUL_NOSE.y * S - (KKUL_NOSE.h * S) / 2, width: KKUL_NOSE.w * S, height: KKUL_NOSE.h * S }}
          initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 0.75, 0] }}
          transition={{ duration: D, times: [0, 3.98 / D, 4.08 / D, 4.95 / D], ease: 'linear' }}>
          <defs>
            <radialGradient id={`fog-${effect.id}`}>
              <stop offset="0" stopColor="rgba(255,255,255,0.85)" />
              <stop offset="0.7" stopColor="rgba(236,242,248,0.6)" />
              <stop offset="1" stopColor="rgba(236,242,248,0)" />
            </radialGradient>
          </defs>
          <ellipse cx="0" cy="0" rx="50" ry="32" fill={`url(#fog-${effect.id})`} />
          <ellipse cx="-18" cy="2" rx="7" ry="10" fill="rgba(200,214,228,0.55)" />
          <ellipse cx="18" cy="2" rx="7" ry="10" fill="rgba(200,214,228,0.55)" />
        </motion.svg>
      )}
      {/* 꼼이 — 앞발이 닿은 자리에 「톡」 물결(왼발 2.65초, 오른발 3.1초) */}
      {who === 'kkomi' && [[-1, 2.65], [1, 3.1]].map(([side, at]) => (
        <motion.div key={side} className="absolute rounded-full"
          style={{ left: side * KKOMI_PAW.x * S * 0.92 - 22, top: KKOMI_PAW.y * S * 0.92 - 22, width: 44, height: 44, border: '2.5px solid rgba(255,255,255,0.95)', boxShadow: '0 0 6px rgba(160,180,210,0.5)' }}
          initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: [0, 0.95, 0], scale: [0.3, 0.6, 1.4] }}
          transition={{ duration: 0.45, delay: at, times: [0, 0.15, 1], ease: 'easeOut', opacity: { duration: 0.45, delay: at, times: [0, 0.15, 1], ease: 'linear' } }} />
      ))}
    </div>
  );
}

/** 달려오기 그림을 채팅을 열 때 미리 풀어 둔다 — 정면 달리기 두 장이 늦게 뜨면 처음 0.4초가 빈다. */
function usePreloadArrive() {
  React.useEffect(() => {
    preloadFx((Object.keys(ARRIVE_READY) as ArriveWho[]).filter((w) => ARRIVE_READY[w])
      .flatMap((w) => ARRIVE_POSES[w].map((p) => arriveSrc(w, p))));
  }, []);
}

/** bottomRef = 입력줄. 효과 층 아래끝을 그 윗선에 맞춘다 — 키보드가 올라와도 웃음판이 입력칸·키보드 뒤로 잘리지 않게
 *  (우댕 12/9 실기기 「여기 약간 잘려 보이네」: 층이 패널 전체라 꿀됑 bottom 30% 가 키보드 밑이었다). */
/*  topRef = 머리 줄(이름·단추). 「위에서 거꾸로」는 그 아랫선을 잡고 매달린다 — 화면 맨 위면 폰 시계·배터리 밑으로 발이 숨는다. */
/*  rain = 비(10초) — 다른 효과와 따로 돈다(웃음판이 와도 비는 그대로, 비가 웃음판 뒤에). */
export default function ChatEffectLayer({ effect, rain, bottomRef, topRef }: {
  effect: ChatEffect | null; rain?: ChatEffect | null; bottomRef?: React.RefObject<HTMLElement | null>; topRef?: React.RefObject<HTMLElement | null>;
}) {
  const reduce = useReducedMotion();
  const hostRef = useRef<HTMLDivElement>(null);
  usePreloadXmasGifts();
  usePreloadArrive();
  usePreloadPeek();
  usePreloadHug();
  usePreloadPat();
  usePreloadCute();
  usePreloadMiss();
  usePreloadSulk();
  usePreloadExcited();
  usePreloadPuppy();
  usePreloadHehe();
  usePreloadTickle();
  usePreloadDori();
  usePreloadCold();
  usePreloadAnimPop();
  // 눈덩이가 맞는 순간 꼼톡 창 전체가 덜컹 — 효과 층을 품은 창(부모)을 잠깐 흔든다. 끝나면 원래 자리(framer 의 x)로 돌아온다.
  //   power 1 = 눈덩이, 0.45 = 꿀됑 코 쿵(GPT 「눈덩이보다 약하게 한 번」).
  const shakePanel = React.useCallback((power = 1) => {
    const panel = hostRef.current?.parentElement;
    if (!panel || typeof panel.animate !== 'function') return;
    const k = (x: number, y: number) => ({ transform: `translate3d(${(x * power).toFixed(1)}px,${(y * power).toFixed(1)}px,0)` });
    panel.animate([k(0, 0), k(-9, 5), k(8, -4), k(-5, 3), k(3, -1), k(0, 0)], { duration: 280, easing: 'ease-out' });
  }, []);
  const [bottom, setBottom] = useState(0);
  const [hangTop, setHangTop] = useState(0);
  useLayoutEffect(() => {
    if (!effect && !rain) return;
    const measure = () => {
      const host = (hostRef.current?.offsetParent ?? hostRef.current?.parentElement)?.getBoundingClientRect();
      const bar = bottomRef?.current?.getBoundingClientRect();
      const head = topRef?.current?.getBoundingClientRect();
      setBottom(host && bar ? Math.max(0, Math.round(host.bottom - bar.top)) : 0);
      setHangTop(host && head ? Math.max(0, Math.round(head.bottom - host.top)) : 0);
    };
    measure();
    // 효과가 도는 사이 키보드가 오르내려도 따라간다.
    const vv = window.visualViewport;
    vv?.addEventListener('resize', measure);
    const t = window.setTimeout(measure, 320);
    return () => { vv?.removeEventListener('resize', measure); window.clearTimeout(t); };
  }, [effect?.id, rain?.id, bottomRef, topRef]);
  if (reduce) return null;
  return (
    <div ref={hostRef} className="pointer-events-none absolute inset-x-0 top-0 z-[68] overflow-hidden" style={{ bottom }}>
      <AnimatePresence>
        {rain && (
          <motion.div key={rain.id} className="absolute inset-0" exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
            <RainDance effect={rain} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {effect && (
          <motion.div key={effect.id} className="absolute inset-0" exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
            {(effect.kind === 'love' || effect.kind === 'party' || effect.kind === 'snow') && <FallingLayer effect={effect} kind={effect.kind} />}
            {effect.kind === 'snow' && <SnowballHit effect={effect} onImpact={() => shakePanel(1)} />}
            {effect.kind === 'kiss' && <KissPop effect={effect} />}
            {effect.kind === 'laugh' && (effect.variant === 'bounce' ? <LaughBounce effect={effect} />
              : effect.variant === 'upside'
                ? <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: hangTop }}><LaughUpside effect={effect} /></div>
                : <LaughPeek effect={effect} />)}
            {effect.kind === 'xmas' && (isXmasGifts(effect) ? <XmasGifts effect={effect} /> : <XmasPop effect={effect} />)}
            {effect.kind === 'peekaboo' && <PeekabooPop effect={effect} />}
            {effect.kind === 'arrive' && <ArriveRun effect={effect} onImpact={shakePanel} />}
            {effect.kind === 'hug' && <ChatHugFx id={effect.id} who={effect.who} mine={effect.mine} />}
            {effect.kind === 'pat' && <ChatPatFx id={effect.id} who={effect.who} mine={effect.mine} />}
            {effect.kind === 'cute' && <ChatCuteFx id={effect.id} who={effect.who} mine={effect.mine} />}
            {effect.kind === 'sulk' && <ChatSulkFx id={effect.id} who={effect.who} mine={effect.mine} mood={(effect.variant ?? 'sulk') as SulkMood} />}
            {effect.kind === 'excited' && <ChatExcitedFx id={effect.id} who={effect.who} mine={effect.mine} />}
            {effect.kind === 'puppy' && <ChatPuppyFx id={effect.id} mine={effect.mine} />}
            {effect.kind === 'hehe' && <ChatHeheFx id={effect.id} who={effect.who} mine={effect.mine} />}
            {effect.kind === 'tickle' && <ChatTickleFx id={effect.id} who={effect.who} mine={effect.mine} />}
            {effect.kind === 'dori' && <ChatDoriFx id={effect.id} who={effect.who} mine={effect.mine} />}
            {effect.kind === 'cold' && <ChatColdFx id={effect.id} who={effect.who} mine={effect.mine} />}
            {(effect.kind === 'snowman' || effect.kind === 'tteok') && <ChatAnimPopFx id={effect.id} kind={effect.kind} mine={effect.mine} />}
            {/* 보고 싶어 — 머리 줄 아랫선이 천장(「위에서 거꾸로」와 같은 상자) */}
            {effect.kind === 'miss' && (
              <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: hangTop }}>
                <ChatMissFx id={effect.id} who={effect.who} mine={effect.mine} />
              </div>
            )}
            {effect.kind === 'ppaekkom' && <ChatPeekFx id={effect.id} who={effect.who} variant={(effect.variant ?? 'door') as PeekVariant} mine={effect.mine} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
