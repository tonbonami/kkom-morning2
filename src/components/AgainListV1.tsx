'use client';

// '또 갈래' 페이지 — 위시리스트에서 ✓ 체크되어 옮겨진 / 직접 추가된 항목들의 단순 피드.
// 디자인 톤은 WishlistV1과 동일(같은 색/라운드/그림자), 단일 컬럼 리스트, 탭 없음.

import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useAnimation } from 'framer-motion';
import {
  ArrowLeft, MapPin, ExternalLink, Trash2, Utensils, Map, MonitorPlay,
  CheckCircle2, Camera, Undo2, Plus, X, Loader2,
} from 'lucide-react';

export type Category = 'food' | 'place' | 'watch';

export interface AgainItem {
  id: string;
  category: Category;
  title: string;
  url?: string;
  preview?: { title?: string; description?: string; image?: string; siteName?: string };
  location?: string;
  memo?: string;
  by: '우댕' | '꼼이';
  sentBy: '우댕' | '꼼이';
  sentAt: Date;
  photoUrls?: string[];
}

interface Props {
  me: '우댕' | '꼼이';
  items: AgainItem[];
  onBack: () => void;
  onOpen?: (item: AgainItem) => void;       // URL 있을 때 미디어 모달
  onDelete: (id: string) => Promise<void>;
  onAddPhoto?: (item: AgainItem) => void;   // 갤러리로 점프
  onSendBack?: (item: AgainItem) => void;   // 위시리스트로 되돌리기
  onAdd?: (draft: { category: Category; title: string; url?: string; location?: string; memo?: string }) => Promise<void>; // 직접 추가
}

// 또 갈래는 '이미 다녀온 곳'을 적는 자리 — 위시(가볼 곳)와 카테고리는 같고 라벨만 과거형.
const ADD_CATS: { id: Category; label: string; icon: React.ReactNode; color: string }[] = [
  { id: 'food', label: '먹은 곳', icon: <Utensils size={14} />, color: 'bg-[#FCA5A5]' },
  { id: 'place', label: '간 곳', icon: <Map size={14} />, color: 'bg-[#10B981]' },
  { id: 'watch', label: '본 것', icon: <MonitorPlay size={14} />, color: 'bg-[#C4B5FD]' },
];

const CATEGORY_COLORS: Record<Category, string> = {
  food: 'bg-[#FCA5A5]',
  place: 'bg-[#10B981]',
  watch: 'bg-[#C4B5FD]',
};

function categoryIcon(c: Category, size = 22) {
  if (c === 'food') return <Utensils size={size} />;
  if (c === 'place') return <Map size={size} />;
  return <MonitorPlay size={size} />;
}

// 받침 있으면 「이」, 없으면 「가」 — 「꼼이이(가)」처럼 어색하게 나오던 것(우댕이 / 꼼이가).
function withSubject(name: string) {
  const c = name.charCodeAt(name.length - 1);
  const hangul = c >= 0xac00 && c <= 0xd7a3;
  return `${name}${hangul && (c - 0xac00) % 28 === 0 ? '가' : '이'}`;
}

