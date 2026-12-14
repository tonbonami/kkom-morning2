'use client';
// 미션 한 줄 — 홈 카드와 목록 창이 같이 쓴다(제미나이 1안 task-item).
//   우댕: 왼쪽 체크 단추(손가락 자리 44px) — 누르면 8초 되돌리기 뒤 완료.
//   꼼이: 오른쪽 「진행 중 / 완료」 표시만, 줄을 누르면 고치기·취소 창.
import { Check } from 'lucide-react';
import { deadlineLabel, isOverdue, type Errand } from '@/lib/errands';

export default function ErrandRow({ e, me, now, checked, onCheck, onOpen, compact }: {
  e: Errand; me: string; now: Date; checked: boolean;
  onCheck?: () => void; onOpen?: () => void; compact?: boolean;
}) {
  const done = e.status === 'done' || checked;
  const over = !done && isOverdue(e, now);
  const isDoer = me === e.assignee;
  const due = done && e.status === 'done' ? deadlineLabel({ ...e, status: 'done' }, now) : deadlineLabel(e, now);
  return (
    <div
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen}
      onKeyDown={onOpen ? (ev) => { if (ev.key === 'Enter') onOpen(); } : undefined}
      className={`flex items-center gap-1.5 rounded-xl border pl-1 pr-3 ${compact ? 'min-h-[42px]' : 'min-h-[48px]'} ${done ? 'bg-[#F7F5F4] border-[#F1EBEA]' : 'bg-[#FAF6F5] border-[#F1EBEA]'} ${onOpen ? 'cursor-pointer active:opacity-80' : ''}`}>
      {isDoer ? (
        <button type="button" aria-label={done ? `「${e.title}」 완료함` : `「${e.title}」 완료하기`} aria-pressed={done}
          disabled={e.status === 'done'}
          onClick={(ev) => { ev.stopPropagation(); onCheck?.(); }}
          className="grid h-11 w-11 shrink-0 place-items-center">
          <span className={`grid h-[24px] w-[24px] place-items-center rounded-[7px] border-2 transition ${done ? 'border-[#E4685E] bg-[#E4685E] text-white' : 'border-[#E4685E] bg-white'}`}>
            {done && <Check className="h-4 w-4" strokeWidth={3} />}
          </span>
        </button>
      ) : <span className="w-2 shrink-0" />}
      <div className={`min-w-0 flex-1 ${done ? 'opacity-75' : ''}`}>
        <div className={`truncate text-[14px] font-semibold leading-tight ${done ? 'text-[#9C8A8C] line-through' : 'text-[#2E1D26]'}`}>{e.title}</div>
        <div className={`mt-0.5 truncate text-[11.5px] leading-tight ${over ? 'font-semibold text-[#C2710C]' : 'text-[#6E5457]'}`}>{due}</div>
      </div>
      {!isDoer && (
        <span className={`shrink-0 rounded-full px-2 py-[3px] text-[11.5px] font-semibold ${done ? 'bg-[#EFECE6] text-[#9C8A8C]' : 'bg-[#FDEBE6] text-[#E4685E]'}`}>
          {done ? '완료' : '진행 중'}
        </span>
      )}
    </div>
  );
}
