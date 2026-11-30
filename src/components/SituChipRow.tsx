// 이모티콘 서랍 「상황」 칩 한 줄 — 안티그래비티 시안 그대로(2026-11-30). 우댕 「상황 고르면 너무 좁은데」 → GPT 회의: 더보기 두 줄을 없애고
//   13개를 한 줄 가로 스크롤로, 고른 칩은 가운데로, 양 끝은 바탕색으로 옅어지게(옆으로 밀 수 있다는 표시). 칩 줄 높이 36px.
//   (제미나이 CLI 는 이날 API 한도 초과 429 라 안티그래비티로.)
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export default function SituChipRow(props: {
  items: { id: string; label: string; count: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { items, value, onChange } = props;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const chipRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const didMountRef = useRef(false);

  const [showLeftFade, setShowLeftFade] = useState(false);
  const [showRightFade, setShowRightFade] = useState(false);

  const updateFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setShowLeftFade(scrollLeft > 2);
    setShowRightFade(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateFades();
    const el = scrollRef.current;
    if (!el) return;

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateFades);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateFades);
    return () => window.removeEventListener('resize', updateFades);
  }, [items, updateFades]);

  useEffect(() => {
    const container = scrollRef.current;
    const chip = chipRefs.current.get(value);
    if (!container || !chip) return;

    const cRect = container.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();
    const chipCenter =
      container.scrollLeft + (chipRect.left - cRect.left) + chipRect.width / 2;
    const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
    const targetLeft = Math.min(
      maxScroll,
      Math.max(0, chipCenter - container.clientWidth / 2)
    );

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior =
      didMountRef.current && !reducedMotion ? 'smooth' : 'auto';
    didMountRef.current = true;

    if (Math.abs(container.scrollLeft - targetLeft) > 1) {
      container.scrollTo({ left: targetLeft, behavior });
    }
  }, [value, items]);

  return (
    <div className="relative mb-1.5 h-[30px] shrink-0">
      <div
        ref={scrollRef}
        role="tablist"
        aria-label="상황별 이모티콘 분류"
        onScroll={updateFades}
        className="flex h-[30px] w-full flex-nowrap items-center gap-1.5 overflow-x-auto overflow-y-hidden overscroll-x-contain touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => {
          const active = item.id === value;
          const empty = item.count === 0;
          return (
            <button
              key={item.id}
              ref={(el) => {
                if (el) chipRefs.current.set(item.id, el);
                else chipRefs.current.delete(item.id);
              }}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={`h-[30px] shrink-0 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-bold leading-none transition active:scale-95 ${
                !active && empty ? 'opacity-40' : ''
              }`}
              style={
                active
                  ? { background: '#FB7BA8', color: '#fff' }
                  : { background: 'var(--ct-cell)', color: 'var(--ct-label)' }
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-6 transition-opacity duration-150 ${
          showLeftFade ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: 'linear-gradient(to right, var(--ct-sheet) 0%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-0 w-6 transition-opacity duration-150 ${
          showRightFade ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: 'linear-gradient(to left, var(--ct-sheet) 0%, transparent 100%)',
        }}
      />
    </div>
  );
}
