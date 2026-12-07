'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  Loader2,
  Lock,
  Pin,
  Plus,
  RotateCcw,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';

export type NoteItem = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
  pending: boolean;
};

export interface NotesScreenProps {
  me: '우댕' | '꼼이';
  partner: '우댕' | '꼼이';
  notes: NoteItem[]; // 최근 고친 순으로 이미 정렬됨
  loading: boolean;
  error: string | null;
  notice: string | null;
  onBack: () => void;
  onRetry: () => void;
  onCreateId: () => string;
  onPersistDraft: (draft: NoteDraft) => void;
  onDiscardDraft: (id: string) => void;
  /** create=true인 첫 쓰기만 setDoc, 이후 쓰기는 같은 id에 updateDoc한다. */
  onSave: (draft: NoteDraft, create: boolean) => Promise<void>;
  onTogglePin: (id: string, pinned: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

type NoteDraft = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
};

type EditorSession = {
  mode: 'new' | 'edit';
  initial: {
    id: string;
    title: string;
    body: string;
    pinned: boolean;
    createdAt: Date | null;
    updatedAt: Date | null;
  };
};

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;

function isValidDate(date: Date | null): date is Date {
  return date instanceof Date && !Number.isNaN(date.getTime());
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatKoreanTime(date: Date): string {
  const hours = date.getHours();
  const period = hours < 12 ? '오전' : '오후';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${period} ${hour12}:${minute}`;
}

function formatListDate(date: Date | null, now: Date): string {
  if (!isValidDate(date)) return '';
  if (isSameCalendarDay(date, now)) {
    return formatKoreanTime(date);
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameCalendarDay(date, yesterday)) {
    return '어제';
  }
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}월 ${date.getDate()}일`;
  }
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function formatEditorMeta(
  mode: 'new' | 'edit',
  createdAt: Date | null,
  updatedAt: Date | null,
  now: Date,
): string {
  if (mode === 'new') {
    const weekday = WEEKDAYS_KO[now.getDay()];
    return `${now.getMonth() + 1}월 ${now.getDate()}일 ${weekday}요일 · 새 노트`;
  }

  const parts: string[] = [];

  if (isValidDate(createdAt)) {
    const weekday = WEEKDAYS_KO[createdAt.getDay()];
    const yearPrefix =
      createdAt.getFullYear() !== now.getFullYear() ? `${createdAt.getFullYear()}년 ` : '';
    parts.push(`${yearPrefix}${createdAt.getMonth() + 1}월 ${createdAt.getDate()}일 ${weekday}요일에 씀`);
  }

  if (isValidDate(updatedAt)) {
    if (isSameCalendarDay(updatedAt, now)) {
      parts.push(`${formatKoreanTime(updatedAt)} 고침`);
    } else {
      const dateLabel = formatListDate(updatedAt, now);
      parts.push(`${dateLabel} ${formatKoreanTime(updatedAt)} 고침`);
    }
  }

  return parts.join(' · ');
}

function getNoteDisplay(note: NoteItem): { title: string; preview: string } {
  const trimmedTitle = note.title.trim();
  const lines = note.body.split(/\r?\n/);

  if (trimmedTitle.length > 0) {
    const preview = lines
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .join('\n');
    return { title: trimmedTitle, preview };
  }

  const firstNonEmptyIdx = lines.findIndex((line) => line.trim().length > 0);
  if (firstNonEmptyIdx === -1) {
    return { title: '제목 없는 노트', preview: '' };
  }

  const fallbackTitle = lines[firstNonEmptyIdx].trim();
  const preview = lines
    .slice(firstNonEmptyIdx + 1)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n');

  return { title: fallbackTitle, preview };
}

function draftFingerprint(draft: Pick<NoteDraft, 'title' | 'body' | 'pinned'>): string {
  return JSON.stringify([draft.title.trim(), draft.body.replace(/\s+$/, ''), draft.pinned]);
}

export default function NotesScreen({
  me,
  partner,
  notes,
  loading,
  error,
  notice,
  onBack,
  onRetry,
  onCreateId,
  onPersistDraft,
  onDiscardDraft,
  onSave,
  onTogglePin,
  onDelete,
}: NotesScreenProps) {
  const [query, setQuery] = useState('');
  const [editorSession, setEditorSession] = useState<EditorSession | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftPinned, setDraftPinned] = useState(false);

  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<NoteItem | null>(null);

  const [pinningId, setPinningId] = useState<string | null>(null);
  const [listActionError, setListActionError] = useState<string | null>(null);

  const bodyInputRef = useRef<HTMLTextAreaElement | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const deleteTimerRef = useRef<number | null>(null);
  const pendingDeleteRef = useRef<NoteItem | null>(null);
  const pendingDeleteDraftRef = useRef<NoteDraft | null>(null);
  const pendingDeleteNeedsDraftRef = useRef(false);
  const createdRef = useRef(false);
  const lastQueuedRef = useRef('');
  const lastLocalFingerprintRef = useRef('');
  const acknowledgedFingerprintRef = useRef<string | null>(null);
  const saveSequenceRef = useRef(0);
  const latestDraftRef = useRef<NoteDraft | null>(null);
  const queueLatestSaveRef = useRef<() => void>(() => undefined);
  const onDeleteRef = useRef(onDelete);

  const now = new Date();
  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const visibleNotes = useMemo(
    () => notes.filter((note) => note.id !== pendingDelete?.id),
    [notes, pendingDelete],
  );

  const filteredNotes = useMemo(() => {
    if (!normalizedQuery) return visibleNotes;
    return visibleNotes.filter(
      (note) =>
        note.title.toLowerCase().includes(normalizedQuery) ||
        note.body.toLowerCase().includes(normalizedQuery),
    );
  }, [visibleNotes, normalizedQuery]);

  const pinnedNotes = useMemo(
    () => filteredNotes.filter((note) => note.pinned),
    [filteredNotes],
  );
  const recentNotes = useMemo(
    () => filteredNotes.filter((note) => !note.pinned),
    [filteredNotes],
  );

  const closeEditor = useCallback(() => {
    setEditorSession(null);
    setConfirmDeleteOpen(false);
  }, []);

  const openNewNote = useCallback(() => {
    const id = onCreateId();
    createdRef.current = false;
    lastQueuedRef.current = draftFingerprint({ title: '', body: '', pinned: false });
    lastLocalFingerprintRef.current = lastQueuedRef.current;
    acknowledgedFingerprintRef.current = lastQueuedRef.current;
    saveSequenceRef.current += 1;
    setEditorSession({
      mode: 'new',
      initial: {
        id,
        title: '',
        body: '',
        pinned: false,
        createdAt: null,
        updatedAt: null,
      },
    });
    setDraftTitle('');
    setDraftBody('');
    setDraftPinned(false);
    setSaveStatus('saved');
    setConfirmDeleteOpen(false);
  }, [onCreateId]);

  const openEditNote = useCallback((note: NoteItem) => {
    createdRef.current = true;
    lastQueuedRef.current = draftFingerprint(note);
    lastLocalFingerprintRef.current = lastQueuedRef.current;
    acknowledgedFingerprintRef.current = note.pending ? null : lastQueuedRef.current;
    saveSequenceRef.current += 1;
    setEditorSession({
      mode: 'edit',
      initial: {
        id: note.id,
        title: note.title,
        body: note.body,
        pinned: note.pinned,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      },
    });
    setDraftTitle(note.title);
    setDraftBody(note.body);
    setDraftPinned(note.pinned);
    setSaveStatus(note.pending ? 'saving' : 'saved');
    setConfirmDeleteOpen(false);
  }, []);

  const currentDraft = editorSession ? {
    id: editorSession.initial.id,
    title: draftTitle,
    body: draftBody,
    pinned: draftPinned,
  } : null;
  latestDraftRef.current = currentDraft;
  onDeleteRef.current = onDelete;

  const queueLatestSave = useCallback(() => {
    const draft = latestDraftRef.current;
    if (!draft || (!draft.title.trim() && !draft.body.trim())) return;
    const fingerprint = draftFingerprint(draft);
    if (fingerprint === lastQueuedRef.current) return;

    lastQueuedRef.current = fingerprint;
    const create = !createdRef.current;
    createdRef.current = true;
    const sequence = ++saveSequenceRef.current;
    setSaveStatus('saving');
    void onSave(draft, create)
      .then(() => {
        acknowledgedFingerprintRef.current = fingerprint;
        const latest = latestDraftRef.current;
        if (
          sequence === saveSequenceRef.current && latest &&
          draftFingerprint(latest) === fingerprint
        ) setSaveStatus('saved');
      })
      .catch(() => {
        if (create) createdRef.current = false;
        if (lastQueuedRef.current === fingerprint) lastQueuedRef.current = '__failed__';
        setListActionError('저장을 못 했어요 — 글은 이 폰에 남아 있어요');
      });
  }, [onSave]);
  queueLatestSaveRef.current = queueLatestSave;

  const handleSaveAndClose = useCallback(() => {
    const draft = latestDraftRef.current;
    if (!draft) return;
    if (!draft.title.trim() && !draft.body.trim()) {
      onDiscardDraft(draft.id);
      closeEditor();
      return;
    }

    const fingerprint = draftFingerprint(draft);
    if (
      fingerprint === lastQueuedRef.current &&
      fingerprint === acknowledgedFingerprintRef.current
    ) {
      onDiscardDraft(draft.id);
      closeEditor();
      return;
    }

    // 닫기 직전 임시본과 Firestore 쓰기만 걸고 서버 응답은 기다리지 않는다.
    onPersistDraft(draft);
    queueLatestSave();
    closeEditor();
  }, [closeEditor, onDiscardDraft, onPersistDraft, queueLatestSave]);

  const commitPendingDelete = useCallback(() => {
    const note = pendingDeleteRef.current;
    if (!note) return;
    if (deleteTimerRef.current !== null) window.clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = null;
    pendingDeleteRef.current = null;
    pendingDeleteDraftRef.current = null;
    pendingDeleteNeedsDraftRef.current = false;
    setPendingDelete(null);
    void onDeleteRef.current(note.id).catch(() => {
      setListActionError('노트를 지우지 못했어요');
    });
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!editorSession?.initial.id) return;
    if (pendingDeleteRef.current) commitPendingDelete();
    const note = notes.find((item) => item.id === editorSession.initial.id);
    if (!note) return;

    const draft = latestDraftRef.current;
    pendingDeleteDraftRef.current = draft;
    pendingDeleteNeedsDraftRef.current = Boolean(
      draft && (draft.title.trim() || draft.body.trim()) &&
      draftFingerprint(draft) !== acknowledgedFingerprintRef.current,
    );
    // 되돌릴 때 최신 편집도 다시 보이도록 삭제 대기 전에 마지막 쓰기를 큐에 넣는다.
    queueLatestSave();
    onDiscardDraft(note.id);
    pendingDeleteRef.current = note;
    setPendingDelete(note);
    closeEditor();
    deleteTimerRef.current = window.setTimeout(commitPendingDelete, 5000);
  }, [closeEditor, commitPendingDelete, editorSession, notes, onDiscardDraft, queueLatestSave]);