function relTime(d: Date) {
  const now = new Date();
  const sec = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (sec < 60) return '방금 전';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  const day = Math.floor(h / 24);
  if (day === 1) return '어제';
  if (day < 7) return `${day}일 전`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

function AgainCard({
  item, isFirst, onOpen, onDelete, onAddPhoto, onSendBack,
}: {
  item: AgainItem;
  isFirst: boolean;
  onOpen?: (i: AgainItem) => void;
  onDelete: (id: string) => void;
  onAddPhoto?: (i: AgainItem) => void;
  onSendBack?: (i: AgainItem) => void;
}) {
  const controls = useAnimation();
  const [showHint, setShowHint] = useState(isFirst);

  useEffect(() => {
    if (isFirst) {
      controls.start({
        x: [0, -28, 0],
        transition: { delay: 0.5, duration: 0.6, ease: 'easeInOut' },
      });
      const t = setTimeout(() => setShowHint(false), 2500);
      return () => clearTimeout(t);
    }
  }, [isFirst, controls]);

  return (
    <div className="relative w-full rounded-[28px] overflow-hidden bg-red-50 mb-4 shadow-[0_4px_20px_rgba(0,0,0,0.04)]">
      {/* Delete background */}
      <div className="absolute inset-y-0 right-0 w-24 flex items-center justify-center text-red-500 bg-red-100">
        <Trash2 size={24} />
      </div>

      <motion.div
        animate={controls}
        drag="x"
        dragConstraints={{ left: -80, right: 0 }}
        dragElastic={0.2}
        onDragEnd={(_, info) => { if (info.offset.x < -60) onDelete(item.id); }}
        onClick={() => item.url && onOpen?.(item)}
        className="w-full bg-white rounded-[28px] relative z-10 flex gap-4 p-4 cursor-pointer"
      >
        {/* Left: image or icon */}
        <div className="shrink-0">
          {item.photoUrls?.[0] || item.preview?.image ? (
            <img src={item.photoUrls?.[0] || item.preview?.image} alt="" className="w-14 h-14 rounded-2xl object-cover shadow-sm" draggable={false} />
          ) : (
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-sm ${CATEGORY_COLORS[item.category]}`}>
              {categoryIcon(item.category)}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 min-w-0 py-0.5">
          <h3 className="text-[16px] font-bold text-slate-800 truncate">{item.title}</h3>
          {item.location && (
            <div className="flex items-center gap-1 mt-1 text-[13px] font-medium text-slate-500">
              <MapPin size={12} /> <span className="truncate">{item.location}</span>
            </div>
          )}
          {item.memo && (
            <p className="mt-1.5 text-[13px] leading-snug text-slate-400 line-clamp-2">{item.memo}</p>
          )}

          <div className="mt-3 flex items-center gap-3 text-[11px] font-bold text-slate-400">
            <span className="flex items-center gap-1 text-[#10B981]">
              <CheckCircle2 size={12} /> {withSubject(item.sentBy)} {item.by === item.sentBy ? '추가함' : '보냄'} · {relTime(item.sentAt)}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-3">
            {item.url && (
              <a
                href={item.url}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onOpen?.(item); }}
                className="inline-flex items-center gap-1 text-[12px] font-bold text-[#10B981]"
              >
                사이트 보기 <ExternalLink size={12} />
              </a>
            )}
            {onAddPhoto && (
              <button
                onClick={(e) => { e.stopPropagation(); onAddPhoto(item); }}
                className="inline-flex items-center gap-1 text-[12px] font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-md"
              >
                <Camera size={12} /> 사진 추가
              </button>
            )}
            {onSendBack && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm('위시리스트로 되돌릴까요?')) onSendBack(item);
                }}
                title="위시리스트로 되돌리기"
                className="inline-flex items-center gap-1 text-[12px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2 py-1 rounded-md transition-colors"
              >
                <Undo2 size={12} /> 위시리스트로
              </button>
            )}
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {isFirst && showHint && (
          <motion.div
            initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.9 }}
            className="absolute top-1/2 right-6 -translate-y-1/2 z-20 pointer-events-none bg-slate-800/90 text-white text-[12px] font-bold px-3 py-1.5 rounded-full shadow-lg"
          >
            ← 밀어서 삭제
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AgainListV1({ me, items, onBack, onOpen, onDelete, onAddPhoto, onSendBack, onAdd }: Props) {
  const sorted = useMemo(() => [...items].sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime()), [items]);

  // 직접 추가 시트
  const [isAdding, setIsAdding] = useState(false);
  const [draftCategory, setDraftCategory] = useState<Category>('food');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftLocation, setDraftLocation] = useState('');
  const [draftMemo, setDraftMemo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const openSheet = () => {
    setDraftCategory('food'); setDraftTitle(''); setDraftUrl(''); setDraftLocation(''); setDraftMemo('');
    setIsAdding(true);
  };
  const submitAdd = async () => {
    if (!onAdd || !draftTitle.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onAdd({
        category: draftCategory,
        title: draftTitle.trim(),
        url: draftUrl.trim() || undefined,
        location: draftLocation.trim() || undefined,
        memo: draftMemo.trim() || undefined,
      });
      setIsAdding(false);
    } catch (e) {
      console.error('또갈래 직접 추가 실패:', e);
      alert('추가하지 못했어요. 다시 시도해주세요.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-app bg-[#F7F9F9] max-w-md mx-auto overflow-hidden font-sans text-slate-900 pb-20">
      <header className="sticky top-0 z-30 bg-[#F7F9F9]/90 backdrop-blur-md">
        <div className="flex items-center justify-between px-6 py-5">
          <motion.button whileTap={{ scale: 0.9 }} onClick={onBack} className="p-2 -ml-2 text-slate-800">
            <ArrowLeft size={24} />
          </motion.button>
          <div className="text-center">
            <h1 className="text-lg font-black tracking-tight">또 갈래</h1>
            <p className="text-[12px] font-bold text-slate-400 mt-0.5">총 {sorted.length}개 · 또 가고 싶은 곳</p>
          </div>
          {onAdd ? (
            <motion.button whileTap={{ scale: 0.9 }} onClick={openSheet} aria-label="또 갈래에 직접 추가"
              className="w-10 h-10 -mr-1 rounded-full grid place-items-center bg-[#10B981] text-white shadow-[0_4px_12px_rgba(16,185,129,0.3)]">
              <Plus size={22} strokeWidth={2.5} />
            </motion.button>
          ) : <div className="w-10" />}
        </div>
      </header>

      <main className="px-5 mt-2 flex flex-col">
        <AnimatePresence mode="popLayout">
          {sorted.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center pt-32 pb-12 text-center"
            >
              <div className="w-20 h-20 bg-white rounded-full shadow-sm flex items-center justify-center text-[#10B981] mb-5">
                <CheckCircle2 size={36} strokeWidth={1.5} />
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">아직 또 가고 싶은 곳이 없어요</h3>
              <p className="text-[14px] font-medium text-slate-500 leading-relaxed">
                좋았던 곳을 바로 적어두거나,<br />위시리스트에서 ✓ 체크하면 여기로 와요
              </p>
              {onAdd && (
                <button onClick={openSheet}
                  className="mt-6 px-6 py-3 bg-[#10B981] text-white font-bold rounded-full shadow-[0_4px_16px_rgba(16,185,129,0.25)] flex items-center gap-2 active:scale-95 transition-transform">
                  <Plus size={18} /> 직접 추가하기
                </button>
              )}
            </motion.div>
          )}
          {sorted.map((item, i) => (
            <motion.div
              layout
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
              key={item.id}
            >
              <AgainCard
                item={item}
                isFirst={i === 0}
                onOpen={onOpen}
                onDelete={(id) => { if (confirm('삭제할까요?')) onDelete(id); }}
                onAddPhoto={onAddPhoto}
                onSendBack={onSendBack}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </main>

      {/* 직접 추가 시트 — 위시리스트 톤 그대로, 단 사진 없음(다녀온 곳은 '추억'이 맡음) */}
      <AnimatePresence>
        {isAdding && onAdd && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => !isSubmitting && setIsAdding(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 max-w-md mx-auto"
            />
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white rounded-t-[32px] z-50 overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="px-6 pt-5 pb-3 flex items-center justify-between bg-white sticky top-0 z-10">
                <h2 className="text-xl font-bold text-slate-800">다녀온 곳 추가</h2>
                <button onClick={() => !isSubmitting && setIsAdding(false)} className="p-2 bg-slate-50 rounded-full text-slate-400 hover:bg-slate-100 transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="px-6 pb-8 overflow-y-auto custom-scrollbar">
                {/* 카테고리 (과거형) */}
                <div className="flex gap-3 mb-6">
                  {ADD_CATS.map((cat) => {
                    const isSel = draftCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setDraftCategory(cat.id)}
                        className={`flex-1 py-3 rounded-2xl flex flex-col items-center gap-1.5 transition-colors border-2 ${
                          isSel ? `border-transparent ${cat.color} text-white shadow-md` : 'border-slate-100 bg-white text-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        {cat.icon}
                        <span className="text-[13px] font-bold">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-4">
                  {/* 이름 (필수) — text-16으로 iOS 포커스 자동확대 방지 */}
                  <div>
                    <label className="block text-[13px] font-bold text-slate-500 mb-1.5 ml-1">이름 (필수)</label>
                    <input
                      autoFocus
                      type="text"
                      placeholder="어디 다녀왔어?"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="w-full bg-[#F7F9F9] rounded-[20px] px-5 py-4 text-[16px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 transition-shadow"
                    />
                  </div>

                  {/* 링크 (선택) */}
                  <div>
                    <label className="block text-[13px] font-bold text-slate-500 mb-1.5 ml-1">링크 (선택)</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={draftUrl}
                      onChange={(e) => setDraftUrl(e.target.value)}
                      className="w-full bg-[#F7F9F9] rounded-[20px] px-5 py-4 text-[16px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 transition-shadow"
                    />
                  </div>

                  {/* 위치 (선택) */}
                  <div>
                    <label className="block text-[13px] font-bold text-slate-500 mb-1.5 ml-1">위치 (선택)</label>
                    <div className="relative">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"><MapPin size={18} /></div>
                      <input
                        type="text"
                        placeholder="어디에 있어?"
                        value={draftLocation}
                        onChange={(e) => setDraftLocation(e.target.value)}
                        className="w-full bg-[#F7F9F9] rounded-[20px] py-4 pl-12 pr-5 text-[16px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 transition-shadow"
                      />
                    </div>
                  </div>

                  {/* 메모 (선택) */}
                  <div>
                    <label className="block text-[13px] font-bold text-slate-500 mb-1.5 ml-1">메모 (선택)</label>
                    <textarea
                      placeholder="어땠어? 다시 가고 싶은 이유"
                      value={draftMemo}
                      onChange={(e) => setDraftMemo(e.target.value)}
                      className="w-full bg-[#F7F9F9] rounded-[20px] px-5 py-4 min-h-[90px] resize-none text-[16px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 transition-shadow"
                    />
                  </div>

                  <button
                    onClick={submitAdd}
                    disabled={!draftTitle.trim() || isSubmitting}
                    className="w-full py-4 mt-2 bg-[#10B981] text-white font-bold rounded-full shadow-[0_4px_16px_rgba(16,185,129,0.25)] flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-transform"
                  >
                    {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} strokeWidth={2.5} />}
                    또 갈래에 추가
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
