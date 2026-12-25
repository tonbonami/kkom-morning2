'use client';
// 나만 보는 노트 화면 — Antigravity 시안(2f2d8ef) + 자동 저장(1acea99).
// 12/8 사이담에서 거꾸로 가져온 것(사이담 NotesScreen 65da720·7975039·4c58f4a·05221d3, 겉모습 그대로):
//   검색 형광·개수, 편집 화면 「나만 봐요」 한 줄, 사람·날짜 붙이기(+D-7 알림), 골라 보내기(편지·꼼톡), 노트별 Face ID 잠금.
//   꼼모닝은 둘뿐이라 「누구」는 상대 한 명만 고른다.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Link2,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Send,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  linkKey,
  occasionKey,
  type NoteDraft,
  type NoteItem,
  type NoteOccasion,
  type NoteOwner,
} from '@/lib/notes';
import { addYmd, kstDaysBetween, kstYmd } from '@/lib/noteReminder';
import { lockWord, type NoteLockSupport, type NoteUnlockResult } from '@/lib/noteLock';
import { feedback } from '@/lib/feedback';

export type { NoteItem } from '@/lib/notes';

/** 꼼톡 글자 상한 — lib/chat.ts sendMessage 가 2000자에서 자른다. 자르지 말고 보내기 전에 알려 준다. */
const CHAT_TEXT_MAX = 2000;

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
  /** 고치는 사이 다른 기기가 바꾼 글 — 지금 글로 덮이기 전에 새 노트로 따로 남긴다. */
  onKeepCopy: (note: Pick<NoteItem, 'id' | 'title' | 'body' | 'locked'>) => void;
  onTogglePin: (id: string, pinned: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  /** 상대(붙일 수 있는 사람) — 꼼모닝은 한 명 */
  partnerKey: NoteOwner;
  /** 앞으로 1년 안 기념일·만난 날 기념(가까운 순, 8개까지) */
  occasions: NoteOccasion[];
  /** 알림에서 /notes?open=… 으로 들어왔을 때 열 노트 */
  initialOpenId?: string | null;
  /** 편지는 이 탭의 한 번 쓰는 칸에 담고 이동한다. 실패하면 false. */
  onWriteLetter: (text: string) => boolean;
  /** 못 보내는 상태면 null — 시트에서 꼼톡 항목을 숨긴다. */
  onSendChat: ((text: string) => Promise<void>) | null;
  /** 노트별 잠금(빌드 86). null 이면 이 기기엔 없다(웹·옛 앱) — 잠그기 단추를 숨긴다. */
  lockSupport: NoteLockSupport;
  onUnlock: () => Promise<NoteUnlockResult>;
  onToggleLock: (id: string, locked: boolean) => Promise<void>;
}

