'use client';
// 나만 보는 노트 — 2026-12-05 우댕 「노트가 있었으면 좋겠어 … 혼자만 쓰는 기능이야, 우댕 따로, 꼼이 따로」.
// 겉모습은 NotesScreen(Antigravity 시안 그대로), 여기선 주인 정하기·불러오기·저장 연결만.
// 주인은 localStorage 이름이 아니라 Firebase 로그인 열쇠의 uid(lib/notes.ts resolveNoteOwner) — 규칙이 그 uid 로 잠근다.
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import NotesScreen from '@/components/notes/NotesScreen';
import {
  deleteNote, resolveNoteOwner, saveNote, setNotePinned, subscribeNotes,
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
      unsub = subscribeNotes(
        o,
        (items) => { if (live) { setNotes(items); setLoading(false); } },
        (e) => {
          console.error('[notes]', e);
          if (live) { setError('노트를 불러오지 못했어요.'); setLoading(false); }
        },
      );
    })();
    return () => { live = false; unsub(); };
  }, [attempt]);

  const need = useCallback((): NoteOwner => {
    if (!owner) throw new Error('no_owner');
    return owner;
  }, [owner]);

  const back = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push('/');
  }, [router]);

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
        onBack={back}
        onRetry={() => setAttempt((n) => n + 1)}
        onSave={(draft: NoteDraft) => saveNote(need(), draft)}
        onTogglePin={(id, pinned) => setNotePinned(need(), id, pinned)}
        onDelete={(id) => deleteNote(need(), id)}
      />
    </div>
  );
}
