'use client';
/**
 * 꼼톡 숨은 말 효과 설정 — 읽기(실시간)·저장. 목록·확률 계산은 lib/chatFxRules.
 * ⭐ 목록·스위치·확률 막대는 우댕 설정에만 보인다(꼼이에겐 숨은 효과라) — settings/page.tsx·settings/chat-fx/page.tsx 가 me 로 거른다.
 * ⭐ 바꾸면 **두 폰 모두** 그대로 따른다 — 효과는 두 폰이 같이 보는 것이라 한쪽만 다르면 어긋난다.
 *    Firestore `appPrefs/chatFx` 문서 하나 { off: 끈 효과 id[], pct: { 'laugh': 50, 'laugh:one': 20, … } }.
 *    새 효과·새 단어는 저장값이 없으니 저절로 켜짐·100%.
 * ⚠️ 연습 모드(?practice=1)에선 서버에 안 적는다(검수자가 진짜 설정을 바꾸면 안 된다). 시연 모드는 settleDemoWrite, 기기 사본도 안 남긴다.
 */
import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isPractice } from './practice';
import { isDemo, settleDemoWrite } from './demo';
import { EMPTY_FX_PREFS, parseFxPrefs, serializeFxPrefs, type ChatFxPrefs } from './chatFxRules';

export * from './chatFxRules';

const REF = () => doc(db, 'appPrefs', 'chatFx');
const CACHE = 'kkom-chatfx';

function readCache(): ChatFxPrefs {
  if (typeof window === 'undefined' || isDemo()) return EMPTY_FX_PREFS;
  try { const raw = localStorage.getItem(CACHE); return raw ? parseFxPrefs(JSON.parse(raw)) : EMPTY_FX_PREFS; } catch { return EMPTY_FX_PREFS; }
}
function writeCache(p: ChatFxPrefs) {
  if (isDemo()) return;   // 시연 모드 값이 진짜 기기 사본에 남지 않게
  try { localStorage.setItem(CACHE, JSON.stringify(serializeFxPrefs(p))); } catch { /* 저장이 막힌 기기 — 없어도 된다 */ }
}

/** 숨은 말 효과 설정(실시간). 채팅은 효과를 고를 때 ref 로 읽는다(효과 useEffect 를 다시 돌리지 않게). */
export function useChatFx(): { prefs: ChatFxPrefs; prefsRef: React.MutableRefObject<ChatFxPrefs> } {
  const [prefs, setPrefs] = useState<ChatFxPrefs>(readCache);
  const prefsRef = useRef(prefs);
  useEffect(() => {
    const un = onSnapshot(REF(), (snap) => {
      const next = parseFxPrefs(snap.data());
      prefsRef.current = next; setPrefs(next); writeCache(next);
    }, () => { /* 못 읽으면 기기 사본 그대로 — 모두 켬·100% 가 기본 */ });
    return un;
  }, []);
  return { prefs, prefsRef };
}

/** 설정 통째로 저장 — 실패하면 false. 문서엔 이 칸들뿐이라 덮어쓴다(단어 확률 「되돌리기」가 칸을 지울 수 있게). */
export async function saveChatFx(next: ChatFxPrefs, by: string): Promise<boolean> {
  if (isPractice()) return true;
  try {
    await settleDemoWrite(setDoc(REF(), { ...serializeFxPrefs(next), updatedAt: Date.now(), by }));
    writeCache(next);
    return true;
  } catch { return false; }
}
