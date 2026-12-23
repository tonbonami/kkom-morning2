'use client';

// 숨은 말 효과 — 우댕만 보는 목록 + 효과마다 켜고 끄기·뜨는 확률 막대·단어마다 확률 + 미리 보기(lib/chatFxSwitch·chatFxRules).
//   우댕 2026-12-19 「이 숨은말 효과 나는 설정에서 다 볼 수 있게 해줘. 그리고 숨은말 효과마다 효과를 켜고 끌 수 있게 해줘. 나만.」
//   「이 효과 뜨는거 퍼센티지도 내가 게이지막대 같은걸로 줄이고 늘일 수 있게 해줘.」「그런데 단어마다 가능해?」
//   꼼이가 이 주소로 들어오면 설정으로 돌려보낸다(꼼이에겐 숨은 효과라서).
// 미리 보기 = 꼼톡과 같은 효과 층(ChatEffectLayer)을 이 화면 위에 띄운다. 누를 때마다 다른 판·다른 캐릭터.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronLeft, Play, RotateCcw } from 'lucide-react';
import { honeyMe } from '@/lib/honeybrary';
import {
  CHAT_FX, fxBasePct, fxWordPct, saveChatFx, useChatFx, wordPctKey,
  type ChatFxId, type ChatFxPrefs,
} from '@/lib/chatFxSwitch';
import { LAUGH_VARIANTS, XMAS_VARIANTS } from '@/lib/chatEffect';
import { PEEK_VARIANTS } from '@/lib/chatPeek';
import { SULK_KKOMI_READY } from '@/lib/chatSulk';
import ChatEffectLayer, { effectMs, type ChatEffect } from '@/components/ChatEffectLayer';
import { Switch } from '@/components/EmoticonManager';

/** 미리 보기 효과 — n 번째 누름마다 판·캐릭터를 바꾼다. */
function previewFx(id: ChatFxId, n: number): ChatEffect {
  const key = `preview-${id}-${Date.now()}`;
  const who = n % 2 === 0 ? '우댕' : '꼼이';
  switch (id) {
    case 'arrive': return { id: key, kind: 'arrive', variant: n % 2 === 0 ? 'kkul' : 'kkomi', mine: false };
    case 'xmasGift': return { id: key, kind: 'xmas', variant: 'gifts', who, mine: false };
    case 'xmas': return { id: key, kind: 'xmas', variant: XMAS_VARIANTS[n % XMAS_VARIANTS.length], who, mine: false };
    case 'ppaekkom': return { id: key, kind: 'ppaekkom', variant: PEEK_VARIANTS[Math.floor(n / 2) % PEEK_VARIANTS.length], who, mine: false };
    case 'hug': return { id: key, kind: 'hug', who, mine: false };
    case 'pat': return { id: key, kind: 'pat', who, mine: false };
    case 'cute': return { id: key, kind: 'cute', who, mine: false };
    case 'miss': return { id: key, kind: 'miss', who, mine: false };
    case 'excited': return { id: key, kind: 'excited', who, mine: false };
    case 'puppy': return { id: key, kind: 'puppy', who: '꼼이', mine: false };
    case 'hehe': return { id: key, kind: 'hehe', who, mine: false };
    case 'tickle': return { id: key, kind: 'tickle', who, mine: false };
    case 'dori': return { id: key, kind: 'dori', who, mine: false };
    case 'cold': return { id: key, kind: 'cold', who, mine: false };
    case 'snowman': return { id: key, kind: 'snowman', who, mine: false };
    case 'tteok': return { id: key, kind: 'tteok', who, mine: false };
    case 'sulk': return SULK_KKOMI_READY
      ? { id: key, kind: 'sulk', variant: (['sulk', 'angry', 'sad'] as const)[Math.floor(n / 2) % 3], who, mine: false }
      : { id: key, kind: 'sulk', variant: (['sulk', 'angry', 'sad'] as const)[n % 3], who: '우댕', mine: false };
    case 'peekaboo': return { id: key, kind: 'peekaboo', who, mine: false };
    case 'rain': return { id: key, kind: 'rain', who, mine: false };
    case 'laugh': {
      const pans = [...LAUGH_VARIANTS, 'upside'] as const;
      return { id: key, kind: 'laugh', level: 2, who, variant: pans[n % pans.length] };
    }
    default: return { id: key, kind: id };
  }
}

const hint = (p: number) => (p >= 100 ? '매번' : p <= 0 ? '안 떠요' : `10번에 ${Math.round(p / 10)}번`);

