'use client';
// 홈 꼼트리스 카드(2x1) — 제미나이 2안 홈 카드 말투: 「꼼이가 판을 넘겼어요 · 내 차례」 + 함께 지운 줄 7/10 + 오늘의 한 판 누가 했나.
//   입구 자리는 임시(우댕 12/21 「꼼트리스 지금 만들어 우선. gpt랑 회의는 나중에 회의해서 수정하고」) — art/kkomtris/icon GPT 회의 뒤 다시 정한다.
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { RELAY_GOAL, RELAY_PER_TURN, kstYmd, other } from '@/lib/kkomtris/engine';
import { subscribeDaily, subscribeRelay, whoOf, personOf, type DailyDoc, type RelayState, type Person } from '@/lib/kkomtris/store';
import { FACE_SRC } from './draw';

const SUBJ = { k: '꼼이가', u: '우댕이' } as const;

export function KkomtrisHomeCard({ myName, onOpen }: { myName: Person; onOpen: (mode: 'solo' | 'relay' | 'daily') => void }) {
  const me = whoOf(myName);
  const partner = personOf(other(me));
  const [relay, setRelay] = useState<RelayState | null | undefined>(undefined);
  const [daily, setDaily] = useState<DailyDoc>({});
  const ymd = useMemo(() => kstYmd(), []);
  useEffect(() => subscribeRelay(setRelay), []);
  useEffect(() => subscribeDaily(ymd, setDaily), [ymd]);

  const myTurn = relay?.status === 'playing' && relay.turn === me;
  let relayLine: string;
  if (relay === undefined) relayLine = '둘이 이어 쌓기';
  else if (!relay) relayLine = '둘이 이어 쌓기 — 새 판을 열어 봐요';
  else if (relay.status === 'won') relayLine = '퇴근 열차 탔어요 · 새 판 열기';
  else if (relay.status === 'over') relayLine = '판이 꽉 찼어요 · 새 판 열기';
  else if (myTurn) relayLine = relay.lastBy === other(me) && relay.left === RELAY_PER_TURN ? `${SUBJ[other(me)]} 판을 넘겼어요 · 내 차례` : '내 차례 · 이어서 쌓기';
  else relayLine = `${partner} 차례 · 기다리는 중`;
  const team = relay ? Math.min(RELAY_GOAL, relay.team) : 0;
  const mineDone = !!daily[myName], partnerDone = !!daily[partner];
  const primary = myTurn ? 'relay' : !mineDone ? 'daily' : 'relay';

  return (
    <div
      role="button" tabIndex={0}
      onClick={() => onOpen(primary)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(primary); } }}
      className="sd-card w-full h-full px-4 py-3.5 flex flex-col gap-2 text-left active:scale-[.98] transition-transform min-h-[140px] cursor-pointer"
      style={{ background: '#FFF4F7' }}
    >
      <div className="flex items-center gap-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={FACE_SRC.k} alt="" width={24} height={24} className="rounded-full bg-white" />
        <span className="font-dohyeon text-[22px] leading-none text-[var(--sd-ink)]">꼼트리스</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={FACE_SRC.u} alt="" width={24} height={24} className="rounded-full bg-white" />
        <ChevronRight size={18} className="ml-auto text-[var(--sd-faint)]" />
      </div>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onOpen('relay'); }}
        className="w-full rounded-xl bg-white/90 px-3 py-2 text-left"
        style={{ border: `1.5px solid ${myTurn ? '#ec7d9c' : '#f0dde3'}` }}
      >
        <div className={`text-[14px] font-bold leading-snug ${myTurn ? 'text-[#d4537a]' : 'text-[var(--sd-ink)]'}`}>{relayLine}</div>
        {relay && relay.status === 'playing' && (
          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-[#f6e3e9] overflow-hidden">
              <div className="h-full rounded-full bg-[#ec7d9c]" style={{ width: `${(team / RELAY_GOAL) * 100}%` }} />
            </div>
            <span className="text-[12px] font-bold text-[var(--sd-muted)] tabular-nums whitespace-nowrap">함께 지운 줄 {team}/{RELAY_GOAL}</span>
          </div>
        )}
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onOpen('daily'); }}
        className="w-full flex items-center justify-between text-[13px] text-[var(--sd-muted)] px-1"
      >
        <span className="font-bold">오늘의 한 판</span>
        <span>{myName} {mineDone ? '했어요' : '아직'} · {partner} {partnerDone ? '했어요' : '아직'}</span>
      </button>
    </div>
  );
}
