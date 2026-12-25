'use client';
// 홈 「오늘의 미션」 카드 — 꼼이가 맡긴 미션이 있을 때만 홈 맨 위에 정사각으로 뜬다.
//   모양: 제미나이 1안(하늘을 나는 히어로) · 작별: 2안(RPG 대화창 ▼ 타이핑 → 지니) — 우댕 12/15 고름(art/kkuldaeng/super-errand/DESIGN_ROUTE.md).
//   우댕 = 체크(8초 되돌리기), 꼼이 = 상태만 + 줄 누르면 고치기·취소.
//   오늘 묶음(오늘 기한 + 밀린 것)을 다 끝내면 작별 장면 한 번(errandCelebrations.seenBy) — 꼼이가 그때 안 보고 있었으면 다음에 홈을 볼 때.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Plus } from 'lucide-react';
import {
  subscribeErrands, subscribeCelebrations, markCelebrationSeen, errandBoard, openErrandSheet,
  markPendingDone, undoPendingDone, pendingIds, subscribePending, resendDone, isUnsent, inTodayBundle, SUPER_KKUL_IMG,
  type Errand, type ErrandCelebration,
} from '@/lib/errands';
import ErrandRow from './ErrandRow';

const EMPTY: string[] = [];
let pendingSnap: string[] = EMPTY;
function pendingSnapshot(): string[] {
  const ids = pendingIds();
  if (ids.length === pendingSnap.length && ids.every((x, i) => x === pendingSnap[i])) return pendingSnap;
  pendingSnap = ids.length ? ids : EMPTY;
  return pendingSnap;
}
/** 8초 되돌리기 중인 미션 id 목록 */
export function usePendingDone(): string[] {
  return useSyncExternalStore(subscribePending, pendingSnapshot, () => EMPTY);
}
/** 1분마다 바뀌는 지금(기한 지남·오늘/내일 판단용) */
export function useMinuteNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    const vis = () => { if (document.visibilityState === 'visible') setNow(new Date()); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return now;
}

const played = new Set<string>();   // 같은 실행 안에서 작별을 두 번 틀지 않게(시연·연습은 seenBy 를 못 씀)
const FAREWELL_TEXT = '슈퍼 꿀됑이 오늘 할 일을 모두 완료했습니다.';

/** 카드가 다른 화면(꼼톡·편지·창·앱 잠금)에 덮여 있나.
 *  ⚠️ 꼼톡은 홈 위에 덮이는 창이라 홈이 그대로 살아 있고, IntersectionObserver 는 덮여도 「보임」이라 한다
 *     → 12/15 꼼이가 꼼톡을 보던 사이 작별이 홈 뒤에서 혼자 끝나 「봤음」으로 찍혔다.
 *     카드의 보이는 부분에서 세 점을 찍어 맨 위에 있는 게 카드 안 것인지 직접 본다(둘 이상 덮이면 덮임 — 떠다니는 하트 하나에 안 흔들리게). */
function coveredNow(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const x0 = Math.max(r.left, 0), x1 = Math.min(r.right, window.innerWidth);
  const y0 = Math.max(r.top, 0), y1 = Math.min(r.bottom, window.innerHeight);
  if (x1 - x0 < 8 || y1 - y0 < 8) return true;
  const cx = (x0 + x1) / 2;
  let hidden = 0;
  for (const fy of [0.3, 0.5, 0.7]) {
    const hit = document.elementFromPoint(cx, y0 + (y1 - y0) * fy);
    if (hit && !el.contains(hit) && hit !== document.body && hit !== document.documentElement) hidden++;
  }
  return hidden >= 2;
}

