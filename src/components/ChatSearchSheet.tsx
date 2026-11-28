'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link2, Loader2, MessageCircle, Search, X } from 'lucide-react';
import {
  listChatLinks, searchChatRows, startChatSearchSync,
  type ChatSearchRow, type SearchSyncProgress,
} from '@/lib/chatSearch';

const ymd = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dateTime = (ms: number) => new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit',
}).format(new Date(ms));
const domainOf = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return '링크'; }
};
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function HighlightedText({ text, query }: { text: string; query: string }) {
  const words = [...new Set(query.trim().split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map(escapeRegExp).join('|')})`, 'gi');
  return <>{text.split(re).map((part, i) => words.some((word) => part.toLocaleLowerCase('ko-KR') === word.toLocaleLowerCase('ko-KR'))
    ? <mark key={i} className="rounded bg-[#FB7BA8]/25 px-0.5 text-inherit">{part}</mark>
    : <React.Fragment key={i}>{part}</React.Fragment>)}</>;
}

export default function ChatSearchSheet({ open, onClose, me, onOpenHistory, keyboardInset = 0 }: {
  open: boolean;
  onClose: () => void;
  me: string;
  onOpenHistory: (target: { date: string; id: string }) => void;
  /** 키보드가 가린 높이(ChatPanel 의 kbInset — visualViewport). 그만큼 아래를 비워 결과가 키보드에 안 가리게. */
  keyboardInset?: number;
}) {
  const [tab, setTab] = useState<'search' | 'links'>('search');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<ChatSearchRow[]>([]);
  const [progress, setProgress] = useState<SearchSyncProgress>({ collected: 0, syncing: true });
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setFailed(false);
    const stop = startChatSearchSync({
      onRows: (next, replace = false) => setRows((current) => {
        const byId = new Map((replace ? [] : current).map((row) => [row.id, row]));
        next.forEach((row) => byId.set(row.id, row));
        return [...byId.values()];
      }),
      onProgress: setProgress,
      onError: () => setFailed(true),
    });
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => { stop(); window.clearTimeout(timer); };
  }, [open]);

  const results = useMemo(() => searchChatRows(rows, query, me), [rows, query, me]);
  const links = useMemo(() => listChatLinks(rows, me), [rows, me]);
  if (!open) return null;

  const openHistory = (row: ChatSearchRow) => onOpenHistory({ date: ymd(row.createdAt), id: row.id });

  return (
    // 키보드가 올라오면 그 높이만큼 아래를 비운다(우댕 실기기 「키보드에 가려서 안 보여」 2026-11-29). 앱 높이는 안 바꾼다 — ChatPanel kbInset 주석.
    <div className="absolute inset-0 z-[68] flex flex-col" style={{ background: 'linear-gradient(var(--ct-sheet, #FBF8F2), var(--ct-sheet, #FBF8F2)), var(--ct-solid, #FBF8F2)', paddingBottom: keyboardInset || undefined }}>
      <div className="flex items-center gap-3 px-4 pb-2 border-b border-black/[0.05]" style={{ paddingTop: 'max(env(safe-area-inset-top), 2.75rem)' }}>
        <button onClick={onClose} aria-label="메시지 찾기 닫기" className="grid h-10 w-10 -ml-2 place-items-center rounded-full text-slate-400 active:scale-90"><X size={22} /></button>
        <div className="flex-1 font-['Dongle'] text-3xl font-bold leading-none" style={{ color: 'var(--ct-chip-text)' }}>메시지 찾기</div>
      </div>

      <div className="px-4 pt-2.5 border-b border-black/[0.04]">
        <div className="grid grid-cols-2 rounded-xl bg-black/[0.05] p-1">
          <button onClick={() => setTab('search')} className={`min-h-[38px] rounded-lg text-[13px] font-bold transition ${tab === 'search' ? 'bg-[#FB7BA8] text-white shadow-sm' : 'text-slate-500'}`}>찾기</button>
          <button onClick={() => setTab('links')} className={`min-h-[38px] rounded-lg text-[13px] font-bold transition ${tab === 'links' ? 'bg-[#FB7BA8] text-white shadow-sm' : 'text-slate-500'}`}>링크</button>
        </div>
        {tab === 'search' && (
          <label className="my-2.5 flex min-h-[44px] items-center gap-2 rounded-xl bg-black/[0.05] px-3">
            <Search size={18} className="shrink-0 text-slate-400" />
            <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} autoFocus
              placeholder="대화 속 낱말 찾기" aria-label="찾을 낱말"
              className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none placeholder:text-slate-400"
              style={{ color: 'var(--ct-chip-text)' }} />
            {query && <button onClick={() => { setQuery(''); inputRef.current?.focus(); }} aria-label="검색어 지우기" className="text-slate-400"><X size={17} /></button>}
          </label>
        )}
        {progress.syncing && (
          <div className="flex items-center justify-center gap-1.5 pb-2 text-[11px] font-bold text-slate-400">
            <Loader2 size={13} className="animate-spin" /> 대화 모으는 중 {progress.collected.toLocaleString('ko-KR')}
            {progress.total != null ? ` / ${progress.total.toLocaleString('ko-KR')}` : '개'}
          </div>
        )}
      </div>

      {/* ⚠️ min-h-0 — flex 세로 줄에서 이게 없으면 목록이 내용만큼 늘어나 스크롤이 안 됐다(우댕 「스크롤업도 안 돼」).
          목록을 밀면 키보드를 내린다(카톡처럼 — 결과를 보려는 손짓). */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3" style={{ paddingBottom: keyboardInset ? 12 : 'max(env(safe-area-inset-bottom), 12px)', WebkitOverflowScrolling: 'touch' }}
        onTouchMove={() => { if (document.activeElement === inputRef.current) inputRef.current?.blur(); }}>
        {failed && <p className="py-8 text-center text-sm text-slate-400">대화를 모으지 못했어요. 잠시 뒤 다시 열어 주세요</p>}

        {!failed && tab === 'search' && !query.trim() && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-400">
            <Search size={30} />
            <p className="text-sm font-semibold">찾을 낱말을 써 주세요</p>
            <p className="text-xs">띄어 쓴 낱말이 모두 있는 대화를 찾아요</p>
          </div>
        )}
        {!failed && tab === 'search' && query.trim() && results.length === 0 && !progress.syncing && (
          <p className="py-12 text-center text-sm text-slate-400">찾은 메시지가 없어요</p>
        )}
        {tab === 'search' && results.length > 0 && (
          <div className="space-y-2">
            <p className="px-1 pb-1 text-[11px] font-bold text-slate-400">최신순 · {results.length.toLocaleString('ko-KR')}개</p>
            {results.map((row) => (
              <article key={row.id} className="rounded-2xl border border-black/[0.05] bg-white/65 p-3 dark:bg-white/[0.06] dark:border-white/[0.06]">
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="font-extrabold text-[#FB7BA8]">{row.from}</span>
                  <time>{dateTime(row.createdAt)}</time>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-snug" style={{ color: 'var(--ct-chip-text)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  <HighlightedText text={row.text} query={query} />
                </p>
                <button onClick={() => openHistory(row)} className="mt-2 flex items-center gap-1 text-[11px] font-bold text-slate-400 active:text-[#FB7BA8]">
                  <MessageCircle size={13} /> 대화에서 보기
                </button>
              </article>
            ))}
          </div>
        )}

        {!failed && tab === 'links' && links.length === 0 && !progress.syncing && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-400">
            <Link2 size={30} />
            <p className="text-sm font-semibold">보낸 링크가 없어요</p>
          </div>
        )}
        {tab === 'links' && links.length > 0 && (
          <div className="space-y-2">
            <p className="px-1 pb-1 text-[11px] font-bold text-slate-400">최신순 · {links.length.toLocaleString('ko-KR')}개</p>
            {links.map((item, i) => (
              <article key={`${item.id}-${i}`} className="rounded-2xl border border-black/[0.05] bg-white/65 p-3 dark:bg-white/[0.06] dark:border-white/[0.06]">
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="block active:opacity-70">
                  <div className="flex items-center gap-1.5 text-[13px] font-extrabold" style={{ color: 'var(--ct-chip-text)' }}><Link2 size={14} className="text-[#FB7BA8]" />{domainOf(item.url)}</div>
                  <p className="mt-1 truncate text-[12px] text-slate-400">{item.url}</p>
                </a>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] text-slate-400"><b className="text-[#FB7BA8]">{item.from}</b> · {dateTime(item.createdAt)}</span>
                  <button onClick={() => openHistory(item)} className="shrink-0 flex items-center gap-1 text-[11px] font-bold text-slate-400 active:text-[#FB7BA8]">
                    <MessageCircle size={13} /> 대화에서 보기
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
