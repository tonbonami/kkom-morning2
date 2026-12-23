// src/components/diary/DiaryPaper.tsx
'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { X, Image as ImageIcon } from 'lucide-react';
import { DiaryPageVM, DiaryChipVM, DiaryItemVM, DIARY_LIMITS, PHOTO_PAD, photoBoxRatio, photoShowsCaption, textBoxFs } from '@/lib/diaryTypes';
import { DiaryDecor } from './DiaryDecor';
import { todayYmd } from '@/lib/calendarLayout';
import { isDakuSrc } from '@/lib/dakuStickers';

/**
 * 빈 곳을 눌러 바로 쓰기(꼼이 2026-11-19 「글 쓰고 스티커 붙이고 밑에 다른 칸에 글 쓰려고 하면 '고마워요' 다음 칸으로 넘어가는 게 불편」).
 *   글상자는 한 덩어리라 글 끝보다 아래를 눌러도 커서가 글 끝에 붙는다 → 누른 줄까지 빈 줄을 채우고 커서를 거기 둔다.
 *   데이터 모양은 그대로(글 하나). 아무것도 안 쓰고 나가면 채운 빈 줄은 지운다(onBlur).
 * 줄 높이는 글상자 style 의 32px 고정. 글 끝이 몇째 줄인지는 줄바꿈(자동 줄넘김 포함) 때문에 같은 모양의 숨은 거울 상자로 잰다.
 */
export const DIARY_LINE_PX = 32;

/**
 * 「글쓰기」·「글부터 쓰기」 — 글상자에 초점을 주고 **커서를 글 끝으로**(꼼이 2026-11-19 「글쓰기 눌러도 아무 반응 없다」).
 *   focus() 만 하면 커서가 글 맨 앞에 가서, 이미 쓴 장에선 키보드만 올라오고 이어 쓸 자리가 안 보였다. 끝 줄이 보이게 내린다.
 */
