// src/components/diary/DiaryDayScreen.tsx
'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  Trash,
  Trash2,
  Smile,
  Image as ImageIcon,
  Scroll,
  PenLine,
  Calendar,
  Sparkles,
  Type,
  X,
  Check,
  BookOpen,
  Brush,
  ArchiveRestore,
  CalendarDays,
} from 'lucide-react';
import {
  Person,
  DiaryPaperTheme,
  DiaryPageVM,
  DiaryChipVM,
  DiaryMaterialVM,
  DiaryItemAction,
  DiaryItemVM,
  DiaryPhotoFrame,
  DIARY_PHOTO_FRAMES,
  DIARY_LIMITS,
} from '@/lib/diaryTypes';
import { DiaryPaper, focusTextEnd } from './DiaryPaper';
import { DiaryObjectToolbar } from './DiaryObjectToolbar';
import { DiaryMaterialTray } from './DiaryMaterialTray';
import { DiaryNotes } from './DiaryNotes';
import { DiaryPhotoSheet } from './DiaryPhotoSheet';
import type { AppPhotoVM, DiaryNoteVM } from '@/lib/diary';

export interface DiaryDayScreenProps {
  me: Person;
  pageOwner: Person;
  page: DiaryPageVM;
  /** 빈 장 글 자리 — 상대 장을 읽는 중·못 읽음일 때 「아직 적힌 일기가 없어요」 대신 */
  emptyText?: string;
  /** 머리말 날짜 「11.19 목」 */
  dateLabel: string;
  /** 읽어 주기용 전체 날짜 「2026년 11월 19일 목요일」 */
  dateFull: string;
  /** 종이 제목 「NOV 19 · THU」 · 다른 해면 연도 */
  paperLabel: string;
  paperYear?: string;
  chips: DiaryChipVM[];
  materials: DiaryMaterialVM[];
  hasPage: Record<Person, boolean>;
  saveState: 'saved' | 'saving' | 'offline';
  /** 내 장을 아직 못 읽었다 — 빈 종이처럼 보여도 못 쓰게 막는다(쓴 글이 버려졌다, 12/25) */
  loading?: boolean;
  isToday: boolean;
  selectedItemId: string | null;
  onBack: () => void;
  onPrevDate: () => void;
  onNextDate: () => void;
  onGoToday: () => void;
  onOpenMonth: () => void;
  onChangeOwner: (p: Person) => void;
  onSelectItem: (id: string | null) => void;
  onMoveItem: (id: string, x: number, y: number) => void;
  onItemAction: (a: DiaryItemAction) => void;
  onTextChange: (text: string) => void;
  onOpenAssets: () => void;
  onPickPhotos: (files: File[]) => void;
  onChangeTheme: (t: DiaryPaperTheme) => void;
  onAddMaterial: (m: DiaryMaterialVM) => void;
  onOpenSpecialDates: () => void;
  onClearQuestion?: () => void;
  /** 이 장의 ♥·한마디·스티커(DiaryNotes) */
  notes?: DiaryNoteVM[];
  pageExists?: boolean;
  onToggleHeart?: () => void;
  onSendNote?: (text: string) => Promise<boolean>;
  onSendSticker?: (src: string) => Promise<boolean>;
  onDeleteNote?: (id: string) => void;
  /** 사진(GPT 회의 2026-11-18): 지금 몇 장인지 · 꼼톡·추억에서 고른 것 · 고른 사진의 모양·글귀 */
  photoCount: number;
  selectedItem?: DiaryItemVM | null;
  onPickAppPhotos: (photos: AppPhotoVM[]) => void;
  onPhotoFull: () => void;
  onPhotoFrame: (f: DiaryPhotoFrame) => void;
  onPhotoCaption: (text: string) => void;
  /** 아직 오지 않은 날 — 내 장이어도 쓰지 못한다(꼼이가 일기 쓰다 다음 날 장으로 밀려 같은 글이 생긴 일, 2026-11-17) */
  future?: boolean;
  /** ←가 돌아갈 곳 — 화면에는 안 쓰고 읽어 주기 문구에 쓴다. */
  backLabel?: string;
  /** ⋮ 메뉴 맨 위 「지난 일기 모아보기」 */
  onOpenArchive?: () => void;
  /** ⋮ 메뉴 「휴지통」 */
  onOpenTrash?: () => void;
  /** ⋮ 메뉴 「이 장 지우기」 — 내 장에 내용이 있을 때만 온다. */
  onTrashPage?: () => void;
  /** 이 기기에 남은 저장 충돌 보관본 — 내 장에서만 보인다. */
  stashCount?: number;
  onOpenStashes?: () => void;
  /** 「그리기」 — 앱(DiaryInk 플러그인이 있는 빌드)에서만 온다. 없으면 단추를 안 보인다. */
  onDraw?: () => void;
  /** 고른 필기를 다시 그리기 — 획 파일이 있는 필기 + 다시 그리기가 되는 앱 빌드에서만 온다(필기 2단계). */
  onRedraw?: () => void;
  /** 글상자(꼼이 12/10) — 새로 놓기(onTopOf = 그 물건 위 가운데에) · 고치는 상자 · 고치기 시작/끝 · 글 바뀜 */
  onAddTextBox?: (onTopOf?: string) => void;
  editingTextId?: string | null;
  onEditText?: (id: string | null) => void;
  onItemText?: (id: string, text: string) => void;
}

