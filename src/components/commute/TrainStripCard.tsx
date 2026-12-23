'use client';
// 꼼TX 앱 안 「열차가 오는 띠」 — 잠금화면 칸(A안)과 같은 읽는 순서(12/24 우댕 「잠김화면이 이해하기 편하긴 해. 열차가 어디있는지
// 확실히 보여서, 잠김화면 참고해서 안쪽것도 고치자. 안티 시안 받아서」).
//  · 시안: Antigravity 2안(scratchpad strip-ask/answer.md) — 추천 B안(옅은 침목 + 코랄 내 역)이 기본, A안(잠금화면 그대로)은 ?strip=a 로 비교.
//  · 순서: ① 작은 줄(초록 점 · 「꼼TX · 7:35 열차」, 늦으면 주황) ② 큰 「2정거장 전」 + 「약 12분 뒤」 ③ 얇은 노선 + 점 + 기관사 꿀됑이
//    실제 자리에, 역 이름은 내 역과 열차가 있는 역 둘만 ④ 선 아래 한 줄(「7:18 청평역 떠남」 · 「7:20 기준」).
//  · 값은 잠금화면과 같은 계산(lib/commuteTrainLive buildTrainLive)을 받는다 — 두 화면이 같은 열차를 같은 말로.
//  · 끊김(stale)이면 통째로 흐리게(점선은 「멈췄다」로 읽혀 안 씀). 내 역에 들어올 때 기관사가 한 번 깡충(움직임 줄이기면 안 함).
import { useEffect, useRef, useState } from 'react';

const DRIVER = '/emo/kkuldaeng/kkomtx/driver.webp';

export interface TrainStripCardProps {
  /** 가는 방향 순서(왼 → 오). 내 역 = myIndex(보통 마지막) */
  stations: string[];
  myIndex: number;
  /** 열차 자리(역 번호, 소수 가능). null 이면 열차 없음, 0 미만이면 띠보다 멀리 */
  pos: number | null;
  big: string;
  minText: string | null;
  caption: string;
  late?: boolean;
  detail: string;
  basis: string;
  stale?: boolean;
  variant?: 'a' | 'b';
}

