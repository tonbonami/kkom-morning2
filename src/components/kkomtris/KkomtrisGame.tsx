'use client';
// 꼼트리스 화면 — 세 방식(혼자 한 판 · 둘이 이어 쌓기 · 하루 한 판). 놀이 판은 체험판 그대로(runtime.ts), 그 위 창·글은 여기서.
//   우댕 12/21 「무슨 체험판이 이리 재밌어? 가보자」 → 세 방식 다, 이름 꼼트리스. 겉모양은 시안 중 2안의 홈 카드 말투, 판은 체험판(「모두 너의 추천대로」).
//   ⚠️ 「게임 오버」라는 말은 안 쓴다 — 꽉 차면 둘이 구름 위로 밀려 올라간다.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Crown, Pause } from 'lucide-react';
import { storedIdentity } from '@/lib/auth';
import { isDemo } from '@/lib/demo';
import { tapHaptic } from '@/lib/nativeHaptics';
import { useToday } from '@/lib/useToday';
import { COLS, ROWS, SKY_ROWS, RELAY_GOAL, RELAY_PER_TURN, DAILY_COUNT, botRun, breathe, cloneGrid, dailySeq, newGrid, overlap, rng32, other, type Grid, type PieceShape, type Who } from '@/lib/kkomtris/engine';
import {
  subscribeRelay, startRelayRound, saveRelayProgress, passRelay, finishRelay, subscribeDaily, saveDaily, resendDaily,
  subscribeSoloBest, saveSoloBest, soloKey, type SoloLimit, type SoloKey, subscribeDailyRecord, whoOf, personOf, type RelayState, type DailyDoc, type DailyRecord, type SoloBest, type GiftKind, type Person,
} from '@/lib/kkomtris/store';
import { FACE_SRC, loadFaces, paintBoard, paintMerged, sizeCanvas, type Faces } from './draw';
import { KkomtrisRuntime, type EndKind, type Hud, type Snap } from './runtime';

export type Mode = 'solo' | 'relay' | 'daily';
const TABS: { m: Mode; label: string }[] = [
  { m: 'solo', label: '혼자 한 판' },
  { m: 'relay', label: '둘이 이어 쌓기' },
  { m: 'daily', label: '하루 한 판' },
];
const SUBJ: Record<Who, string> = { k: '꼼이가', u: '우댕이' };
// 꼭! 순간 판 위에 뜨는 그림 — 이미 서랍에 있는 「우리」 이모티콘(우댕 OK 받은 것). 먼저 닿은 쪽이 안기거나 뽀뽀한다.
//   우댕 12/21 「꼼이가 나를 안아준다든지. 뽀뽀한다든지. 그런 효과 없어?」
//   숨은 말 효과 그림은 꼼이에게 비밀이라 여기 쓰지 않는다.
const HUG_POP: Record<Who, string[]> = {
  k: ['/emo/sai-anim/kkul-kiss.webp', '/emo/uri/31-heart.webp'],   // 꼼이 도장이 닿으면 → 꼼이가 꿀됑 볼에 쪽 · 하트 꼬옥
  u: ['/emo/uri/21-kiss.webp', '/emo/uri/28-backhug.webp'],        // 꿀됑 도장이 닿으면 → 꿀됑이 꼼이 볼에 쪽 · 백허그
};
const LINES_POP = ['/emo/uri/18-cheer.webp', '/emo/uri/19-cheer2.webp'];   // 두 줄 이상 — 헹가래(위쪽 「헹가래」 글자 줄은 잘라서 씀)
const HERO: Record<'solo' | 'relay' | 'daily', string> = { solo: '/emo/uri/31-heart.webp', relay: '/emo/uri/28-backhug.webp', daily: '/emo/uri/21-kiss.webp' };
const INK = '#2E1D26', MUTE = '#6E5457', PINK = '#ec7d9c', LINE = '#f0dde3';

function Face({ w, size = 24 }: { w: Who; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={FACE_SRC[w]} alt={w === 'k' ? '꼼이' : '꿀됑'} width={size} height={size} className="inline-block rounded-full bg-white align-middle object-cover" style={{ boxShadow: `0 0 0 1.5px ${LINE}` }} />;
}
function BigBtn(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={`min-h-[50px] min-w-[96px] px-5 rounded-2xl text-white text-[16px] font-extrabold active:scale-[.97] transition-transform disabled:opacity-50 ${props.className ?? ''}`} style={{ background: PINK, ...props.style }} />;
}
function CloudScene() {
  return (
    <div className="relative w-[180px] h-[96px]" aria-hidden="true">
      <div className="absolute left-[10px] right-[10px] bottom-0 h-[50px] bg-white rounded-[40px]" style={{ boxShadow: '0 0 0 2px #dbe4ee' }} />
      <div className="absolute w-[70px] h-[70px] left-[28px] top-[20px] bg-white rounded-full" />
      <div className="absolute w-[56px] h-[56px] right-[30px] top-[28px] bg-white rounded-full" />
      <div className="absolute left-0 right-0 top-[6px] flex justify-center gap-1 kt-doze"><Face w="k" size={52} /><Face w="u" size={52} /></div>
    </div>
  );
}
function Train() {
  return (
    <div className="flex gap-2.5 px-4 pt-3 pb-[18px] rounded-[22px_22px_10px_10px]" style={{ background: '#f6b4c6', boxShadow: 'inset 0 -8px 0 #ec7d9c' }} aria-hidden="true">
      <div className="rounded-xl p-1" style={{ background: '#dff0ff' }}><Face w="u" size={46} /></div>
      <div className="rounded-xl p-1" style={{ background: '#dff0ff' }}><Face w="k" size={46} /></div>
    </div>
  );
}
function MiniBoard({ grid, faces, s, label }: { grid: Grid | null; faces: Faces; s: number; label: React.ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const c2 = sizeCanvas(ref.current, s * COLS, s * ROWS);
    if (grid) paintBoard(c2, faces, grid, s, 0, 0);
    else { c2.fillStyle = '#f6eef1'; c2.fillRect(0, 0, s * COLS, s * ROWS); }
  }, [grid, faces, s]);
  return (
    <figure className="m-0 flex flex-col items-center gap-1 text-[12px] font-bold">
      <div className="relative">
        <canvas ref={ref} className="rounded-[10px]" style={{ boxShadow: `0 0 0 1.5px ${LINE}` }} />
        {!grid && <div className="absolute inset-0 flex items-center justify-center text-[12px] text-center px-2" style={{ color: MUTE }}>아직<br />안 했어요</div>}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
function Merged({ a, b, faces, s }: { a: Grid; b: Grid; faces: Faces; s: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) paintMerged(ref.current, faces, a, b, s); }, [a, b, faces, s]);
  return <canvas ref={ref} className="rounded-[10px]" style={{ boxShadow: `0 0 0 1.5px ${LINE}` }} />;
}

