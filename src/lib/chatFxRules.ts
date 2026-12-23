/**
 * 꼼톡 숨은 말 효과 — 목록·단어 묶음·뜨는 확률 계산(꼼모닝만, 화면·서버 없는 순수 함수 → chatFxRules.test.ts).
 *   우댕 2026-12-19 「이 숨은말 효과 나는 설정에서 다 볼 수 있게 해줘. 그리고 숨은말 효과마다 효과를 켜고 끌 수 있게 해줘. 나만.」
 *   「이 효과 뜨는거 퍼센티지도 내가 게이지막대 같은걸로 줄이고 늘일 수 있게 해줘.」「그런데 단어마다 가능해?」
 * ⭐ 어떤 말이 어떤 효과인지는 원래 규칙(lib/chatEffect effectFor·chatArrive·chatPeek·chatXmasGift) 그대로 — 여기 단어 묶음은
 *    「그 효과가 뜬 말이 어느 단어였나」를 가려 확률을 고르는 데만 쓴다. 묶음은 위에서부터 먼저 맞는 하나, 맨 끝은 나머지 전부.
 * ⭐ 확률은 메시지 id 로 정해서 **두 폰이 같은 결과**를 본다(한쪽만 뜨는 일 없음).
 * ⭐ 확률에서 빠진(또는 끈) 효과가 꼼모닝 전용(달려오기·선물·빼꼼)이면 다음 효과로 넘어간다 — 「꼼이야ㅋㅋ」가 달려오기에서 빠지면 웃음.
 * 새 숨은 효과를 만들면 CHAT_FX 에 한 줄 더하고, ChatPanel 고르는 곳에서 chatFxFires 로 거른다.
 */
import { laughLevel } from './chatEffect';
import { arriveFor } from './chatArrive';
import { sulkFor } from './chatSulk';
import { excitedFor } from './chatExcited';
import { puppyFor } from './chatPuppy';

export type ChatFxId =
  | 'arrive' | 'ppaekkom' | 'hug' | 'pat' | 'cute' | 'miss' | 'sulk' | 'excited' | 'puppy' | 'hehe' | 'tickle' | 'dori' | 'cold' | 'snowman' | 'tteok' | 'peekaboo' | 'love' | 'kiss' | 'laugh' | 'party' | 'xmas' | 'xmasGift' | 'snow' | 'rain';

export interface ChatFxWord {
  key: string;
  /** 설정에 보이는 이름 */
  label: string;
  test: (text: string) => boolean;
}

export interface ChatFxInfo {
  id: ChatFxId;
  name: string;
  /** 단어 묶음 — 위에서부터 먼저 맞는 하나. 맨 끝은 늘 맞는 「나머지」. */
  words: ChatFxWord[];
  /** 무엇이 나오나(한두 문장) */
  scene: string;
  /** 언제부터 — 날짜로 열리는 효과 */
  note?: string;
}

const any = () => true;
const re = (r: RegExp) => (t: string) => r.test(t);
const ARRIVE_CALL = /^\s*(?:꿀됑아|꿀댕아|꼼돌아|꼼이야|꼬미야|꼼슌아|꼼순아|꼼아)/;
const hasK = (t: string) => /ㅋ|ㅎ/.test(t);

