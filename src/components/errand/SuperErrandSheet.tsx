'use client';
// 슈퍼 꿀됑 맡기기·고치기·목록 창 — 홈에 하나만 두고 openErrandSheet() 신호로 연다(꼼톡 ＋·호출 띠·우댕Now 단추·홈 카드).
//   모양: 제미나이 1안 시트(sheet-wrapper). 기한 2×2: 오늘 안에(기본) / 시간 정하기 / 내일까지 / 기한 없음 (GPT 상의).
//   ⚠️ 서버가 받았다고 할 때까지 창을 닫지 않는다(「맡겼어요」 했는데 안 간 일 방지, 12/15 톡 사라짐 사고와 같은 이유).
//   ⚠️ 홈은 main.z-10 안이라 body 로 portal(gotcha-home-overlay-portal). 꼼톡(z-60)보다 위.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import {
  ERRAND_SHEET_EVENT, ERRAND_TITLE_MAX, SUPER_KKUL_IMG, subscribeErrands, errandBoard, createErrand, updateErrand,
  cancelErrand, kstYmd, kstTomorrowYmd, markPendingDone, undoPendingDone, isUnsent, openErrandSheet,
  type Errand, type ErrandSheetMode, type Deadline,
} from '@/lib/errands';
import { kstParts } from '@/lib/kst';
import ErrandRow from './ErrandRow';
import { usePendingDone, useMinuteNow } from './SuperErrandCard';

type Choice = 'today' | 'time' | 'tomorrow' | 'none';
const CHOICES: { id: Choice; label: string }[] = [
  { id: 'today', label: '오늘 안에' }, { id: 'time', label: '시간 정하기' },
  { id: 'tomorrow', label: '내일까지' }, { id: 'none', label: '기한 없음' },
];

function useKeyboardInset(on: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (!on) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const up = () => {
      const base = Math.max(window.innerHeight, document.documentElement.clientHeight);
      const c = Math.max(0, Math.round(base - vv.height - vv.offsetTop));
      setInset(c > 80 ? c : 0);
    };
    up();
    vv.addEventListener('resize', up);
    vv.addEventListener('scroll', up);
    return () => { vv.removeEventListener('resize', up); vv.removeEventListener('scroll', up); setInset(0); };
  }, [on]);
  return inset;
}

/** 시간 정하기의 처음 값 — 지금부터 2시간 뒤 정각(밤 11시 넘으면 내일 낮 12시) */
function defaultTime(now: Date): { day: 'today' | 'tomorrow'; hm: string } {
  const p = kstParts(now);
  const h = p.hour + 2;
  if (h <= 23) return { day: 'today', hm: `${String(h).padStart(2, '0')}:00` };
  return { day: 'tomorrow', hm: '12:00' };
}
function kstDate(ymd: string, hm: string): Date { return new Date(`${ymd}T${hm}:00+09:00`); }

export default function SuperErrandSheetHost({ me }: { me: string }) {
  const [mode, setMode] = useState<ErrandSheetMode | null>(null);
  const [mounted, setMounted] = useState(false);
  const [list, setList] = useState<Errand[]>([]);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent<ErrandSheetMode>).detail;
      if (!m) return;
      if (m.kind !== 'list' && me !== '꼼이') { setMode({ kind: 'list' }); return; }   // 맡기기·고치기는 꼼이만
      setMode(m);
    };
    window.addEventListener(ERRAND_SHEET_EVENT, on);
    return () => window.removeEventListener(ERRAND_SHEET_EVENT, on);
  }, [me]);
  const [loaded, setLoaded] = useState(false);
  const subscribed = !!mode;
  useEffect(() => {
    if (!subscribed) { setLoaded(false); return; }
    return subscribeErrands((l) => { setList(l); setLoaded(true); });
  }, [subscribed]);
  const kb = useKeyboardInset(!!mode);
  if (!mounted || (me !== '우댕' && me !== '꼼이')) return null;
  const editing = mode?.kind === 'edit' ? list.find((e) => e.id === mode.id) ?? null : null;

  return createPortal(
    <AnimatePresence>
      {mode && (
        <>
          <motion.div key="dim" className="fixed inset-0 z-[90] bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setMode(null)} />
          <motion.div key="sheet" role="dialog" aria-modal="true" aria-label="슈퍼 꿀됑 미션"
            className="fixed inset-x-0 z-[91] mx-auto max-h-[86vh] max-w-[480px] overflow-y-auto rounded-t-[26px] border border-b-0 border-[#E4D2D2] bg-[#FFFDFC] px-5 pt-3"
            style={{ bottom: kb, paddingBottom: kb ? 14 : 'max(1.2rem, env(safe-area-inset-bottom))' }}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 340, damping: 34 }}>
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#E4D2D2]" />
            {mode.kind === 'list'
              ? <ListView me={me} list={list} onClose={() => setMode(null)} />
              : mode.kind === 'edit' && !loaded
                ? <p className="py-8 text-center text-[14px] text-[#9C8A8C]">불러오는 중…</p>
                : <FormView key={mode.kind === 'edit' ? mode.id : 'new'} me={me} errand={editing} initialTitle={mode.kind === 'new' ? mode.title : undefined}
                    missing={mode.kind === 'edit' && !editing} onClose={() => setMode(null)} />}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function SheetHead({ title }: { title: string }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SUPER_KKUL_IMG} alt="" className="h-12 w-12 shrink-0 object-contain" draggable={false} />
      {/* ⚠️ 도현체엔 「됑」 글자가 없어(KS X 1001 밖) 섞여 보인다 → 창 제목은 앱 글꼴 굵게 */}
      <div className="text-[18px] font-bold leading-[1.3] text-[#2E1D26] break-keep">{title}</div>
    </div>
  );
}