export default function SuperErrandCard({ me }: { me: string }) {
  const [list, setList] = useState<Errand[]>([]);
  const [cel, setCel] = useState<ErrandCelebration | null>(null);
  useEffect(() => subscribeErrands(setList), []);
  useEffect(() => { if (me === '우댕') resendDone(); }, [me]);   // 지난번에 못 보낸 완료
  useEffect(() => subscribeCelebrations(me, setCel), [me]);
  const pend = usePendingDone();
  const now = useMinuteNow();
  const board = useMemo(() => errandBoard(list, now), [list, now]);

  // 마지막 미션을 끝낸 직후 작별 문서가 오기 전 잠깐 카드가 꺼졌다 켜지지 않게 4초 붙잡는다(끝낸 게 있을 때만).
  const [hold, setHold] = useState(false);
  const prevOpen = useRef(board.open.length);
  useEffect(() => {
    if (prevOpen.current > 0 && board.open.length === 0 && board.doneToday.length > 0) {
      setHold(true);
      const t = setTimeout(() => setHold(false), 4000);
      prevOpen.current = 0;
      return () => clearTimeout(t);
    }
    prevOpen.current = board.open.length;
  }, [board.open.length, board.doneToday.length]);

  const [farewell, setFarewell] = useState<ErrandCelebration | null>(null);
  const celReady = cel && !played.has(cel.id) ? cel : null;
  const visible = board.open.length > 0 || !!celReady || !!farewell || hold;

  // 작별 — 카드가 화면에 반 넘게 보이고 앱이 앞에 있을 때 시작(꼼이가 홈을 열고 실제로 볼 때).
  //   ⚠️ 보임 여부를 상태로 들고, 앱이 앞으로 올 때(visibilitychange) 다시 본다 — 켜지는 순간 한 번만 재면 놓친다.
  const boxRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [farewellH, setFarewellH] = useState(300);
  const [fg, setFg] = useState(true);
  useEffect(() => {
    const up = () => setFg(document.visibilityState === 'visible');
    up();
    document.addEventListener('visibilitychange', up);
    return () => document.removeEventListener('visibilitychange', up);
  }, []);
  useEffect(() => {
    if (!visible) { setInView(false); return; }
    const el = boxRef.current;
    if (!el) return;
    const io = new IntersectionObserver((ents) => {
      const e = ents[ents.length - 1];
      setInView(!!e && e.isIntersecting && e.intersectionRatio >= 0.5);
    }, { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);
  // 덮임 — 볼 장면이 있을 때만 0.5초마다 잰다(평소엔 안 돈다).
  const [clear, setClear] = useState(false);
  const watching = (!!celReady || !!farewell) && inView && fg;
  useEffect(() => {
    if (!watching) { setClear(false); return; }
    const check = () => { const el = boxRef.current; setClear(!!el && !coveredNow(el)); };
    check();
    const t = setInterval(check, 500);
    return () => clearInterval(t);
  }, [watching]);
  useEffect(() => {
    if (!celReady || farewell || !inView || !fg || !clear) return;
    const t = setTimeout(() => {   // 카드가 먼저 「2/2 완료」를 잠깐 보여 준 뒤 시작
      played.add(celReady.id);
      setFarewellH(Math.max(boxRef.current?.offsetHeight ?? 0, 300));
      setFarewell(celReady);
    }, 700);
    return () => clearTimeout(t);
  }, [celReady, farewell, inView, fg, clear]);
  // 보는 도중 덮이거나(꼼톡 열기) 앱을 내리거나 카드를 밀어 올리면 멈추고 「봤음」을 찍지 않는다 → 다시 홈을 볼 때 처음부터.
  useEffect(() => {
    if (!farewell || (inView && fg && clear)) return;
    played.delete(farewell.id);
    setFarewell(null);
  }, [farewell, inView, fg, clear]);

  const endFarewell = () => {
    const c = farewell;
    setFarewell(null);
    setHold(false);
    if (c) void markCelebrationSeen(c.id, me);
  };

  if (me !== '우댕' && me !== '꼼이') return null;
  const rows = [...board.open, ...board.doneToday];
  const shown = rows.length <= 3 ? rows : rows.slice(0, 2);
  const more = rows.length - shown.length;
  const total = board.bundleTotal;
  const doneN = board.bundleDone + board.open.filter((e) => pend.includes(e.id) && inTodayBundle(e, now)).length;
  const sub = total > 0 ? `${Math.min(doneN, total)}/${total} 완료` : `미션 ${board.open.length}개`;
  const pct = total > 0 ? Math.min(1, doneN / total) : 0;
  const pendingOne = pend.find((id) => board.open.some((e) => e.id === id));
  const isKkomi = me === '꼼이';

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div key="super-errand" className="overflow-visible"
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, height: 'auto' }}
          exit={{ opacity: 0, height: 0, marginBottom: 0, transition: { duration: 0.45, ease: 'easeInOut' } }}>
          {/* 높이는 내용만큼 — 정사각 고정이던 때 미션 둘이면 아래 1/3이 비었다(우댕 12/15 「하단에 이 버려진 공간은 뭐야?」) */}
          <div ref={boxRef}
            className="relative w-full overflow-hidden rounded-[26px] border border-[#E4D2D2] bg-white/75 backdrop-blur-md"
            style={{ boxShadow: 'var(--sd-shadow-card)', height: farewell ? farewellH : undefined }}>
            {farewell ? (
              <Farewell onDone={endFarewell} />
            ) : (
              <div className="flex flex-col">
                {/* 위 — 하늘 + 날아가는 슈퍼 꿀됑 */}
                <div className={`relative ${isKkomi ? 'h-[148px]' : 'h-[128px]'} shrink-0 border-b border-[#E4D2D2]`}
                  style={{ background: 'linear-gradient(180deg,#E6F3FF 0%,#F8FBFF 60%,rgba(255,255,255,.9) 100%)' }}>
                  <span aria-hidden className="absolute left-[7%] top-[16%] h-4 w-12 rounded-full bg-white/85" />
                  <span aria-hidden className="absolute left-[38%] top-[36%] h-3 w-9 rounded-full bg-white/85" />
                  <span aria-hidden className="absolute right-[44%] top-[22%] flex flex-col gap-1.5 opacity-40">
                    <i className="block h-[2px] w-6 -rotate-[10deg] rounded bg-[#E85A5A]" />
                    <i className="-ml-1.5 block h-[2px] w-8 -rotate-[10deg] rounded bg-[#E85A5A]" />
                    <i className="ml-1 block h-[2px] w-[18px] -rotate-[10deg] rounded bg-[#E85A5A]" />
                  </span>
                  <button type="button" onClick={() => openErrandSheet({ kind: 'list' })}
                    className="absolute left-5 top-4 z-[2] text-left" aria-label="미션 모두 보기">
                    <div className="font-dohyeon text-[21px] leading-none tracking-[0.01em] text-[#2E1D26]">오늘의 미션</div>
                    <div className="mt-1.5 text-[12.5px] font-semibold text-[#EE7C6C]">{sub}</div>
                  </button>
                  {isKkomi && (
                    <button type="button" onClick={() => openErrandSheet({ kind: 'new' })}
                      className="absolute bottom-3 left-4 z-[2] inline-flex h-8 items-center gap-1 rounded-full border border-[#E4D2D2] bg-white/80 px-3 text-[12px] font-bold text-[#E4685E] active:scale-95">
                      <Plus className="h-3.5 w-3.5" strokeWidth={2.6} /> 더 맡기기
                    </button>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={SUPER_KKUL_IMG} alt="날아가는 슈퍼 꿀됑" draggable={false}
                    className="kk-superfly pointer-events-none absolute -right-[3%] -top-[4%] z-[1] h-[112%] w-auto max-w-[52%] object-contain"
                    style={{ filter: 'drop-shadow(0 6px 12px rgba(70,55,60,.22))' }} />
                </div>
                {/* 아래 — 체크 목록 */}
                <div className="flex flex-col gap-[6px] px-4 pb-3.5 pt-3">
                  {total > 0 && (
                    <div className="h-[3px] w-full shrink-0 overflow-hidden rounded bg-[#E4D2D2]" aria-hidden>
                      <div className="h-full bg-[#E4685E] transition-[width] duration-500" style={{ width: `${pct * 100}%` }} />
                    </div>
                  )}
                  {shown.map((e) => (
                    <ErrandRow key={e.id} e={e} me={me} now={now} compact checked={pend.includes(e.id)}
                      onCheck={() => (pend.includes(e.id) ? undoPendingDone(e.id) : markPendingDone(e.id, me))}
                      onOpen={() => openErrandSheet(isKkomi && e.status === 'open' ? { kind: 'edit', id: e.id } : { kind: 'list' })} />
                  ))}
                  {more > 0 && (
                    <button type="button" onClick={() => openErrandSheet({ kind: 'list' })}
                      className="py-0.5 text-center text-[12px] font-semibold text-[#9C8A8C]">외 {more}개 더</button>
                  )}
                  {/* 8초 되돌리기 띠 — 목록 아래에 끼워 넣는다(겹쳐 띄우면 내용 높이 카드에선 방금 체크한 줄을 가린다) */}
                  <AnimatePresence initial={false}>
                    {pendingOne && (
                      <motion.div key="undo" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
                        <div className="mt-1 flex items-center justify-between rounded-2xl bg-[#2E1D26] py-2 pl-4 pr-2 text-[13.5px] text-white">
                          <span className="font-medium">{isUnsent(pendingOne) ? '완료를 보내는 중이에요' : '완료했어요'}</span>
                          <button type="button" onClick={() => undoPendingDone(pendingOne)}
                            className="h-9 rounded-xl bg-[#EE7C6C] px-3.5 text-[13px] font-bold">되돌리기</button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** 작별 장면(2안) — 0.25초 떠오름 → 글자당 55ms 타이핑(▼ 깜빡) → 0.55초 멈춤 → 지니처럼 말려 사라짐 0.7초 + 별 → 끝.
 *  누르면 타이핑을 바로 끝낸다. 움직임 줄이기 설정이면 문구만 1초 보이고 끝. */
function Farewell({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? FAREWELL_TEXT.length : 0);
  const [lift, setLift] = useState(false);
  const [genie, setGenie] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const typed = n >= FAREWELL_TEXT.length;

  useEffect(() => {
    if (reduce) { const t = setTimeout(() => doneRef.current(), 1600); return () => clearTimeout(t); }
    const a = setTimeout(() => setLift(true), 250);
    return () => clearTimeout(a);
  }, [reduce]);
  useEffect(() => {
    if (reduce || typed) return;
    const t = setTimeout(() => setN((x) => x + 1), n === 0 ? 500 : 55);
    return () => clearTimeout(t);
  }, [n, typed, reduce]);
  useEffect(() => {
    if (reduce || !typed) return;
    const g = setTimeout(() => setGenie(true), 550);
    const e = setTimeout(() => doneRef.current(), 550 + 700 + 450);
    return () => { clearTimeout(g); clearTimeout(e); };
  }, [typed, reduce]);

  return (
    <motion.div role="status" aria-live="polite" aria-label={FAREWELL_TEXT}
      onClick={() => setN(FAREWELL_TEXT.length)}
      className="flex h-full flex-col items-center justify-between p-4"
      animate={{ y: lift ? -8 : 0 }} transition={{ duration: 0.25, ease: 'easeOut' }}
      style={{ background: 'linear-gradient(180deg,#E6F3FF 0%,#F8FBFF 45%,#FFFFFF 100%)' }}>
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SUPER_KKUL_IMG} alt="" draggable={false}
          className="h-full max-h-[170px] w-auto object-contain"
          style={{
            transformOrigin: '50% 100%',
            transition: 'transform .7s cubic-bezier(.4,0,.2,1), opacity .7s, filter .7s',
            transform: genie ? 'scale(0.05) rotate(720deg) translateY(120px)' : 'none',
            opacity: genie ? 0 : 1, filter: genie ? 'blur(6px)' : 'none',
          }} />
        {genie && (
          <div className="pointer-events-none absolute inset-0" aria-hidden>
            {[['18%', '20%', '⭐'], ['24%', '74%', '✨'], ['70%', '26%', '🌟'], ['64%', '70%', '⭐'], ['42%', '10%', '✨'], ['48%', '86%', '✨']].map(([t, l, s], i) => (
              <span key={i} className="kk-genie-star absolute text-[16px]" style={{ top: t, left: l, animationDelay: `${i * 40}ms` }}>{s}</span>
            ))}
          </div>
        )}
      </div>
      <div className="flex min-h-[88px] w-full flex-col justify-between rounded-2xl border-2 border-[#E4D2D2] bg-[#2E1D26] px-4 py-3 text-[#FBF8F2]"
        style={{ boxShadow: 'inset 0 2px 4px rgba(0,0,0,.3)' }}>
        <div className="min-h-[40px] text-[14.5px] font-medium leading-[1.45]">{FAREWELL_TEXT.slice(0, n)}</div>
        {!genie && <div className="kk-rpg-blink self-end text-[11px] text-[#EE7C6C]" aria-hidden>▼</div>}
      </div>
    </motion.div>
  );
}
