'use client';
// 나만 보는 노트 — 2026-12-05 우댕 「노트가 있었으면 좋겠어 … 혼자만 쓰는 기능이야, 우댕 따로, 꼼이 따로」.
// 겉모습은 NotesScreen(Antigravity 시안 그대로), 여기선 주인 정하기·불러오기·저장 연결만.
// 주인은 localStorage 이름이 아니라 Firebase 로그인 열쇠의 uid(lib/notes.ts resolveNoteOwner) — 규칙이 그 uid 로 잠근다.
// 12/8 사이담에서 가져온 연결: 붙일 날 목록(다이어리 기념일 + 만난 날 기념 + 결혼기념일), 알림 딥링크 ?open=, 편지·꼼톡 보내기, 노트별 잠금.
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import NotesScreen from '@/components/notes/NotesScreen';
import {
  clearConfirmedLocalDrafts, createNoteId, deleteNote, linkKey, occasionKey, readLocalNoteDrafts,
  keepNoteCopy, removeLocalNoteDraft, resolveNoteOwner, saveNote, setNoteLocked, setNotePinned, stageNoteForLetter,
  subscribeNotes, writeLocalNoteDraft,
  type NoteDraft, type NoteItem, type NoteOccasion, type NoteOwner,
} from '@/lib/notes';
import { demoReady } from '@/lib/firebase';
import { isDemo } from '@/lib/demo';
import { subscribeSpecialDates } from '@/lib/diary';
import type { SpecialDateVM } from '@/lib/diaryTypes';
import { addYmd, kstYmd } from '@/lib/noteReminder';
import { noteLockSupport, unlockNoteWithDevice, type NoteLockSupport } from '@/lib/noteLock';
import { sendMessage } from '@/lib/chat';

const NAME = { udaeng: '우댕', kkomi: '꼼이' } as const;

// 두 사람의 날 — dday 페이지(app/dday/page.tsx)와 같은 값. 시연 모드도 같은 식으로 옮긴다.
const FIRST_MET_YMD = '2023-09-28';
const MARRIED_YMD = '2025-04-01';
const MILESTONES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 3000, 4000, 5000, 10000];

/** 앞으로 1년 안 붙일 만한 날 — 가까운 순 8개. 다이어리 기념일 + 만난 지 N일 + 결혼 N주년. */
function buildOccasions(today: string, specials: SpecialDateVM[]): NoteOccasion[] {
  const last = addYmd(today, 365);
  const demo = isDemo();
  const firstMet = demo ? addYmd(today, -418) : FIRST_MET_YMD;
  const married = demo ? addYmd(today, -88) : MARRIED_YMD;
  const rows: NoteOccasion[] = [];
  const within = (ymd: string) => ymd >= today && ymd <= last;

  for (const m of MILESTONES) {
    const ymd = addYmd(firstMet, m - 1); // 만난 날이 1일째
    if (within(ymd)) rows.push({ label: `만난 지 ${m.toLocaleString('ko-KR')}일`, ymd, source: 'dday', key: `met:${m}` });
  }
  const yearly = (baseYmd: string): { ymd: string; years: number } => {
    const y = Number(today.slice(0, 4));
    let ymd = `${y}-${baseYmd.slice(5)}`;
    if (ymd < today) ymd = `${y + 1}-${baseYmd.slice(5)}`;
    return { ymd, years: Number(ymd.slice(0, 4)) - Number(baseYmd.slice(0, 4)) };
  };
  const wed = yearly(married);
  if (wed.years > 0 && within(wed.ymd)) rows.push({ label: `결혼 ${wed.years}주년`, ymd: wed.ymd, source: 'dday', key: `married:${wed.years}` });

  for (const sp of specials) {
    const base = `${sp.startYear ?? 2000}-${sp.monthDay}`;
    const next = yearly(base);
    if (!within(next.ymd)) continue;
    const label = sp.kind === 'anniversary' && sp.startYear && next.years > 0 ? `${sp.label} ${next.years}주년` : sp.label;
    rows.push({ label: label.slice(0, 24), ymd: next.ymd, source: 'anniv', key: sp.id });
  }
  return rows
    .sort((a, b) => a.ymd.localeCompare(b.ymd) || a.label.localeCompare(b.label, 'ko'))
    .filter((x, i, all) => i === all.findIndex((y) => y.ymd === x.ymd && y.label === x.label))
    .slice(0, 8);
}

export default function NotesPage() {
  return <Suspense fallback={<div className="sd-app min-h-app" />}><NotesPageInner /></Suspense>;
}