type EditorSession = {
  mode: 'new' | 'edit';
  initial: {
    id: string;
    title: string;
    body: string;
    pinned: boolean;
    personUid?: NoteOwner;
    occasion?: NoteOccasion;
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

function draftFingerprint(draft: Pick<NoteDraft, 'title' | 'body' | 'pinned' | 'personUid' | 'occasion'>): string {
  return JSON.stringify([draft.title.trim(), draft.body.replace(/\s+$/, ''), draft.pinned, draft.personUid ?? null, draft.occasion ?? null]);
}

const PERSON_NAME: Record<NoteOwner, string> = { udaeng: '우댕', kkomi: '꼼이' };

const occasionDate = (ymd: string) => new Date(`${ymd}T12:00:00+09:00`);
function ddayLabel(ymd: string, now: Date): { text: string; past: boolean } {
  const days = kstDaysBetween(now, occasionDate(ymd));
  if (days > 0) return { text: `D-${days}`, past: false };
  if (days === 0) return { text: '오늘', past: false };
  return { text: '지남', past: true };
}

function linkLabel(
  personUid: NoteOwner | undefined, occasion: NoteOccasion | undefined, now: Date,
): { text: string; past: boolean } | null {
  const person = personUid ? PERSON_NAME[personUid] : '';
  if (!occasion) return person ? { text: person, past: false } : null;
  const d = ddayLabel(occasion.ymd, now);
  return { text: [person, occasion.label, d.text].filter(Boolean).join(' · '), past: d.past };
}

// 검색한 글자와 그 둘레만 보여 준다 — 본문 아래쪽에서 찾은 결과도 바로 알 수 있게(사이담 65da720).
function searchSnippet(text: string, q: string): string {
  const at = text.toLocaleLowerCase('ko').indexOf(q);
  if (at < 0) return '';
  const start = Math.max(0, at - 20);
  const end = Math.min(text.length, at + q.length + 20);
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}

function marked(text: string, q: string): ReactNode {
  if (!q) return text;
  const lower = text.toLocaleLowerCase('ko');
  const pieces: ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(q, from);
  while (at >= 0) {
    if (at > from) pieces.push(text.slice(from, at));
    pieces.push(
      <mark key={`${at}-${pieces.length}`} className="rounded-sm bg-yellow-300 px-0.5 text-slate-950 dark:bg-yellow-400 dark:text-slate-950">
        {text.slice(at, at + q.length)}
      </mark>,
    );
    from = at + q.length;
    at = lower.indexOf(q, from);
  }
  if (from < text.length) pieces.push(text.slice(from));
  return pieces;
}

/** 시트가 열린 동안 뒤 스크롤을 막고 Esc 로 닫는다 */
function useSheetChrome(onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);
}

function NoteLinkSheet({
  partnerKey, occasions, personUid, occasion, onClose, onApply,
}: {
  partnerKey: NoteOwner;
  occasions: NoteOccasion[];
  personUid?: NoteOwner;
  occasion?: NoteOccasion;
  onClose: () => void;
  onApply: (personUid: NoteOwner | undefined, occasion: NoteOccasion | undefined) => void;
}) {
  const [who, setWho] = useState(personUid);
  const [when, setWhen] = useState<NoteOccasion | undefined>(occasion);
  const [custom, setCustom] = useState(occasion?.source === 'custom');
  const [customYmd, setCustomYmd] = useState(occasion?.source === 'custom' ? occasion.ymd : '');
  const [customLabel, setCustomLabel] = useState(occasion?.source === 'custom' ? occasion.label : '');
  const now = new Date();
  const today = kstYmd(now);
  const max = addYmd(today, 365);
  useSheetChrome(onClose);

  const chosen = custom
    ? (customYmd >= today && customYmd <= max && customLabel.trim() ? {
        label: customLabel.trim().slice(0, 20), ymd: customYmd, source: 'custom' as const,
      } : undefined)
    : when;
  const people: NoteOwner[] = [partnerKey];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-[80] bg-black/45 flex items-end justify-center"
                onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  role="dialog" aria-modal="true" aria-labelledby="note-link-title"
                  className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[28px] bg-[var(--sd-card-solid)] px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="note-link-title" className="text-[18px] font-bold text-[color:var(--sd-ink)]">사람·날짜 붙이기</h2>
            <p className="mt-1 text-[13px] text-[color:var(--sd-muted)]">하나만 골라도 괜찮아요 · 날짜를 붙이면 7일 전 아침 9시에 나한테만 알려 줘요</p>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기"
                  className="w-11 h-11 -mr-2 shrink-0 rounded-full flex items-center justify-center text-[color:var(--sd-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <section className="mt-5" aria-labelledby="note-link-who">
          <h3 id="note-link-who" className="text-[13px] font-semibold text-[color:var(--sd-muted)]">누구</h3>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {people.map((k) => {
              const on = who === k;
              return (
                <button key={k} type="button" aria-pressed={on}
                        onClick={() => setWho(on ? undefined : k)}
                        className={`min-w-[78px] min-h-[48px] px-4 rounded-[18px] border flex items-center justify-center gap-1.5 ${on ? 'border-teal-500 bg-teal-500/10' : 'border-[color:var(--sd-line)] bg-[var(--sd-surface-2)]'}`}>
                  {on && <Check className="w-4 h-4 text-teal-600" />}
                  <span className="text-[14px] font-semibold text-[color:var(--sd-ink)]">{PERSON_NAME[k]}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-5" aria-labelledby="note-link-when">
          <h3 id="note-link-when" className="text-[13px] font-semibold text-[color:var(--sd-muted)]">언제</h3>
          {occasions.length > 0 && (
            <div className="mt-2 space-y-2">
              {occasions.map((o) => {
                const on = !custom && when?.source === o.source && when?.key === o.key && when?.ymd === o.ymd;
                const d = ddayLabel(o.ymd, now);
                return (
                  <button key={`${o.source}-${o.key ?? o.label}-${o.ymd}`} type="button" aria-pressed={on}
                          onClick={() => { setCustom(false); setWhen(on ? undefined : o); }}
                          className={`w-full min-h-[48px] px-3.5 rounded-[16px] border flex items-center justify-between gap-3 text-left ${on ? 'border-teal-500 bg-teal-500/10' : 'border-[color:var(--sd-line)] bg-[var(--sd-surface-2)]'}`}>
                    <span className="min-w-0 truncate text-[14px] font-semibold text-[color:var(--sd-ink)]">{o.label}</span>
                    <span className="shrink-0 text-[12px] tabular-nums text-[color:var(--sd-muted)]">{d.text}</span>
                  </button>
                );
              })}
            </div>
          )}
          <button type="button" onClick={() => setCustom((v) => !v)} aria-expanded={custom}
                  className={`mt-2 w-full min-h-[48px] px-3.5 rounded-[16px] border flex items-center gap-2 text-[14px] font-semibold ${custom ? 'border-teal-500 bg-teal-500/10 text-teal-700' : 'border-[color:var(--sd-line)] text-[color:var(--sd-ink)]'}`}>
            <CalendarDays className="w-4 h-4" /><span>날짜 직접 고르기</span>
          </button>
          {custom && (
            <div className="mt-2 grid grid-cols-1 gap-2 rounded-[18px] bg-[var(--sd-surface-2)] p-3">
              <input type="date" value={customYmd} min={today} max={max} onChange={(e) => setCustomYmd(e.target.value)}
                     aria-label="붙일 날짜"
                     className="min-h-[44px] rounded-[14px] border border-[color:var(--sd-line)] bg-[var(--sd-card-solid)] px-3 text-[16px] text-[color:var(--sd-ink)]" />
              <input type="text" value={customLabel} maxLength={20} onChange={(e) => setCustomLabel(e.target.value)}
                     placeholder="날 이름 (20자까지)" aria-label="날 이름"
                     className="min-h-[44px] rounded-[14px] border border-[color:var(--sd-line)] bg-[var(--sd-card-solid)] px-3 text-[16px] text-[color:var(--sd-ink)] placeholder:text-[color:var(--sd-faint)]" />
            </div>
          )}
        </section>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={onClose}
                  className="min-h-[48px] rounded-[17px] bg-[var(--sd-surface-2)] text-[15px] font-semibold text-[color:var(--sd-ink)]">취소</button>
          <button type="button" disabled={!who && !chosen} onClick={() => { onApply(who, chosen); onClose(); }}
                  className="min-h-[48px] rounded-[17px] bg-teal-600 text-white text-[15px] font-semibold disabled:opacity-40">붙이기</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function NoteSendSheet({
  text, selected, partner, onClose, onWriteLetter, onSendChat,
}: {
  text: string;
  selected: boolean;
  partner: string;
  onClose: () => void;
  onWriteLetter: (text: string) => boolean;
  onSendChat: ((text: string) => Promise<void>) | null;
}) {
  const [confirmChat, setConfirmChat] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const tooLong = text.length > CHAT_TEXT_MAX;
  useSheetChrome(() => {
    if (sending) return;
    if (confirmChat) { setConfirmChat(false); setError(''); return; }
    onClose();
  });

  const sendChat = async () => {
    if (!onSendChat || tooLong || sending) return;
    setSending(true);
    setError('');
    try {
      await onSendChat(text);
      feedback('꼼톡으로 보냈어요', 'success');
      onClose();
    } catch (e) {
      console.error('[notes] 꼼톡 보내기', e);
      setError('꼼톡으로 보내지 못했어요. 다시 눌러 주세요.');
      setSending(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-[80] bg-black/45 flex items-end justify-center"
                onMouseDown={(e) => { if (e.target === e.currentTarget && !sending) onClose(); }}>
      <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  role="dialog" aria-modal="true" aria-labelledby="note-send-title"
                  className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[28px] bg-[var(--sd-card-solid)] px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="note-send-title" className="text-[18px] font-bold text-[color:var(--sd-ink)]">
              {confirmChat ? '꼼톡으로 보낼까요?' : '이 글을 어디로 보낼까요?'}
            </h2>
            <p className="mt-1 text-[13px] text-[color:var(--sd-muted)]">
              {selected ? '골라 둔 부분만 보내요' : '노트 전체를 보내요'} · 노트는 그대로 남아요
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={sending} aria-label="닫기"
                  className="w-11 h-11 -mr-2 shrink-0 rounded-full flex items-center justify-center text-[color:var(--sd-muted)] disabled:opacity-40">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 max-h-[32dvh] overflow-y-auto rounded-[18px] border border-[color:var(--sd-line)] bg-[var(--sd-surface-2)] px-4 py-3">
          <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[color:var(--sd-ink)]">{text}</p>
        </div>

        {confirmChat ? (
          <>
            {error && <p role="alert" className="mt-3 text-[13px] text-red-600">{error}</p>}
            <p className="mt-3 text-[12px] text-[color:var(--sd-faint)]">보낸 글은 {partner}도 봐요</p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => { setConfirmChat(false); setError(''); }} disabled={sending}
                      className="min-h-[48px] rounded-[17px] bg-[var(--sd-surface-2)] text-[15px] font-semibold text-[color:var(--sd-ink)] disabled:opacity-40">취소</button>
              <button type="button" onClick={() => { void sendChat(); }} disabled={sending}
                      className="min-h-[48px] rounded-[17px] bg-teal-600 text-white text-[15px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-55">
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>보내기</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mt-4 space-y-2.5">
              <button type="button" onClick={() => {
                        if (!onWriteLetter(text)) setError('편지로 옮기지 못했어요. 다시 눌러 주세요.');
                      }}
                      className="w-full min-h-[52px] rounded-[18px] border border-[color:var(--sd-line)] bg-[var(--sd-card)] px-4 flex items-center gap-3 text-left">
                <Mail className="w-5 h-5 shrink-0 text-teal-600" />
                <span className="text-[15px] font-semibold text-[color:var(--sd-ink)]">편지로 쓰기</span>
              </button>
              {onSendChat && (
                <>
                  <button type="button" disabled={tooLong} onClick={() => { setConfirmChat(true); setError(''); }}
                          className="w-full min-h-[52px] rounded-[18px] border border-[color:var(--sd-line)] bg-[var(--sd-card)] px-4 flex items-center gap-3 text-left disabled:opacity-45">
                    <MessageCircle className="w-5 h-5 shrink-0 text-teal-600" />
                    <span className="text-[15px] font-semibold text-[color:var(--sd-ink)]">꼼톡으로 보내기</span>
                  </button>
                  {tooLong && <p role="alert" className="px-1 text-[13px] text-red-600">너무 길어요 — 편지로 보내 보세요</p>}
                </>
              )}
            </div>
            {error && <p role="alert" className="mt-3 text-[13px] text-red-600">{error}</p>}
            <p className="mt-4 text-[12px] text-[color:var(--sd-faint)]">보낸 글은 {partner}도 봐요</p>
          </>
        )}
      </motion.div>
    </motion.div>
  );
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
  onKeepCopy,
  onTogglePin,
  onDelete,
  partnerKey,
  occasions,
  initialOpenId,
  onWriteLetter,
  onSendChat,
  lockSupport,
  onUnlock,
  onToggleLock,
}: NotesScreenProps) {
  const [query, setQuery] = useState('');
  const [editorSession, setEditorSession] = useState<EditorSession | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftPinned, setDraftPinned] = useState(false);
  const [draftPerson, setDraftPerson] = useState<NoteOwner | undefined>();
  const [draftOccasion, setDraftOccasion] = useState<NoteOccasion | undefined>();
  const [linkSheet, setLinkSheet] = useState(false);
  const [sendSheet, setSendSheet] = useState<{ text: string; selected: boolean } | null>(null);
  // 이번에 Face ID 로 연 잠긴 노트들 — 노트 화면을 떠나거나 앱이 내려가면 다시 잠긴다.
  const [unlocked, setUnlocked] = useState<ReadonlySet<string>>(() => new Set());
  const [lockMsg, setLockMsg] = useState<string | null>(null);
  // 마지막으로 서버에 건 사람·날짜 — 바뀐 때만 그 칸을 쓰고, 날짜가 바뀐 때만 알림을 다시 잡는다.
  const savedLinkRef = useRef('');
  const savedOccasionRef = useRef('');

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
  const normalizedQuery = trimmedQuery.toLocaleLowerCase('ko');
  const isSearching = normalizedQuery.length > 0;

  const visibleNotes = useMemo(
    () => notes.filter((note) => note.id !== pendingDelete?.id),
    [notes, pendingDelete],
  );

  // 잠긴 채인 노트는 제목·본문을 화면에 내지 않는다 — 검색에 걸려도 내용이 드러나니 검색에서도 뺀다.
  const sealed = useCallback((n: NoteItem) => n.locked && !unlocked.has(n.id), [unlocked]);

  const filteredNotes = useMemo(() => {
    if (!normalizedQuery) return visibleNotes;
    return visibleNotes.filter(
      (note) =>
        !sealed(note) && (
          note.title.toLocaleLowerCase('ko').includes(normalizedQuery) ||
          note.body.toLocaleLowerCase('ko').includes(normalizedQuery)
        ),
    );
  }, [visibleNotes, normalizedQuery, sealed]);
  const sealedCount = isSearching ? visibleNotes.filter(sealed).length : 0;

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
    setLinkSheet(false);
    setSendSheet(null);
  }, []);

  const openNewNote = useCallback(() => {
    const id = onCreateId();
    createdRef.current = false;
    savedLinkRef.current = linkKey({});
    savedOccasionRef.current = occasionKey({});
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
    setDraftPerson(undefined);
    setDraftOccasion(undefined);
    setSaveStatus('saved');
    setConfirmDeleteOpen(false);
    setLinkSheet(false);
    setSendSheet(null);
  }, [onCreateId]);

  const openEditNote = useCallback((note: NoteItem) => {
    createdRef.current = true;
    savedLinkRef.current = linkKey(note);
    savedOccasionRef.current = occasionKey(note);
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
        personUid: note.personUid,
        occasion: note.occasion,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      },
    });
    setDraftTitle(note.title);
    setDraftBody(note.body);
    setDraftPinned(note.pinned);
    setDraftPerson(note.personUid);
    setDraftOccasion(note.occasion);
    setSaveStatus(note.pending ? 'saving' : 'saved');
    setConfirmDeleteOpen(false);
    setLinkSheet(false);
    setSendSheet(null);
  }, []);

  const currentDraft: NoteDraft | null = editorSession ? {
    id: editorSession.initial.id,
    title: draftTitle,
    body: draftBody,
    pinned: draftPinned,
    ...(draftPerson ? { personUid: draftPerson } : {}),
    ...(draftOccasion ? { occasion: draftOccasion } : {}),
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
    // 사람·날짜는 마지막으로 건 것과 달라졌을 때만 쓴다(본문 자동 저장이 보낸 알림을 되살리지 않게).
    const prevLink = savedLinkRef.current;
    const prevOccasion = savedOccasionRef.current;
    const nextLink = linkKey(draft);
    const nextOccasion = occasionKey(draft);
    savedLinkRef.current = nextLink;
    savedOccasionRef.current = nextOccasion;
    setSaveStatus('saving');
    void onSave({ ...draft, linkChanged: nextLink !== prevLink, occasionChanged: nextOccasion !== prevOccasion }, create)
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
        // 못 썼으면 다음 저장이 사람·날짜를 다시 쓰도록 되돌린다.
        if (savedLinkRef.current === nextLink) savedLinkRef.current = prevLink;
        if (savedOccasionRef.current === nextOccasion) savedOccasionRef.current = prevOccasion;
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
      ...(draftPerson ? { personUid: draftPerson } : {}),
      ...(draftOccasion ? { occasion: draftOccasion } : {}),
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
  }, [editorSession, draftTitle, draftBody, draftPinned, draftPerson, draftOccasion, onPersistDraft]);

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
      if (linkSheet || sendSheet) return; // 시트가 먼저 닫힌다(useSheetChrome)
      if (confirmDeleteOpen) {
        setConfirmDeleteOpen(false);
        return;
      }
      handleSaveAndClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorSession, confirmDeleteOpen, handleSaveAndClose, linkSheet, sendSheet]);

  const liveEditingNote = useMemo(() => {
    if (!editorSession?.initial.id) return null;
    return notes.find((n) => n.id === editorSession.initial.id) ?? null;
  }, [editorSession, notes]);

  // 폰에서 노트를 열어 둔 채 아이패드에서 고치면, 폰의 옛 글이 새 글을 덮었다(12/25 점검).
  //   여기서 안 고쳤으면 새 글로 바꿔 보여 주고, 고치는 중이면 저쪽 글을 따로 남긴 뒤 내 글을 계속 쓴다.
  const seenRemoteRef = useRef('');
  useEffect(() => {
    const live = liveEditingNote, draft = latestDraftRef.current;
    if (!live || live.pending || !draft || draft.id !== live.id) return;
    const theirs = draftFingerprint(live);
    if (theirs === lastQueuedRef.current || theirs === acknowledgedFingerprintRef.current || theirs === seenRemoteRef.current) return;
    const mineNow = draftFingerprint(draft);
    if (theirs === mineNow) return;
    seenRemoteRef.current = theirs;
    if (mineNow === acknowledgedFingerprintRef.current) {
      savedLinkRef.current = linkKey(live); savedOccasionRef.current = occasionKey(live);
      lastQueuedRef.current = theirs; lastLocalFingerprintRef.current = theirs; acknowledgedFingerprintRef.current = theirs;
      setDraftTitle(live.title); setDraftBody(live.body); setDraftPinned(live.pinned);
      setDraftPerson(live.personUid); setDraftOccasion(live.occasion);
      setSaveStatus('saved');
    } else if (live.title !== draft.title.trim() || live.body !== draft.body.replace(/\s+$/, '')) {
      onKeepCopy(live);
    }
  }, [liveEditingNote, onKeepCopy]);

  const editorMetaText = editorSession
    ? formatEditorMeta(
        editorSession.mode,
        liveEditingNote?.createdAt ?? editorSession.initial.createdAt,
        liveEditingNote?.updatedAt ?? editorSession.initial.updatedAt,
        now,
      )
    : '';

  const attached = linkLabel(draftPerson, draftOccasion, now);

  /** 잠긴 노트면 Face ID 를 묻는다. 열어도 되면 true. */
  const gate = useCallback(async (n: NoteItem): Promise<boolean> => {
    if (!n.locked || unlocked.has(n.id)) return true;
    if (!lockSupport) { setLockMsg('잠긴 노트는 아이폰 꼼모닝 앱(빌드 86부터)에서 열 수 있어요'); return false; }
    if (!lockSupport.available) { setLockMsg('이 폰에 암호가 없어 잠긴 노트를 열 수 없어요 · 설정 › Face ID 및 암호'); return false; }
    const r = await onUnlock();
    if (r === 'ok') { setUnlocked((s) => new Set(s).add(n.id)); return true; }
    if (r === 'failed') setLockMsg('열지 못했어요. 다시 눌러 주세요');
    if (r === 'unavailable') setLockMsg('이 폰에서는 잠긴 노트를 열 수 없어요');
    return false;
  }, [unlocked, lockSupport, onUnlock]);
  const tryOpen = useCallback(async (n: NoteItem) => {
    if (await gate(n)) openEditNote(n);
  }, [gate, openEditNote]);
  useEffect(() => {
    if (!lockMsg) return;
    const t = window.setTimeout(() => setLockMsg(null), 4000);
    return () => window.clearTimeout(t);
  }, [lockMsg]);

  // 알림 딥링크(/notes?open=...) — 목록이 도착한 뒤 한 번만 연다.
  const openedInitialRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialOpenId || openedInitialRef.current === initialOpenId) return;
    const n = notes.find((x) => x.id === initialOpenId);
    if (!n) return;
    openedInitialRef.current = initialOpenId;
    if (editorSession?.initial.id === n.id) return;
    if (editorSession) handleSaveAndClose();
    void tryOpen(n);
  }, [notes, initialOpenId, editorSession, handleSaveAndClose, tryOpen]);

  // 앱이 내려가면 연 잠긴 노트를 다시 잠근다 — 돌아왔을 때 열려 있으면 잠금이 아니다.
  const editorIdRef = useRef<string | null>(null);
  editorIdRef.current = editorSession?.initial.id ?? null;
  const saveAndCloseRef = useRef(handleSaveAndClose);
  saveAndCloseRef.current = handleSaveAndClose;
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      const id = editorIdRef.current;
      if (id && notes.find((n) => n.id === id)?.locked) saveAndCloseRef.current();
      setUnlocked((u) => (u.size ? new Set() : u));
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [notes]);

  const openSendSheet = () => {
    const el = bodyInputRef.current;
    const picked = el && el.selectionStart !== el.selectionEnd
      ? draftBody.slice(el.selectionStart, el.selectionEnd).trim()
      : '';
    const whole = [draftTitle.trim(), draftBody.replace(/\s+$/, '')].filter(Boolean).join('\n').trim();
    const text = picked || whole;
    if (!text) return;
    queueLatestSave();
    setSendSheet({ text, selected: Boolean(picked) });
  };

  const renderNoteRow = (note: NoteItem) => {
    if (sealed(note)) {
      const whenL = formatListDate(note.updatedAt ?? note.createdAt, now);
      return (
        <li key={note.id}>
          <div className="flex items-start gap-1 rounded-[22px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] p-1.5">
            <button type="button" onClick={() => { void tryOpen(note); }}
                    aria-label={lockSupport ? `잠긴 노트 · ${lockWord(lockSupport.kind)}로 열기` : '잠긴 노트 · 아이폰 앱에서 열 수 있어요'}
                    className="flex-1 min-w-0 text-left px-3 py-2.5 min-h-[44px] rounded-[18px] active:opacity-75 transition-opacity">
              <div className="flex items-baseline justify-between gap-2 min-w-0">
                <h3 className="text-[16px] font-bold leading-snug text-[color:var(--sd-ink)] truncate flex items-center gap-1.5">
                  <Lock className="w-4 h-4 shrink-0 text-teal-600" aria-hidden="true" /><span>잠긴 노트</span>
                </h3>
                {whenL && <span className="shrink-0 text-[12px] text-[color:var(--sd-faint)] tabular-nums">{whenL}</span>}
              </div>
              <p className="mt-1 text-[13px] text-[color:var(--sd-muted)]">
                {lockSupport ? `${lockWord(lockSupport.kind)}로 열어요` : '아이폰 앱에서 열 수 있어요'}
              </p>
            </button>
            <button type="button" onClick={() => void handleListPinToggle(note)} disabled={pinningId === note.id}
                    aria-label={note.pinned ? '고정 해제' : '상단에 고정'} aria-pressed={note.pinned}
                    className={`shrink-0 w-11 h-11 rounded-[16px] flex items-center justify-center transition-colors disabled:opacity-50 ${
                      note.pinned ? 'text-amber-500 bg-amber-500/10' : 'text-[color:var(--sd-faint)] hover:text-[color:var(--sd-muted)]'}`}>
              {pinningId === note.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pin className={`w-4 h-4 ${note.pinned ? 'fill-current' : ''}`} />}
            </button>
          </div>
        </li>
      );
    }
    const { title, preview } = getNoteDisplay(note);
    const updatedLabel = formatListDate(note.updatedAt ?? note.createdAt, now);
    const isToggling = pinningId === note.id;
    const titleMatches = isSearching && note.title.toLocaleLowerCase('ko').includes(normalizedQuery);
    const bodySnippet = isSearching ? searchSnippet(note.body, normalizedQuery) : '';
    const shownPreview = bodySnippet || preview;
    const tag = linkLabel(note.personUid, note.occasion, now);

    return (
      <li key={note.id}>
        <div className="flex items-start gap-1 rounded-[22px] bg-[var(--sd-card)] border border-[color:var(--sd-line)] [box-shadow:var(--sd-shadow-card)] p-1.5 transition-colors">
          <button
            type="button"
            onClick={() => { void tryOpen(note); }}
            className="flex-1 min-w-0 text-left px-3 py-2.5 min-h-[44px] rounded-[18px] active:opacity-75 transition-opacity"
          >
            <div className="flex items-baseline justify-between gap-2 min-w-0">
              <h3 className="text-[16px] font-bold leading-snug text-[color:var(--sd-ink)] truncate">
                {titleMatches ? marked(title, normalizedQuery) : title}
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
            {tag && (
              <p className={`mt-1 text-[12px] font-medium truncate ${tag.past ? 'text-[color:var(--sd-faint)]' : 'text-teal-700 dark:text-teal-300'}`}>
                {tag.text}
              </p>
            )}
            {shownPreview && (
              <p className="mt-1 text-[15px] leading-relaxed text-[color:var(--sd-muted)] whitespace-pre-line line-clamp-2 break-words">
                {bodySnippet ? marked(bodySnippet, normalizedQuery) : shownPreview}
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

      {lockMsg && (
        <div role="status" className="mb-3 rounded-[18px] bg-teal-500/10 border border-teal-500/25 px-3.5 py-2.5 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span className="text-[14px] text-[color:var(--sd-ink)] min-w-0 break-keep">{lockMsg}</span>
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
        {isSearching && !showInitialLoading && visibleNotes.length > 0 && (
          <p className="px-1 pb-2 text-[13px] font-semibold text-[color:var(--sd-muted)]">
            노트 {filteredNotes.length}개{sealedCount > 0 ? ` · 잠긴 노트 ${sealedCount}개는 검색에서 빠져요` : ''}
          </p>
        )}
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
                  {(draftTitle.trim() || draftBody.trim()) && (
                    <button type="button" onClick={openSendSheet}
                            className="min-h-[44px] px-2.5 rounded-full flex items-center gap-1 text-[14px] font-semibold text-teal-700 dark:text-teal-300 active:opacity-70">
                      <Send className="w-4 h-4" /><span>보내기</span>
                    </button>
                  )}
                  {liveEditingNote && lockSupport?.available && (
                    <button type="button"
                            onClick={() => {
                              const next = !liveEditingNote.locked;
                              // 잠가도 지금 연 화면은 그대로 — 이번에 연 것으로 친다.
                              if (next) setUnlocked((u) => new Set(u).add(liveEditingNote.id));
                              void onToggleLock(liveEditingNote.id, next).catch(() => {
                                setListActionError(next ? '잠그지 못했어요' : '잠금을 풀지 못했어요');
                              });
                            }}
                            aria-label={liveEditingNote.locked ? '노트 잠금 풀기' : `노트 잠그기 · 열 때 ${lockWord(lockSupport.kind)}`}
                            aria-pressed={liveEditingNote.locked}
                            className={`w-11 h-11 rounded-full flex items-center justify-center ${liveEditingNote.locked ? 'text-teal-600 bg-teal-500/10' : 'text-[color:var(--sd-muted)]'}`}>
                      <Lock className="w-5 h-5" />
                    </button>
                  )}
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

                <p className="mb-2 flex items-start gap-1.5 text-[12px] leading-snug text-[color:var(--sd-muted)] break-keep">
                  <Lock className="w-3.5 h-3.5 mt-[1px] shrink-0 text-teal-600 dark:text-teal-400" />
                  <span>나만 봐요 · {partner} 계정으로는 열 수 없어요{liveEditingNote?.locked ? ` · 열 때 ${lockWord(lockSupport?.kind)}` : ''}</span>
                </p>
                {attached ? (
                  <div className={`mb-2 min-h-[40px] rounded-[15px] px-3 flex items-center gap-2 border ${attached.past ? 'border-[color:var(--sd-line)] bg-[var(--sd-surface-2)] text-[color:var(--sd-faint)]' : 'border-teal-500/25 bg-teal-500/10 text-teal-700 dark:text-teal-300'}`}>
                    <button type="button" onClick={() => setLinkSheet(true)}
                            className="min-w-0 flex-1 py-2 text-left text-[13px] font-semibold truncate">
                      {attached.text}
                    </button>
                    <button type="button" onClick={() => { setDraftPerson(undefined); setDraftOccasion(undefined); }}
                            aria-label="사람과 날짜 떼기"
                            className="shrink-0 w-9 h-9 -mr-2 rounded-full flex items-center justify-center">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setLinkSheet(true)}
                          className="mb-2 self-start min-h-[40px] px-3 rounded-full border border-[color:var(--sd-line)] bg-[var(--sd-surface-2)] text-[13px] font-semibold text-[color:var(--sd-muted)] flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5" /><span>사람·날짜 붙이기</span>
                  </button>
                )}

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

            {/* 화면 안 지우기 확인 상자 · 사람·날짜 붙이기 · 보내기 */}
            <AnimatePresence>
              {linkSheet && (
                <NoteLinkSheet
                  key="link-sheet"
                  partnerKey={partnerKey} occasions={occasions}
                  personUid={draftPerson} occasion={draftOccasion}
                  onClose={() => setLinkSheet(false)}
                  onApply={(who, day) => { setDraftPerson(who); setDraftOccasion(day); }}
                />
              )}
              {sendSheet && (
                <NoteSendSheet
                  key="send-sheet"
                  text={sendSheet.text} selected={sendSheet.selected} partner={partner}
                  onClose={() => setSendSheet(null)}
                  onWriteLetter={onWriteLetter}
                  onSendChat={onSendChat}
                />
              )}
              {confirmDeleteOpen && (
                <motion.div
                  key="delete-confirm"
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