const HOW = (
  <ul className="m-0 p-0 list-none text-[14px] leading-[1.45] flex flex-col gap-1.5 text-left w-full">
    <li>가로 6칸이 다 차면 그 줄이 사라져요</li>
    <li><Face w="k" size={18} /> 도장과 <Face w="u" size={18} /> 도장이 닿으면 <b>꼭!</b> 안고 빈칸 하나가 하트로</li>
    <li style={{ color: MUTE }}>판에서 좌우로 밀기 · 톡 돌리기 · 아래로 쓱 떨어뜨리기</li>
  </ul>
);
const TOPIC: Record<Person, string> = { 우댕: '우댕은', 꼼이: '꼼이는' };
const WITH: Record<Person, string> = { 우댕: '우댕과', 꼼이: '꼼이와' };
// 혼자 한 판 「우리 최고 기록」 — 둘이 나란히, 더 높은 쪽에 왕관(우댕 12/21 「점수판도 있어? 누가 더 점수 높은지? 둘이지만? ㅎㅎ」)
const LIM_LABEL: Record<SoloLimit, string> = { 60: '1분', 120: '2분', 0: '끝까지' };
function BestBoard({ best }: { best: SoloBest }) {
  const num = (p: Person, k: SoloKey) => {
    const v = best[p]?.[k], o = best[p === '우댕' ? '꼼이' : '우댕']?.[k];
    const top = !!v && (!o || v > o);
    return (
      <span className="flex items-center justify-center gap-0.5 tabular-nums text-[16px] font-extrabold" style={{ color: v ? INK : MUTE }}>
        {top && <Crown size={13} strokeWidth={2.4} className="text-amber-500" fill="currentColor" aria-label="더 높아요" />}{v ?? '—'}
      </span>
    );
  };
  return (
    <div className="w-full rounded-[14px] px-3 py-2 grid grid-cols-[1fr_52px_52px_56px] items-center gap-y-1 text-left" style={{ background: '#fff7f9', border: `1.5px solid ${LINE}` }}>
      <span className="text-[12px] font-bold" style={{ color: MUTE }}>우리 최고 기록</span>
      <span className="text-center text-[12px] font-bold" style={{ color: MUTE }}>1분</span>
      <span className="text-center text-[12px] font-bold" style={{ color: MUTE }}>2분</span>
      <span className="text-center text-[12px] font-bold" style={{ color: MUTE }}>끝까지</span>
      {(['우댕', '꼼이'] as Person[]).map((p) => (
        <React.Fragment key={p}>
          <span className="flex items-center gap-1.5 text-[14px] font-bold"><Face w={whoOf(p)} size={22} />{p}</span>
          {num(p, 's60')}{num(p, 's120')}{num(p, 'sEnd')}
        </React.Fragment>
      ))}
    </div>
  );
}
function Hero({ src }: { src: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={112} height={112} className="kt-hero -mt-1 -mb-1 select-none" draggable={false} />;
}
function HudValue({ item }: { item: [string, string] }) {
  return (
    <span className="inline-flex items-baseline justify-center gap-1 whitespace-nowrap min-w-0">
      <span className="text-[12px] font-bold" style={{ color: MUTE }}>{item[0]}</span>
      <span className="text-[16px] font-extrabold tabular-nums">{item[1]}</span>
    </span>
  );
}

function NextPreview({ piece }: { piece: PieceShape | null }) {
  if (!piece) return null;
  const minR = Math.min(...piece.cells.map(([r]) => r)), minC = Math.min(...piece.cells.map(([, c]) => c));
  const maxR = Math.max(...piece.cells.map(([r]) => r)), maxC = Math.max(...piece.cells.map(([, c]) => c));
  const s = 10, w = (maxC - minC + 1) * s, h = (maxR - minR + 1) * s;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label="다음 꾸러미" className="shrink-0">
      {piece.cells.map(([r, c], i) => <rect key={i} x={(c - minC) * s + 1} y={(r - minR) * s + 1} width={s - 2} height={s - 2} rx="2" fill={piece.o === 'k' ? '#ffdbe4' : '#ffe39a'} stroke={piece.o === 'k' ? '#f09ab2' : '#e0a51a'} strokeWidth="1.2" />)}
    </svg>
  );
}

type DailyNumbers = { score: number; lines: number; hugs: number };
function DailyStatsTable({ mine, partner, me }: { mine: DailyNumbers; partner: DailyNumbers; me: Person }) {
  if (!mine || !partner) return null;
  const byPerson: Record<Person, DailyNumbers> = me === '우댕'
    ? { 우댕: mine, 꼼이: partner }
    : { 우댕: partner, 꼼이: mine };
  const rows: { label: string; key: 'score' | 'lines' | 'hugs' }[] = [
    { label: '점수', key: 'score' }, { label: '지운 줄', key: 'lines' }, { label: '꼭!', key: 'hugs' },
  ];
  return (
    <div className="w-full max-w-[280px] shrink-0 grid grid-cols-[72px_1fr_1fr] items-center rounded-[14px] overflow-hidden text-[12px]" style={{ border: `1.5px solid ${LINE}` }}>
      <span className="h-8" /><span className="font-bold">우댕</span><span className="font-bold">꼼이</span>
      {rows.map(({ label, key }) => {
        const u = byPerson.우댕[key], k = byPerson.꼼이[key];
        return <React.Fragment key={key}>
          <span className="h-8 flex items-center px-3 text-left font-bold" style={{ background: '#fff7f9', color: MUTE }}>{label}</span>
          <span className="tabular-nums text-[16px]" style={u > k ? { color: '#9a6a00', fontWeight: 800 } : undefined}>{u}</span>
          <span className="tabular-nums text-[16px]" style={k > u ? { color: '#9a6a00', fontWeight: 800 } : undefined}>{k}</span>
        </React.Fragment>;
      })}
    </div>
  );
}

