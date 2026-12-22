'use client';
// 꼼TX 「열차가 들어오는 노선 띠」 — 풍경 기찻길(우댕 12/23 「2안으로」, 시안 art/commute/live-strip/a2.html 그대로 옮김).
//  · 침목 선로 위를 기관사 꿀됑 기차가 왼쪽 → 오른쪽으로 달려 내 역(깃발)으로 들어온다.
//  · 값은 lib/commuteStrip 이 만든다: 역들(가는 방향 순서)·내 역 번호·열차 { 역, 0 진입 · 1 도착 · 2 출발 }.
//  · 끊김(stale)이면 선로를 점선으로, 기차를 흐리게. 지연이면 오른쪽 위 「n분 늦어요」.
//  · 내 역에 들어올 때(진입) 기차가 한 번 깡충(움직임 줄이기 설정이면 안 함).
//  · 지금은 미리보기 ?commute=live 시연에서만 쓴다(가짜 열차). 실시간 키가 오면 realtimePosition 을 그대로 넣는다.
import { useEffect, useRef, useState } from 'react';
import { stripDetail, stripHeadline, stripPos, type StripTrain } from '@/lib/commuteStrip';

const DRIVER = '/emo/kkuldaeng/kkomtx/driver.webp';

export interface LiveLineStripProps {
  /** 가는 방향 순서(왼쪽 → 오른쪽) */
  stations: string[];
  myIndex: number;
  train: StripTrain;
  /** 맨 위 작은 줄 — 「7:35 열차 · 마석역으로 오는 중」 */
  caption: string;
  /** 아래 오른쪽 — 「18:14 기준」·「시연 화면」 */
  basis: string;
  delayMin?: number;
  stale?: boolean;
}

const CSS = `
.kx2-scene{position:relative;height:138px;border-radius:16px;overflow:hidden;border:1px solid #EADDDD;
  background:linear-gradient(180deg,#FFFDF9 0%,#FFF7EE 68%,#EFE5DC 100%);transition:filter .35s ease,opacity .35s ease}
.kx2-stale .kx2-scene{filter:grayscale(.45);opacity:.78}
.kx2-svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.kx2-stage{position:absolute;left:30px;right:30px;bottom:42px;height:60px}
.kx2-rail{position:absolute;left:-18px;right:-18px;bottom:0;height:10px;border-top:2px solid #B69D9E;border-bottom:2px solid #9D8385;
  background-image:repeating-linear-gradient(90deg,#CBB4AE 0px,#CBB4AE 4px,transparent 4px,transparent 13px)}
.kx2-fill{position:absolute;left:-18px;bottom:8px;height:2.5px;border-radius:2px;background:var(--sd-rel,#E4685E);
  transition:width .55s cubic-bezier(.22,1,.36,1)}
.kx2-stale .kx2-rail{border-top-style:dashed;border-bottom-style:dashed;background-image:none;opacity:.7}
.kx2-stale .kx2-fill{background:transparent;border-top:2px dashed #A38D8F;height:0}
.kx2-train{position:absolute;bottom:6px;transform:translateX(-50%);z-index:5;pointer-events:none;
  transition:left .55s cubic-bezier(.22,1,.36,1),opacity .3s ease}
.kx2-stale .kx2-train{opacity:.55}
.kx2-train img{display:block;width:50px;height:auto;aspect-ratio:275/252;transform-origin:center bottom}
.kx2-hop img{animation:kx2-hop .55s cubic-bezier(.34,1.56,.64,1) 1}
@keyframes kx2-hop{0%{transform:translateY(0) rotate(0)}45%{transform:translateY(-7px) rotate(-4deg)}80%{transform:translateY(1px) rotate(2deg)}100%{transform:translateY(0) rotate(0)}}
.kx2-flag{position:absolute;bottom:48px;transform:translateX(-50%);z-index:2;pointer-events:none}
.kx2-signs{position:absolute;left:30px;right:30px;bottom:6px;height:36px}
.kx2-post{position:absolute;top:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center}
.kx2-pole{width:2px;height:7px;background:#A99092}
.kx2-board{padding:2px 6px;border-radius:6px;background:#fff;border:1px solid var(--sd-line,#E4D2D2);font-size:10.5px;font-weight:600;
  color:var(--sd-muted,#6E5457);white-space:nowrap;line-height:1.25;box-shadow:0 1px 2px rgba(46,29,38,.06)}
.kx2-long .kx2-board{font-size:9.5px;padding:2px 4px;letter-spacing:-.02em}
.kx2-passed .kx2-board{border-color:#EBB5AF;color:var(--sd-ink,#2E1D26)}
.kx2-my .kx2-pole{background:var(--sd-rel,#E4685E);height:6px}
.kx2-my .kx2-board{background:var(--sd-rel,#E4685E);border-color:var(--sd-rel,#E4685E);color:#fff;font-weight:700;display:inline-flex;align-items:center;gap:2px}
@media (prefers-reduced-motion: reduce){.kx2-scene,.kx2-fill,.kx2-train{transition:none!important}.kx2-hop img{animation:none!important}}
`;

