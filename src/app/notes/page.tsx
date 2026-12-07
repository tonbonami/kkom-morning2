'use client';
// 나만 보는 노트 — 2026-12-05 우댕 「노트가 있었으면 좋겠어 … 혼자만 쓰는 기능이야, 우댕 따로, 꼼이 따로」.
// 겉모습은 NotesScreen(Antigravity 시안 그대로), 여기선 주인 정하기·불러오기·저장 연결만.
// 주인은 localStorage 이름이 아니라 Firebase 로그인 열쇠의 uid(lib/notes.ts resolveNoteOwner) — 규칙이 그 uid 로 잠근다.
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import NotesScreen from '@/components/notes/NotesScreen';
import {
  clearConfirmedLocalDrafts, createNoteId, deleteNote, readLocalNoteDrafts,
  removeLocalNoteDraft, resolveNoteOwner, saveNote, setNotePinned, subscribeNotes,
  writeLocalNoteDraft,
  type NoteDraft, type NoteItem, type NoteOwner,
} from '@/lib/notes';
import { demoReady } from '@/lib/firebase';

const NAME = { udaeng: '우댕', kkomi: '꼼이' } as const;

export default function NotesPage() {
  const router = useRouter();
  const [owner, setOwner] = useState<NoteOwner | null>(null);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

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

            if (!hasContent || (server && serverTime >= draft.savedAt)) {
              removeLocalNoteDraft(o, draft.id);
              continue;
            }

            restored = true;
            // 첫 목록과 비교해 임시본이 더 새로울 때만 같은 id로 되살린다.
            void saveNote(o, draft, !server)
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

  const togglePin = useCallback((id: string, pinned: boolean) => (
    setNotePinned(need(), id, pinned)
  ), [need]);

  const removeNote = useCallback((id: string) => deleteNote(need(), id), [need]);

  const me = NAME[owner ?? 'udaeng'];
  const partner = me === '우댕' ? '꼼이' : '우댕';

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
        onTogglePin={togglePin}
        onDelete={removeNote}
      />
    </div>
  );
}
