'use client';
/**
 * 이모티콘 서랍 설정 — **어느 팩을 서랍에 띄울지**, **입력할 때 추천을 받을지**, **탭 순서.**
 * 사이담 src/lib/emoPrefs.ts(02ac86b·8011711·3dd9b2b)를 꼼모닝으로 옮김.
 *
 * 우댕 2026-11-17: 「Saidam의 이모티콘 설정 기능 꼼모닝에도 그대로 이식해줘. 그리고 카톡처럼 탭을 꾹 눌러서
 *   좌우로 이동시켜서 자주 사용하는 거 앞으로 끌어오는 거 가능하도록.」
 *
 * ⭐ **숨김은 「고르는 자리」에서만 뺀다** — 꼼톡 서랍·찾기·추천(입력칸 그림)·짝 답장·★·자주·최근, 편지 큰 이모티콘 서랍·미니 서랍.
 *    ⚠️⚠️ 받은 이모티콘, 예전에 보낸 이모티콘, 글 속 `(사랑해)` 그림은 **절대 안 바뀐다.** 글 속 미니는 볼 때마다 그림이 되므로
 *    renderRich·splitMini 는 이 설정을 보지 않는다(보게 하면 지난 대화가 글자로 바뀐다).
 * ⭐ 사람마다 Firestore `userPrefs/{udaeng|kkomi}.emoticonPrefs` — 폰을 바꿔도 따라온다. ★·최근은 기기 저장(사용 기록)이지만 이건 환경설정.
 * ⭐ **숨긴 팩 id 만 적는다** → 새로 나온 팩은 저절로 보인다. 순서도 옮긴 id 만 — 목록에 없는 새 팩은 **원래 자리에** 끼워 들어간다.
 * ⚠️ ★·자주·최근 **기록은 지우지 않는다** — 화면에서만 빠지고, 다시 표시하면 돌아온다.
 * ⚠️ 연습 모드(?practice=1)에서는 서버에 안 적는다 — 검수자가 누른 것이 진짜 설정을 바꾸면 안 된다(화면에서만 바뀜).
 * 팩 id 는 꼼톡 서랍 탭 id(ChatPanel 의 StickerMode, 'recent' 제외). 편지 팩은 LETTER_SET_TO_PACK 으로 맞춘다.
 */
import { useCallback, useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isPractice } from './practice';

export interface EmoPrefs {
  hiddenSetIds: string[];
  suggestionsEnabled: boolean;
  /** 사용자가 정한 탭 순서(팩 id). 비어 있으면 기본 순서. */
  order: string[];
}
export const EMO_PREFS_DEFAULT: EmoPrefs = { hiddenSetIds: [], suggestionsEnabled: true, order: [] };
const MAX = 60;

/** 편지 큰 이모티콘 팩 id → 꼼톡 서랍 팩 id. 여기 없는 편지 팩(사랑 빠샤)은 꼼톡에 없어서 관리 대상이 아니다(늘 보임). */
export const LETTER_SET_TO_PACK: Record<string, string> = {
  kkom_anim: 'gif', kkom_sai: 'maltipoo', kkom_office: 'office', kkul: 'kkul', kkul_anim: 'kkulgif', kkul_glasses: 'kkulg', uri: 'uri', winter: 'winter', pochacco: 'pochacco',
};

const PERSON_KEY: Record<string, string> = { '우댕': 'udaeng', '꼼이': 'kkomi' };

/**
 * 꼼톡 서랍의 팩 탭(「최근·자주」 빼고) — 관리 화면 목록이자 서랍 탭의 기본. 꼼톡(ChatPanel)도 이걸 쓴다.
 * 순서 = 원래 탭 순서(꿀됑·꿀됑 움짤·우리가 끝인 건 우댕 지시). 실제 기본 순서는 defaultPacks(me) — 내 캐릭터 팩이 앞.
 */