function FormView({ me, errand, initialTitle, missing, onClose }: {
  me: string; errand: Errand | null; initialTitle?: string; missing: boolean; onClose: () => void;
}) {
  const now = useMemo(() => new Date(), []);
  const today = kstYmd(now), tomorrow = kstTomorrowYmd(now);
  const init = useMemo(() => {
    const dt = defaultTime(now);
    if (!errand) return { title: initialTitle ?? '', choice: 'today' as Choice, tday: dt.day, hm: dt.hm };
    if (errand.deadlineType === 'none') return { title: errand.title, choice: 'none' as Choice, tday: dt.day, hm: dt.hm };
    if (errand.deadlineType === 'time' && errand.dueAt) {
      const p = kstParts(errand.dueAt);
      return { title: errand.title, choice: 'time' as Choice, tday: (errand.dueDay === tomorrow ? 'tomorrow' : 'today') as 'today' | 'tomorrow',
        hm: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}` };
    }
    return { title: errand.title, choice: (errand.dueDay === tomorrow ? 'tomorrow' : 'today') as Choice, tday: dt.day, hm: dt.hm };
  }, [errand, initialTitle, now, tomorrow]);
  const [title, setTitle] = useState(init.title);
  const [choice, setChoice] = useState<Choice>(init.choice);
  const [tday, setTday] = useState<'today' | 'tomorrow'>(init.tday);
  const [hm, setHm] = useState(init.hm);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [err, setErr] = useState('');
  const [askCancel, setAskCancel] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!errand) setTimeout(() => inputRef.current?.focus(), 250); }, [errand]);

  if (missing) return <p className="py-8 text-center text-[14px] text-[#6E5457]">이 미션은 이미 끝났거나 취소됐어요.</p>;
  if (errand && errand.status !== 'open') return <p className="py-8 text-center text-[14px] text-[#6E5457]">이 미션은 {errand.status === 'done' ? '슈퍼 꿀됑이 이미 끝냈어요 ✨' : '취소됐어요.'}</p>;

  const dl: Deadline | null = (() => {
    if (choice === 'none') return { type: 'none', dueDay: null, dueAt: null };
    if (choice === 'today') return { type: 'day', dueDay: today, dueAt: null };
    if (choice === 'tomorrow') return { type: 'day', dueDay: tomorrow, dueAt: null };
    if (!/^\d{2}:\d{2}$/.test(hm)) return null;
    const ymd = tday === 'today' ? today : tomorrow;
    return { type: 'time', dueDay: ymd, dueAt: kstDate(ymd, hm) };
  })();
  const past = choice === 'time' && dl?.dueAt != null && dl.dueAt.getTime() <= Date.now();
  const can = title.trim().length > 0 && !!dl && !past && !busy;

  const submit = async () => {
    if (!can || !dl) return;
    setBusy(true); setErr(''); setSlow(false);
    const slowT = setTimeout(() => setSlow(true), 6000);
    try {
      if (errand) await updateErrand(errand.id, title, dl);
      else await createErrand(me, title, dl);
      onClose();
    } catch {
      setErr('안 갔어요. 연결을 확인하고 다시 눌러 주세요.');
    } finally { clearTimeout(slowT); setBusy(false); setSlow(false); }
  };
  const doCancel = async () => {
    if (!errand) return;
    setBusy(true);
    try { await cancelErrand(errand.id); onClose(); }
    catch { setErr('취소가 안 됐어요. 다시 눌러 주세요.'); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <SheetHead title={errand ? '미션 고치기' : '슈퍼 꿀됑에게 맡기실 일이 있으십니까?'} />
      <input ref={inputRef} value={title} maxLength={ERRAND_TITLE_MAX} onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
        placeholder="예: 세탁소에 옷 맡기기" enterKeyHint="done"
        className="w-full rounded-xl border border-[#E4D2D2] bg-[#FAF6F5] px-3.5 py-3 text-[16px] text-[#2E1D26] outline-none placeholder:text-[#9C8A8C] focus:border-[#EE7C6C]" />
      <div className="mt-3 grid grid-cols-2 gap-2">
        {CHOICES.map((c) => (
          <button key={c.id} type="button" aria-pressed={choice === c.id} onClick={() => setChoice(c.id)}
            className={`h-11 rounded-xl border text-[14px] font-semibold transition active:scale-[0.98] ${choice === c.id ? 'border-[#EE7C6C] bg-[#FDEBE6] text-[#E4685E]' : 'border-[#E4D2D2] bg-[#F1EBEA] text-[#6E5457]'}`}>
            {c.label}
          </button>
        ))}
      </div>
      {choice === 'time' && (
        <div className="mt-2.5 flex items-center gap-2">
          {(['today', 'tomorrow'] as const).map((d) => (
            <button key={d} type="button" aria-pressed={tday === d} onClick={() => setTday(d)}
              className={`h-11 rounded-full border px-4 text-[14px] font-semibold ${tday === d ? 'border-[#2E1D26] bg-[#2E1D26] text-white' : 'border-[#E4D2D2] bg-white text-[#6E5457]'}`}>
              {d === 'today' ? '오늘' : '내일'}
            </button>
          ))}
          <input type="time" value={hm} onChange={(e) => setHm(e.target.value)} aria-label="몇 시까지"
            className="h-11 flex-1 rounded-xl border border-[#E4D2D2] bg-[#FAF6F5] px-3 text-[16px] text-[#2E1D26]" />
          <span className="text-[14px] font-semibold text-[#6E5457]">까지</span>
        </div>
      )}
      {past && <p className="mt-2 text-[13px] font-semibold text-[#C2710C]">이미 지난 시각이에요. 시간을 다시 골라 주세요.</p>}
      {err && <p role="alert" className="mt-2 text-[13px] font-semibold text-[#C9524F]">{err}</p>}
      {slow && !err && <p className="mt-2 text-[13px] text-[#6E5457]">연결이 느려요… 연결되면 바로 맡겨져요. 앱을 끄지 말고 잠깐만요.</p>}
      <button type="button" onClick={() => void submit()} disabled={!can}
        className="mt-4 h-12 w-full rounded-xl bg-[#E4685E] text-[15.5px] font-bold text-white shadow-[0_4px_10px_rgba(228,104,94,.3)] transition active:scale-[0.99] disabled:opacity-45">
        {busy ? (errand ? '고치는 중…' : '맡기는 중…') : (errand ? '고치기' : '맡기기')}
      </button>
      {errand && (
        askCancel ? (
          <div className="mt-3 rounded-xl bg-[#F7F1F0] p-3 text-center">
            <p className="text-[14px] font-semibold text-[#2E1D26]">「{errand.title}」 미션을 취소할까요?</p>
            <p className="mt-0.5 text-[12.5px] text-[#6E5457]">우댕에게 취소 알림이 가요.</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setAskCancel(false)} className="h-11 rounded-xl border border-[#E4D2D2] bg-white text-[14px] font-semibold text-[#6E5457]">아니요</button>
              <button type="button" onClick={() => void doCancel()} disabled={busy} className="h-11 rounded-xl bg-[#2E1D26] text-[14px] font-bold text-white disabled:opacity-50">취소하기</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAskCancel(true)} className="mt-2 h-11 w-full text-[14px] font-semibold text-[#9C8A8C]">미션 취소</button>
        )
      )}
    </div>
  );
}

function ListView({ me, list, onClose }: { me: string; list: Errand[]; onClose: () => void }) {
  const now = useMinuteNow();
  const pend = usePendingDone();
  const board = useMemo(() => errandBoard(list, now), [list, now]);
  const rows = [...board.open, ...board.doneToday];
  const isKkomi = me === '꼼이';
  const pendingOne = pend.find((id) => board.open.some((e) => e.id === id));
  return (
    <div>
      <div className="flex items-start justify-between">
        <SheetHead title="슈퍼 꿀됑 미션" />
        <button type="button" onClick={onClose} aria-label="닫기" className="-mr-2 grid h-11 w-11 place-items-center text-[#9C8A8C]"><X className="h-5 w-5" /></button>
      </div>
      {rows.length === 0 && <p className="py-6 text-center text-[14px] text-[#6E5457]">맡긴 미션이 없어요.</p>}
      <div className="flex flex-col gap-2">
        {rows.map((e) => (
          <ErrandRow key={e.id} e={e} me={me} now={now} checked={pend.includes(e.id)}
            onCheck={() => (pend.includes(e.id) ? undoPendingDone(e.id) : markPendingDone(e.id, me))}
            onOpen={isKkomi && e.status === 'open' ? () => openErrandSheet({ kind: 'edit', id: e.id }) : undefined} />
        ))}
      </div>
      {pendingOne && (
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#2E1D26] py-2 pl-4 pr-2 text-[13.5px] text-white">
          <span className="font-medium">{isUnsent(pendingOne) ? '완료를 보내는 중이에요' : '완료했어요'}</span>
          <button type="button" onClick={() => undoPendingDone(pendingOne)} className="h-9 rounded-xl bg-[#EE7C6C] px-3.5 text-[13px] font-bold">되돌리기</button>
        </div>
      )}
      {isKkomi && (
        <button type="button" onClick={() => openErrandSheet({ kind: 'new' })}
          className="mt-4 inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-[#E4685E] text-[15px] font-bold text-white">
          <Plus className="h-4 w-4" strokeWidth={2.6} /> 새 미션 맡기기
        </button>
      )}
    </div>
  );
}