/** 꼼톡 숨은 말 효과 전부 — 위에서부터 먼저 맞는 효과 하나가 뜬다(ChatPanel 순서와 같게). */
export const CHAT_FX: ChatFxInfo[] = [
  { id: 'arrive', name: '꿀됑온다 · 꼼이야',
    scene: '부른 캐릭터가 저 멀리서 달려와 화면에 코를 콩 박고 주르륵 미끄러져요(꼼이는 톡톡 두드려요).',
    words: [
      { key: 'kkulCome', label: '꿀됑온다 · 꿀댕와', test: (t) => arriveFor(t) === 'kkul' && !ARRIVE_CALL.test(t) },
      { key: 'kkulCall', label: '꿀댕아 · 꼼돌아', test: (t) => arriveFor(t) === 'kkul' },
      { key: 'kkomiCome', label: '꼼이온다 · 꼼이와', test: (t) => arriveFor(t) === 'kkomi' && !ARRIVE_CALL.test(t) },
      { key: 'kkomiCall', label: '꼼이야 · 꼼아 · 꼼슌아 · 꼬미야', test: any },
    ] },
  { id: 'xmasGift', name: '크리스마스 선물 열기', note: '12/22부터',
    scene: '트리 옆에서 꿀됑·꼼이가 선물 상자를 열어요.',
    words: [
      { key: 'merry', label: '메리 크리스마스', test: re(/메리\s?크리스마스/) },
      { key: 'xmas', label: '크리스마스(그 말 하나)', test: any },
    ] },
  { id: 'ppaekkom', name: '빼꼼 · 뭐해?',
    scene: '보낸 사람 캐릭터가 문 뒤·커튼 틈·상자 안 중 한 곳에서 몰래 내다보고 물음표 띄우고 쏙 숨어요.',
    words: [
      { key: 'ppaek', label: '빼꼼', test: re(/[빼뺴]+[애에]*꼼/) },
      { key: 'mwohae', label: '뭐해? · 모해 · 꼼이야 뭐해?', test: any },
    ] },
  { id: 'hug', name: '안아 줘',
    scene: '보낸 사람 캐릭터가 팔 벌리고 기다리면 상대가 화면 밖에서 달려와 꼬옥 — 너무 세게 안아 둘이 찌부, 포근한 김이 몽글.',
    words: [
      { key: 'mini', label: '(안아줘) 미니 이모티콘', test: re(/\(안아줘\)/) },
      { key: 'tight', label: '꼬옥 안아줘 · 꽉 안아줘', test: re(/(꼬+옥|꼭|꽉)\s?안아/) },
      { key: 'please', label: '안아줘 · 안아주세용', test: any },
    ] },
  { id: 'pat', name: '쓰담쓰담',
    scene: '받는 사람 캐릭터가 까치발로 정수리를 내밀면 보낸 사람의 큰 앞발이 위에서 내려와 쓰담쓰담 — 행복해서 납작해졌다가 「더 해 줘」 고개를 꾹꾹.',
    words: [
      { key: 'sseudam', label: '쓰담쓰담 · 쓰담', test: re(/쓰담/) },
      { key: 'todak', label: '토닥토닥', test: re(/토닥/) },
      { key: 'please', label: '쓰다듬어 줘', test: any },
    ] },
  { id: 'cute', name: '귀여워',
    scene: '받는 사람 캐릭터가 얌전히 앉아 새침하면 보낸 사람 앞발 둘이 양옆에서 볼을 잡고 쭉쭉 — 놓으면 띠용, 어리둥절 갸웃.',
    note: '「나 귀여워?」처럼 자기 자랑엔 안 떠요.',
    words: [
      { key: 'very', label: '너무 귀여워 · 진짜 귀여워', test: re(/(너무|넘|진짜|완전|왜\s?이렇게)\s?귀/) },
      { key: 'cute', label: '귀여워 · 귀엽다 · 귀요미', test: any },
    ] },
  { id: 'miss', name: '보고 싶어',
    scene: '보낸 사람 캐릭터가 까치발로 먼 곳을 보다가 하트 구름에 몸이 풍선처럼 부풀어 둥실 — 천장에 머리 콩, 매달려 대롱대롱.',
    note: '「그 영화 보고 싶어」처럼 볼 것이 앞에 오면 안 떠요.',
    words: [
      { key: 'metoo', label: '나도 보고싶어', test: re(/나도/) },
      { key: 'very', label: '너무 · 많이 · 벌써 보고싶어', test: re(/너무|넘|많이|마니|벌써|진짜|완전|엄청/) },
      { key: 'miss', label: '보고싶어 · 보고파', test: any },
    ] },
  { id: 'sulk', name: '삐짐 구조 신호',
    scene: '보낸 사람 캐릭터가 삐짐은 등 홱 · 화남은 볼 빵빵 김 뿜뿜 · 속상은 축 처지고 — 등 돌린 채 작은 빨간 깃발로 「달래 줘」 살랑, 더 크게 흔들다 들킨 듯 쏙.',
    note: '「화났어?」처럼 묻는 말엔 안 떠요.',
    words: [
      { key: 'sad', label: '속상해 · 서운해', test: (t) => sulkFor(t) === 'sad' },
      { key: 'angry', label: '화났어', test: (t) => sulkFor(t) === 'angry' },
      { key: 'sulk', label: '삐졌어 · 흥', test: any },
    ] },
  { id: 'excited', name: '신나',
    scene: '보낸 사람 캐릭터가 발을 동동 구르다 제자리에서 빙글빙글 — 멈추려다 한 바퀴 더 돌고 꽈당, 머리 위에 별이 뱅뱅.',
    note: '「신나는 노래」「신나게 놀았어」처럼 뒤에 말이 붙으면 안 떠요.',
    words: [
      { key: 'very', label: '너무 · 완전 · 야호 신나', test: (t) => excitedFor(t) && /너무|넘|완전|진짜|엄청|야호|앗싸|아싸|오예|얏호/.test(t) },
      { key: 'excited', label: '신나 · 신난다 · 신났어', test: any },
    ] },
  { id: 'puppy', name: '우리 강아지',
    scene: '누가 보내든 꼼이가 나와 귀 쫑긋 — 꼬리 살랑살랑이 점점 빨라져 프로펠러처럼 빙빙, 몸이 붕 떴다가 사뿐 내려와 헥헥.',
    note: '「옆집 강아지」「강아지 영상 봐」처럼 진짜 강아지 얘기엔 안 떠요.',
    words: [
      { key: 'call', label: '강아지야', test: (t) => puppyFor(t) && /강아지+야|강아지+양|강쥐+야|강아쥐+야|강아지+얌/.test(t) },
      { key: 'ours', label: '우리 강아지 · 우쭈쭈 강아지', test: any },
    ] },
  { id: 'hehe', name: '헤헤',
    scene: '보낸 사람 캐릭터가 두 손으로 입 가리고 키득키득, 볼이 분홍으로 번지고 — 몸을 배배 꼬다 부끄러워 화면 아래로 쏙.',
    note: '「헤헤 그래서 말인데…」처럼 뒤에 할 말이 붙으면 안 떠요. 「헤」 하나도 안 떠요.',
    words: [
      { key: 'hehe', label: '헤헤 · 헤헷 · 헤헤헤', test: any },
    ] },
  { id: 'tickle', name: '간질간질',
    scene: '분홍 깃털이 발바닥으로 살랑 — 불안하게 내려다보다 벌러덩 데굴데굴 깔깔, 깃털이 멈춰도 눈만 이리저리 굴리며 경계. 말에 부른 이름이 있으면 그 캐릭터, 없으면 보낸 사람.',
    note: '「목이 간질간질해」「간지러워」처럼 몸이 근질거린다는 말엔 안 떠요.',
    words: [
      { key: 'tickle', label: '간질간질 · 간지럼 · 간지럽지', test: any },
    ] },
  { id: 'dori', name: '도리도리',
    scene: '보낸 사람 캐릭터가 턱 괴고 잠깐 고민 — 고개를 좌우로 아주 빠르게 도리도리(귀·더듬이 휘날림), 휘청휘청하다 어지러워 털썩, 머리 위 별 빙빙.',
    note: '「도리도리」「아니지롱」「싫지롱」「안 돼용」처럼 장난스러운 말에만 떠요. 그냥 「싫어」「안 돼」·「도리어」엔 안 떠요.',
    words: [
      { key: 'dori', label: '도리도리 · 아니지롱 · 싫지롱 · 안 돼용', test: any },
    ] },
  { id: 'cold', name: '추워',
    scene: '찬바람이 휙, 눈송이가 내리면 보낸 사람 캐릭터가 덜덜 떨며 올라와요 — 꼼이는 날씨 카드의 귀마개 꼼이, 꿀됑은 패딩·방울모자·목도리로 완전 무장. 입김 호오 두 번, 웅크렸다 쏙.',
    note: '「추워」「너무 추워」「추워 죽겠어」「손 시려」 같은 한마디에만 떠요. 「추워?」「안 추워」·「추워서 오늘 집에 있을게」엔 안 떠요.',
    words: [
      { key: 'cold', label: '추워 · 춥다 · 얼어 죽겠어 · 손 시려', test: any },
    ] },
  { id: 'snowman', name: '눈사람', note: '12/23부터',
    scene: '꼼이가 눈사람에 분홍 코를 꾹 → 눈사람이 꿀됑 얼굴로 변신 → 꿀됑 깜짝(더듬이 띠용) → 멍한 얼굴로 따라 하고, 꼼이는 키득키득(움짤 한 편).',
    words: [
      { key: 'snowman', label: '눈사람이 들어간 말', test: any },
    ] },
  { id: 'tteok', name: '역시 우리 · 찰떡', note: '12/23부터 · 「역시 우리 꼼이」처럼 다른 걸 가리키면 안 떠요.',
    scene: '둘이 볼을 맞대다 떡처럼 쩍 붙고 → 떼려니 쭉 늘어났다 뚝 → 다시 착 붙어 콩가루 폴폴, 둘이 깔깔(움짤 한 편).',
    words: [
      { key: 'ours', label: '역시 우리 · 역시 우리야 · 역시 우린', test: re(/역시\s?우리|역시\s?우린/) },
      { key: 'tteok', label: '찰떡 · 찰떡궁합 · 천생연분', test: any },
    ] },
  { id: 'love', name: '사랑해', scene: '꽃잎이 흩날려 내려와요.',
    words: [
      { key: 'saranghae', label: '사랑해 · 사랑행', test: re(/사랑해|사랑행/) },
      { key: 'love', label: '러브', test: re(/러브/) },
      { key: 'heart', label: '하트 · ❤️ 💕', test: any },
    ] },
  { id: 'party', name: '축하', scene: '색종이가 흩날려요.',
    words: [
      { key: 'chukha', label: '축하', test: re(/축하/) },
      { key: 'birthday', label: '생일 · 생축', test: re(/생일|생축/) },
      { key: 'emoji', label: '🎉 🎊', test: any },
    ] },
  { id: 'xmas', name: '크리스마스', scene: '산타 꿀됑·루돌프 꼼이·눈사람·트리 중 하나가 툭 튀어나와요.',
    words: [
      { key: 'xmas', label: '크리스마스 · 성탄절', test: re(/크리스마스|성탄절/) },
      { key: 'santa', label: '산타', test: re(/산타/) },
      { key: 'rudolph', label: '루돌프', test: re(/루돌프/) },
      { key: 'emoji', label: '🎄 🎅', test: any },
    ] },
  { id: 'snow', name: '눈', scene: '눈송이가 내리고, 눈덩이가 날아와 화면에 퍽 붙었다 미끄러져요.',
    words: [
      { key: 'snowman', label: '눈싸움 · 눈덩이 · 눈사람(눈사람 효과를 끄면)', test: re(/눈사람|눈싸움|눈덩이/) },
      { key: 'first', label: '첫눈 · 함박눈 · 폭설', test: re(/첫눈|함박눈|폭설/) },
      { key: 'winter', label: '겨울', test: re(/겨울/) },
      { key: 'emoji', label: '❄️ ☃️', test: (t) => /❄️|☃️/.test(t) && !/눈/.test(t) },
      { key: 'falling', label: '눈 와 · 눈 온다 · 눈이 펑펑', test: any },
    ] },
  { id: 'rain', name: '비', scene: '보낸 사람 캐릭터가 10초 동안 우산 들고 빗속에서 춤춰요.',
    words: [
      { key: 'shower', label: '소나기', test: re(/소나기/) },
      { key: 'monsoon', label: '장마', test: re(/장마/) },
      { key: 'emoji', label: '☔ 🌧', test: (t) => /☔|🌧/.test(t) && !/비/.test(t) },
      { key: 'raining', label: '비 와 · 비온다 · 비가 쏟아져', test: any },
    ] },
  { id: 'kiss', name: '뽀뽀', scene: '꿀됑이 꼼이 볼에 쪽 하는 그림이 퐁 올라오고 하트가 퍼져요.',
    words: [
      { key: 'ppoppo', label: '뽀뽀', test: re(/뽀뽀/) },
      { key: 'emoji', label: '💋 😘', test: re(/💋|😘/) },
      { key: 'jjok', label: '쪽', test: any },
    ] },
  { id: 'peekaboo', name: '까꿍', scene: '보낸 사람 캐릭터가 앞발로 눈 가리고 꼼지락하다 활짝 까꿍!',
    words: [{ key: 'kkakkung', label: '까꿍 · 까꿍~ 뭐해?', test: any }] },
  { id: 'laugh', name: '웃음', scene: '꿀됑·꼼이가 양옆에서 빼꼼, 아래에서 통통, 위에서 거꾸로 나와 깔깔 웃어요(ㅋ 개수만큼 크게).',
    words: [
      { key: 'one', label: 'ㅋ · ㅎ 한 글자', test: (t) => hasK(t) && laughLevel(t) === 1 },
      { key: 'hh', label: 'ㅎㅎ (ㅋ 없이)', test: (t) => !/ㅋ/.test(t) && /ㅎ/.test(t) },
      { key: 'kk', label: 'ㅋㅋ · ㅋㅋㅋ', test: (t) => hasK(t) && laughLevel(t) === 2 },
      { key: 'kkkk', label: 'ㅋㅋㅋㅋ 넘게', test: (t) => hasK(t) && laughLevel(t) === 3 },
      { key: 'emoji', label: '😂 🤣', test: any },
    ] },
];