export function LiveLineStrip({ stations, myIndex, train, caption, basis, delayMin, stale }: LiveLineStripProps) {
  const last = Math.max(1, stations.length - 1);
  const pos = stripPos(stations, train) ?? 0;
  const pct = (Math.min(last, Math.max(0, pos)) / last) * 100;
  const myPct = (myIndex / last) * 100;
  const passed = Math.floor(pos + 1e-6);
  const long = stations.some((s) => s.length >= 4);
  const headline = stale
    ? `실시간이 잠깐 멈췄어요${basis.endsWith('기준') ? ` · ${basis}` : ''}`
    : stripHeadline(stations, myIndex, train, delayMin ?? 0);

  // 내 역에 「진입」하는 순간 한 번 깡충 — 같은 상태로 다시 그릴 땐 안 한다
  const [hop, setHop] = useState(false);
  const prev = useRef('');
  useEffect(() => {
    const key = `${train.at}:${train.status}`;
    if (key === prev.current) return;
    prev.current = key;
    if (!stale && train.status === 0 && stations.indexOf(train.at) === myIndex) {
      setHop(true);
      const id = window.setTimeout(() => setHop(false), 600);
      return () => window.clearTimeout(id);
    }
  }, [train.at, train.status, stale, stations, myIndex]);

  return (
    <section
      aria-label="열차 위치"
      className={`rounded-[26px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] p-4 shadow-[var(--sd-shadow-card)] ${stale ? 'kx2-stale' : ''}`}
    >
      <style>{CSS}</style>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[11.5px] font-semibold text-[var(--sd-muted)]">{caption}</div>
          <p className={`m-0 break-keep font-bold tracking-[-0.02em] ${stale ? 'text-[14px] text-[var(--sd-muted)]' : 'text-[16px] text-[var(--sd-ink)]'}`} aria-live="polite">
            {headline}
          </p>
        </div>
        {!!delayMin && delayMin > 0 && !stale && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#F6C9C3] bg-[var(--sd-rel-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--sd-rel)]">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M6 3.3V6.3L7.9 7.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            {delayMin}분 늦어요
          </span>
        )}
      </div>

      <div className="kx2-scene">
        <svg className="kx2-svg" viewBox="0 0 343 138" preserveAspectRatio="none" aria-hidden="true">
          <path d="M42 26c0-4 3.5-7 7.5-7 1.2-3.5 4.8-6 9-6 5 0 9 3.6 9.4 8.2 3.2.5 5.6 3.1 5.6 6.3 0 3.5-2.8 6.5-6.5 6.5H49c-3.9 0-7-3.6-7-8z" fill="#FFFFFF" opacity="0.9" />
          <path d="M236 22c0-3.2 2.8-5.8 6.2-5.8 1-2.8 3.9-4.8 7.3-4.8 4 0 7.2 2.9 7.6 6.6 2.6.4 4.6 2.5 4.6 5.1 0 2.9-2.3 5.2-5.3 5.2h-15.2c-2.9 0-5.2-2.8-5.2-6.3z" fill="#FFFFFF" opacity="0.85" />
          <path d="M0 90 Q70 52 155 78 T343 74 L343 138 L0 138 Z" fill="#F4EBE3" />
          <path d="M0 94 Q105 70 205 88 T343 84 L343 138 L0 138 Z" fill="#E8DFD5" />
          <rect x="26" y="72" width="3.5" height="16" rx="1.5" fill="#B59B95" />
          <circle cx="28" cy="67" r="10" fill="#D5DEC8" />
          <circle cx="22" cy="71" r="6.5" fill="#C6D2B8" />
          <rect x="163" y="74" width="3" height="14" rx="1.5" fill="#B59B95" />
          <circle cx="164.5" cy="69" r="8.5" fill="#D5DEC8" />
          <circle cx="315" cy="82" r="8" fill="#C6D2B8" />
          <circle cx="324" cy="84" r="6" fill="#D5DEC8" />
        </svg>

        <div className="kx2-stage">
          <div className="kx2-rail" />
          <div className="kx2-fill" style={{ width: `calc(${pct}% + 18px)` }} />
          <svg className="kx2-flag" style={{ left: `${myPct}%` }} width="20" height="28" viewBox="0 0 20 28" fill="none" aria-hidden="true">
            <rect x="9" y="6" width="2" height="22" rx="1" fill="#8C6E71" />
            <path d="M11 6.5H19L16.8 10L19 13.5H11V6.5Z" fill="#E4685E" />
            <circle cx="10" cy="5.5" r="2" fill="#F2C44D" />
          </svg>
          <div className={`kx2-train ${hop ? 'kx2-hop' : ''}`} style={{ left: `${pct}%` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DRIVER} alt="꿀됑 열차" width={275} height={252} />
          </div>
        </div>

        <div className={`kx2-signs ${long ? 'kx2-long' : ''}`}>
          {stations.map((s, i) => (
            <div
              key={s}
              className={`kx2-post ${i === myIndex ? 'kx2-my' : i <= passed ? 'kx2-passed' : ''}`}
              style={{ left: `${(i / last) * 100}%` }}
            >
              <span className="kx2-pole" />
              <span className="kx2-board">
                {i === myIndex && (
                  <svg width="8.5" height="8.5" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path d="M2.5 1.5V10.5M2.5 2H9.5L8 4.5L9.5 7H2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                {s}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px] text-[var(--sd-muted)]">
        <span className="truncate">{stripDetail(train)}</span>
        <span className="shrink-0">{basis}</span>
      </div>
    </section>
  );
}