/** 확률 막대 — 0~100, 10씩. */
function PctBar({ value, label, disabled, strong, onChange }: {
  value: number; label: string; disabled?: boolean; strong?: boolean; onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <input type="range" min={0} max={100} step={10} value={value} disabled={disabled} aria-label={label}
             onChange={(e) => onChange(Number(e.target.value))}
             className="flex-1 min-w-0 h-7 cursor-pointer disabled:cursor-default" style={{ accentColor: 'var(--sd-rel)' }} />
      <span className="shrink-0 w-[62px] text-right leading-tight">
        <span className="block text-[14px] font-extrabold tabular-nums" style={{ color: strong ? 'var(--sd-rel)' : 'var(--sd-ink)' }}>{value}%</span>
        <span className="block text-[10.5px] font-semibold" style={{ color: 'var(--sd-faint)' }}>{hint(value)}</span>
      </span>
    </div>
  );
}

export default function ChatFxSettings() {
  const router = useRouter();
  const [me, setMe] = useState('');
  useEffect(() => {
    const who = honeyMe();
    if (!who) { router.replace('/'); return; }
    if (who !== '우댕') { router.replace('/settings'); return; }
    setMe(who);
  }, [router]);
  const back = () => { if (window.history.length > 1) router.back(); else router.replace('/settings'); };

  const { prefs } = useChatFx();
  // 바꾸자마자 화면에 — 저장은 막대를 다 옮긴 뒤 한 번(0.4초 쉬면). 이 화면을 연 동안은 내가 바꾼 값이 기준, 저장 실패면 서버 값으로 되돌린다.
  const [local, setLocal] = useState<ChatFxPrefs | null>(null);
  const shown = local ?? prefs;
  const [err, setErr] = useState('');
  const pending = useRef<ChatFxPrefs | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const meRef = useRef(me); meRef.current = me;
  async function flush() {
    const next = pending.current; pending.current = null;
    if (!next) return;
    const ok = await saveChatFx(next, meRef.current);
    if (!ok && !pending.current) { setLocal(null); setErr('저장하지 못했어요. 잠시 뒤 다시 바꿔 주세요.'); }
  }
  // 막대를 옮기고 바로 뒤로 가도 저장되게
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); void flush(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  function change(next: ChatFxPrefs) {
    setLocal(next); setErr('');
    pending.current = next;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void flush(), 400);
  }
  const withPct = (key: string, v: number | null) => {
    const pct = { ...shown.pct };
    if (v === null) delete pct[key]; else pct[key] = v;
    change({ off: shown.off, pct });
  };
  const toggle = (id: ChatFxId, on: boolean) => {
    const off = new Set(shown.off); if (on) off.delete(id); else off.add(id);
    change({ off, pct: shown.pct });
  };

  const [openWords, setOpenWords] = useState<Record<string, boolean>>({});

  const [fx, setFx] = useState<ChatEffect | null>(null);
  const [rain, setRain] = useState<ChatEffect | null>(null);
  const presses = useRef<Record<string, number>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  function play(id: ChatFxId) {
    const n = presses.current[id] ?? 0;
    presses.current[id] = n + 1;
    const e = previewFx(id, n);
    if (timer.current) clearTimeout(timer.current);
    // id 가 매번 새로라 같은 효과를 연달아 눌러도 처음부터 다시 돈다(앞 것은 사라지며 빠짐)
    if (e.kind === 'rain') { setFx(null); setRain(e); } else { setRain(null); setFx(e); }
    timer.current = setTimeout(() => { setFx(null); setRain(null); }, effectMs(e));
  }

  if (!me) return null;
  const onCount = CHAT_FX.filter((f) => !shown.off.has(f.id)).length;
  return (
    <main className="sd-app min-h-screen px-5"
          style={{ background: 'var(--sd-bg, #FCFAF7)', paddingTop: 'calc(env(safe-area-inset-top) + 20px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 28px)' }}>
      <div className="w-full max-w-[440px] mx-auto">
        <header className="flex items-center gap-2 mb-2">
          <button onClick={back} aria-label="뒤로" className="w-11 h-11 -ml-2 grid place-items-center rounded-full" style={{ color: 'var(--sd-ink)' }}>
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[22px] font-extrabold" style={{ color: 'var(--sd-ink)' }}>숨은 말 효과</h1>
        </header>
        <p className="text-[12.5px] leading-relaxed mb-5 px-1 break-keep" style={{ color: 'var(--sd-faint)' }}>
          꼼톡에서 이 말을 보내면 두 폰에 잠깐 나오는 장면이에요. 우댕 설정에만 보여요.
          끄거나 확률을 바꾸면 <b>꼼이 폰에서도</b> 똑같이 적용돼요. 지금 {CHAT_FX.length}개 중 {onCount}개 켜짐.
        </p>
        {err && <p className="text-[13px] font-bold mb-3 px-1" style={{ color: 'var(--sd-crit)' }}>{err}</p>}

        <div className="flex flex-col gap-2">
          {CHAT_FX.map((f) => {
            const on = !shown.off.has(f.id);
            const base = fxBasePct(shown, f.id);
            const many = f.words.length > 1;
            const open = many && openWords[f.id];
            const custom = f.words.filter((w) => shown.pct[wordPctKey(f.id, w.key)] != null).length;
            return (
              <div key={f.id} className="sd-card px-4 py-3.5" style={{ opacity: on ? 1 : 0.6 }}>
                <div className="flex items-center gap-3">
                  <span className="flex-1 min-w-0 text-[14.5px] font-extrabold" style={{ color: 'var(--sd-ink)' }}>
                    {f.name}
                    {f.note && <span className="ml-1.5 text-[11px] font-bold whitespace-nowrap" style={{ color: 'var(--sd-rel)' }}>{f.note}</span>}
                  </span>
                  <button onClick={() => play(f.id)} aria-label={`${f.name} 미리 보기`}
                          className="shrink-0 h-9 px-3 rounded-full flex items-center gap-1 text-[12.5px] font-bold"
                          style={{ background: 'var(--sd-rel-soft)', color: 'var(--sd-rel)' }}>
                    <Play size={13} fill="currentColor" />보기
                  </button>
                  <Switch on={on} label={`${f.name} ${on ? '끄기' : '켜기'}`} onChange={(v) => toggle(f.id, v)} />
                </div>
                <p className="text-[12px] mt-1.5 leading-snug break-keep" style={{ color: 'var(--sd-faint)' }}>{f.scene}</p>

                {on && (
                  <div className="mt-2.5">
                    <p className="text-[11.5px] font-bold" style={{ color: 'var(--sd-muted)' }}>
                      뜨는 확률{many && custom > 0 ? ` · 따로 정한 단어 ${custom}개 빼고` : ''}
                    </p>
                    <PctBar value={base} label={`${f.name} 뜨는 확률`} onChange={(v) => withPct(f.id, v === 100 ? null : v)} />
                  </div>
                )}

                {!open && (
                  <div className="flex flex-wrap items-center gap-1 mt-2">
                    {f.words.map((w) => {
                      const own = shown.pct[wordPctKey(f.id, w.key)];
                      return (
                        <span key={w.key} className="text-[12px] font-semibold px-2 py-0.5 rounded-md"
                              style={{ background: 'var(--sd-card-solid)', color: 'var(--sd-muted)', border: '1px solid var(--sd-line)' }}>
                          {w.label}{on && own != null && <b className="ml-1" style={{ color: 'var(--sd-rel)' }}>{own}%</b>}
                        </span>
                      );
                    })}
                  </div>
                )}

                {on && many && (
                  <button onClick={() => setOpenWords((o) => ({ ...o, [f.id]: !o[f.id] }))}
                          className="mt-2 h-8 px-2.5 -ml-1 rounded-full inline-flex items-center gap-1 text-[12.5px] font-bold"
                          style={{ color: 'var(--sd-rel)' }} aria-expanded={!!open}>
                    단어마다 확률 정하기
                    <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
                  </button>
                )}

                {open && (
                  <div className="mt-1 flex flex-col gap-2.5 rounded-xl px-3 py-3" style={{ background: 'var(--sd-card-solid)', border: '1px solid var(--sd-line)' }}>
                    {f.words.map((w) => {
                      const key = wordPctKey(f.id, w.key);
                      const own = shown.pct[key] != null;
                      return (
                        <div key={w.key}>
                          <div className="flex items-center gap-2">
                            <span className="flex-1 min-w-0 text-[12.5px] font-bold break-keep" style={{ color: 'var(--sd-ink)' }}>{w.label}</span>
                            {own ? (
                              <button onClick={() => withPct(key, null)} className="shrink-0 h-7 px-2 rounded-full inline-flex items-center gap-1 text-[11px] font-bold"
                                      style={{ color: 'var(--sd-muted)', border: '1px solid var(--sd-line)' }} aria-label={`${w.label} 확률 효과 기본값으로 되돌리기`}>
                                <RotateCcw size={11} />기본값({base}%)
                              </button>
                            ) : (
                              <span className="shrink-0 text-[11px] font-semibold" style={{ color: 'var(--sd-faint)' }}>기본값 따름</span>
                            )}
                          </div>
                          <PctBar value={fxWordPct(shown, f.id, w.key)} strong={own} label={`${w.label} 뜨는 확률`} onChange={(v) => withPct(key, v)} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-[11.5px] mt-4 px-1 leading-relaxed break-keep" style={{ color: 'var(--sd-faint)' }}>
          한 말에 여럿이 섞이면 위에 있는 효과가 먼저예요. 「꿀됑온다」·「빼꼼」·선물 열기를 끄거나 확률에서 빠지면 그 말엔 다음 효과(예: 웃음)가 떠요.
          확률은 메시지마다 정해져서 두 폰에 늘 같은 결과가 나와요.
        </p>
      </div>
      {/* 미리 보기 — 꼼톡과 같은 효과 층을 화면 전체에 */}
      <div className="fixed inset-0 z-[80] pointer-events-none">
        <ChatEffectLayer effect={fx} rain={rain} />
      </div>
    </main>
  );
}