// face = 탭 전용 얼굴 아이콘(글자 없이 얼굴만 잘라 둠, public/emo/tabs — 우댕 「탭 너무 작아서 뭐가 뭔지 모르겠다」
//   → GPT 회의(2026-11-29): 탭 크기 그대로, 통째 스티커 28px 대신 얼굴 36px + 움짤 ▶·미니 ✦ 배지). thumb 는 관리 화면·예전 자리용.
// short = 탭 아이콘 밑 이름(B안 2026-12-03 — Aside 「탭에 이름이 없고 꼼이 탭 아이콘 4개가 다 흰 털 얼굴」). name = 관리 화면·읽어 주기용 전체 이름.
// 「기분」 탭은 서랍에서 뺐다(미니 1~12와 같은 그림 · 꿀됑 얼굴 12장 중 10장이 45일 0번) — 기분 얼굴은 「오늘의 기분」에만.
export const CHAT_PACKS = [
  { id: 'gif',      name: '꼼이 움짤',      short: '꼼이 움짤', thumb: '/emo/sai-anim/love-still.png', face: '/emo/tabs/gif.webp', badge: 'play' as const },
  { id: 'maltipoo', name: '꼼이',           short: '꼼이',     thumb: '/emo/sai/kkk.webp', face: '/emo/tabs/maltipoo.webp' },
  { id: 'office',   name: '직장인 꼼이',    short: '직장인',   thumb: '/emo/kkom/office/k04-salryeojwo.webp', face: '/emo/tabs/office.webp' }, // 찍찍이 출근길 꼼이 16종(2026-11-26 전면 교체)
  { id: 'mini',     name: '글 속 미니',     short: '글속미니', thumb: '/emo/saidami/love.webp', face: '/emo/tabs/mini.webp', badge: 'sparkle' as const },
  { id: 'kkul',     name: '꿀됑',           short: '꿀됑',     thumb: '/emo/kkuldaeng/01-ggomsyun.webp', face: '/emo/tabs/kkul.webp' },
  { id: 'kkulgif',  name: '꿀됑·우리 움짤', short: '꿀됑 움짤', thumb: '/emo/sai-anim/kkul-euak-still.png', face: '/emo/tabs/kkulgif.webp', badge: 'play' as const },  // 16장 중 8장이 커플이라 이름에 「우리」
  { id: 'kkulg',    name: '안경 꿀됑',      short: '안경꿀됑', thumb: '/emo/kkuldaeng/glasses/g01-algesseo.webp', face: '/emo/tabs/kkulg.webp' }, // 안경 쓴 지적인 꿀됑 12종(2026-11-25)
  { id: 'uri',      name: '우리',           short: '우리',     thumb: '/emo/uri/03-love.webp', face: '/emo/tabs/uri.webp' },               // 꿀됑+꼼이 커플(혼자 탭에 섞였던 커플 그림도 여기로 — lib/emoDrawer MOVE_TO_URI)
  { id: 'winter',   name: '겨울',           short: '겨울',     thumb: '/emo/winter/w02-santa.webp', face: '/emo/tabs/winter.webp' },   // 계절 탭 — 12/1~1/15 만 앞(넷째)
  { id: 'pochacco', name: '포차코',         short: '포차코',   thumb: '/pochacco_couple/love.png', face: '/emo/tabs/couple.webp' },   // 우댕·꼼이·커플 포차코를 한 탭에(소제목 셋) — 우댕 「없애지는 말고 한 탭에 다 모아서」 2026-11-29
] as const;
export type ChatPackId = (typeof CHAT_PACKS)[number]['id'];
/** 포차코(산리오) 그림 팩 — 시연 모드(공모전 영상)에선 서랍·관리 화면에서 뺀다. */
export const POCHACCO_PACKS: string[] = ['pochacco', 'dang', 'kkom', 'couple'];   // 'pochacco' = 한 탭(11/29~), 셋은 그 안 그림의 mode
/** 내 캐릭터 팩 — 우댕은 꿀됑·꿀됑 움짤·안경 꿀됑, 꼼이는 꼼이 움짤·꼼이·직장인 꼼이·미니. 추천 가산점·상황 탭 순서에 쓴다. */
//   ⚠️ 꼼이 정지 그림(말티푸 38장)이 빠져 있어 추천에서 꼼이 그림이 앞으로 안 왔다(GPT 회의 2026-11-30) → 둘째 자리에.
export const OWN_PACKS: Record<string, ChatPackId[]> = { '우댕': ['kkul', 'kkulgif', 'kkulg'], '꼼이': ['gif', 'maltipoo', 'office', 'mini'] };
/** 기본 탭 순서(B안) — **사람마다 최근 45일 많이 보낸 순**(2026-12-03 꼼톡 집계). 사용자가 끌어 옮긴 순서(withOrder)는 이 위에 입힌다.
 *  우댕도 꼼이 그림을 많이 보내서(움짤) 「내 캐릭터 먼저」보다 실제 쓴 순이 맞다. */