export default function KkomtrisGame({ initialMode, onBack }: { initialMode: Mode; onBack: () => void }) {
  const demo = useMemo(() => isDemo(), []);
  const myName: Person = useMemo(() => (storedIdentity()?.name === '꼼이' ? '꼼이' : '우댕'), []);
  const me = whoOf(myName);
  const partnerName = personOf(other(me));
  const [mode, setMode] = useState<Mode>(initialMode);
  const [hud, setHud] = useState<Hud | null>(null);
  const [pop, setPop] = useState<{ src: string; key: number } | null>(null);
  const [quitAsk, setQuitAsk] = useState(false);
  const [quitTarget, setQuitTarget] = useState<Mode | null>(null);
  const [pauseAsk, setPauseAsk] = useState(false);
  const popTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const popTurn = useRef({ k: 0, u: 0, lines: 0 });
  const [playing, setPlaying] = useState(false);
  const [honey, setHoney] = useState(false);
  const [toast, setToast] = useState('');
  const [cell, setCell] = useState(44);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback((m: string, ms = 2000) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), ms); }, []);

  // ── 저장된 것 ──
  const [relay, setRelay] = useState<RelayState | null | undefined>(undefined);
  const today = useToday();
  const ymd = today.replace(/-/g, '');
  const playYmd = useRef(ymd);   // 시작한 날 — 자정을 넘겨 끝내도 그 꾸러미의 날에 남긴다
  const seq = useMemo(() => dailySeq(ymd), [ymd]);
  const [daily, setDaily] = useState<DailyDoc>({});
  const [best, setBest] = useState<SoloBest>({});
  useEffect(() => subscribeRelay(setRelay), []);
  useEffect(() => subscribeDaily(ymd, setDaily), [ymd]);
  useEffect(() => subscribeSoloBest(setBest), []);
  const [record, setRecord] = useState<DailyRecord | null>(null);
  useEffect(() => subscribeDailyRecord(setRecord), []);

  // ── 방식별 화면 상태 ──
  const [soloLimit, setSoloLimit] = useState<SoloLimit>(60);
  const [soloEnd, setSoloEnd] = useState<{ kind: EndKind; snap: Snap; prevBest?: number } | null>(null);
  const [actor, setActor] = useState<Who>(me);               // 이어 쌓기에서 지금 놓는 사람(시연에선 상대 차례도 해 볼 수 있다)
  const [passSnap, setPassSnap] = useState<Snap | null>(null);
  const [busy, setBusy] = useState(false);
  const [dailyView, setDailyView] = useState<'home' | 'merge'>('home');
  const [practice, setPractice] = useState(false);           // 하루 한 판 「한 번 더」 — 기록 안 함

  // ── 놀이 판 ──
  const cvRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const rt = useRef<KkomtrisRuntime | null>(null);
  const faces = useMemo<Faces | null>(() => (typeof window === 'undefined' ? null : loadFaces()), []);
  const modeRef = useRef(mode); modeRef.current = mode;
  const actorRef = useRef(actor); actorRef.current = actor;
  const relayRef = useRef(relay); relayRef.current = relay;
  const soloLimitRef = useRef(soloLimit); soloLimitRef.current = soloLimit;
  const bestRef = useRef(best); bestRef.current = best;
  const practiceRef = useRef(practice); practiceRef.current = practice;

  const onEnd = useCallback((kind: EndKind, snap: Snap) => {
    setPlaying(false); setHoney(false);
    const m = modeRef.current, who = actorRef.current;
    if (m === 'solo') {
      const lim = soloLimitRef.current;
      const prev = bestRef.current[myName]?.[soloKey(lim)];
      setSoloEnd({ kind, snap, prevBest: prev });
      void saveSoloBest(me, lim, snap.score, prev).catch(() => {});
    } else if (m === 'relay') {
      const prog = { grid: snap.grid, left: snap.left, team: snap.team, hugs: snap.hugs, honeyFor: null };
      if (kind === 'pass') setPassSnap(snap);
      else if (kind === 'won' || kind === 'over') void finishRelay(who, prog, kind).catch(() => say('저장이 안 됐어요. 인터넷을 확인해 주세요'));
    } else if (m === 'daily') {
      const blocked = snap.placed < DAILY_COUNT;
      if (!practiceRef.current) void saveDaily(playYmd.current, me, { grid: snap.grid, score: snap.score, hugs: snap.hugs, lines: snap.lines, blocked })
        .catch(() => say('아직 저장이 안 됐어요. 연결되면 다시 보낼게요', 3500));
      setDailyView('home');
    }
  }, [me, myName, say]);
  useEffect(() => {
    const again = () => { void resendDaily(me).catch(() => {}); };
    again();
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [me]);

  useEffect(() => {
    if (!cvRef.current || !faces) return;
    const r = new KkomtrisRuntime(cvRef.current, faces, {
      onHud: setHud,
      onEnd: (k, s) => onEndRef.current(k, s),
      onLock: (s) => {
        if (modeRef.current !== 'relay' || s.left <= 0 || s.team >= RELAY_GOAL) return;   // 넘기기·끝 직전 저장은 넘기기/끝 쪽이 한다(쓰기 순서 꼬임 방지)
        void saveRelayProgress(actorRef.current, { grid: s.grid, left: s.left, team: s.team, hugs: s.hugs, honeyFor: s.honey ? actorRef.current : null }).catch(() => {});
      },
      onHug: (who) => { void tapHaptic(); showPop(HUG_POP[who][popTurn.current[who]++ % HUG_POP[who].length]); },
      onLines: (n) => { void tapHaptic(); if (n >= 2) showPop(LINES_POP[popTurn.current.lines++ % LINES_POP.length]); },
    });
    rt.current = r;
    // 판은 남는 높이·폭을 꽉 채운다(우댕 12/21 「하단에 많이 빈공간… 더 꽉차게 안돼?」).
    const fit = () => {
      const a = areaRef.current; if (!a) return;
      const aw = a.clientWidth, ah = a.clientHeight;
      const c = Math.max(28, Math.min(64, Math.floor(Math.min((aw - 8) / COLS, (ah - 4) / (ROWS + SKY_ROWS)))));
      r.fit(c); setCell(c);
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (areaRef.current) ro.observe(areaRef.current);
    return () => { ro.disconnect(); r.destroy(); rt.current = null; };
  }, [faces]);
  const onEndRef = useRef(onEnd); onEndRef.current = onEnd;
  const showPop = useCallback((src: string) => {
    setPop({ src, key: Date.now() });
    clearTimeout(popTimer.current);
    popTimer.current = setTimeout(() => setPop(null), 1700);
  }, []);
  // 그림 미리 받아 두기(꼭! 순간에 늦게 뜨지 않게)
  useEffect(() => { [...HUG_POP.k, ...HUG_POP.u, ...LINES_POP].forEach((src) => { const im = new Image(); im.src = src; }); }, []);

  // 놀지 않을 때 판에 보여 줄 것
  useEffect(() => {
    const r = rt.current; if (!r || playing) return;
    if (mode === 'relay' && relay) r.show(relay.grid);
    else if (mode === 'daily' && daily[myName]) r.show(daily[myName]!.grid);
    else if (mode === 'solo' && soloEnd) r.show(soloEnd.snap.grid);
    else r.show(Array.from({ length: ROWS }, () => Array(COLS).fill(null)));
  }, [mode, relay, daily, myName, playing, soloEnd]);

  // 놀이 중 ← 는 바로 나가지 않고 「그만할까요?」(판이 그동안 멈춤) — Aside 검수 03 「확인 없이 판이 사라져요」
  const askBack = () => {
    if (!playing) { onBack(); return; }
    rt.current?.hold(true); setQuitTarget(null); setQuitAsk(true);
  };
  const keepPlaying = () => { setQuitAsk(false); rt.current?.hold(false); };
  const QUIT_NOTE: Record<Mode, string> = {
    solo: '이 판 점수는 남지 않아요',
    relay: '놓은 것까지는 저장돼 있어요. 다음에 이어서 해요',
    daily: practice ? '연습 판이라 기록과 상관없어요' : '이 판은 기록되지 않아요. 다음에 처음부터 다시 해요',
  };
  const switchModeNow = (m: Mode) => {
    if (m === mode) return;
    rt.current?.show(Array.from({ length: ROWS }, () => Array(COLS).fill(null)));
    setPlaying(false); setHoney(false); setSoloEnd(null); setPassSnap(null); setDailyView('home'); setPractice(false); setActor(me);
    setHud(null); setPop(null); setQuitAsk(false); setQuitTarget(null); setPauseAsk(false);
    setMode(m);
    window.history.replaceState(null, '', `/kkomtris?m=${m}`);
  };
  const switchMode = (m: Mode) => {
    if (m === mode) return;
    if (playing) { rt.current?.hold(true); setQuitTarget(m); setQuitAsk(true); return; }
    switchModeNow(m);
  };
  const confirmQuit = () => {
    if (quitTarget) switchModeNow(quitTarget);
    else onBack();
  };
  const pause = () => { if (!playing) return; rt.current?.hold(true); setPauseAsk(true); };
  const resume = () => { setPauseAsk(false); rt.current?.hold(false); };

  // ── 시작들 ──
  const startSolo = (lim: SoloLimit) => { setSoloLimit(lim); setSoloEnd(null); setPlaying(true); rt.current?.start({ mode: 'solo', limit: lim }); };
  const startRelayTurn = (who: Who) => {
    const s = relayRef.current; if (!s) return;
    setActor(who); actorRef.current = who;
    const h = s.honeyFor === who;
    const grid = cloneGrid(s.grid);
    const cleared = s.left === RELAY_PER_TURN ? breathe(grid) : 0;
    setHoney(h); setPlaying(true);
    rt.current?.start({ mode: 'relay', me: who, grid, left: s.left > 0 ? s.left : RELAY_PER_TURN, team: s.team, hugs: s.hugs, honey: h });
    if (cleared > 0) say('숨 고르기 — 맨 위를 비우고 시작해요');
    if (!cleared && s.lastGift && s.lastGift.from !== who && s.lastBy !== who) {
      say(s.lastGift.kind === 'honey' ? `${SUBJ[s.lastGift.from]} 꿀방울 선물 · 노란 단추로 녹여요` : `${SUBJ[s.lastGift.from]} 장난 구름 · 두 번 놓으면 하트로`);
    }
  };
  const newRound = async () => {
    setBusy(true);
    try {
      await startRelayRound(me, relayRef.current ?? null);
      // 새 판은 연 사람이 바로 시작(「내 차례예요」 창을 한 번 더 누르지 않게)
      setActor(me); actorRef.current = me; setHoney(false); setPlaying(true);
      rt.current?.start({ mode: 'relay', me, grid: newGrid(), left: RELAY_PER_TURN, team: 0, hugs: 0, honey: false });
    }
    catch { say('새 판을 못 열었어요. 인터넷을 확인해 주세요'); }
    finally { setBusy(false); }
  };
  const give = async (gift: GiftKind) => {
    if (!passSnap) return;
    setBusy(true);
    const ok = await passRelay(actor, { grid: passSnap.grid, left: 0, team: passSnap.team, hugs: passSnap.hugs, honeyFor: passSnap.honey ? actor : null }, gift).catch(() => false);
    setBusy(false);
    if (!ok) { say('판이 그사이 바뀌었어요. 다시 열어 볼게요'); }
    setPassSnap(null);
    if (ok) say(`${personOf(other(actor))}에게 넘겼어요${demo ? '' : ' — 알림이 가요'}`);
  };
  const startDaily = (again = false) => { playYmd.current = ymd; setPractice(again); setDailyView('home'); setPlaying(true); rt.current?.start({ mode: 'daily', seq }); };
  const melt = () => {
    if (rt.current?.melt()) { setHoney(false); say('사르르 — 칸 하나가 녹았어요'); }
    else say('녹일 칸이 아직 없어요');
  };

  // 하루 한 판 — 상대 판(시연에선 컴퓨터가 같은 꾸러미로 놓아 본 판)
  const mineDaily = daily[myName]?.grid ?? null;
  const partnerRes = useMemo(() => (demo ? (mineDaily ? botRun(seq, rng32(Number(ymd) + 7)) : null) : daily[partnerName] ?? null), [demo, mineDaily, seq, ymd, daily, partnerName]);
  const partnerDaily = partnerRes?.grid ?? null;
  const recordLine = record && record.days > 0
    ? `하루 한 판 전적 — 우댕 ${record.우댕}승 · 꼼이 ${record.꼼이}승${record.ties ? ` · 비김 ${record.ties}` : ''}` : null;

  // ── 판 위 창 ──
  let overlay: React.ReactNode = null;
  if (!playing) {
    if (mode === 'solo') {
      if (soloEnd) {
        const { snap } = soloEnd;
        const isBest = soloEnd.prevBest === undefined ? snap.score > 0 : snap.score > soloEnd.prevBest;
        overlay = (
          <>
            <CloudScene />
            <h2 className="font-dohyeon text-[24px] m-0">{soloEnd.kind === 'solo' ? '시간 끝!' : '꽉 찼어요!'}</h2>
            {soloEnd.kind !== 'solo' && <p className="m-0 -mt-1.5 text-[14px]" style={{ color: MUTE }}>둘이 구름 위로 밀려 올라왔어요</p>}
            <p className="m-0 text-[14px]">점수 <b>{snap.score}</b> · 지운 줄 <b>{snap.lines}</b> · 꼭! <b>{snap.hugs}</b></p>
            {isBest && <p className="m-0 text-[14px] font-bold" style={{ color: PINK }}>{soloLimit === 0 ? '끝까지 판' : LIM_LABEL[soloLimit]} 내 최고 점수예요!</p>}
            {(() => {
              const pb = best[partnerName]?.[soloKey(soloLimit)], lim = soloLimit === 0 ? '끝까지 판' : LIM_LABEL[soloLimit];
              if (!pb) return <p className="m-0 text-[14px]" style={{ color: MUTE }}>{TOPIC[partnerName]} 아직 {lim} 기록이 없어요</p>;
              if (snap.score > pb) return <p className="m-0 text-[14px] font-bold flex items-center gap-1" style={{ color: '#c98a00' }}><Crown size={15} fill="currentColor" />{partnerName} 최고 {pb}점을 넘었어요!</p>;
              if (snap.score === pb) return <p className="m-0 text-[14px] font-bold" style={{ color: PINK }}>{WITH[partnerName]} 똑같은 점수예요!</p>;
              return <p className="m-0 text-[14px]" style={{ color: MUTE }}>{partnerName} 최고 {pb}점 · <b style={{ color: INK }}>{pb - snap.score + 1}점</b> 더 내면 역전</p>;
            })()}
            <div className="flex gap-2"><BigBtn onClick={() => startSolo(soloLimit)}>다시 하기</BigBtn><BigBtn onClick={() => setSoloEnd(null)} style={{ background: '#fff', color: INK, border: `2px solid ${LINE}` }}>처음으로</BigBtn></div>
          </>
        );
      } else {
        overlay = (
          <>
            <Hero src={HERO.solo} />
            <h2 className="font-dohyeon text-[24px] m-0">혼자 한 판</h2>
            {HOW}
            <p className="m-0 text-[14px] font-bold">시간을 골라 시작해요</p>
            <div className="w-full grid grid-cols-3 gap-2">{([60, 120, 0] as SoloLimit[]).map((l) => <BigBtn key={l} onClick={() => startSolo(l)} style={{ minWidth: 0, paddingLeft: 6, paddingRight: 6 }}>{LIM_LABEL[l]}</BigBtn>)}</div>
            <p className="m-0 -mt-1 text-[12px]" style={{ color: MUTE }}>끝까지는 시간 없이 꽉 찰 때까지 해요</p>
            <BestBoard best={best} />
          </>
        );
      }
    } else if (mode === 'relay') {
      if (passSnap) {
        const to = other(actor);
        const high = passSnap.grid.slice(0, 3).some((row) => row.some(Boolean));
        overlay = (
          <>
            <h2 className="font-dohyeon text-[24px] m-0">{personOf(to)}에게 넘길까요?</h2>
            <p className="m-0 text-[14px]"><Face w={actor} size={28} /> 내 차례 8개 끝! 둘이 함께 지운 줄 <b>{Math.min(RELAY_GOAL, passSnap.team)}/{RELAY_GOAL}</b></p>
            <p className="m-0 text-[14px]">넘기면서 {personOf(to)}에게 선물 하나를 골라요</p>
            {high && <p className="m-0 text-[14px] font-extrabold" style={{ color: '#9a6a00' }}>판이 높아요 — 꿀방울을 보내 줄까요?</p>}
            <button type="button" disabled={busy} onClick={() => give('honey')} className="w-full max-w-[260px] min-h-[56px] rounded-[14px] flex flex-col gap-0.5 px-2.5 py-2 text-left disabled:opacity-50" style={{ border: high ? '3px solid #d79a00' : '2px solid #e6a91c', background: high ? '#ffeebd' : '#fff8de', color: INK, boxShadow: high ? '0 4px 14px rgba(215,154,0,.2)' : undefined }}>
              <b className="text-[16px]">꿀방울</b><span className="text-[12px]" style={{ color: MUTE }}>{personOf(to)} 차례에 막힌 칸 하나를 녹여 줘요</span>
            </button>
            <button type="button" disabled={busy} onClick={() => give('cloud')} className="w-full max-w-[260px] min-h-[56px] rounded-[14px] flex flex-col gap-0.5 px-2.5 py-2 text-left disabled:opacity-50" style={{ border: '2px solid #b9c6d6', background: '#f1f5fa', color: INK }}>
              <b className="text-[16px]">장난 구름</b><span className="text-[12px]" style={{ color: MUTE }}>판에 한 칸을 막아요. 꾸러미 두 번 놓으면 하트로 바뀌어요</span>
            </button>
          </>
        );
      } else if (relay === undefined) {
        overlay = <p className="m-0 text-[14px]" style={{ color: MUTE }}>판을 불러오는 중…</p>;
      } else if (relay === null || relay.status !== 'playing') {
        overlay = (
          <>
            {relay?.status === 'won' ? <><Train /><h2 className="font-dohyeon text-[24px] m-0">둘이 퇴근 열차 탔어요!</h2><p className="m-0 text-[14px]">함께 지운 줄 <b>{RELAY_GOAL}</b> · 꼭! <b>{relay.hugs}</b>{relay.wins > 1 ? <> · 지금까지 <b>{relay.wins}</b>번 성공</> : null}</p></>
              : relay?.status === 'over' ? <><CloudScene /><h2 className="font-dohyeon text-[24px] m-0">꽉 찼어요!</h2><p className="m-0 -mt-1.5 text-[14px]" style={{ color: MUTE }}>둘이 구름 위로 밀려 올라왔어요</p><p className="m-0 text-[14px]">함께 지운 줄 <b>{relay.team}/{RELAY_GOAL}</b> · 꼭! <b>{relay.hugs}</b></p></>
              : <><Hero src={HERO.relay} /><h2 className="font-dohyeon text-[24px] m-0">둘이 이어 쌓기</h2><p className="m-0 text-[14px]">한 판을 둘이 번갈아 쌓아요.<br />내가 8개 놓고 넘기면 {SUBJ[other(me)]} 그 판에 이어서 8개.</p>{HOW}<p className="m-0 text-[14px]">둘이 함께 <b>10줄</b> 지우면 퇴근 열차 성공!</p></>}
            <BigBtn disabled={busy} onClick={newRound}>{relay ? '새 판 열기' : '내가 먼저 시작'}</BigBtn>
          </>
        );
      } else if (relay.turn === me || (demo && relay.turn === actor)) {
        const t = relay.turn;
        const fromPartner = relay.lastBy === other(t) && relay.left === RELAY_PER_TURN;
        overlay = (
          <>
            <h2 className="font-dohyeon text-[24px] m-0">{fromPartner ? `${SUBJ[other(t)]} 판을 넘겼어요` : '내 차례예요'}</h2>
            <p className="m-0 text-[14px]">함께 지운 줄 <b>{relay.team}/{RELAY_GOAL}</b> · 남은 꾸러미 <b>{relay.left}</b></p>
            {fromPartner && relay.lastGift && <>
              <p className="m-0 text-[14px]">선물: <b>{relay.lastGift.kind === 'honey' ? '꿀방울' : '장난 구름'}</b></p>
              <p className="m-0 text-[14px]" style={{ color: INK }}>{relay.lastGift.kind === 'honey' ? '막힌 칸 하나를 녹여 줘요 · 노란 단추로' : '판에 구름 한 칸 · 꾸러미 두 번 놓으면 하트로'}</p>
            </>}
            <p className="m-0 text-[12px]" style={{ color: MUTE }}>{personOf(t) === '우댕' ? '꿀됑' : '꼼이'} 꾸러미가 더 자주 와요</p>
            <BigBtn onClick={() => startRelayTurn(t)}>{relay.left === RELAY_PER_TURN ? '이어 쌓으러 가기' : '이어서 하기'}</BigBtn>
          </>
        );
      } else {
        overlay = (
          <>
            <Face w={relay.turn} size={56} />
            <h2 className="font-dohyeon text-[24px] m-0">{personOf(relay.turn)} 차례예요</h2>
            <p className="m-0 text-[14px]">{SUBJ[relay.turn]} 8개 놓으면 {demo ? '내 차례가 돌아와요' : '알림으로 알려 드릴게요'}.<br />함께 지운 줄 <b>{relay.team}/{RELAY_GOAL}</b></p>
            {demo && <BigBtn onClick={() => startRelayTurn(relay.turn)}>시연: {personOf(relay.turn)} 차례도 해 보기</BigBtn>}
          </>
        );
      }
    } else {
      const mine = daily[myName];
      if (dailyView === 'merge' && mineDaily && partnerDaily) {
        const both = overlap(mineDaily, partnerDaily).length;
        const [left, right] = myName === '우댕' ? [mineDaily, partnerDaily] : [partnerDaily, mineDaily];
        overlay = (
          <>
            {faces && (() => {
              const ms = Math.max(12, Math.min(22, Math.floor((cell * COLS - 28) / 12)));
              return (
                <div className="flex flex-col items-center gap-1">
                  <div className="grid grid-cols-2 text-[12px] font-bold" style={{ width: ms * 12 }}>
                    <span className="flex items-center justify-center gap-1"><Face w="u" size={18} />우댕 판</span>
                    <span className="flex items-center justify-center gap-1"><Face w="k" size={18} />꼼이 판</span>
                  </div>
                  <Merged a={left} b={right} faces={faces} s={ms} />
                </div>
              );
            })()}
            <h2 className="font-dohyeon text-[24px] m-0">오늘의 한 장면</h2>
            <p className="m-0 text-[14px]">{both > 0 ? <>같은 자리에 둘 다 놓은 칸 <b>{both}개</b>에<br />금색 테두리와 별이 붙었어요.</> : '오늘은 스친 자리가 없어요.'}</p>
            <BigBtn onClick={() => setDailyView('home')} style={{ background: '#fff', color: INK, border: `2px solid ${LINE}` }}>돌아가기</BigBtn>
          </>
        );
      } else if (mine) {
        const ms = Math.max(12, Math.min(18, Math.floor((cell * COLS - 60) / 12)));
        overlay = (
          <>
            <h2 className="font-dohyeon text-[24px] m-0">{mine.blocked ? '오늘 판이 막혔어요' : '오늘의 14개 끝!'}</h2>
            {(() => {
              if (!partnerRes) return <p className="m-0 text-[14px]">점수 <b>{mine.score}</b> · 지운 줄 <b>{mine.lines}</b> · 꼭! <b>{mine.hugs}</b></p>;
              const d = mine.score - partnerRes.score;
              return <p className="m-0 text-[16px] font-extrabold flex items-center gap-1" style={{ color: d === 0 ? PINK : '#c98a00' }}>
                {d !== 0 && <Crown size={16} fill="currentColor" />}{d > 0 ? `오늘은 ${myName} 승! (+${d}점)` : d < 0 ? `오늘은 ${partnerName} 승! (+${-d}점)` : '오늘은 비겼어요!'}
              </p>;
            })()}
            <div className="flex gap-3 justify-center">
              {faces && (['우댕', '꼼이'] as Person[]).map((p) => {
                const r = p === myName ? mine : partnerRes, win = !!r && !!partnerRes && r.score > (p === myName ? partnerRes.score : mine.score);
                return <MiniBoard key={p} grid={r?.grid ?? null} faces={faces} s={ms} label={<><Face w={whoOf(p)} size={20} /> {p} {r ? <b className="tabular-nums" style={{ color: win ? '#c98a00' : INK }}>{r.score}점</b> : <span style={{ color: MUTE }}>아직</span>}</>} />;
              })}
            </div>
            {partnerRes && <DailyStatsTable mine={mine} partner={partnerRes} me={myName} />}
            {recordLine && <p className="m-0 text-[12px] font-bold" style={{ color: INK }}>{recordLine}</p>}
            {partnerDaily ? <BigBtn onClick={() => setDailyView('merge')}>두 판 합치기</BigBtn>
              : <p className="m-0 text-[14px]" style={{ color: MUTE }}>{SUBJ[other(me)]} 오늘 판을 끝내면 두 판을 합쳐 볼 수 있어요</p>}
            {demo && <p className="m-0 text-[12px]" style={{ color: MUTE }}>시연이라 {partnerName} 판은 컴퓨터가 같은 꾸러미로 놓아 본 거예요</p>}
            <button type="button" onClick={() => startDaily(true)} className="min-h-[44px] rounded-full px-4 text-[14px] font-bold" style={{ color: MUTE, border: `2px solid ${LINE}`, background: '#fff' }}>한 번 더 해 보기 (기록은 처음 것만)</button>
          </>
        );
      } else {
        const d = new Date();
        overlay = (
          <>
            <Hero src={HERO.daily} />
            <h2 className="font-dohyeon text-[24px] m-0">오늘의 꾸러미 14개</h2>
            <p className="m-0 text-[14px]">{d.getMonth() + 1}월 {d.getDate()}일 — {partnerName}도 오늘 <b>똑같은 14개</b>를 받아요.<br /><small className="text-[12px]" style={{ color: MUTE }}>처음 한 번만 기록돼요. 끝나면 두 판을 합쳐 봐요.</small></p>
            {HOW}
            {daily[partnerName] && <p className="m-0 text-[14px] font-bold" style={{ color: PINK }}>{SUBJ[other(me)]} 벌써 했어요!</p>}
            {recordLine && <p className="m-0 text-[12px] font-bold">{recordLine}</p>}
            <BigBtn onClick={() => startDaily(false)}>시작</BigBtn>
          </>
        );
      }
    }
  }

  const stageW = cell * COLS, stageH = Math.round(cell * (ROWS + SKY_ROWS));
  // 넘기기 창이 떠 있으면 그 판의 값(8번째가 지운 줄까지 반영 — 피클 12), 아니면 저장된 이어 쌓기 판
  const relayLive = mode === 'relay' && relay ? relay : null;   // 끝난 판(꽉 참·성공)도 그 판 숫자를 그대로 보인다
  const idleTeam = mode !== 'relay' ? null : passSnap ? `${Math.min(RELAY_GOAL, passSnap.team)}/${RELAY_GOAL}` : relayLive ? `${Math.min(RELAY_GOAL, relayLive.team)}/${RELAY_GOAL}` : null;
  const centerHud: [string, string] = playing && hud
    ? mode === 'daily' && practice ? ['연습 · 남은', hud.a[1]]
      : demo && mode === 'relay' && actor !== me ? [`${personOf(actor)} 차례`, hud.a[1]] : hud.a
    : ['', '—'];
  const leftHud: [string, string] = ['꼭!', playing && hud ? hud.c[1] : mode === 'relay' && passSnap ? String(passSnap.hugs) : relayLive ? String(relayLive.hugs) : '0'];
  const rightHud: [string, string] = playing && hud ? hud.b : idleTeam ? ['지운 줄', idleTeam] : [mode === 'relay' ? '지운 줄' : '점수', '0'];
  // 판 바로 위 한 줄 — 왼쪽 꼼이(꼭!), 가운데 시간·차례, 오른쪽 점수·지운 줄 + 꿀됑
  const hudRow = (
    <div className="shrink-0 h-[38px] grid grid-cols-3 items-center gap-1">
      <span className="flex items-center gap-1 min-w-0"><Face w="k" size={24} /><HudValue item={leftHud} /></span>
      <span className="flex items-center justify-center gap-1.5 min-w-0"><HudValue item={centerHud} /><NextPreview piece={playing && hud ? hud.next : null} /></span>
      <span className="flex items-center justify-end gap-1 min-w-0"><HudValue item={rightHud} /><Face w="u" size={24} /></span>
    </div>
  );

  return (
    <div className="h-[100dvh] overflow-hidden flex justify-center break-keep pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" style={{ background: '#fdf2f5', color: INK }}>
      <style>{`@keyframes kt-dz{50%{transform:translateY(3px) rotate(-4deg)}}.kt-doze img{animation:kt-dz 2.4s ease-in-out infinite}.kt-doze img+img{animation-delay:.6s}
@keyframes kt-pop{0%{opacity:0;transform:scale(.3) rotate(-8deg)}12%{opacity:1;transform:scale(1.12) rotate(3deg)}22%{transform:scale(1) rotate(0)}80%{opacity:1;transform:scale(1)}100%{opacity:0;transform:translateY(-10px) scale(.96)}}
.kt-pop{animation:kt-pop 1.7s ease-out both;transform-origin:50% 90%}
@media (prefers-reduced-motion:reduce){.kt-doze img{animation:none}.kt-pop{animation:none}}
@media (max-height:740px){.kt-hero{display:none}}`}</style>
      <div className="w-full max-w-[520px] h-full px-2 pb-2 flex flex-col gap-2">
        <header className="flex items-center h-12 shrink-0">
          <button type="button" onClick={askBack} aria-label="홈으로" className="w-11 h-11 flex items-center justify-center rounded-full" style={{ color: MUTE }}><ArrowLeft size={24} /></button>
          <h1 className="flex-1 flex items-center justify-center gap-1.5 m-0 font-dohyeon text-[24px] font-normal tracking-[.02em]">
            <Face w="k" size={26} />꼼트리스<Face w="u" size={26} />
          </h1>
          <button type="button" onClick={pause} disabled={!playing} aria-label="일시정지" className="w-11 h-11 flex items-center justify-center rounded-full disabled:invisible" style={{ color: MUTE }}><Pause size={22} fill="currentColor" /></button>
        </header>
        <nav className="grid grid-cols-3 gap-1.5 shrink-0" role="tablist" aria-label="놀이 방식">
          {TABS.map((t) => (
            <button key={t.m} type="button" role="tab" aria-selected={mode === t.m} onClick={() => switchMode(t.m)}
              className="min-h-[44px] rounded-[14px] text-[14px] font-extrabold px-1"
              style={mode === t.m ? { background: PINK, border: `2px solid ${PINK}`, color: '#fff' } : { background: '#fff', border: `2px solid ${LINE}`, color: INK }}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="relative" aria-live="polite">
          {hudRow}
          {toast && <div role="status" className="absolute inset-0 z-10 flex items-center justify-center rounded-full px-3 text-[14px] font-bold text-white whitespace-nowrap overflow-hidden text-ellipsis pointer-events-none" style={{ background: '#4b3940' }}>{toast}</div>}
        </div>
        <div ref={areaRef} className="flex-1 min-h-0 flex items-center justify-center">
          <div className="relative shrink-0 rounded-[20px] overflow-hidden" style={{ width: stageW, height: stageH, boxSizing: 'content-box', border: '2px solid #F0C9D5', boxShadow: '0 8px 20px rgba(116,70,84,.14), inset 0 0 0 1px rgba(255,255,255,.8)' }}>
            <canvas ref={cvRef} aria-label="놀이 판" className="block select-none" style={{ touchAction: 'none', WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }} />
            {pop && (() => {
              // 꼭!·헹가래 그림은 판 칸을 덮지 않게 하늘 띠 구석(안은 쪽)에 — Aside 검수 01 「판 아래 40%를 덮어 잘못 놓게 돼요」.
              //   꾸러미는 가운데서 나오니 구석은 비어 있다. 헹가래는 위 글자 줄을 잘라 낸다.
              const w = Math.floor(SKY_ROWS * cell * 0.95), cheer = LINES_POP.includes(pop.src);
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={pop.key} src={pop.src} alt="" aria-hidden="true" className="kt-pop absolute pointer-events-none select-none"
                  style={{ top: 2, right: 2, width: w, height: w, clipPath: cheer ? 'inset(21% 0 0 0)' : undefined, filter: 'drop-shadow(0 4px 8px rgba(200,110,140,.35))' }} />
              );
            })()}
            {overlay && (
              <div className="absolute inset-0 flex items-center justify-center p-2.5" style={{ background: 'rgba(253,242,245,.55)' }}>
                <div className="w-full max-h-full overflow-auto rounded-[18px] p-3.5 flex flex-col items-center gap-2.5 text-center [&>*]:shrink-0" style={{ background: 'rgba(255,255,255,.96)', border: `1.5px solid ${LINE}`, boxShadow: '0 10px 26px -12px rgba(200,110,140,.5)' }}>
                  {overlay}
                </div>
              </div>
            )}
            {quitAsk && (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-4" style={{ background: 'rgba(75,57,64,.35)' }}>
                <div role="alertdialog" aria-label="그만할까요?" className="w-full max-w-[260px] rounded-[18px] bg-white p-4 flex flex-col items-center gap-2.5 text-center" style={{ border: `1.5px solid ${LINE}` }}>
                  <b className="font-dohyeon text-[24px] font-normal">그만할까요?</b>
                  <p className="m-0 text-[14px] leading-[1.45]" style={{ color: MUTE }}>{QUIT_NOTE[mode]}</p>
                  <div className="w-full grid grid-cols-2 gap-2 mt-1">
                    <button type="button" onClick={confirmQuit} className="min-h-[44px] rounded-[14px] text-[16px] font-extrabold bg-white" style={{ border: `2px solid ${LINE}`, color: INK }}>그만하기</button>
                    <button type="button" onClick={keepPlaying} className="min-h-[44px] rounded-[14px] text-[16px] font-extrabold text-white" style={{ background: PINK }}>계속하기</button>
                  </div>
                </div>
              </div>
            )}
            {pauseAsk && (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-4" style={{ background: 'rgba(75,57,64,.35)' }}>
                <div role="alertdialog" aria-label="잠깐 쉬어요" className="w-full max-w-[260px] rounded-[18px] bg-white p-4 flex flex-col items-center gap-2.5 text-center" style={{ border: `1.5px solid ${LINE}` }}>
                  <b className="font-dohyeon text-[24px] font-normal">잠깐 쉬어요</b>
                  <p className="m-0 text-[14px] leading-[1.45]" style={{ color: MUTE }}>판과 시간은 그대로 멈춰 있어요</p>
                  <div className="w-full grid grid-cols-2 gap-2 mt-1">
                    <button type="button" onClick={onBack} className="min-h-[44px] rounded-[14px] text-[16px] font-extrabold bg-white" style={{ border: `2px solid ${LINE}`, color: INK }}>그만하기</button>
                    <button type="button" onClick={resume} className="min-h-[44px] rounded-[14px] text-[16px] font-extrabold text-white" style={{ background: PINK }}>계속하기</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className={`grid gap-2 shrink-0 ${playing && honey ? 'grid-cols-5' : 'grid-cols-4'}`}>
          {([['L', '◀', '왼쪽'], ['U', '↻', '돌리기'], ['R', '▶', '오른쪽'], ['D', '⬇', '떨어뜨리기']] as const).map(([k, g, t]) => (
            <button key={k} type="button" aria-label={t} disabled={!playing || pauseAsk || quitAsk}
              onClick={() => { const r = rt.current; if (!r) return; if (k === 'L') r.move(-1); else if (k === 'R') r.move(1); else if (k === 'U') r.rotate(); else r.hard(); }}
              className="min-h-[58px] rounded-2xl bg-white flex flex-col items-center justify-center gap-px active:scale-95 transition-transform disabled:opacity-60"
              style={{ border: `2px solid ${LINE}`, color: INK, touchAction: 'manipulation' }}>
              <b className="text-[24px] leading-none">{g}</b><small className="text-[12px] font-bold" style={{ color: MUTE }}>{t}</small>
            </button>
          ))}
          {playing && honey && (
            <button type="button" onClick={melt} disabled={pauseAsk || quitAsk} className="min-h-[58px] rounded-2xl flex flex-col items-center justify-center gap-px text-[14px] font-extrabold leading-tight active:scale-95 transition-transform disabled:opacity-60" style={{ border: '2px solid #e6a91c', background: '#ffe39a', color: INK }}>
              꿀방울<small className="text-[12px] font-bold" style={{ color: '#8a6512' }}>쓰기</small>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