  const undoDelete = useCallback(() => {
    if (deleteTimerRef.current !== null) window.clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = null;
    pendingDeleteRef.current = null;
    const draft = pendingDeleteDraftRef.current;
    if (draft && pendingDeleteNeedsDraftRef.current) onPersistDraft(draft);
    pendingDeleteDraftRef.current = null;
    pendingDeleteNeedsDraftRef.current = false;
    setPendingDelete(null);
  }, [onPersistDraft]);

  const handleListPinToggle = useCallback(
    async (note: NoteItem) => {
      if (pinningId === note.id) return;
      setPinningId(note.id);
      setListActionError(null);
      try {
        await onTogglePin(note.id, !note.pinned);
      } catch {
        setListActionError('고정 상태를 바꾸지 못했어요');
      } finally {
        setPinningId((prev) => (prev === note.id ? null : prev));
      }
    },
    [onTogglePin, pinningId],
  );

  // 바뀐 입력은 즉시 기기에 남기고, 1.5초 동안 입력이 멈췄을 때 서버 쓰기를 건다.
  useEffect(() => {
    if (!editorSession) return;
    const draft: NoteDraft = {
      id: editorSession.initial.id,
      title: draftTitle,
      body: draftBody,
      pinned: draftPinned,
    };
    const fingerprint = draftFingerprint(draft);
    if (fingerprint === lastLocalFingerprintRef.current) return;
    lastLocalFingerprintRef.current = fingerprint;

    if (
      fingerprint === lastQueuedRef.current &&
      fingerprint === acknowledgedFingerprintRef.current
    ) {
      onDiscardDraft(draft.id);
      setSaveStatus('saved');
      return;
    }

    onPersistDraft(draft);
    setSaveStatus('saving');
    if (fingerprint === lastQueuedRef.current) return;
    if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      queueLatestSaveRef.current();
    }, 1500);
    return () => {
      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    };
  }, [editorSession, draftTitle, draftBody, draftPinned, onPersistDraft]);

  // iOS가 웹뷰를 숨기기 시작하면 타이머를 기다리지 않고 저장·삭제를 바로 큐에 넣는다.
  useEffect(() => {
    const flush = () => {
      queueLatestSaveRef.current();
      commitPendingDelete();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flush);
    };
  }, [commitPendingDelete]);

  // 화면 자체가 사라져도 5초 대기 중인 삭제와 열린 글의 마지막 저장을 남기지 않는다.
  useEffect(() => () => {
    queueLatestSaveRef.current();
    const note = pendingDeleteRef.current;
    if (note) void onDeleteRef.current(note.id).catch(() => undefined);
    if (deleteTimerRef.current !== null) window.clearTimeout(deleteTimerRef.current);
  }, []);

  // 새 노트 열릴 때 본문에 바로 커서 배치
  useEffect(() => {
    if (!editorSession || editorSession.mode !== 'new') return;
    const rafId = requestAnimationFrame(() => {
      bodyInputRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(rafId);
  }, [editorSession]);

  // 전체 화면 덮개가 열린 동안 뒤쪽 목록 스크롤 방지
  useEffect(() => {
    if (!editorSession) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [editorSession]);

  // Esc 키로 닫기/취소 처리
  useEffect(() => {
    if (!editorSession) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (confirmDeleteOpen) {
        setConfirmDeleteOpen(false);
        return;
      }
      handleSaveAndClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorSession, confirmDeleteOpen, handleSaveAndClose]);

  const liveEditingNote = useMemo(() => {
    if (!editorSession?.initial.id) return null;
    return notes.find((n) => n.id === editorSession.initial.id) ?? null;
  }, [editorSession, notes]);

  const editorMetaText = editorSession
    ? formatEditorMeta(
        editorSession.mode,
        liveEditingNote?.createdAt ?? editorSession.initial.createdAt,
        liveEditingNote?.updatedAt ?? editorSession.initial.updatedAt,
        now,
      )
    : '';

  const renderNoteRow = (note: NoteItem) => {
    const { title, preview } = getNoteDisplay(note);
    const updatedLabel = formatListDate(note.updatedAt ?? note.createdAt, now);
    const isToggling = pinningId === note.id;

    return (
      <li key={note.id}>
        <div className="flex items-start gap-1 rounded-[22px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] p-1.5 transition-colors">
          <button
            type="button"
            onClick={() => openEditNote(note)}
            className="flex-1 min-w-0 text-left px-3 py-2.5 min-h-[44px] rounded-[18px] active:opacity-75 transition-opacity"
          >
            <div className="flex items-baseline justify-between gap-2 min-w-0">
              <h3 className="text-[16px] font-bold leading-snug text-[color:var(--sd-ink)] truncate">
                {title}
              </h3>
              <div className="shrink-0 flex items-center gap-1.5 text-[12px] text-[color:var(--sd-faint)]">
                {note.pending && (
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                    저장 중
                  </span>
                )}
                {updatedLabel && <span className="tabular-nums">{updatedLabel}</span>}
              </div>
            </div>
            {preview && (
              <p className="mt-1 text-[15px] leading-relaxed text-[color:var(--sd-muted)] whitespace-pre-line line-clamp-2 break-words">
                {preview}
              </p>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleListPinToggle(note)}
            disabled={isToggling}
            aria-label={note.pinned ? '고정 해제' : '상단에 고정'}
            aria-pressed={note.pinned}
            className={`shrink-0 w-11 h-11 rounded-[16px] flex items-center justify-center transition-colors disabled:opacity-50 ${
              note.pinned
                ? 'text-amber-500 bg-amber-500/10'
                : 'text-[color:var(--sd-faint)] hover:text-[color:var(--sd-muted)]'
            }`}
          >
            {isToggling ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Pin className={`w-4 h-4 ${note.pinned ? 'fill-current' : ''}`} />
            )}
          </button>
        </div>
      </li>
    );
  };

  const showInitialLoading = loading && visibleNotes.length === 0;
  const showFullError = Boolean(error) && visibleNotes.length === 0 && !loading;
  const showEmpty = !loading && !error && visibleNotes.length === 0;

  return (
    <div
      aria-label={`${me}의 나만 보는 노트`}
      className="min-h-[100dvh] max-w-md mx-auto w-full px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+96px)] flex flex-col"
    >
      {/* 맨 위 제목 줄 */}
      <header className="flex items-start gap-2 pb-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="뒤로 가기"
          className="shrink-0 -ml-2 w-11 h-11 rounded-full flex items-center justify-center text-[color:var(--sd-ink)] active:opacity-70 transition-opacity"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0 flex-1 pt-1">
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight text-[color:var(--sd-ink)]">
              내 노트
            </h1>
            {loading && visibleNotes.length > 0 && (
              <Loader2 className="w-4 h-4 animate-spin text-teal-500 shrink-0" />
            )}
          </div>
          <p className="mt-1 flex items-start gap-1.5 text-[12px] leading-snug text-[color:var(--sd-muted)] break-keep">
            <Lock className="w-3.5 h-3.5 mt-[1px] shrink-0 text-teal-600 dark:text-teal-400" />
            <span>나만 보는 노트 · {partner} 계정으로는 열 수 없어요</span>
          </p>
        </div>
      </header>

      {/* 검색칸 */}
      {visibleNotes.length > 0 && (
        <div className="mb-4">
          <div className="flex items-center gap-1 rounded-[20px] bg-[var(--sd-surface-2)] border border-[color:var(--sd-line)] pl-3.5 pr-1 focus-within:border-teal-500/70 transition-colors">
            <Search className="w-4 h-4 shrink-0 text-[color:var(--sd-faint)]" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="제목이나 내용 검색"
              aria-label="노트 검색"
              // 연결 보완: 브라우저 기본 검색 지우기(×)가 시안의 × 와 겹쳐 둘로 보여서 기본 것만 숨김(시안 클래스는 그대로)
              className="flex-1 min-w-0 h-11 bg-transparent text-[16px] text-[color:var(--sd-ink)] placeholder:text-[color:var(--sd-faint)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="검색어 지우기"
                className="shrink-0 w-11 h-11 rounded-full flex items-center justify-center text-[color:var(--sd-muted)] active:opacity-70"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 기존 목록이 있는 상태에서의 오류 안내 */}
      {error && visibleNotes.length > 0 && (
        <div
          role="alert"
          className="mb-4 rounded-[22px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] px-4 py-3 flex items-center justify-between gap-3"
        >
          <p className="text-[14px] text-red-600 dark:text-red-400 min-w-0 break-words">
            {error}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 min-h-[44px] px-3.5 rounded-full bg-teal-600 text-white text-[14px] font-semibold flex items-center gap-1.5 active:opacity-85"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>다시 시도</span>
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-3 rounded-[18px] bg-teal-500/10 border border-teal-500/20 px-3.5 py-2.5 text-[14px] text-teal-700 dark:text-teal-300"
        >
          {notice}
        </div>
      )}

      {/* 핀 변경 등 목록 작업 오류 안내 */}
      {listActionError && (
        <div
          role="alert"
          className="mb-3 rounded-[18px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] px-3.5 py-2 flex items-center justify-between gap-2"
        >
          <span className="text-[14px] text-red-600 dark:text-red-400">
            {listActionError}
          </span>
          <button
            type="button"
            onClick={() => setListActionError(null)}
            aria-label="알림 닫기"
            className="w-11 h-11 -mr-2 flex items-center justify-center text-[color:var(--sd-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 본문 영역 */}
      <main className="flex-1 flex flex-col">
        {showInitialLoading && (
          <div
            aria-busy="true"
            className="rounded-[26px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] p-8 flex flex-col items-center justify-center text-center gap-3 mt-4"
          >
            <Loader2 className="w-6 h-6 animate-spin text-teal-500" />
            <p className="text-[15px] text-[color:var(--sd-muted)]">
              노트를 불러오는 중이에요
            </p>
          </div>
        )}

        {showFullError && (
          <div
            role="alert"
            className="rounded-[26px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] p-6 flex flex-col items-center justify-center text-center gap-4 mt-4"
          >
            <p className="text-[15px] leading-relaxed text-[color:var(--sd-ink)] break-words">
              {error}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-5 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-[15px] font-semibold flex items-center gap-2 active:opacity-85 transition-opacity"
            >
              <RotateCcw className="w-4 h-4" />
              <span>다시 시도</span>
            </button>
          </div>
        )}

        {showEmpty && (
          <div className="rounded-[28px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] px-6 py-10 flex flex-col items-center justify-center text-center mt-4">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/12 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-4">
              <StickyNote className="w-6 h-6" />
            </div>
            <p className="text-[16px] font-semibold text-[color:var(--sd-ink)]">
              떠오른 걸 여기에 적어 두세요
            </p>
            <p className="mt-1.5 text-[14px] text-[color:var(--sd-muted)]">
              머릿속 생각이나 잊기 쉬운 메모를 혼자 편하게 남길 수 있어요
            </p>
            <button
              type="button"
              onClick={openNewNote}
              className="mt-6 min-h-[44px] px-5 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-[15px] font-semibold flex items-center gap-2 active:opacity-85 transition-opacity"
            >
              <Plus className="w-4 h-4" />
              <span>첫 노트 쓰기</span>
            </button>
          </div>
        )}

        {!showInitialLoading && !showFullError && visibleNotes.length > 0 && (
          <>
            {isSearching ? (
              filteredNotes.length === 0 ? (
                <div className="rounded-[24px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] px-5 py-10 text-center mt-2">
                  <p className="text-[15px] text-[color:var(--sd-muted)] break-words">
                    ‘{trimmedQuery}’ 노트가 없어요
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">{filteredNotes.map(renderNoteRow)}</ul>
              )
            ) : (
              <div className="space-y-5">
                {pinnedNotes.length > 0 && (
                  <section aria-label="고정됨">
                    <h2 className="px-1 pb-2 text-[13px] font-semibold text-[color:var(--sd-muted)] flex items-center gap-1.5">
                      <Pin className="w-3.5 h-3.5 text-amber-500 fill-current" />
                      <span>고정됨</span>
                    </h2>
                    <ul className="space-y-2.5">{pinnedNotes.map(renderNoteRow)}</ul>
                  </section>
                )}

                {recentNotes.length > 0 && (
                  <section aria-label="최근">
                    <h2 className="px-1 pb-2 text-[13px] font-semibold text-[color:var(--sd-muted)]">
                      최근
                    </h2>
                    <ul className="space-y-2.5">{recentNotes.map(renderNoteRow)}</ul>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* 오른쪽 아래 빠른 입력 + 단추 */}
      {!editorSession && !showInitialLoading && !showFullError && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+24px)] inset-x-0 pointer-events-none z-40">
          <div className="max-w-md mx-auto px-5 flex justify-end">
            <button
              type="button"
              onClick={openNewNote}
              aria-label="새 노트 쓰기"
              className="pointer-events-auto w-14 h-14 rounded-full bg-teal-600 hover:bg-teal-700 text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}

      {/* 쓰기 / 고치기 전체 화면 덮개 */}
      <AnimatePresence>
        {editorSession && (
          <motion.div
            key={editorSession.initial.id ?? 'new-note'}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label={editorSession.mode === 'new' ? '새 노트 쓰기' : '노트 고치기'}
            className="fixed inset-0 z-[60] bg-[var(--sd-card-solid)] text-[color:var(--sd-ink)]"
          >
            <div className="max-w-md mx-auto w-full h-full flex flex-col pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+16px)]">
              {/* 위쪽 작업 줄 (키보드에 가려지지 않도록 상단 고정) */}
              <div className="shrink-0 px-3 pb-2 border-b border-[color:var(--sd-line)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleSaveAndClose}
                  aria-label="뒤로"
                  className="min-w-[44px] min-h-[44px] px-2 rounded-full flex items-center gap-1 text-[15px] font-medium text-[color:var(--sd-ink)] active:opacity-70"
                >
                  <ArrowLeft className="w-5 h-5" />
                  <span>닫기</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDraftPinned((prev) => !prev)}
                    aria-label={draftPinned ? '고정 해제' : '고정'}
                    aria-pressed={draftPinned}
                    className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                      draftPinned
                        ? 'text-amber-500 bg-amber-500/12'
                        : 'text-[color:var(--sd-muted)]'
                    }`}
                  >
                    <Pin className={`w-5 h-5 ${draftPinned ? 'fill-current' : ''}`} />
                  </button>

                  {editorSession.mode === 'edit' && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteOpen(true);
                      }}
                      aria-label="노트 지우기"
                      className="w-11 h-11 rounded-full flex items-center justify-center text-[color:var(--sd-muted)] hover:text-red-500 active:opacity-70"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveAndClose}
                    className="ml-1 min-h-[44px] px-4 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-[15px] font-semibold flex items-center gap-1.5 active:opacity-85"
                  >
                    <Check className="w-4 h-4" />
                    <span>완료</span>
                  </button>
                </div>
              </div>

              {/* 입력 영역 */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 flex flex-col">
                <div className="mb-2 flex items-center justify-between gap-3 text-[12px] text-[color:var(--sd-faint)]">
                  <span>{editorMetaText}</span>
                  <span className="shrink-0 flex items-center gap-1">
                    {saveStatus === 'saving' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                    )}
                    {saveStatus === 'saving' ? '저장 중…' : '저장됨'}
                  </span>
                </div>

                <input
                  type="text"
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                  placeholder="제목 (선택)"
                  aria-label="노트 제목"
                  className="w-full min-h-[44px] py-1.5 bg-transparent border-b border-[color:var(--sd-line)] text-[16px] font-bold text-[color:var(--sd-ink)] placeholder:font-normal placeholder:text-[color:var(--sd-faint)] focus:outline-none focus:border-teal-500/70"
                />

                <textarea
                  ref={bodyInputRef}
                  autoFocus={editorSession.mode === 'new'}
                  value={draftBody}
                  onChange={(event) => setDraftBody(event.target.value)}
                  placeholder="떠오른 걸 적어 두세요"
                  aria-label="노트 본문"
                  className="flex-1 w-full min-h-[240px] mt-3 py-1 bg-transparent resize-none text-[16px] leading-[1.65] text-[color:var(--sd-ink)] placeholder:text-[color:var(--sd-faint)] focus:outline-none"
                />
              </div>
            </div>

            {/* 화면 안 지우기 확인 상자 */}
            <AnimatePresence>
              {confirmDeleteOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="fixed inset-0 z-[70] bg-black/45 px-5 flex items-center justify-center"
                >
                  <motion.div
                    initial={{ scale: 0.96, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.96, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="delete-note-dialog-title"
                    className="w-full max-w-xs rounded-[24px] bg-[var(--sd-card-solid)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] p-5"
                  >
                    <h2
                      id="delete-note-dialog-title"
                      className="text-[17px] font-bold text-[color:var(--sd-ink)]"
                    >
                      이 노트를 지울까요?
                    </h2>
                    <p className="mt-1.5 text-[14px] text-[color:var(--sd-muted)] leading-relaxed">
                      지운 노트는 다시 되돌릴 수 없어요.
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(false)}
                        className="min-h-[44px] rounded-[16px] bg-[var(--sd-surface-2)] text-[15px] font-semibold text-[color:var(--sd-ink)] active:opacity-80"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDelete}
                        className="min-h-[44px] rounded-[16px] bg-red-600 hover:bg-red-700 text-white text-[15px] font-semibold flex items-center justify-center gap-1.5 active:opacity-85"
                      >
                        <span>지우기</span>
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingDelete && (
          <motion.div
            initial={{ y: 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="status"
            className="fixed z-[80] inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+20px)] pointer-events-none"
          >
            <div className="pointer-events-auto max-w-sm mx-auto min-h-[48px] rounded-[18px] bg-[var(--sd-ink)] text-[color:var(--sd-card-solid)] shadow-lg px-4 flex items-center justify-between gap-3">
              <span className="text-[14px] font-medium">노트를 지웠어요 ·</span>
              <button
                type="button"
                onClick={undoDelete}
                className="min-h-[44px] px-1 text-[14px] font-bold text-teal-300 active:opacity-75"
              >
                되돌리기
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