const TAB_ORDER: Record<string, ChatPackId[]> = {
  '우댕': ['kkul', 'kkulgif', 'gif', 'maltipoo', 'pochacco', 'uri', 'office', 'kkulg', 'mini'],
  '꼼이': ['gif', 'maltipoo', 'uri', 'pochacco', 'kkul', 'kkulgif', 'office', 'mini', 'kkulg'],
};
const TAB_ORDER_ALL: ChatPackId[] = ['kkul', 'gif', 'maltipoo', 'uri', 'pochacco', 'kkulgif', 'office', 'mini', 'kkulg'];
/** 겨울(계절) 탭은 12/1~1/15 동안만 넷째 자리, 그 밖엔 맨 끝. */
export function winterSeason(now = new Date()): boolean {
  const m = now.getMonth() + 1, d = now.getDate();
  return m === 12 || (m === 1 && d <= 15);
}
export type PackTab = { id: ChatPackId; name: string; short: string; thumb: string; face?: string; badge?: 'play' | 'sparkle' };
export function defaultPacks(me: string, now = new Date()): PackTab[] {
  const order: ChatPackId[] = [...(TAB_ORDER[me] ?? TAB_ORDER_ALL)];
  if (winterSeason(now)) order.splice(3, 0, 'winter'); else order.push('winter');
  const rank = (id: ChatPackId) => { const i = order.indexOf(id); return i >= 0 ? i : 100 + CHAT_PACKS.findIndex((t) => t.id === id); };
  return [...CHAT_PACKS].sort((a, b) => rank(a.id) - rank(b.id));
}

function parse(raw: unknown): EmoPrefs {
  const r = (raw ?? {}) as { hiddenSetIds?: unknown; suggestionsEnabled?: unknown; tabOrder?: unknown };
  const strs = (v: unknown) => (Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length <= 40))].slice(0, MAX)
    : []);
  // ⚠️ 탭 순서는 B안(2026-12-03)부터 `tabOrder` 칸 — 예전 `order`(옛 탭 구조 dang·kkom·couple·basic 이 섞인 값, 둘 다 저장돼 있었음)는
  //   읽지 않아서 새 기본 순서(사람별 많이 쓴 순)에서 다시 시작한다. 옛 칸은 지우지 않고 그대로 둔다.
  return { hiddenSetIds: strs(r.hiddenSetIds), suggestionsEnabled: r.suggestionsEnabled !== false, order: strs(r.tabOrder) };
}
/** Firestore·기기 사본에 적는 모양 — 메모리의 order 는 `tabOrder` 칸으로. */
const serialize = (p: EmoPrefs) => ({ hiddenSetIds: p.hiddenSetIds, suggestionsEnabled: p.suggestionsEnabled, tabOrder: p.order });

/** 첫 그림에서 숨긴 팩이 잠깐 떴다 사라지지 않게, 마지막 값을 기기에도 적어 둔다. */
const ckey = (who: string) => `kkom-emo-prefs:${who}`;
function readCache(who: string): EmoPrefs | null {
  try { const raw = localStorage.getItem(ckey(who)); return raw ? parse(JSON.parse(raw)) : null; } catch { return null; }
}
function writeCache(who: string, p: EmoPrefs) {
  try { localStorage.setItem(ckey(who), JSON.stringify(serialize(p))); } catch { /* 저장이 막힌 기기 — 없어도 된다 */ }
}