function NotesPageInner() {
  const router = useRouter();
  const openId = useSearchParams().get('open');
  const [owner, setOwner] = useState<NoteOwner | null>(null);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [specials, setSpecials] = useState<SpecialDateVM[]>([]);
  const [today, setToday] = useState(() => kstYmd(new Date()));
  const [lockSupport, setLockSupport] = useState<NoteLockSupport>(null);

  useEffect(() => {
    const t = window.setInterval(() => setToday(kstYmd(new Date())), 60_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let unsub = () => {};
    let live = true;
    demoReady.then(() => { if (live) unsub = subscribeSpecialDates(setSpecials); }).catch(() => {});
    return () => { live = false; unsub(); };
  }, []);

  const occasions = useMemo(() => buildOccasions(today, specials), [today, specials]);

  // 노트별 잠금 — 빌드 86 이상 아이폰 앱에서만 답한다(웹·옛 앱은 null).
  useEffect(() => {
    let alive = true;
    noteLockSupport().then((v) => { if (alive) setLockSupport(v); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let live = true;
    let unsub = () => {};
    setLoading(true);
    setError(null);
    (async () => {
      await demoReady;
      const o = await resolveNoteOwner().catch(() => null);
      if (!live) return;
      if (!o) {
        setError('로그인 열쇠가 없어서 노트를 열 수 없어요. 앱을 완전히 껐다가 다시 열어 주세요.');
        setLoading(false);
        return;
      }
      setOwner(o);
      let firstList = true;
      unsub = subscribeNotes(
        o,
        (items, fromServer) => {
          if (!live) return;
          setNotes(items);
          setLoading(false);
          clearConfirmedLocalDrafts(o, items);

          // 되살리기는 서버에서 받은 첫 목록과만 비교한다 — 오프라인 캐시(빈 목록일 수 있음)와 비교하면
          // 이미 있는 노트를 「새 노트」로 보고 setDoc 으로 덮어쓸 수 있다.
          if (!firstList || !fromServer) return;
          firstList = false;
          const localDrafts = readLocalNoteDrafts(o);
          let restored = false;
          for (const draft of Object.values(localDrafts)) {
            const server = items.find((item) => item.id === draft.id);
            const serverTime = server?.updatedAt?.getTime() ?? 0;
            const hasContent = draft.title.length > 0 || draft.body.trim().length > 0;

            if (!hasContent) { removeLocalNoteDraft(o, draft.id); continue; }
            if (server && serverTime >= draft.savedAt) {
              // 그 뒤에 다른 기기가 고쳤다 — 같은 글이면 지우고, 다르면 이 폰 글을 따로 남긴 뒤에 지운다(예전엔 그냥 버렸다, 12/25).
              const same = server.title === draft.title && server.body === draft.body;
              if (same) { removeLocalNoteDraft(o, draft.id); continue; }
              void keepNoteCopy(o, draft, '이 폰에 남아 있던 글', server.locked)
                .then(() => { removeLocalNoteDraft(o, draft.id, draft); if (live) setNotice('이 폰에 남아 있던 글을 따로 담아 뒀어요'); })
                .catch(() => {});
              continue;
            }

            restored = true;
            // 첫 목록과 비교해 임시본이 더 새로울 때만 같은 id로 되살린다.
            // 사람·날짜는 서버 것과 다를 때만 쓴다(같으면 보낸 알림을 되살리지 않게).
            const flags = server
              ? { linkChanged: linkKey(draft) !== linkKey(server), occasionChanged: occasionKey(draft) !== occasionKey(server) }
              : {};
            void saveNote(o, { ...draft, ...flags }, !server)
              .then(() => removeLocalNoteDraft(o, draft.id, draft))
              .catch(() => {
                if (live) setNotice('저장을 못 했어요 — 글은 이 폰에 남아 있어요');
              });
          }
          if (restored) setNotice('저장 안 된 글을 되살렸어요');
        },
        (e) => {
          console.error('[notes]', e);
          if (live) { setError('노트를 불러오지 못했어요.'); setLoading(false); }
        },
      );
    })();
    return () => { live = false; unsub(); };
  }, [attempt]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const need = useCallback((): NoteOwner => {
    if (!owner) throw new Error('no_owner');
    return owner;
  }, [owner]);

  const back = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push('/');
  }, [router]);

  const allocateId = useCallback(() => createNoteId(need()), [need]);

  const persistDraft = useCallback((draft: NoteDraft) => {
    writeLocalNoteDraft(need(), draft);
  }, [need]);

  const discardDraft = useCallback((id: string) => {
    removeLocalNoteDraft(need(), id);
  }, [need]);

  const persistNote = useCallback(async (draft: NoteDraft, create: boolean) => {
    const o = need();
    await saveNote(o, draft, create);
    removeLocalNoteDraft(o, draft.id, draft);
  }, [need]);

  const keepCopy = useCallback((note: { title: string; body: string; locked: boolean }) => {
    void keepNoteCopy(need(), note, '다른 기기에서 고친 글', note.locked)
      .then(() => setNotice('다른 기기에서 고친 글을 따로 담아 뒀어요')).catch(() => {});
  }, [need]);

  const togglePin = useCallback((id: string, pinned: boolean) => (
    setNotePinned(need(), id, pinned)
  ), [need]);

  const removeNote = useCallback((id: string) => deleteNote(need(), id), [need]);

  const toggleLock = useCallback((id: string, locked: boolean) => setNoteLocked(need(), id, locked), [need]);

  const me = NAME[owner ?? 'udaeng'];
  const partner = me === '우댕' ? '꼼이' : '우댕';
  const partnerKey: NoteOwner = owner === 'kkomi' ? 'udaeng' : 'kkomi';

  const writeLetter = useCallback((text: string) => {
    if (!stageNoteForLetter(text)) return false;
    router.push('/letter/new');
    return true;
  }, [router]);

  // 꼼톡은 원래 이름(우댕·꼼이)으로 보낸다 — 노트 주인이 정해진 뒤에만.
  const sendChat = useMemo(
    () => (owner ? (text: string) => sendMessage(NAME[owner], text, false) : null),
    [owner],
  );

  return (
    <div className="sd-app min-h-app">
      <NotesScreen
        me={me}
        partner={partner}
        notes={notes}
        loading={loading}
        error={error}
        notice={notice}
        onBack={back}
        onRetry={() => setAttempt((n) => n + 1)}
        onCreateId={allocateId}
        onPersistDraft={persistDraft}
        onDiscardDraft={discardDraft}
        onSave={persistNote}
        onKeepCopy={keepCopy}
        onTogglePin={togglePin}
        onDelete={removeNote}
        partnerKey={partnerKey}
        occasions={occasions}
        initialOpenId={openId}
        onWriteLetter={writeLetter}
        onSendChat={sendChat}
        lockSupport={lockSupport}
        onUnlock={() => unlockNoteWithDevice()}
        onToggleLock={toggleLock}
      />
    </div>
  );
}
