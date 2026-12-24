'use client';
/**
 * 꼼톡 메시지 — 실시간 구독은 최근 CHAT_LIVE 개로 **고정**, 그 앞쪽(지난 대화)은 fetchMessagesBefore 로 받아 이어 붙인다.
 *
 * 우댕 2026-11-18: 「오래전 대화 볼 때 불편해. 갑자기 위쪽 대화가 뚝 끊겨서 안 보여. 몇 번 새로 고침 해야 보이고.
 *   이전 대화가 쉽게 보이도록 … 물 흐르듯이 카톡처럼」
 *   예전(page.tsx)엔 「더 보기」마다 구독 개수(40→80…)를 늘려 **구독을 통째로 다시 걸었다** — 다시 걸 때 폰에 남은 일부만 먼저 와서
 *   목록이 줄었다 늘었고, 상대 타임캡슐을 숨겨 개수가 모자라면 「더 있음」이 꺼져 위로 더 못 올라갔다. 구독 오류 땐 목록을 통째로 비웠다.
 *   → 받은 메시지는 id 로 쌓아 두고(새 메시지에 밀려 구독 창 밖으로 나간 것도 그대로), 오류·빈 답이어도 비우지 않는다.
 * ⚠️ 구독 창 밖으로 나간 옛 메시지는 그 뒤의 반응·지우기가 실시간으로는 안 바뀐다(다시 열면 맞음). 지우기는 soft delete 라 문서가 남는다.
 * 타임캡슐: 도착 전(createdAt 미래)엔 상대 것은 숨김, 내 예약분만 보임.
 */
import { isDemo } from './demo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchMessagesBefore, flushOutbox, kickFirestore, onOutboxChange, outboxCount, outboxMessages, outboxSince, subscribeMessages, type ChatMessage } from './chat';

export const CHAT_LIVE = 50;
export const CHAT_PAGE = 60;

export function useChatMessages(userName: string | null | undefined): {
  messages: ChatMessage[];
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => Promise<void>;
} {
  const [store, setStore] = useState<Map<string, ChatMessage>>(() => new Map());
  const [waiting, setWaiting] = useState<ChatMessage[]>([]);   // 보관함에만 있는 내 톡(앱을 다시 켠 직후)
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    setStore(new Map()); setDone(false);
    const unsub = subscribeMessages((msgs, fromCache) => {
      if (msgs.length === 0) return;                       // 오류·빈 답(아직 못 받음) — 있던 대화는 그대로
      // 앱이 뒤에 살아 있는 동안 50통 넘게 쌓였으면 갖고 있던 대화와 새 50통이 안 이어진다 — 그대로 더하면 가운데가 말없이 빈다(12/25).
      //   새 50통으로 갈아 끼우고, 그 앞은 위로 올릴 때 다시 받는다.
      const had = [...storeRef.current.values()].filter((m) => !m.sending);
      const gap = !fromCache && msgs.length >= CHAT_LIVE && had.length > 0 && !msgs.some((m) => !m.sending && storeRef.current.has(m.id));
      if (gap) setDone(false);
      setStore((prev) => {
        const next = gap ? new Map<string, ChatMessage>() : new Map(prev);
        msgs.forEach((m) => {
          // 「보내는 중」은 못 보낸 톡 보관함에 있는 것만 — 반응·별표처럼 이미 간 톡을 고치는 중인 것은 아니다.
          const since = m.sending ? (prev.get(m.id)?.sendingSince ?? outboxSince(m.id)) : undefined;
          next.set(m.id, since != null ? { ...m, sendingSince: since } : { ...m, sending: undefined });
        });
        return next;
      });
      // 대화 전체가 구독 창 안에 다 들어온다 — 서버 답일 때만. 끊긴 채 보낸 톡 한 개만 먼저 와도 「끝」으로 굳어 위로 못 올라갔다(12/25).
      if (msgs.length < CHAT_LIVE && (!fromCache || isDemo())) setDone(true);
    }, CHAT_LIVE, { pending: true });
    return () => unsub();
  }, [userName]);

  // 못 보낸 톡(12/15 꼼이 톡 사라짐) — 앱을 켤 때·인터넷이 돌아올 때·앱으로 돌아올 때 보관함에 남은 것을 다시 보낸다.
  useEffect(() => {
    if (!userName) return;
    const show = () => setWaiting(outboxMessages(userName));
    show();
    const offBox = onOutboxChange(show);
    flushOutbox();
    const again = () => { flushOutbox(); if (outboxCount() > 0) kickFirestore(); };
    const onVis = () => { if (document.visibilityState === 'visible') again(); };
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', onVis);
    return () => { offBox(); window.removeEventListener('online', again); document.removeEventListener('visibilitychange', onVis); };
  }, [userName]);

  // 보내는 중이 6초 넘게 안 끝나면 연결을 깨운다(끊긴 줄 모르고 기다리는 연결 — kickFirestore 가 15초에 한 번까지로 막음).
  const anySending = useMemo(() => waiting.length > 0 || [...store.values()].some((m) => m.sending), [store, waiting]);
  useEffect(() => {
    if (!anySending) return;
    const t = setInterval(() => {
      const since = [...storeRef.current.values(), ...waiting].filter((m) => m.sending).map((m) => m.sendingSince ?? Date.now());
      if (since.length && Date.now() - Math.min(...since) > 6000) { kickFirestore(); flushOutbox(); }   // 가는 중인 것은 flushOutbox 가 건너뛴다
    }, 3000);
    return () => clearInterval(t);
  }, [anySending, waiting]);

  const messages = useMemo(() => {
    const now = Date.now();
    return [...store.values(), ...waiting.filter((m) => !store.has(m.id))]
      .filter((m) => !m.capsule || m.from === userName || (m.createdAt != null && m.createdAt.getTime() <= now))
      .sort((a, b) => (a.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER));
  }, [store, waiting, userName]);

  const loadMore = useCallback(async () => {
    if (busy.current || done) return;
    const oldest = [...storeRef.current.values()].reduce<ChatMessage | null>((o, m) => {
      if (!m.createdAt) return o;
      if (!o?.createdAt) return m;
      const dt = m.createdAt.getTime() - o.createdAt.getTime();
      return dt < 0 || (dt === 0 && m.id < o.id) ? m : o;
    }, null);
    if (!oldest) return;
    busy.current = true; setLoading(true);
    try {
      const { msgs, done: d } = await fetchMessagesBefore(oldest, CHAT_PAGE);
      setStore((prev) => { const next = new Map(prev); msgs.forEach((m) => { if (!next.has(m.id)) next.set(m.id, m); }); return next; });
      if (d) setDone(true);
    } catch { /* 못 받았으면 다음에 다시 위로 올리면 또 시도 */ }
    finally { busy.current = false; setLoading(false); }
  }, [done]);

  return { messages, hasMore: !done, loadingMore: loading, loadMore };
}