function FlagIcon({ className, filled }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className={className}>
      <path d="M2.5 1.5v9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      {filled
        ? <path d="M2.8 2h6.2l-1.3 2 1.3 2H2.8V2Z" fill="currentColor" />
        : <path d="M2.5 2h6.2l-1.3 2 1.3 2H2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

function labelPositionStyle(idx: number, lastIdx: number): React.CSSProperties {
  if (idx === 0) return { left: '0%' };
  if (idx === lastIdx) return { right: '0%' };
  return { left: `${(idx / lastIdx) * 100}%`, transform: 'translateX(-50%)' };
}

const labelSize = (name: string) => (name.length >= 5 ? 'text-[10.5px]' : 'text-[12px]');

const CSS = `
@keyframes kx3-hop{0%{transform:translateY(0)}36%{transform:translateY(-8px) scale(1.03)}70%{transform:translateY(1px)}100%{transform:translateY(0)}}
.kx3-hop{animation:kx3-hop .58s cubic-bezier(.22,1,.36,1) 1}
.kx3-ties{background-image:repeating-linear-gradient(90deg,rgba(148,134,112,.32) 0px,rgba(148,134,112,.32) 2px,transparent 2px,transparent 8px)}
@media (prefers-reduced-motion: reduce){.kx3-hop{animation:none!important}.kx3-move{transition:none!important}}
`;

export function TrainStripCard(p: TrainStripCardProps) {
  const b = (p.variant ?? 'b') === 'b';
  const count = p.stations.length;
  const lastIdx = Math.max(1, count - 1);
  const my = count > 0 ? Math.max(0, Math.min(count - 1, p.myIndex)) : 0;

  const hasTrain = p.pos !== null && Number.isFinite(p.pos);
  const far = hasTrain && (p.pos as number) < 0;
  const ratio = hasTrain && !far ? Math.max(0, Math.min(1, (p.pos as number) / lastIdx)) : 0;
  const progressPct = ratio * 100;

  // 이름을 보일 열차 역 — 잠금화면과 같은 규칙(자리 + 0.3 을 내림). 내 역 이름과 너무 가까우면 숨김(아래 줄이 같은 말을 한다)
  const at = hasTrain && !far ? Math.floor((p.pos as number) + 0.3) : null;
  const trainAt = at !== null && at >= 0 && at < count && at !== my ? at : null;
  const showTrainLabel = trainAt !== null && Math.abs((my - trainAt) / lastIdx) >= 0.3;
  const myName = p.stations[my] ?? '';
  const trainName = showTrainLabel ? p.stations[trainAt!] ?? '' : '';

  // 내 역으로 들어오거나 닿는 순간 한 번 깡충
  const [hop, setHop] = useState(false);
  const prevBig = useRef(p.big);
  useEffect(() => {
    const was = prevBig.current;
    prevBig.current = p.big;
    if (was === p.big) return;
    if (p.big !== '곧 들어와요' && p.big !== '열차가 왔어요') return;
    setHop(true);
    const id = window.setTimeout(() => setHop(false), 700);
    return () => window.clearTimeout(id);
  }, [p.big]);

  return (
    <section
      aria-label="출근 열차 위치 안내"
      className={`w-full rounded-2xl px-4 py-3.5 text-[#334155] transition-opacity duration-300 ${
        b ? 'border border-[#EFE6D6] bg-gradient-to-b from-[#FBF8F2] to-[#F7F1E6]' : 'bg-[#FBF8F2]'
      } ${p.stale ? 'opacity-55' : 'opacity-100'}`}
    >
      <style>{CSS}</style>

      {/* 맨 위 작은 줄 */}
      <div className="flex items-center gap-1.5 text-[12px] font-medium leading-none">
        <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${p.late ? 'bg-[#EDB066]' : 'bg-[#79A99A]'}`} />
        <span className={`truncate tabular-nums ${p.late ? 'text-[#9A5B12]' : 'text-[#64748B]'}`}>{p.caption}</span>
      </div>

      {/* 큰 줄: 몇 정거장 전 + 몇 분 뒤 */}
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <p className="text-[26px] font-bold leading-tight tracking-tight tabular-nums">{p.big}</p>
        {p.minText && <p className="shrink-0 text-[20px] font-bold leading-tight tracking-tight text-[#3F7766] tabular-nums">{p.minText}</p>}
      </div>

      {/* 노선 띠 + 기관사 + 역 이름 둘 */}
      <div className="mt-2">
        <div className="relative mx-5">
          <div className="relative h-[32px]">
            {hasTrain && (
              <div
                className={`kx3-move absolute bottom-0 -translate-x-1/2 transition-[left] duration-500 ease-out ${far ? 'opacity-40' : 'opacity-100'}`}
                style={{ left: `${ratio * 100}%` }}
              >
                <div className={hop ? 'kx3-hop' : undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={DRIVER} alt="꼼TX 열차" width={34} height={31} className="block h-[31px] w-[34px] select-none object-contain" draggable={false} />
                </div>
              </div>
            )}
          </div>

          <div className={`relative flex items-center ${b ? 'h-3.5' : 'h-3'}`}>
            {b && <div className="kx3-ties absolute inset-x-0 h-[7px] rounded-full opacity-75" />}
            <div className={`relative h-[3px] w-full rounded-full ${b ? 'bg-[#DED7C8]' : 'bg-[#E2DDD3]'}`} />
            <div
              className={`kx3-move absolute left-0 rounded-full bg-[#79A99A] transition-[width] duration-500 ease-out ${b ? 'h-[3.5px]' : 'h-[3px]'}`}
              style={{ width: `${progressPct}%` }}
            />
            {p.stations.map((name, idx) => {
              const isMy = idx === my;
              const pct = (idx / lastIdx) * 100;
              const passed = hasTrain && !far && pct <= progressPct + 0.5;
              const dot = isMy
                ? (b ? 'h-[9px] w-[9px] bg-[#E4685E] ring-2 ring-[#F9F4EA]' : 'h-[8px] w-[8px] bg-[#3F7766] ring-2 ring-[#FBF8F2]')
                : passed
                  ? `h-[6px] w-[6px] bg-[#79A99A]${b ? ' ring-1 ring-[#F9F4EA]' : ''}`
                  : `h-[6px] w-[6px] ${b ? 'bg-[#C8C0B0]' : 'bg-[#CBD5E1]'}`;
              return <span key={`${name}-${idx}`} aria-hidden="true" className={`absolute -translate-x-1/2 rounded-full ${dot}`} style={{ left: `${pct}%` }} />;
            })}
          </div>

          <div className={`relative mt-1 ${b ? 'h-[20px]' : 'h-[18px]'}`}>
            {showTrainLabel && trainName && (
              <span
                className={`absolute ${b ? 'top-0.5' : 'top-0'} max-w-[96px] truncate font-medium leading-none text-[#64748B] ${labelSize(trainName)}`}
                style={labelPositionStyle(trainAt!, lastIdx)}
              >
                {trainName}
              </span>
            )}
            {myName && (
              <span
                className={`absolute top-0 inline-flex max-w-[116px] items-center gap-0.5 font-semibold leading-none ${labelSize(myName)} ${
                  b ? 'rounded-md bg-[#E4685E]/10 px-1.5 py-0.5 text-[#C94D43]' : 'text-[#3F7766]'
                }`}
                style={labelPositionStyle(my, lastIdx)}
              >
                <FlagIcon className={`h-3 w-3 shrink-0 ${b ? 'text-[#E4685E]' : ''}`} filled={b} />
                <span className="truncate">{myName}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 아래 한 줄 */}
      <div className={`mt-2.5 flex items-center justify-between gap-2 border-t pt-2 text-[12px] leading-none tabular-nums ${b ? 'border-[#EAE2D3]' : 'border-[#E8E2D5]'}`}>
        <span className="truncate text-[#64748B]">{p.detail}</span>
        <span className={`shrink-0 text-[#64748B] ${b ? 'rounded-full bg-[#EFE8DA] px-2 py-0.5 text-[11px] font-medium' : ''}`}>{p.basis}</span>
      </div>
    </section>
  );
}
