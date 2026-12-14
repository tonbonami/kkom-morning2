'use client';
/**
 * 슈퍼 꿀됑 미션 시험 화면(개발용) — localhost 에서 `/errand/test?emu=1&practice=1&as=꼼이`.
 * 에뮬레이터(가짜 저장소)에만 쓰고 알림은 안 간다. 홈 카드 · 맡기기 창 · 꼼톡 카드를 한 화면에서 본다(12/15).
 * 둘 중 하나라도 꺼져 있으면 열지 않는다.
 */
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ChatPanel from '@/components/ChatPanel';
import SuperErrandCard from '@/components/errand/SuperErrandCard';
import SuperErrandSheetHost from '@/components/errand/SuperErrandSheet';
import { useChatMessages } from '@/lib/useChatMessages';
import { sendMessageOnEmulator } from '@/lib/chat';
import { openErrandSheet, SUPER_KKUL_IMG } from '@/lib/errands';
import { usingEmulator } from '@/lib/firebase';
import { isPractice } from '@/lib/practice';

function Inner() {
  const sp = useSearchParams();
  const me = sp.get('as') === '꼼이' ? '꼼이' : '우댕';
  const partner = me === '우댕' ? '꼼이' : '우댕';
  const [chat, setChat] = useState(false);
  const { messages, hasMore, loadingMore, loadMore } = useChatMessages(me);
  if (typeof window !== 'undefined' && (window.location.hostname !== 'localhost' || !usingEmulator || !isPractice())) {
    return <p style={{ padding: 24 }}>localhost 에서 ?emu=1&amp;practice=1 로만 열 수 있어요.</p>;
  }
  return (
    <main className="mx-auto max-w-[480px] px-5 pb-24 pt-6">
      <p className="mb-3 text-[13px] text-slate-500">시험 화면 · 나 = {me} · 에뮬레이터</p>
      <div className="mb-4 flex gap-2">
        {me === '꼼이' && (
          <button type="button" onClick={() => openErrandSheet({ kind: 'new' })} aria-label="슈퍼 꿀됑에게 미션 맡기기"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--sd-faint)] bg-[var(--sd-rel-soft)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SUPER_KKUL_IMG} alt="" className="h-10 w-10 max-w-none object-contain" />
          </button>
        )}
        <button type="button" onClick={() => setChat(true)} className="h-11 rounded-full bg-[#2E1D26] px-4 text-[14px] font-bold text-white">꼼톡 열기</button>
      </div>
      <SuperErrandCard me={me} />
      <div className="grid grid-cols-2 gap-4">
        <div className="aspect-square rounded-[24px] bg-white/70" />
        <div className="aspect-square rounded-[24px] bg-white/70" />
      </div>
      <SuperErrandSheetHost me={me} />
      <ChatPanel
        me={me} partner={partner} messages={messages} open={chat} onClose={() => setChat(false)}
        onSend={(text, _img, sticker) => sendMessageOnEmulator(me, text, sticker)} partnerOnline={false}
        onLoadMore={loadMore} hasMore={hasMore} loadingMore={loadingMore}
        onSendCapsule={() => {}}
      />
    </main>
  );
}

export default function ErrandTestPage() {
  return <Suspense fallback={null}><Inner /></Suspense>;
}
