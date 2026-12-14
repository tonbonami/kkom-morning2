'use client';
// 꼼톡 안 슈퍼 꿀됑 카드(제미나이 1안 chat-card) + 입력창 위 호출 띠.
//   의뢰 카드: 꼼이가 맡김 — 작은 그림 · 「꼼이가 맡긴 미션」 · 제목 · 기한(맡길 때 글자 그대로)
//   완료 카드: 그림 크게 · 망토색 테두리 · 반짝임 — 「방금」은 저장하지 않고 10분 안에만 붙인다(GPT 상의).
//   누르면: 꼼이 = 그 미션 고치기(열린 것만), 우댕 = 미션 목록.
import { motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import type { ChatMessage } from '@/lib/chat';
import { eulReul, openErrandSheet, SUPER_KKUL_IMG } from '@/lib/errands';
import { formatKstTime } from '@/lib/kst';

export function ErrandChatCard({ m, me }: { m: ChatMessage; me: string }) {
  const reduce = useReducedMotion();
  const title = m.errandTitle ?? '';
  const done = m.errandEvent === 'done';
  const age = m.createdAt ? Date.now() - m.createdAt.getTime() : Infinity;
  const fresh = done && age < 60_000 && !reduce;     // 방금 온 완료 카드만 한 번 「짠」
  const open = () => openErrandSheet(me === '꼼이' && !done && m.errandId ? { kind: 'edit', id: m.errandId } : { kind: 'list' });
  return (
    <div className="my-3 flex flex-col items-center">
      <motion.button type="button" onClick={open}
        initial={fresh ? { scale: 0.85, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 18 }}
        className={`relative flex w-[86%] max-w-[340px] items-center gap-3 rounded-[18px] p-3.5 text-left shadow-[0_2px_8px_rgba(70,55,60,.06)] active:scale-[0.99] ${done ? 'border-2 border-[#E85A5A] bg-[#FFFDFD]' : 'border border-[#E4D2D2] bg-white'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SUPER_KKUL_IMG} alt="" draggable={false}
          className={`shrink-0 object-contain ${done ? 'h-[84px] w-[84px]' : 'h-11 w-11'}`} />
        <span className="min-w-0 flex-1">
          <span className={`block text-[11.5px] font-semibold ${done ? 'text-[#E85A5A]' : 'text-[#9C8A8C]'}`}>
            {done ? '✨ 슈퍼 꿀됑 미션 완료' : `${m.from}가 맡긴 미션`}
          </span>
          <span className="mt-0.5 block break-keep text-[15px] font-bold leading-snug text-[#2E1D26]">{title}</span>
          <span className="mt-0.5 block break-keep text-[12.5px] leading-snug text-[#6E5457]">
            {done
              ? `슈퍼 꿀됑이 "${title}"${eulReul(title)} ${age < 10 * 60_000 ? '방금 ' : ''}완료했습니다.`
              : `기한 · ${m.deadlineLabel ?? '오늘 안에'}`}
          </span>
        </span>
        {done && (
          <span aria-hidden className="pointer-events-none">
            <span className={`absolute -right-1.5 -top-2 text-[15px] ${reduce ? '' : 'kk-rpg-blink'}`} style={{ animationDuration: '1.6s' }}>✨</span>
            <span className={`absolute -bottom-1.5 left-2 text-[12px] ${reduce ? '' : 'kk-rpg-blink'}`} style={{ animationDuration: '2.1s', animationDelay: '.4s' }}>⭐</span>
          </span>
        )}
      </motion.button>
      {m.createdAt && <span className="mt-1 text-[10.5px] text-slate-400">{formatKstTime(m.createdAt)}</span>}
    </div>
  );
}

/** 꼼이가 「도와줘요」「슈퍼꿀됑」만 쳤을 때 입력창 위에 조용히 뜨는 띠 — 무시하고 그냥 보내도 된다. */
export function ErrandCallStrip({ onAssign, onDismiss }: { onAssign: () => void; onDismiss: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
      className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-[14px] border border-[#E4D2D2] bg-[#FAF6F5] py-1 pl-2.5 pr-1">
      <span className="flex min-w-0 items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SUPER_KKUL_IMG} alt="" className="h-8 w-8 shrink-0 object-contain" draggable={false} />
        <span className="line-clamp-2 break-keep text-[13px] font-semibold leading-snug text-[#2E1D26]">슈퍼 꿀됑에게 맡기실 일이 있으십니까?</span>
      </span>
      <span className="flex shrink-0 items-center">
        <button type="button" onClick={onAssign} className="h-9 rounded-lg bg-[#E4685E] px-3 text-[13px] font-bold text-white">맡기기</button>
        <button type="button" onClick={onDismiss} aria-label="띠 닫기" className="grid h-11 w-10 place-items-center text-[#9C8A8C]"><X className="h-4 w-4" /></button>
      </span>
    </motion.div>
  );
}