export function focusTextEnd(el: HTMLTextAreaElement | null | undefined): void {
  if (!el) return;
  el.focus();
  const n = el.value.length;
  try { el.setSelectionRange(n, n); } catch { /* 고를 수 없는 상태 — 초점만 */ }
  el.scrollTop = el.scrollHeight;
}
let mirror: HTMLDivElement | null = null;
export function lastTextLine(el: HTMLTextAreaElement): number {
  if (typeof document === 'undefined') return 0;
  if (!mirror) {
    mirror = document.createElement('div');
    Object.assign(mirror.style, { position: 'absolute', left: '-9999px', top: '0', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', wordBreak: 'normal' });
    document.body.appendChild(mirror);
  }
  const cs = getComputedStyle(el);
  Object.assign(mirror.style, {
    width: `${el.clientWidth}px`, font: cs.font, letterSpacing: cs.letterSpacing, lineHeight: `${DIARY_LINE_PX}px`,
    padding: cs.padding, boxSizing: cs.boxSizing, wordBreak: cs.wordBreak, overflowWrap: cs.overflowWrap,
  });
  mirror.textContent = el.value;
  const mark = document.createElement('span'); mark.textContent = '\u200b'; mirror.appendChild(mark);
  return Math.max(0, Math.floor((mark.offsetTop - (parseFloat(cs.paddingTop) || 0)) / DIARY_LINE_PX));
}


export interface DiaryPaperProps {
  page: DiaryPageVM;
  /** 빈 장 글 자리(읽는 중·못 읽음) — 없으면 「아직 적힌 일기가 없어요.」 */
  emptyText?: string;
  /** 종이 제목 「NOV 19 · THU」 */
  dateLabel: string;
  /** 읽어 주기용 전체 날짜 */
  dateFull?: string;
  /** 다른 해의 장이면 「2025」 */
  yearNote?: string;
  chips: DiaryChipVM[];
  editable: boolean;
  selectedItemId: string | null;
  onSelectItem: (id: string | null) => void;
  onMoveItem: (id: string, x: number, y: number) => void;
  onTextChange: (text: string) => void;
  onSwipe?: (dir: 'prev' | 'next') => void;
  onClearQuestion?: () => void;   // 고른 질문 빼기(내 장일 때만)
  /** 빈 내 장 가운데 「사진 넣기」(GPT 회의 2026-11-18: 사진 단추가 10px 글씨라 만든 사람도 못 찾았다 → 빈 장의 첫 행동으로) */
  onEmptyPhoto?: () => void;
  /** 글 칸 — 아래 「글쓰기」 단추·빈 장 「글부터 쓰기」가 여기에 초점을 준다 */
  textRef?: React.RefObject<HTMLTextAreaElement | null>;
  /** 글상자(물건 type 'text') — 지금 글을 고치는 상자 · 고치기 시작/끝 · 글 바뀜 */
  editingTextId?: string | null;
  onEditText?: (id: string | null) => void;
  onItemText?: (id: string, text: string) => void;
  /** 아이폰 키보드 마중물 — 손가락이 닿은 그 순간에 이 숨은 칸에 먼저 초점을 줘야 키보드가 뜬다(글상자는 그다음 그림에야 생긴다). */
  keyboardRef?: React.RefObject<HTMLInputElement | null>;
}

/** 글상자 하나 — 고치는 중이면 글 칸, 아니면 글만. 높이는 글 길이에 따라 저절로(숨은 거울 글이 상자를 밀어 늘린다). */
function TextBoxBody({ item, editing, onText, onDone, areaRef }: {
  item: DiaryItemVM; editing: boolean; onText?: (t: string) => void; onDone?: () => void;
  areaRef?: (el: HTMLTextAreaElement | null) => void;
}): React.JSX.Element {
  const text = item.text ?? '';
  const font: React.CSSProperties = { fontSize: `${textBoxFs(item) * 100}cqw`, lineHeight: 1.45 };
  const flow = 'px-[0.35em] py-[0.15em] whitespace-pre-wrap break-keep [overflow-wrap:anywhere] font-sans text-[var(--sd-ink)]';
  // 글 칸은 16px 로 둔다 — 폰에선 globals.css 가 입력칸을 16px 로 못 박고(아이폰 자동 확대 막기), 16px 아래면 아이폰이 화면을 키운다.
  //   대신 거울 글씨(진짜 크기)/16 만큼 글 칸을 늘려(scale) 보이는 크기·줄바꿈을 거울과 똑같이 맞춘다.
  const mirRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    if (!editing) return;
    const el = mirRef.current;
    if (!el) return;
    const f = () => setScale((parseFloat(getComputedStyle(el).fontSize) || 16) / 16);
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, [editing, item.w, item.fs]);
  if (!editing) {
    return (
      <div className={`w-full ${flow} pointer-events-none`} style={font}>
        {text || <span className="text-[var(--sd-faint)]">글을 써 보세요</span>}
      </div>
    );
  }
  return (
    <div className="relative w-full">
      {/* 거울 — 진짜 크기로 글을 깔아 상자 높이를 정한다(끝의 빈 줄도 한 줄로 치게 '​') */}
      <div ref={mirRef} aria-hidden className={`w-full ${flow} invisible`} style={font}>{text + '​'}</div>
      <textarea
        ref={areaRef}
        value={text}
        maxLength={DIARY_LIMITS.textBox}
        placeholder="글을 써 보세요"
        onChange={(e) => onText?.(e.target.value)}
        onBlur={() => onDone?.()}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        rows={1}
        style={{
          position: 'absolute', left: 0, top: 0, width: `${100 / scale}%`, height: `${100 / scale}%`,
          transform: `scale(${scale})`, transformOrigin: '0 0', fontSize: 16, lineHeight: 1.45,
          WebkitUserSelect: 'text', userSelect: 'text',
        }}
        className={`${flow} block resize-none overflow-hidden bg-[color:color-mix(in_srgb,white_55%,transparent)] rounded-md outline-none placeholder-[var(--sd-faint)] select-text`}
      />
    </div>
  );
}

/** 사진 한 장 그리기 — 모양(frame)마다. 상자 크기는 바깥(물건 상자)이 photoBoxRatio 로 이미 맞춰 둔다. */
function PhotoBody({ item }: { item: DiaryItemVM }): React.JSX.Element | null {
  if (!item.src) return null;
  const f = item.frame ?? 'white';
  const img = (
    <img src={item.src} alt="photo" className="w-full h-full object-cover pointer-events-none" loading="lazy" decoding="async" draggable={false} />
  );
  if (f === 'circle') return <div className="w-full h-full rounded-full overflow-hidden shadow-[0_2px_8px_rgba(46,29,38,0.18)]">{img}</div>;
  if (f === 'none') return <div className="w-full h-full rounded-[3px] overflow-hidden shadow-[0_2px_8px_rgba(46,29,38,0.16)]">{img}</div>;
  const cap = photoShowsCaption(item);
  if (f === 'white' && !cap) {
    return <div className="w-full h-full p-1 bg-white shadow-sm border border-[var(--sd-line)] rounded-sm">{img}</div>;
  }
  // 둘레를 폭에 대한 %로 — CSS padding 의 % 는 위·아래도 부모 **폭** 기준이라 W 에 맞춰 커지고 작아진다.
  const pad = f === 'polaroid' ? PHOTO_PAD.polaroid : PHOTO_PAD.white;
  return (
    <div
      className={`w-full h-full flex flex-col bg-white border border-[color:color-mix(in_srgb,var(--sd-line)_70%,transparent)] ${
        f === 'polaroid' ? 'shadow-[0_3px_10px_rgba(46,29,38,0.16)]' : 'shadow-sm rounded-sm'
      }`}
      style={{ padding: `${pad.side * 100}% ${pad.side * 100}% 0`, containerType: 'inline-size' }}
    >
      <div className="w-full shrink-0 overflow-hidden bg-[#F1ECE8]" style={{ aspectRatio: `${1 / item.ratio}` }}>{img}</div>
      <div className="flex-1 min-h-0 flex items-center justify-center px-[2%] overflow-hidden">
        {cap && (
          <span
            className="font-['Dongle'] text-[#4A3A36] text-center break-keep line-clamp-2"
            style={{ fontSize: f === 'polaroid' ? '15cqw' : '12.5cqw', lineHeight: 0.9 }}
          >
            {item.caption}
          </span>
        )}
      </div>
    </div>
  );
}

export function DiaryPaper({
  page,
  emptyText,
  dateLabel,
  dateFull,
  yearNote,
  chips,
  editable,
  selectedItemId,
  onSelectItem,
  onMoveItem,
  onTextChange,
  onClearQuestion,
  onSwipe,
  onEmptyPhoto,
  textRef,
  editingTextId = null,
  onEditText,
  onItemText,
  keyboardRef,
}: DiaryPaperProps): React.JSX.Element {
  const paperRef = useRef<HTMLDivElement>(null);
  // 글상자를 고치기 시작하면 그 글 칸에 초점 + 커서를 글 끝으로(키보드는 마중물 칸이 이미 띄워 둠 — 초점만 옮긴다).
  const boxAreaRef = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    if (!editingTextId) return;
    const el = boxAreaRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const n = el.value.length;
    try { el.setSelectionRange(n, n); } catch { /* 초점만 */ }
  }, [editingTextId]);
  const [textFocused, setTextFocused] = useState(false);
  const ownTextRef = useRef<HTMLTextAreaElement>(null);
  const padRef = useRef(false);   // 지금 글 끝의 빈 줄이 「빈 곳 누르기」로 채운 것인가(아무것도 안 쓰고 나가면 지운다)
  const fillToTap = (e: React.MouseEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const tapLine = Math.floor((e.clientY - r.top - (parseFloat(getComputedStyle(el).paddingTop) || 0) + el.scrollTop) / DIARY_LINE_PX);
    const last = lastTextLine(el);
    if (tapLine <= last) return;                                  // 글 안(또는 바로 그 줄)을 눌렀다 — 브라우저 그대로
    const next = (el.value + '\n'.repeat(Math.min(tapLine - last, 40))).slice(0, DIARY_LIMITS.text);
    padRef.current = true;
    onTextChange(next);
    requestAnimationFrame(() => {
      const t = (textRef ?? ownTextRef).current;
      if (t) { t.focus(); t.setSelectionRange(next.length, next.length); }
    });
  };
  const blank = editable && page.items.length === 0 && !page.text.trim() && !page.question;
  const dragTargetRef = useRef<{
    id: string;
    el: HTMLElement;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    hasMoved: boolean;
  } | null>(null);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  // 물건 포인터 다운: 한 손 조작 드래그 시작
  const handleItemPointerDown = (e: React.PointerEvent<HTMLDivElement>, item: DiaryItemVM) => {
    if (!editable) return;
    e.stopPropagation();
    if (item.id === editingTextId) return;   // 글을 고치는 상자 — 끌지 않고 글 칸이 손가락을 받는다
    const wasSelected = selectedItemId === item.id;

    const targetEl = e.currentTarget;
    dragTargetRef.current = {
      id: item.id,
      el: targetEl,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
      hasMoved: false,
    };

    const handlePointerMove = (moveEvt: PointerEvent) => {
      const state = dragTargetRef.current;
      if (!state || !paperRef.current) return;

      const dx = moveEvt.clientX - state.startX;
      const dy = moveEvt.clientY - state.startY;

      if (!state.hasMoved) {
        if (Math.hypot(dx, dy) > 8) {
          state.hasMoved = true;
          setDraggingId(state.id);
        } else {
          return;
        }
      }

      requestAnimationFrame(() => {
        if (!state.el) return;
        state.el.style.transform = `translate3d(calc(-50% + ${dx}px), calc(-50% + ${dy}px), 0) rotate(${item.rotation}deg)`;
      });
    };

    const handlePointerUp = (upEvt: PointerEvent) => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);

      const state = dragTargetRef.current;
      dragTargetRef.current = null;
      setDraggingId(null);

      if (!state || !paperRef.current) return;

      if (!state.hasMoved) {
        // 8px 미만 이동 = 톡(선택). 이미 고른 글상자를 한 번 더 톡 = 글 고치기(키보드는 손가락이 닿은 지금 마중물 칸으로 띄운다).
        if (item.type === 'text' && wasSelected && onEditText) {
          keyboardRef?.current?.focus({ preventScroll: true });
          onEditText(state.id);
          return;
        }
        onSelectItem(state.id);
        return;
      }

      const rect = paperRef.current.getBoundingClientRect();
      const dx = upEvt.clientX - state.startX;
      const dy = upEvt.clientY - state.startY;

      const newX = Math.min(1, Math.max(0, state.origX + dx / rect.width));
      const newY = Math.min(1, Math.max(0, state.origY + dy / rect.height));

      // 임시 transform 초기화 후 부모 콜백 1회
      state.el.style.transform = `translate(-50%, -50%) rotate(${item.rotation}deg)`;
      onSelectItem(state.id);
      onMoveItem(state.id, newX, newY);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

  // 빈 배경 제스처(스와이프 및 선택 해제)
  // ⚠️ 글 칸 안에서 시작한 손짓·글 쓰는 중에는 날짜를 넘기지 않는다 — 꼼이 2026-11-17 아침, 일기를 쓰다 손가락이 옆으로
  //    밀려 다음 날(11/18) 장으로 넘어갔고, 거기에 같은 글이 들어가 「어제랑 오늘이 똑같은」 장이 생겼다(우댕 11/18 발견).
  //    글 칸이 종이 대부분을 덮으니 내 장에선 날짜 밀기가 거의 안 되고, 날짜 넘기기는 위쪽 ‹ › 로 한다.
  const handlePaperPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (textFocused || t.closest('textarea, input, button')) { swipeStartRef.current = null; return; }
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePaperPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;

    if (Math.abs(dx) > 48 && Math.abs(dy) < 40) {
      if (dx > 0) onSwipe?.('prev');
      else onSwipe?.('next');
    } else if (Math.hypot(dx, dy) <= 8) {
      onSelectItem(null);
    }
  };

  // 종이 테마 스타일
  const getPaperBgStyle = (): React.CSSProperties => {
    switch (page.theme) {
      case 'cream':
        return { backgroundColor: '#FAF6EE' };
      case 'plain':
        return { backgroundColor: '#FFFFFF' };
      case 'lined':
        return {
          backgroundColor: '#FAF8F5',
          backgroundImage: 'repeating-linear-gradient(transparent, transparent 31px, var(--sd-line, #E4D2D2) 31px, var(--sd-line, #E4D2D2) 32px)',
        };
      case 'grid':
        return {
          backgroundColor: '#FAF8F5',
          backgroundImage: 'linear-gradient(var(--sd-line, #E4D2D2) 1px, transparent 1px), linear-gradient(90deg, var(--sd-line, #E4D2D2) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        };
      default:
        return { backgroundColor: '#FAF6EE' };
    }
  };

  return (
    <div
      ref={paperRef}
      onPointerDown={handlePaperPointerDown}
      onPointerUp={handlePaperPointerUp}
      style={{
        ...getPaperBgStyle(),
        touchAction: 'none',
        boxShadow: 'var(--sd-shadow-card, 0 4px 16px rgba(46,29,38,0.08))',
      }}
      className="relative aspect-[3/4] w-full rounded-2xl border border-[var(--sd-line)] overflow-hidden flex flex-col p-5 select-none"
    >
      {/* 바인더 스프링 디테일 (좌측 은은한 구멍 3개) */}
      <div className="absolute left-2.5 top-0 bottom-0 flex flex-col justify-around py-12 pointer-events-none">
        <div className="w-2.5 h-2.5 rounded-full bg-[#E5D7D3] shadow-inner opacity-70" />
        <div className="w-2.5 h-2.5 rounded-full bg-[#E5D7D3] shadow-inner opacity-70" />
        <div className="w-2.5 h-2.5 rounded-full bg-[#E5D7D3] shadow-inner opacity-70" />
      </div>

      {/* 상단 날짜 및 칩 영역 */}
      <div className="pl-4 pr-1 mb-2 z-10 pointer-events-none">
        {yearNote && <p className="text-[11px] leading-none text-[var(--sd-muted)] mb-1">{yearNote}</p>}
        <h2 aria-label={dateFull} className="text-[22px] leading-none font-medium tracking-[0.06em] text-[var(--sd-ink)]">
          {dateLabel}
        </h2>

        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {chips.map((chip) => (
              <span
                key={chip.id}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--sd-surface-2)] text-[var(--sd-muted)] border border-[var(--sd-line)]"
              >
                {chip.iconSrc && (
                  <img src={chip.iconSrc} alt="" className="w-3.5 h-3.5 object-contain" loading="lazy" decoding="async" />
                )}
                {chip.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 일기 본문 영역 — 고른 질문은 글과 따로, 다른 색 한 줄로(줄 높이는 본문과 같게 맞춰 줄 노트 선에 얹힌다) */}
      <div className="relative flex-1 min-h-0 pl-4 z-10 flex flex-col">
        {page.question && (
          <div className="flex items-start gap-1 shrink-0 pr-1" style={{ lineHeight: '32px' }}>
            <span className="text-[16px] font-medium text-[var(--sd-rel)] break-keep">{page.question}</span>
            {editable && onClearQuestion && (
              <button
                type="button"
                aria-label="질문 빼기"
                onClick={onClearQuestion}
                className="w-8 h-8 shrink-0 flex items-center justify-center text-[var(--sd-faint)] active:opacity-60"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
        {editable ? (
          <textarea
            ref={textRef ?? ownTextRef}
            value={page.text}
            onChange={(e) => { padRef.current = false; onTextChange(e.target.value); }}
            onClick={fillToTap}
            onFocus={() => setTextFocused(true)}
            onBlur={(e) => {
              setTextFocused(false);
              // 빈 곳을 눌러 빈 줄만 채우고 아무것도 안 썼으면 그 빈 줄은 지운다(장에 쓸데없는 빈 줄이 안 남게).
              if (padRef.current) { padRef.current = false; const v = e.currentTarget.value; const t = v.replace(/\n+$/, ''); if (t !== v) onTextChange(t); }
            }}
            maxLength={1000}
            placeholder={page.date === todayYmd() ? '오늘 하루는 어땠나요?' : ''}
            // ⚠️ 종이·화면 전체가 select-none 이다(스티커 끌 때 글자가 잡히지 않게). 아이폰 웹뷰는 user-select:none 안의 글상자에
            //    초점·커서가 잘 안 가기도 해서 글상자만 글자 선택을 되살린다(꼼이 11/19 「글쓰기 눌러도 반응 없다」).
            style={{ lineHeight: '32px', WebkitUserSelect: 'text', userSelect: 'text' }}
            className="w-full flex-1 min-h-0 bg-transparent resize-none outline-none text-[16px] text-[var(--sd-ink)] placeholder-[var(--sd-faint)] font-sans select-text"
          />
        ) : (
          <p
            style={{ lineHeight: '32px' }}
            className="w-full flex-1 min-h-0 whitespace-pre-wrap text-[16px] text-[var(--sd-ink)] font-sans"
          >
            {page.text || (page.question ? '' : emptyText ?? '아직 적힌 일기가 없어요.')}
          </p>
        )}
      </div>

      {/* 빈 내 장 — 첫 행동 두 개. 글 칸에 초점이 가면(쓰기 시작) 바로 비켜 준다. 종이 내용이 아니라 저장되지 않는다. */}
      {blank && !textFocused && onEmptyPhoto && (
        <div className="absolute inset-x-0 top-[57%] -translate-y-1/2 z-30 flex flex-col items-center gap-2 pointer-events-none">
          <div className="w-10 h-10 rounded-full bg-[var(--sd-rel-soft)] text-[var(--sd-rel)] flex items-center justify-center">
            <ImageIcon className="w-[22px] h-[22px] stroke-[1.7]" />
          </div>
          <p className="text-[15px] font-medium text-[var(--sd-ink)] mb-1">오늘을 한 장 남겨 볼까요?</p>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={onEmptyPhoto}
            className="pointer-events-auto w-[168px] h-12 rounded-full bg-[var(--sd-ink)] text-white text-[15px] font-medium flex items-center justify-center gap-1.5 shadow-sm active:opacity-85"
          >
            <ImageIcon className="w-[18px] h-[18px]" />
            사진 넣기
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => focusTextEnd((textRef ?? ownTextRef).current)}
            className="pointer-events-auto w-[168px] h-11 rounded-full bg-[var(--sd-card-solid)] border border-[var(--sd-line)] text-[14px] font-medium text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
          >
            글부터 쓰기
          </button>
          <p className="text-[12px] text-[var(--sd-faint)] mt-0.5">사진은 한 장에 {DIARY_LIMITS.photos}장까지 넣을 수 있어요</p>
        </div>
      )}

      {/* 종이 위 물건 레이어 — 글상자 글씨(cqw)가 종이 폭을 기준으로 잡히게 크기 기준 상자로 */}
      <div className="absolute inset-0 pointer-events-none z-20" style={{ containerType: 'inline-size' }}>
        {page.items.map((item) => {
          const isSelected = selectedItemId === item.id;
          const isDragging = draggingId === item.id;
          const isText = item.type === 'text';
          const boxRatio = item.type === 'photo' ? photoBoxRatio(item) : item.ratio;

          return (
            <div
              key={item.id}
              onPointerDown={(e) => handleItemPointerDown(e, item)}
              style={{
                left: `${item.x * 100}%`,
                top: `${item.y * 100}%`,
                width: `${item.w * 100}%`,
                ...(isText ? {} : { aspectRatio: `${1 / boxRatio}` }),
                zIndex: item.z,
                transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
                willChange: isDragging ? 'transform' : 'auto',
                touchAction: 'none',
              }}
              className={`absolute pointer-events-auto cursor-grab active:cursor-grabbing ${
                isSelected ? 'outline outline-2 outline-dashed outline-[var(--sd-rel)] outline-offset-2' : ''
              }`}
            >
              {item.type === 'sticker' && item.src && (
                <img
                  src={item.src}
                  alt="sticker"
                  // 다꾸 전용 스티커는 그림에 그림자를 굽지 않았다 — 종이에서 살짝 뜬 느낌만 여기서(조사: 불투명 15~25%, 따뜻한 갈색)
                  style={isDakuSrc(item.src) ? { filter: 'drop-shadow(0 1.5px 2.5px rgba(90,60,45,0.22))' } : undefined}
                  className="w-full h-full object-contain pointer-events-none"
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
              )}
              {item.type === 'photo' && <PhotoBody item={item} />}
              {item.type === 'ink' && item.src && (
                <img src={item.src} alt="필기" className="w-full h-full object-contain pointer-events-none" loading="lazy" decoding="async" draggable={false} />
              )}
              {(item.type === 'tape' || item.type === 'stamp') && item.decorId && (
                <DiaryDecor decorId={item.decorId} />
              )}
              {isText && (
                <TextBoxBody
                  item={item}
                  editing={editable && item.id === editingTextId}
                  onText={(t) => onItemText?.(item.id, t)}
                  onDone={() => onEditText?.(null)}
                  areaRef={item.id === editingTextId ? (el) => { boxAreaRef.current = el; } : undefined}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