export function DiaryDayScreen({
  me,
  pageOwner,
  page,
  emptyText,
  dateLabel,
  dateFull,
  paperLabel,
  paperYear,
  chips,
  materials,
  hasPage,
  saveState,
  loading = false,
  isToday,
  selectedItemId,
  onBack,
  onPrevDate,
  onNextDate,
  onGoToday,
  onOpenMonth,
  onChangeOwner,
  onSelectItem,
  onMoveItem,
  onItemAction,
  onTextChange,
  onOpenAssets,
  onPickPhotos,
  onChangeTheme,
  onAddMaterial,
  onOpenSpecialDates,
  onClearQuestion,
  notes,
  pageExists,
  onToggleHeart,
  onSendNote,
  onSendSticker,
  onDeleteNote,
  photoCount,
  selectedItem,
  onPickAppPhotos,
  onPhotoFull,
  onPhotoFrame,
  onPhotoCaption,
  future = false,
  backLabel,
  onOpenArchive,
  onOpenTrash,
  onTrashPage,
  stashCount = 0,
  onOpenStashes,
  onDraw,
  onRedraw,
  onAddTextBox,
  editingTextId = null,
  onEditText,
  onItemText,
}: DiaryDayScreenProps): React.JSX.Element {
  // 아이폰 키보드 마중물 — 단추를 누른 바로 그 순간 숨은 칸에 초점을 줘서 키보드를 띄우고, 글상자가 생기면 초점을 그리로 옮긴다.
  const kbRef = useRef<HTMLInputElement>(null);
  const addTextBox = (onTopOf?: string) => {
    if (!onAddTextBox) return;
    kbRef.current?.focus({ preventScroll: true });
    onAddTextBox(onTopOf);
  };
  const [showMenu, setShowMenu] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [photoSheet, setPhotoSheet] = useState(false);
  const [captionOpen, setCaptionOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const isEditable = me === pageOwner && !future && !loading;

  // 아이패드(폭 700↑ — 아이패드 미니 세로 744 포함): 우댕 11/18 「아이패드에서 보면 비효율적이야 중간에 빈 공간 많이 생기고 하단에 도구 전환은 뚝 떨어져 있고」
  //   세로(tall) = 종이를 화면 높이에 맞춰 키우고 단추 줄을 종이 바로 아래 · 가로(side) = 종이 왼쪽 크게, 주인 전환·단추 줄은 오른쪽 옆.
  //   폰(phone)은 예전 그대로. 종이 폭 = min(남은 폭, 남은 높이×3/4) 를 그때그때 잰다(ResizeObserver).
  const [layout, setLayout] = useState<'phone' | 'tall' | 'side'>('phone');
  useEffect(() => {
    const f = () => { const w = window.innerWidth, h = window.innerHeight; setLayout(w < 700 ? 'phone' : w > h ? 'side' : 'tall'); };
    f(); window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const mainRef = useRef<HTMLElement>(null);
  const [fitW, setFitW] = useState<number | null>(null);
  useEffect(() => {
    if (layout === 'phone') { setFitW(null); return; }
    const el = mainRef.current;
    if (!el) return;
    const calc = () => {
      const r = el.getBoundingClientRect();
      const byWidth = r.width - 32;
      setFitW(Math.max(280, Math.floor(window.innerHeight < 500 ? byWidth : Math.min(byWidth, (r.height - 16) * 3 / 4))));
    };
    const ro = new ResizeObserver(calc);
    ro.observe(el); calc();
    return () => ro.disconnect();
  }, [layout]);
  const side = layout === 'side';
  // 폰 가로(키 500 아래): 종이를 높이에 맞추면 너무 작다 → 왼쪽 폭에 꽉 채우고 위아래로 넘겨 본다(우댕 11/18 「폰에서 가로 화면에서도 옆으로 화면이 꽉 차서」).
  const [shortScreen, setShortScreen] = useState(false);
  useEffect(() => {
    const f = () => setShortScreen(window.innerHeight < 500);
    f(); window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const photoRoom = Math.max(0, DIARY_LIMITS.photos - photoCount);
  const selectedPhoto = selectedItem && selectedItem.type === 'photo' ? selectedItem : null;
  // 사진 넣기: 다 찼으면 서랍 대신 안내(GPT: 단추는 감추지 않는다 — 기능이 사라진 것처럼 보이지 않게)
  const openPhotos = () => { setShowThemePicker(false); if (photoRoom <= 0) onPhotoFull(); else setPhotoSheet(true); };
  useEffect(() => { if (!selectedPhoto) setCaptionOpen(false); }, [selectedPhoto]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onPickPhotos(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const themes: { id: DiaryPaperTheme; label: string }[] = [
    { id: 'cream', label: '크림' },
    { id: 'plain', label: '무지' },
    { id: 'lined', label: '줄' },
    { id: 'grid', label: '모눈' },
  ];

  return (
    <div
      className={`relative w-full mx-auto bg-[#FCFAF7] select-none ${
        layout === 'phone' ? 'max-w-md min-h-screen flex flex-col justify-between'
        : layout === 'tall' ? 'max-w-[860px] h-[100dvh] flex flex-col'
        : 'max-w-[1366px] h-[100dvh] grid'
      }`}
      style={{
        paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)',
        ...(side ? { gridTemplateColumns: shortScreen ? 'minmax(0,1fr) 300px' : 'minmax(0,1fr) 380px', gridTemplateRows: 'auto auto minmax(0,1fr)', gridTemplateAreas: '"head head" "paper owner" "paper tools"' } : {}),
      }}
    >
      {/* 상단 헤더 */}
      <header className="px-4 py-2 flex items-center justify-between border-b border-[var(--sd-line)] bg-[#FCFAF7] z-30" style={side ? { gridArea: 'head' } : undefined}>
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel ? `${backLabel}로 돌아가기` : '다이어리 나가기'}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--sd-ink)] active:scale-95"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {/* 날짜 및 월 선택 */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevDate}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--sd-muted)] active:scale-95"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenMonth}
            aria-label={`${dateFull} — 달력 열기`}
            className="min-h-[44px] px-1 text-[17px] font-semibold tabular-nums whitespace-nowrap text-[var(--sd-ink)] active:opacity-70"
          >
            {dateLabel}
          </button>
          <button
            type="button"
            onClick={onNextDate}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--sd-muted)] active:scale-95"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* 저장 상태 및 메뉴 */}
        <div className="relative flex items-center gap-0.5">
          {/* 저장 표시는 버튼을 밀지 않게 머리말 아래에 띄운다. */}
          {saveState !== 'saved' && (
            <span className="absolute right-0 top-full mt-0.5 text-[10px] leading-none whitespace-nowrap text-[var(--sd-faint)] pointer-events-none">
              {saveState === 'saving' ? '저장 중…' : loading ? '다시 불러오는 중' : '폰에 보관 중'}
            </span>
          )}
          <button
            type="button"
            onClick={onOpenMonth}
            aria-label="달력 열기"
            className="min-h-[44px] flex items-center active:scale-95"
          >
            <span className="h-8 pl-2.5 pr-3 rounded-full flex items-center gap-1 text-[13px] font-semibold leading-none text-[var(--sd-rel)] bg-[var(--sd-rel-soft)]">
              <CalendarDays className="w-4 h-4" />
              달력
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowMenu((prev) => !prev)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--sd-muted)] active:scale-95"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {showMenu && (
            <div className="absolute right-0 top-11 w-44 bg-[var(--sd-card-solid)] border border-[var(--sd-line)] rounded-xl shadow-lg py-1 z-50">
              {onOpenArchive && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenArchive();
                  }}
                  className="w-full min-h-[44px] px-3 text-left text-xs font-medium text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)] flex items-center gap-2"
                >
                  <BookOpen className="w-4 h-4 text-[var(--sd-rel)]" />
                  지난 일기 모아보기
                </button>
              )}
              {isEditable && stashCount > 0 && onOpenStashes && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenStashes();
                  }}
                  className="w-full min-h-[44px] px-3 text-left text-xs font-medium text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)] flex items-center gap-2"
                >
                  <ArchiveRestore className="w-4 h-4 text-[var(--sd-rel)]" />
                  <span className="flex-1">따로 보관한 장</span>
                  <span className="text-[10px] text-[var(--sd-muted)]">{stashCount}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onGoToday();
                }}
                className="w-full min-h-[44px] px-3 text-left text-xs text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)] flex items-center gap-2"
              >
                <Calendar className="w-4 h-4 text-[var(--sd-muted)]" />
                오늘로 가기
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onOpenSpecialDates();
                }}
                className="w-full min-h-[44px] px-3 text-left text-xs text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)] flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-[var(--sd-rel)]" />
                기념일 관리
              </button>
              {onOpenTrash && (
                <button
                  type="button"
                  onClick={() => { setShowMenu(false); onOpenTrash(); }}
                  className="w-full min-h-[44px] px-3 text-left text-xs text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)] flex items-center gap-2"
                >
                  <Trash className="w-4 h-4 text-[var(--sd-muted)]" />
                  휴지통
                </button>
              )}
              {onTrashPage && (
                <button
                  type="button"
                  onClick={() => { setShowMenu(false); onTrashPage(); }}
                  className="w-full min-h-[44px] px-3 text-left text-xs text-[var(--sd-crit)] active:bg-[var(--sd-surface-2)] flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  이 장 지우기
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* 우댕 | 꼼이 소유자 탭 */}
      <div className={`px-4 pt-2 pb-1 flex flex-col items-center ${side ? 'pt-4' : ''}`} style={side ? { gridArea: 'owner' } : undefined}>
        <div className="inline-flex p-1 rounded-full bg-[var(--sd-surface-2)] border border-[var(--sd-line)]">
          {(['우댕', '꼼이'] as Person[]).map((person) => {
            const isOwner = pageOwner === person;
            return (
              <button
                key={person}
                type="button"
                onClick={() => onChangeOwner(person)}
                className={`min-h-[44px] px-6 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  isOwner
                    ? 'bg-[var(--sd-card-solid)] text-[var(--sd-ink)] shadow-sm'
                    : 'text-[var(--sd-muted)]'
                }`}
              >
                <span>{person}</span>
                {hasPage[person] && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--sd-rel)]" />
                )}
              </button>
            );
          })}
        </div>

        {!isEditable && !loading && (
          <p className="text-[11px] text-[var(--sd-faint)] mt-1">
            {me === pageOwner
              ? '아직 오지 않은 날이에요 — 그날이 되면 쓸 수 있어요'
              : pageExists ? `${pageOwner}의 장 — 아래에 마음·한마디·스티커를 남길 수 있어요` : `${pageOwner}의 장 — 보기만 할 수 있어요`}
          </p>
        )}
      </div>

      {/* 가운데 종이 영역 */}
      <main
        ref={mainRef}
        className={`px-4 py-2 flex justify-center ${layout === 'phone' ? 'flex-1 items-center' : side && shortScreen ? 'flex-1 min-h-0 min-w-0 items-start overflow-y-auto' : 'flex-1 min-h-0 min-w-0 items-center'}`}
        style={side ? { gridArea: 'paper' } : undefined}
      >
        <div className={fitW ? 'shrink-0' : 'w-full'} style={fitW ? { width: fitW } : undefined}>
        <DiaryPaper
          page={page}
          emptyText={emptyText}
          dateLabel={paperLabel}
          dateFull={dateFull}
          yearNote={paperYear}
          chips={chips}
          editable={isEditable}
          selectedItemId={selectedItemId}
          onSelectItem={onSelectItem}
          onMoveItem={onMoveItem}
          onTextChange={onTextChange}
          onSwipe={(dir) => (dir === 'prev' ? onPrevDate() : onNextDate())}
          onClearQuestion={isEditable ? onClearQuestion : undefined}
          onEmptyPhoto={isEditable && isToday ? openPhotos : undefined}
          textRef={textRef}
          editingTextId={isEditable ? editingTextId : null}
          onEditText={isEditable ? onEditText : undefined}
          onItemText={isEditable ? onItemText : undefined}
          keyboardRef={kbRef}
        />
        </div>
      </main>

      {/* 하단 제어부 (내 장일 때만 꾸미기 단추 노출) */}
      <footer
        className={`px-4 pb-3 pt-1 space-y-2 z-30 ${layout === 'tall' ? 'w-full max-w-[600px] mx-auto' : ''}`}
        style={side ? { gridArea: 'tools', alignSelf: 'center', maxHeight: '100%', overflowY: 'auto' } : undefined}
      >
        {notes && onToggleHeart && onSendNote && onSendSticker && onDeleteNote && !selectedItemId && (
          <DiaryNotes
            me={me} pageOwner={pageOwner} notes={notes} pageExists={!!pageExists}
            onToggleHeart={onToggleHeart} onSend={onSendNote} onSendSticker={onSendSticker} onDelete={onDeleteNote}
          />
        )}

        {isEditable && isToday && !selectedItemId && (
          <DiaryMaterialTray materials={materials} onAdd={onAddMaterial} />
        )}

        {isEditable && (
          <>
            {selectedItemId ? (
              <>
                {onRedraw && selectedItem?.type === 'ink' && (
                  <button
                    type="button"
                    onClick={onRedraw}
                    style={{ touchAction: 'none' }}
                    className="w-full min-h-[48px] bg-[var(--sd-card-solid)] border border-[var(--sd-line)] rounded-2xl shadow-sm flex items-center justify-center gap-2 text-[14px] font-semibold text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
                  >
                    <Brush className="w-[18px] h-[18px] stroke-[1.8]" />
                    다시 그리기
                  </button>
                )}
                {selectedPhoto && (
                  <PhotoStyleRow
                    item={selectedPhoto}
                    onFrame={onPhotoFrame}
                    onCaption={() => setCaptionOpen(true)}
                  />
                )}
                {/* 글상자 — 고른 게 글상자면 「글 고치기」, 스티커·사진 등이면 「이 위에 글쓰기」(메모지 그림 위에 글, 꼼이 12/10) */}
                {onAddTextBox && onEditText && selectedItem && selectedItem.type !== 'ink' && editingTextId !== selectedItem.id && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedItem.type === 'text') { kbRef.current?.focus({ preventScroll: true }); onEditText(selectedItem.id); }
                      else addTextBox(selectedItem.id);
                    }}
                    style={{ touchAction: 'none' }}
                    className="w-full min-h-[48px] bg-[var(--sd-card-solid)] border border-[var(--sd-line)] rounded-2xl shadow-sm flex items-center justify-center gap-2 text-[14px] font-semibold text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
                  >
                    <Type className="w-[18px] h-[18px] stroke-[1.8]" />
                    {selectedItem.type === 'text' ? '글 고치기' : '이 위에 글쓰기'}
                  </button>
                )}
                <DiaryObjectToolbar
                  onAction={onItemAction}
                  onDone={() => onSelectItem(null)}
                />
              </>
            ) : (
              <div className="relative">
                {showThemePicker && (
                  <div className="absolute bottom-16 inset-x-0 mx-auto w-fit p-1 bg-[var(--sd-card-solid)] border border-[var(--sd-line)] rounded-full shadow-lg flex gap-1 z-40">
                    {themes.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onChangeTheme(t.id);
                          setShowThemePicker(false);
                        }}
                        className={`min-h-[44px] px-3.5 rounded-full text-xs font-medium ${
                          page.theme === t.id
                            ? 'bg-[var(--sd-surface-2)] text-[var(--sd-ink)]'
                            : 'text-[var(--sd-muted)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* 순서·이름(GPT 회의 2026-11-18): 사진이 맨 앞 · 「종이」→「배경」 · 글씨 10→12px · 높이 56 */}
                <div className={`bg-[var(--sd-card-solid)] border border-[var(--sd-line)] rounded-2xl shadow-sm px-1 grid ${
                  ['grid-cols-3', 'grid-cols-4', 'grid-cols-5', 'grid-cols-6'][Number(!!onDraw) + Number(!!onAddTextBox) + 1]
                }`}>
                  <button
                    type="button"
                    onClick={openPhotos}
                    className="min-h-[56px] flex flex-col items-center justify-center gap-[3px] rounded-xl text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
                  >
                    <ImageIcon className="w-[21px] h-[21px] stroke-[1.8]" />
                    <span className="text-[12px] font-medium leading-none">{photoCount > 0 ? `사진 ${photoCount}/${DIARY_LIMITS.photos}` : '사진 넣기'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setShowThemePicker(false); onOpenAssets(); }}
                    className="min-h-[56px] flex flex-col items-center justify-center gap-[3px] rounded-xl text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
                  >
                    <Smile className="w-[21px] h-[21px] stroke-[1.8]" />
                    <span className="text-[12px] font-medium leading-none">스티커</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setShowThemePicker(false); onSelectItem(null); focusTextEnd(textRef.current); }}
                    className="min-h-[56px] flex flex-col items-center justify-center gap-[3px] rounded-xl text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
                  >
                    <PenLine className="w-[21px] h-[21px] stroke-[1.8]" />
                    <span className="text-[12px] font-medium leading-none">글쓰기</span>
                  </button>

                  {/* 글상자 — 아무 데나 놓고 스티커 위에도 겹쳐 쓰는 글(꼼이 12/10). 「글쓰기」는 줄 노트 본문 그대로. */}
                  {onAddTextBox && (
                    <button
                      type="button"
                      onClick={() => { setShowThemePicker(false); addTextBox(); }}
                      className="min-h-[56px] flex flex-col items-center justify-center gap-[3px] rounded-xl text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
                    >
                      <Type className="w-[21px] h-[21px] stroke-[1.8]" />
                      <span className="text-[12px] font-medium leading-none">글상자</span>
                    </button>
                  )}

                  {onDraw && (
                    <button
                      type="button"
                      onClick={() => { setShowThemePicker(false); onSelectItem(null); onDraw(); }}
                      className="min-h-[56px] flex flex-col items-center justify-center gap-[3px] rounded-xl text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
                    >
                      <Brush className="w-[21px] h-[21px] stroke-[1.8]" />
                      <span className="text-[12px] font-medium leading-none">그리기</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowThemePicker((p) => !p)}
                    className={`min-h-[56px] flex flex-col items-center justify-center gap-[3px] rounded-xl text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)] ${showThemePicker ? 'bg-[var(--sd-surface-2)]' : ''}`}
                  >
                    <Scroll className="w-[21px] h-[21px] stroke-[1.8]" />
                    <span className="text-[12px] font-medium leading-none">배경</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </footer>

      {/* 키보드 마중물(글상자) — 보이지 않는 칸. 글씨 16px 이어야 아이폰이 화면을 확대하지 않는다. */}
      <input
        ref={kbRef}
        aria-hidden
        tabIndex={-1}
        readOnly={false}
        className="fixed left-0 top-1/3 w-px h-px opacity-0 pointer-events-none"
        style={{ fontSize: 16 }}
      />

      {/* 사진 앱 고르기 — 단추 줄 밖에 둔다(사진 서랍의 첫 칸에서도 누른다) */}
      <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoSelect} />
      <DiaryPhotoSheet
        open={photoSheet && isEditable}
        room={photoRoom}
        limit={DIARY_LIMITS.photos}
        onPickLibrary={() => { setPhotoSheet(false); fileInputRef.current?.click(); }}
        onPickApp={(list) => { setPhotoSheet(false); onPickAppPhotos(list); }}
        onClose={() => setPhotoSheet(false)}
      />
      {captionOpen && selectedPhoto && (
        <PhotoCaptionSheet
          item={selectedPhoto}
          onSave={(t) => { onPhotoCaption(t); setCaptionOpen(false); }}
          onClose={() => setCaptionOpen(false)}
        />
      )}
    </div>
  );
}

/** 고른 사진의 모양 네 가지 + 글귀 — 작은 미리보기는 그 사진으로 그린다. */
function PhotoStyleRow({ item, onFrame, onCaption }: { item: DiaryItemVM; onFrame: (f: DiaryPhotoFrame) => void; onCaption: () => void }): React.JSX.Element {
  const cur = item.frame ?? 'white';
  const thumb = (f: DiaryPhotoFrame) => {
    const img = item.src ? <img src={item.src} alt="" draggable={false} className="w-full h-full object-cover" /> : null;
    if (f === 'circle') return <span className="block w-[26px] h-[26px] rounded-full overflow-hidden bg-[var(--sd-surface-2)]">{img}</span>;
    if (f === 'none') return <span className="block w-[26px] h-[26px] rounded-[3px] overflow-hidden bg-[var(--sd-surface-2)]">{img}</span>;
    if (f === 'polaroid') return <span className="block w-[24px] h-[29px] bg-white border border-[var(--sd-line)] p-[2px] pb-[7px] shadow-sm"><span className="block w-full h-full overflow-hidden bg-[var(--sd-surface-2)]">{img}</span></span>;
    return <span className="block w-[26px] h-[26px] bg-white border border-[var(--sd-line)] p-[2.5px] shadow-sm"><span className="block w-full h-full overflow-hidden bg-[var(--sd-surface-2)]">{img}</span></span>;
  };
  return (
    <div className="w-full bg-[var(--sd-card-solid)] border border-[var(--sd-line)] rounded-2xl shadow-sm px-1.5 py-1 grid grid-cols-5" style={{ touchAction: 'none' }}>
      {DIARY_PHOTO_FRAMES.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onFrame(f.id)}
          aria-pressed={cur === f.id}
          className={`min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-1 rounded-xl ${
            cur === f.id ? 'bg-[var(--sd-rel-soft)] text-[var(--sd-rel)]' : 'text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]'
          }`}
        >
          <span className="h-[30px] flex items-center justify-center">{thumb(f.id)}</span>
          <span className="text-[11px] font-medium leading-none whitespace-nowrap">{f.label}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={onCaption}
        className="min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-1 rounded-xl text-[var(--sd-ink)] active:bg-[var(--sd-surface-2)]"
      >
        <span className="h-[30px] flex items-center justify-center"><Type className="w-5 h-5 stroke-[1.8]" /></span>
        <span className="text-[11px] font-medium leading-none">{item.caption ? '글귀 고치기' : '글귀'}</span>
      </button>
    </div>
  );
}

/**
 * 사진 아래 글귀(40자) — 화면 **위쪽**에 띄운다(아래에 두면 폰 키보드가 덮는다).
 * 없음·동그라미 모양에 글귀를 넣으면 보이게 폴라로이드로 바꾼다(DiaryApp setPhotoCaption).
 */
function PhotoCaptionSheet({ item, onSave, onClose }: { item: DiaryItemVM; onSave: (t: string) => void; onClose: () => void }): React.JSX.Element {
  const [text, setText] = useState(item.caption ?? '');
  const max = DIARY_LIMITS.caption;
  return (
    <div onClick={onClose} className="fixed inset-0 z-[70] flex items-start justify-center bg-black/25 px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); onSave(text.trim().slice(0, max)); }}
        className="w-full max-w-md bg-[var(--sd-card-solid)] border border-[var(--sd-line)] rounded-3xl shadow-2xl p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between">
          <span className="font-['Dongle'] text-2xl leading-none text-[var(--sd-ink)]">사진 아래 글귀</span>
          <button type="button" onClick={onClose} aria-label="닫기" className="min-w-[44px] min-h-[44px] -m-2 flex items-center justify-center text-[var(--sd-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="relative">
          <input
            type="text"
            value={text}
            maxLength={max}
            onChange={(e) => setText(e.target.value)}
            placeholder="예: 첫눈 오던 날"
            autoFocus
            enterKeyHint="done"
            className="w-full min-h-[48px] px-3.5 pr-14 rounded-xl bg-[var(--sd-surface-2)] border border-[var(--sd-line)] text-[16px] text-[var(--sd-ink)] outline-none"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--sd-faint)]">{text.length}/{max}</span>
        </div>
        <p className="text-[12px] text-[var(--sd-muted)] -mt-1">기본·폴라로이드 모양에서 사진 아래에 보여요</p>
        <div className="flex gap-2">
          {item.caption && (
            <button type="button" onClick={() => onSave('')} className="min-h-[44px] px-4 rounded-xl border border-[var(--sd-line)] text-sm text-[var(--sd-muted)] active:bg-[var(--sd-surface-2)]">
              글귀 빼기
            </button>
          )}
          <button type="submit" className="flex-1 min-h-[44px] rounded-xl bg-[var(--sd-ink)] text-white text-sm font-medium flex items-center justify-center gap-1 active:opacity-90">
            <Check className="w-4 h-4" />
            넣기
          </button>
        </div>
      </form>
    </div>
  );
}
