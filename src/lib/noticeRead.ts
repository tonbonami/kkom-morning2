// 공지 읽음 기억 — 사이담 lib/hints.ts useHintsClosed 를 꼼모닝 식으로(계정 uid 대신 userPrefs/{udaeng|kkomi}).
//   · 기기(localStorage 'kkom-notice-read:{id}') + Firestore userPrefs/{key}.noticesRead.{id} 둘 다 — 폰을 바꿔도 남는다.
//   · 홈 카드 ✕ 와 설정 › 공지에서 펼친 것이 **같은 기억**이다(여기서 읽으면 홈에도 다시 안 뜬다).
//   · 시연·연습 모드는 서버에 안 쓴다(기기에만).
'use client';
import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isDemo } from './demo';
import { isPractice } from './practice';

const LS = 'kkom-notice-read:';
const keyOf = (me: string) => (me === '우댕' ? 'udaeng' : me === '꼼이' ? 'kkomi' : '');

function localRead(id: string): boolean {
  try { return localStorage.getItem(LS + id) === '1'; } catch { return false; }
}

export function useNoticesRead(me: string, ids: string[]): [Record<string, boolean>, (id: string) => void] {
  const sig = ids.join('|');
  const [read, setRead] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const ks = sig ? sig.split('|') : [];
    const local: Record<string, boolean> = {};
    for (const k of ks) if (localRead(k)) local[k] = true;
    setRead(local);
    const key = keyOf(me);
    if (!key || isDemo()) return;
    let alive = true;
    getDoc(doc(db, 'userPrefs', key)).then((s) => {
      if (!alive) return;
      const m = (s.data()?.noticesRead ?? {}) as Record<string, boolean>;
      const next = { ...local };
      for (const k of ks) if (m[k]) { next[k] = true; try { localStorage.setItem(LS + k, '1'); } catch { /* 막힌 기기 */ } }
      setRead(next);
    }).catch(() => { /* 못 읽으면 기기 기억만 */ });
    return () => { alive = false; };
  }, [sig, me]);

  const markRead = (id: string) => {
    setRead((r) => (r[id] ? r : { ...r, [id]: true }));
    try { localStorage.setItem(LS + id, '1'); } catch { /* 막힌 기기 */ }
    const key = keyOf(me);
    if (!key || isDemo() || isPractice()) return;
    // ⚠️ 못 써도 조용히 — 이 기기에선 이미 읽음. 다른 폰에서 한 번 더 볼 뿐.
    void setDoc(doc(db, 'userPrefs', key), { noticesRead: { [id]: true } }, { merge: true }).catch(() => {});
  };
  return [read, markRead];
}