const FX_BY_ID = new Map(CHAT_FX.map((f) => [f.id, f]));

/** 설정 — off: 끈 효과, pct: 「효과 id」 또는 「효과 id:단어 key」 → 0~100(없으면 위 단계를 따름, 맨 위는 100). */
export interface ChatFxPrefs { off: Set<ChatFxId>; pct: Record<string, number> }
export const EMPTY_FX_PREFS: ChatFxPrefs = { off: new Set(), pct: {} };
export const wordPctKey = (id: ChatFxId, word: string) => `${id}:${word}`;

const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function parseFxPrefs(raw: unknown): ChatFxPrefs {
  const r = (raw ?? {}) as { off?: unknown; pct?: unknown };
  const off = new Set<ChatFxId>(Array.isArray(r.off) ? r.off.filter((x): x is ChatFxId => typeof x === 'string' && FX_BY_ID.has(x as ChatFxId)) : []);
  const pct: Record<string, number> = {};
  if (r.pct && typeof r.pct === 'object') {
    for (const [k, v] of Object.entries(r.pct as Record<string, unknown>)) {
      const [id, word] = k.split(':');
      const fx = FX_BY_ID.get(id as ChatFxId);
      if (!fx || typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (word !== undefined && !fx.words.some((w) => w.key === word)) continue;
      pct[k] = clampPct(v);
    }
  }
  return { off, pct };
}
export const serializeFxPrefs = (p: ChatFxPrefs) => ({ off: [...p.off], pct: p.pct });

/** 그 효과를 띄운 말이 어느 단어 묶음인지. */
export function fxWordFor(id: ChatFxId, text: string | null | undefined): ChatFxWord | null {
  const fx = FX_BY_ID.get(id);
  if (!fx) return null;
  const t = text ?? '';
  return fx.words.find((w) => w.test(t)) ?? null;
}

/** 효과 기본 확률(단어 따로 정한 게 없을 때). */
export const fxBasePct = (p: ChatFxPrefs, id: ChatFxId) => p.pct[id] ?? 100;
/** 그 단어 확률 — 따로 정했으면 그 값, 아니면 효과 기본값. */
export const fxWordPct = (p: ChatFxPrefs, id: ChatFxId, word: string) => p.pct[wordPctKey(id, word)] ?? fxBasePct(p, id);

/** 이 말에 이 효과가 뜰 확률(0~100). 끈 효과는 0. */
export function fxPctFor(p: ChatFxPrefs, id: ChatFxId, text: string | null | undefined): number {
  if (p.off.has(id)) return 0;
  const w = fxWordFor(id, text);
  return w ? fxWordPct(p, id, w.key) : fxBasePct(p, id);
}

/** 메시지 id 로 정하는 0~99 — 두 폰이 같은 값. */
export function fxRoll(seed: string, id: ChatFxId): number {
  const s = `${id}|${seed}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) % 100;
}

/** 이 메시지에 이 효과를 띄울지 — 끔·확률·단어별 확률을 다 따진다. */
export function chatFxFires(p: ChatFxPrefs, id: ChatFxId, text: string | null | undefined, seed: string): boolean {
  const pct = fxPctFor(p, id, text);
  if (pct >= 100) return true;
  if (pct <= 0) return false;
  return fxRoll(seed, id) < pct;
}