/** 숨긴 팩을 뺀 목록. 서랍·추천·★ 가 전부 이 결과를 쓴다. */
export function withoutHidden<T extends { id: string }>(sets: T[], prefs: EmoPrefs): T[] {
  if (!prefs.hiddenSetIds.length) return sets;
  return sets.filter((s) => !prefs.hiddenSetIds.includes(s.id));
}

/**
 * 사용자 순서를 입힌다. 순서 목록에 있는 팩끼리는 그 순서로, **없는 팩(새 팩)은 기본 자리 그대로.**
 * 예) 기본 [a b c d], 순서 [c a] → [c b a d] — a·c 가 차지하던 자리(0·2)에 c·a 가 들어간다.
 */
export function withOrder<T extends { id: string }>(sets: T[], prefs: EmoPrefs): T[] {
  if (!prefs.order.length) return sets;
  const rank = new Map(prefs.order.map((id, i) => [id, i]));
  const ordered = sets.filter((s) => rank.has(s.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  let k = 0;
  return sets.map((s) => (rank.has(s.id) ? ordered[k++] : s));
}

export function useEmoPrefs(me: string): {
  prefs: EmoPrefs;
  /** 이 팩을 서랍에 띄울지. 저장에 실패하면 false 를 돌려주고 화면을 되돌린다. */
  setShown: (setId: string, shown: boolean) => Promise<boolean>;
  setSuggestions: (on: boolean) => Promise<boolean>;
  /** 탭 순서를 저장한다. 보이는 팩 id 를 새 순서대로. 숨긴 팩은 예전 순서 뒤에 붙여 기억해 둔다. */
  setOrder: (visibleIds: string[]) => Promise<boolean>;
  resetOrder: () => Promise<boolean>;
} {
  const key = PERSON_KEY[me] ?? '';
  const [prefs, setPrefs] = useState<EmoPrefs>(EMO_PREFS_DEFAULT);

  useEffect(() => {
    if (!key) { setPrefs(EMO_PREFS_DEFAULT); return; }
    const cached = readCache(key);
    if (cached) setPrefs(cached);
    if (isPractice()) return;           // 연습 모드 — 기기 사본만 보고, 서버 값을 따라 바꾸지 않는다
    return onSnapshot(doc(db, 'userPrefs', key), (s) => {
      const p = parse(s.data()?.emoticonPrefs);
      setPrefs(p);
      writeCache(key, p);
    }, () => { /* 못 읽으면 기기에 적힌 값(또는 기본값)으로 둔다 */ });
  }, [key]);

  const save = useCallback(async (next: EmoPrefs, prev: EmoPrefs): Promise<boolean> => {
    if (!key) return false;
    setPrefs(next);            // 먼저 그린다 — 스위치가 늦게 따라오면 두 번 누르게 된다
    if (isPractice()) return true;
    try {
      await setDoc(doc(db, 'userPrefs', key), { emoticonPrefs: serialize(next) }, { merge: true });
      writeCache(key, next);
      return true;
    } catch {
      setPrefs(prev);
      return false;
    }
  }, [key]);

  const setShown = useCallback((setId: string, shown: boolean) => {
    const ids = prefs.hiddenSetIds.filter((x) => x !== setId);
    if (!shown) ids.push(setId);
    return save({ ...prefs, hiddenSetIds: ids.slice(0, MAX) }, prefs);
  }, [prefs, save]);

  const setSuggestions = useCallback(
    (on: boolean) => save({ ...prefs, suggestionsEnabled: on }, prefs), [prefs, save]);

  const setOrder = useCallback((visibleIds: string[]) => {
    const rest = prefs.order.filter((id) => !visibleIds.includes(id));
    return save({ ...prefs, order: [...visibleIds, ...rest].slice(0, MAX) }, prefs);
  }, [prefs, save]);

  const resetOrder = useCallback(() => save({ ...prefs, order: [] }, prefs), [prefs, save]);

  return { prefs, setShown, setSuggestions, setOrder, resetOrder };
}
