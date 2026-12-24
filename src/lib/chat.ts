// 우리 둘 실시간 채팅 — Firestore 'messages' 컬렉션. 기록 영구 저장 + onSnapshot 실시간.
// 입력중은 RTDB(chatTyping, 휘발성), 읽음은 Firestore(chatReads), 사진은 Storage.
import { db, rtdb, storage, usingEmulator } from './firebase';
import {
  collection, addDoc, doc, setDoc, getDoc, getDocs, updateDoc, deleteField,
  query, orderBy, limit, onSnapshot, serverTimestamp, Timestamp, where, startAfter, documentId, getCountFromServer,
  runTransaction, disableNetwork, enableNetwork,
} from 'firebase/firestore';
import { ref as dbRef, set as dbSet, onValue, onDisconnect } from 'firebase/database';
import { firstUrl, youTubeId } from './links';
import { isPractice, practiceBlocked } from './practice';
import { isDemo, settleDemoWrite } from './demo';
import { ref as sRef, uploadBytes, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';

// sticker: 이모티콘 톡에 답장하면 그 그림 주소(인용에 초미니로 보이게 — 우댕 12/24 「인용되는 말이 이모티콘이라고만 떠서 뭔지 알 수 없어」).
// image: 사진 톡에 답장하면 첫 장의 작은 판 주소(우댕 12/24 「사진도 작은 미리보기로」). video: 동영상 톡이면 그 영상 주소(첫 장면을 작게).
// voice: 음성 메시지면 그 길이(초) — 인용에 🎤 파형·길이를 작게.
// link: 링크 톡이면 그 주소 — 인용에 링크 카드의 작은 그림 + 제목(우댕 12/25 「둘다 바꿔」).
// rich·at: 글 속 미니 이모티콘이 든 톡이면 토큰 그대로의 글과 보낸 시각(ms) — 인용에도 미니 그림을 작게.
//   (단어) 그림은 보낸 시각으로 판을 고르기 때문에 at 이 같이 있어야 한다. text 는 옛 앱을 위해 🐶·단어로 둔다.
export interface ReplyRef { id: string; from: string; text: string; sticker?: string; image?: string; video?: string; voice?: number; link?: string; rich?: string; at?: number }
/** 미니 토큰이 든 글을 n자 안으로 — 끝에 반쯤 잘린 토큰(「[[e:ha」「(사랑」)은 떼어 낸다. */
export function clipRich(text: string, n = 200): string {
  if (text.length <= n) return text;
  return text.slice(0, n).replace(/\[\[[^\]]*\]?$/, '').replace(/\([^()\s]*$/, '');
}
const replyPayload = (r: ReplyRef) => ({
  id: r.id, from: r.from, text: r.text.slice(0, 80),
  ...(r.sticker ? { sticker: r.sticker.slice(0, 300) } : {}),
  ...(r.image && r.image.length <= 1000 ? { image: r.image } : {}),
  ...(r.video && r.video.length <= 1000 ? { video: r.video } : {}),
  ...(typeof r.voice === 'number' && Number.isFinite(r.voice) ? { voice: Math.max(0, Math.min(3600, Math.round(r.voice))) } : {}),
  ...(r.link && r.link.length <= 1000 && /^https?:\/\//i.test(r.link) ? { link: r.link } : {}),
  ...(r.rich ? { rich: clipRich(r.rich) } : {}),
  ...(typeof r.at === 'number' && Number.isFinite(r.at) ? { at: Math.round(r.at) } : {}),
});

export interface ChatMessage {
  id: string;
  from: string;      // '우댕' | '꼼이'
  text: string;
  imageUrl?: string;
  /** 여러 장 묶어 보낸 사진(2장 이상일 때만). **imageUrl 은 늘 첫 장**이다 — 이 칸을 모르는
   *  옛 화면·홈 미리보기·알림·워치가 첫 장이라도 보여 주게 한다. */
  imageUrls?: string[];
  /** 묶음 사진마다 작은 판(512px). 말풍선 격자에 건다 — 1280px 를 열 장 걸면 무겁다. 한 장짜리·옛 메시지엔 없다. */
  imageThumbs?: string[];
  sticker?: string;  // 포차코 표정 이미지 경로 (/pochacco/face_*.png)
  audioUrl?: string; // 음성 메시지
  audioDur?: number; // 음성 길이(초)
  videoUrl?: string; // 동영상 메시지
  videoDur?: number; // 동영상 길이(초)
  replyTo?: ReplyRef; // 답장 대상
  reactions?: Record<string, string>; // userKey('udaeng'|'kkomi') → 이모지
  deleted?: boolean;
  editedAt?: Date | null;  // 수정 시각(있으면 '수정됨' 표시)
  starred?: boolean;  // 추억 보관함(별표)
  capsule?: boolean;  // 타임캡슐 (createdAt = 미래 도착 시각)
  kind?: 'calendar' | 'errand';  // calendar: 꼼모닝이 넣는 안내 카드(from '꼼모닝') — 달력 하루 전 알림 등. 가운데 작은 카드로 그린다
                                 // errand: 슈퍼 꿀됑 심부름 카드(lib/errands.ts) — 맡김(from 꼼이)·완료(from 우댕)
  errandEvent?: 'assigned' | 'done'; errandId?: string; errandTitle?: string; deadlineLabel?: string;
  calendarDate?: string; calendarEventId?: string;  // 일정 카드가 가리키는 날짜·일정(2026-11-17 뒤 카드부터) — 있으면 눌러서 그 날짜의 달력으로
  createdAt: Date | null;
  /** 내가 보냈는데 서버가 아직 안 받은 톡(Firestore 대기 중인 쓰기) — subscribeMessages(…, { pending: true }) 에서만 채운다. */
  sending?: boolean;
  /** sending 인 톡을 처음 보낸 시각(ms) — useChatMessages 가 채운다(보관함 시각 우선, 앱을 다시 켜도 이어진다). */
  sendingSince?: number;
}

function errandKind(k: unknown): ChatMessage['kind'] {
  return k === 'calendar' || k === 'errand' ? k : undefined;
}
function errandFields(d: Record<string, unknown>): Pick<ChatMessage, 'errandEvent' | 'errandId' | 'errandTitle' | 'deadlineLabel'> {
  if (d.kind !== 'errand') return {};
  return {
    errandEvent: d.errandEvent === 'done' ? 'done' : 'assigned',
    errandId: typeof d.errandId === 'string' ? d.errandId : undefined,
    errandTitle: typeof d.errandTitle === 'string' ? d.errandTitle : undefined,
    deadlineLabel: typeof d.deadlineLabel === 'string' ? d.deadlineLabel : undefined,
  };
}

/** 아직 도착 전인 타임캡슐인가 — 저장 시각이 미래라 목록 맨 끝에 온다. */
export function isSealedCapsule(m: Pick<ChatMessage, 'capsule' | 'createdAt'>, now = Date.now()): boolean {
  return m.capsule === true && m.createdAt != null && m.createdAt.getTime() > now;
}
/** 정말로 가장 최근 톡. 「마지막 톡」이 필요한 곳은 목록의 끝 대신 이걸 쓴다 —
 *  캡슐을 하나 심으면 도착하는 날까지 새 톡 점·아래로 내리기·말 효과가 멈춰 있었다(12/25). */
export function lastArrived(list: ChatMessage[]): ChatMessage | undefined {
  const now = Date.now();
  for (let i = list.length - 1; i >= 0; i--) if (!isSealedCapsule(list[i], now)) return list[i];
  return undefined;
}

// 메시지 전송 — Firestore 저장(실시간) + 상대가 접속 안 했으면 푸시(잠긴 폰).
export async function sendMessage(
  from: string, text: string, partnerOnline: boolean,
  imageUrl?: string, sticker?: string, replyTo?: ReplyRef,
  audio?: { url: string; dur: number },
  video?: { url: string; dur?: number },
): Promise<void> {
  if (isPractice()) { practiceBlocked(sticker ? (text.trim() ? `이모티콘 + 「${text.trim().slice(0, 20)}」` : '이모티콘') : imageUrl ? '사진' : audio ? '음성' : video ? '동영상' : `「${text.trim().slice(0, 20)}」`); return; }
  // 잠금화면 알림 — 항상 서버로 보내고, 서버가 받는 사람의 '최신 presence'로 판단한다
  //   (진짜 앱 보고 있으면 스킵 / 아니면 무조건 푸시).
  // ⚠️ 예전엔 여기(클라)서 partnerOnline이면 아예 안 보냈다. presence가 '지금 함께'로 오탐되면
  //    꼼이 톡이 우댕 잠금화면에 통째로 안 뜨던 원인. 이제 클라 판단에 안 맡기고 서버가 authoritative하게 결정.
  void partnerOnline;
  await queueMessage(from, text, imageUrl, sticker, replyTo, audio, video);
}

/** 에뮬레이터 시험 화면(/chat/test?emu=1&practice=1) 전용 — 연습 모드(입력 중·읽음 막음)는 켠 채, 보내기만 에뮬레이터로 간다.
 *  진짜 Firestore 에 붙어 있으면 아무것도 안 한다. 알림도 안 간다(pushFor). */
export async function sendMessageOnEmulator(from: string, text: string, sticker?: string): Promise<void> {
  if (!usingEmulator) return;
  await queueMessage(from, text, undefined, sticker);
}

async function queueMessage(
  from: string, text: string,
  imageUrl?: string, sticker?: string, replyTo?: ReplyRef,
  audio?: { url: string; dur: number },
  video?: { url: string; dur?: number },
): Promise<void> {
  const t = text.trim();
  if (!t && !imageUrl && !sticker && !audio && !video) return;
  const clipped = t.slice(0, 2000);
  const payload: Record<string, unknown> = { from, text: clipped };
  if (imageUrl) payload.imageUrl = imageUrl;
  if (sticker) payload.sticker = sticker;
  if (audio) { payload.audioUrl = audio.url; payload.audioDur = audio.dur; }
  if (video) { payload.videoUrl = video.url; if (video.dur != null) payload.videoDur = video.dur; }
  if (replyTo) payload.replyTo = replyPayload(replyTo);
  // 링크는 잠금화면에도 주소 대신 종류 라벨로.
  const linkUrl = firstUrl(clipped);
  const withLinkLabel = linkUrl
    ? (() => {
        const tag = youTubeId(linkUrl) ? '▶️ 유튜브 영상' : '🔗 링크';
        const rest = clipped.replace(/https?:\/\/[^\s<]+/gi, '').trim();
        return (rest ? `${rest} ${tag}` : tag);
      })()
    : clipped;
  const plain = withLinkLabel.replace(/\[\[e:[a-z]+\]\]/g, '🐶').slice(0, 140); // 미니 이모티콘 토큰 → 🐶
  const pushText = video ? '동영상을 보냈어 🎬'
    : audio ? '음성 메시지를 보냈어 🎤'
    : sticker ? (plain ? `${plain} 🐶` : '이모티콘을 보냈어 🐶')
    : imageUrl ? (plain || '사진을 보냈어 📷')
    : plain;
  await enqueue(from, payload, pushText);
}

// ── 못 보낸 톡 보관함(outbox) ───────────────────────────────────────────────
// 2026-12-15 사고: 7:52~7:57 꼼이 톡 여러 개가 꼼이 화면에만 떠 있다가, 7:57 앱이 새로 켜지면서 사라졌다.
//   그동안 꼼이 폰의 Firestore 실시간 연결이 조용히 끊겨(날씨 같은 보통 요청은 오갔다) 쓰기가 폰 메모리 줄에만 쌓였고,
//   우리 Firestore 는 메모리 캐시(기본값)라 앱을 다시 켜면 그 줄이 통째로 날아간다. 서버엔 한 번도 닿지 않아 되살릴 수 없었다.
//   꼼이 화면엔 그 톡들이 「1」도 시각도 없이 떠 있어서 안 간 줄 몰랐다.
// → 보내기 전에 localStorage 에 먼저 적고(문서 id 를 미리 정해 두 번 가도 한 통), 서버가 받았다고 답하면 지운다.
//   앱을 다시 켜거나 인터넷·앱으로 돌아오면 남은 것을 다시 보낸다(서버에 이미 있으면 안 보냄). 알림은 서버가 받은 뒤에만.
//   오래 안 가면 연결을 한 번 끊었다 다시 붙인다(kickFirestore) — 끊긴 줄 모르고 기다리는 연결을 깨운다.
const OUTBOX_KEY = 'kk-chat-outbox-v1';
const OUTBOX_MAX_AGE = 7 * 24 * 3600e3;   // 일주일 넘은 것은 버린다(그 사이 앱을 한 번도 안 켠 경우뿐)
/** deliverAt 이 있으면 타임캡슐 — 그 시각으로 저장하고 알림은 안 보낸다.
 *  stored = 서버는 받았고 알림만 남은 톡. 예전엔 저장되자마자 보관함에서 빼서, 그 순간 앱이 멈추면 상대 폰이 영영 안 울렸다(12/25). */
interface OutboxItem { id: string; from: string; payload: Record<string, unknown>; pushText: string; at: number; deliverAt?: number; stored?: boolean }

function readOutbox(): OutboxItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const v: unknown = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x): x is OutboxItem => !!x && typeof x.id === 'string' && typeof x.at === 'number' && !!x.payload) : [];
  } catch { return []; }
}
function writeOutbox(items: OutboxItem[]): void {
  try {
    if (items.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(items));
    else localStorage.removeItem(OUTBOX_KEY);
  } catch { /* 저장소가 꽉 찼거나 막힘 — 보내기 자체는 계속 */ }
  outboxListeners.forEach((cb) => cb());
}
const outboxListeners = new Set<() => void>();
function dropOutbox(id: string): void { writeOutbox(readOutbox().filter((x) => x.id !== id)); }
/** 아직 서버가 받지 않은 이 톡을 처음 보낸 시각(앱을 다시 켜도 남아 있다). 없으면 undefined. */
export function outboxSince(id: string): number | undefined { return readOutbox().find((x) => x.id === id && !x.stored)?.at; }
export function outboxCount(): number { return readOutbox().filter((x) => !x.stored).length; }
/** 보관함이 바뀔 때마다 부른다. */
export function onOutboxChange(cb: () => void): () => void { outboxListeners.add(cb); return () => { outboxListeners.delete(cb); }; }
/** 보관함에 있는 내 톡을 말풍선 모양으로 — 앱을 다시 켠 직후엔 Firestore 가 이 톡을 모르므로 화면이 여기서 가져다 보여 준다. */
export function outboxMessages(me: string): ChatMessage[] {
  if (isDemo()) return [];
  return readOutbox().filter((it) => it.from === me && !it.stored).map((it) => {
    const p = it.payload as Partial<ChatMessage>;
    return {
      id: it.id, from: it.from, text: typeof p.text === 'string' ? p.text : '',
      imageUrl: p.imageUrl, imageUrls: p.imageUrls, imageThumbs: p.imageThumbs, sticker: p.sticker,
      audioUrl: p.audioUrl, audioDur: p.audioDur, videoUrl: p.videoUrl, videoDur: p.videoDur,
      replyTo: p.replyTo, capsule: p.capsule,
      createdAt: new Date(it.deliverAt ?? it.at), sending: true, sendingSince: it.at,
    };
  });
}

const inFlight = new Set<string>();
/** 가기 전에 내가 지운 톡 — 서버가 뒤늦게 받아도 알림은 보내지 않는다. */
const cancelled = new Set<string>();

/** 알림까지 나갔으면 true. 못 나갔으면 보관함에 stored 로 남아 다음에 또 보낸다(같은 톡 id 라 잠금화면에선 한 칸으로 겹친다). */
async function pushFor(it: OutboxItem): Promise<boolean> {
  if (usingEmulator || it.deliverAt || !it.pushText) return true;   // 에뮬레이터 시험에서 진짜 알림이 가지 않게 · 타임캡슐은 조용히
  const to = it.from === '우댕' ? '꼼이' : '우댕';
  try {
    const r = await fetch('/api/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: it.from, to, text: it.pushText, id: it.id }),
      keepalive: true,   // 보내자마자 앱을 내려도 이 요청은 마저 간다
    });
    return r.ok || r.status === 400;   // 400 은 다시 보내도 똑같다
  } catch { return false; }
}
/** 서버가 받은 톡 — 알림을 보내고, 나간 것을 확인한 뒤에야 보관함에서 뺀다. */
async function finishStored(it: OutboxItem): Promise<void> {
  if (cancelled.has(it.id)) { dropOutbox(it.id); return; }
  writeOutbox(readOutbox().map((x) => (x.id === it.id ? { ...x, stored: true } : x)));
  if (await pushFor(it)) dropOutbox(it.id);
}

async function deliver(it: OutboxItem): Promise<void> {
  inFlight.add(it.id);
  try {
    // setDoc 은 서버가 받았다고 답할 때 끝난다(끊긴 동안엔 계속 기다림 — 그동안 보관함에 남아 있다).
    await setDoc(doc(db, 'messages', it.id), { ...it.payload, createdAt: it.deliverAt ? Timestamp.fromMillis(it.deliverAt) : serverTimestamp() });
    await finishStored(readOutbox().find((x) => x.id === it.id) ?? it);   // 가는 사이 고쳤으면 고친 글로 알린다
  } finally {
    inFlight.delete(it.id);
  }
}

async function enqueue(from: string, payload: Record<string, unknown>, pushText: string, deliverAt?: number): Promise<void> {
  if (isDemo()) {
    await settleDemoWrite(addDoc(collection(db, 'messages'), { ...payload, createdAt: deliverAt ? Timestamp.fromMillis(deliverAt) : Timestamp.now() }));
    void pushFor({ id: '', from, payload, pushText, at: Date.now(), deliverAt });
    return;
  }
  const it: OutboxItem = { id: doc(collection(db, 'messages')).id, from, payload, pushText, at: Date.now(), ...(deliverAt ? { deliverAt } : {}) };
  writeOutbox([...readOutbox(), it]);
  await deliver(it);
}

async function partnerHasRead(it: OutboxItem): Promise<boolean> {
  try {
    const at = (await getDoc(doc(db, 'chatReads', it.from === '우댕' ? 'kkomi' : 'udaeng'))).data()?.at as Timestamp | undefined;
    return !!at && at.toMillis() >= it.at;
  } catch { return false; }
}

/** 보관함에 남은 톡을 다시 보낸다 — 앱을 켤 때·인터넷이 돌아올 때·앱으로 돌아올 때. 이미 가는 중인 것은 건너뛴다. */
export function flushOutbox(): void {
  if (typeof window === 'undefined' || isDemo()) return;
  if (isPractice() && !usingEmulator) return;   // 연습 모드는 진짜로 안 쓴다(에뮬레이터 시험만 예외)
  const now = Date.now();
  const all = readOutbox();
  const fresh = all.filter((x) => now - x.at < OUTBOX_MAX_AGE);
  if (fresh.length !== all.length) writeOutbox(fresh);
  for (const it of fresh) {
    if (inFlight.has(it.id)) continue;
    inFlight.add(it.id);
    void (async () => {
      try {
        // 서버가 받았는데 답을 못 듣고 앱이 꺼졌을 수 있다 — 「없을 때만 쓰기」를 한 덩어리로(트랜잭션).
        //   예전엔 4초 안에 확인이 안 되면 그냥 다시 써서, 느린 망에서 이미 간 톡의 반응·시각을 덮고 알림이 두 번 갈 수 있었다(12/25).
        //   못 가면 보관함에 그대로 남아 다음에 또 해 본다(말풍선은 outboxMessages 가 보여 준다).
        const ref = doc(db, 'messages', it.id);
        const current = () => readOutbox().find((x) => x.id === it.id);   // 그 사이 지웠으면 안 보내고, 고쳤으면 고친 글로
        const already = it.stored || await runTransaction(db, async (tx) => {
          if ((await tx.get(ref)).exists()) return true;
          const cur = current();
          if (cur) tx.set(ref, { ...cur.payload, createdAt: cur.deliverAt ? Timestamp.fromMillis(cur.deliverAt) : serverTimestamp() });
          return false;
        });
        const cur = current();
        if (!cur) return;
        // 예전에 이미 들어간 톡인데 알림만 못 갔을 수 있다 — 상대가 벌써 읽었으면 조용히 뺀다.
        if (already && await partnerHasRead(it)) { dropOutbox(it.id); return; }
        await finishStored(cur);
      } catch { /* 오프라인·잠깐 막힘 — 보관함에 남겨 둔다 */ }
    })().finally(() => inFlight.delete(it.id));
  }
}

let lastKick = 0;
/** 끊긴 줄 모르고 기다리는 Firestore 연결을 깨운다(네트워크 껐다 켜기). 쌓인 쓰기는 그대로 남아 다시 나간다. 15초에 한 번까지. */
export function kickFirestore(): void {
  if (typeof window === 'undefined' || isDemo()) return;
  const now = Date.now();
  if (now - lastKick < 15_000) return;
  lastKick = now;
  void disableNetwork(db).catch(() => {}).then(() => enableNetwork(db)).catch(() => {});
}

// 사진 업로드 → 다운로드 URL. Storage chat/ 아래.
export async function uploadChatImage(file: File): Promise<string> {
  if (isPractice() || isDemo()) return URL.createObjectURL(file);
  const key = `chat/${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const r = sRef(storage, key);
  await uploadBytes(r, file, { contentType: file.type || 'image/jpeg' });
  return getDownloadURL(r);
}

// ── 사진 여러 장 묶어 보내기(사이담 a9daf51 이식, 우댕 2026-11-15) ──────────────────
/** 한 번에 보낼 수 있는 사진 수. 카카오톡처럼 묶음 말풍선 하나로 간다. */
export const MAX_CHAT_PHOTOS = 10;

async function resizeImage(file: File, maxSide: number, quality: number): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('이미지를 읽지 못했어요.'));
      i.src = url;
    });
    let w = img.naturalWidth, h = img.naturalHeight;
    const long = Math.max(w, h);
    if (long > maxSide) { const r = maxSide / long; w = Math.round(w * r); h = Math.round(h * r); }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/jpeg', quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 묶음 사진 하나를 큰 판(1280px)·작은 판(512px) 두 벌로 올린다. Storage chat/ 아래(규칙은 skin/ 만 막는다).
 *  ⚠️ 열 장을 원본으로 올리면 한 장 4MB × 10 — 약한 망에서 한참 걸리고 내려받는 쪽도 무겁다. */
export async function uploadChatImagePair(file: File): Promise<{ url: string; thumbUrl: string }> {
  if (isPractice() || isDemo()) { const u = URL.createObjectURL(file); return { url: u, thumbUrl: u }; }
  const [full, thumb] = await Promise.all([resizeImage(file, 1280, 0.82), resizeImage(file, 512, 0.7)]);
  const base = `chat/${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const put = async (blob: Blob, key: string) => {
    const r = sRef(storage, key);
    await uploadBytes(r, blob, { contentType: 'image/jpeg' });
    return getDownloadURL(r);
  };
  const [url, thumbUrl] = await Promise.all([put(full, `${base}.jpg`), put(thumb, `${base}_t.jpg`)]);
  return { url, thumbUrl };
}

/**
 * 고른 사진들을 세 장씩 나눠 올린다(열 장을 한꺼번에 올리면 약한 망에서 전부 같이 느려진다).
 * ⚠️ 한 장이라도 실패하면 **아무것도 안 보낸다**(반쪽 묶음 금지) — 먼저 올라간 것도 지우고 던진다.
 */
export async function uploadPhotoBatch(files: File[]): Promise<{ url: string; thumbUrl: string }[]> {
  const imgs = files.filter((f) => f.type.startsWith('image/')).slice(0, MAX_CHAT_PHOTOS);
  const out: { url: string; thumbUrl: string }[] = [];
  let failed: unknown = null;
  for (let i = 0; i < imgs.length && !failed; i += 3) {
    const part = await Promise.allSettled(imgs.slice(i, i + 3).map((f) => uploadChatImagePair(f)));
    for (const r of part) {
      if (r.status === 'fulfilled') out.push(r.value);
      else failed = r.reason ?? new Error('upload');
    }
  }
  if (failed) {
    if (!isPractice() && !isDemo()) {
      await Promise.all(out.flatMap((x) => [x.url, x.thumbUrl]).filter((u) => u.includes('firebasestorage'))
        .map((u) => deleteObject(sRef(storage, u)).catch(() => {})));
    }
    throw failed;
  }
  return out;
}

/**
 * 사진 여러 장을 **메시지 하나 + 알림 하나**로 보낸다.
 * ⚠️ 한 장에 메시지 하나씩 보내면 상대 폰이 **열 번 운다**(/api/message 는 묶지 않는다).
 * ⚠️ imageUrl 에 **첫 장**을 넣는다 — imageUrls 를 모르는 옛 화면·홈 미리보기·워치가 첫 장이라도 보이게.
 */
export async function sendPhotos(
  from: string, imgs: { url: string; thumbUrl: string }[], replyTo?: ReplyRef,
): Promise<void> {
  const list = imgs.filter((x) => x.url).slice(0, MAX_CHAT_PHOTOS);
  if (!list.length) return;
  if (isPractice()) { practiceBlocked(`사진 ${list.length}장`); return; }
  const payload: Record<string, unknown> = {
    from, text: '',
    imageUrl: list[0].url,
    imageThumbs: list.map((x) => x.thumbUrl || x.url),
  };
  if (list.length > 1) payload.imageUrls = list.map((x) => x.url);
  if (replyTo) payload.replyTo = replyPayload(replyTo);
  // 못 보낸 톡 보관함을 거친다(아래 enqueue) — 끊긴 동안 앱을 다시 켜도 사진 톡이 사라지지 않게.
  await enqueue(from, payload, list.length > 1 ? `사진 ${list.length}장을 보냈어 📷` : '사진을 보냈어 📷');
}

/** 이 메시지의 사진 전부(큰 판). 한 장짜리·옛 메시지도 같은 모양으로. */
export function photosOf(m: Pick<ChatMessage, 'imageUrl' | 'imageUrls'>): string[] {
  if (m.imageUrls?.length) return m.imageUrls;
  return m.imageUrl ? [m.imageUrl] : [];
}

/** 메시지를 지울 때 함께 지울 Storage 파일 주소 — 사진(묶음·작은 판 포함)·영상·음성. 겹치는 주소는 한 번만. */
export function chatFileUrls(d: Record<string, unknown> | undefined): string[] {
  if (!d) return [];
  const out = new Set<string>();
  const add = (v: unknown) => { if (typeof v === 'string' && v.includes('firebasestorage')) out.add(v); };
  add(d.imageUrl); add(d.videoUrl); add(d.audioUrl);
  for (const k of ['imageUrls', 'imageThumbs']) {
    const arr = d[k];
    if (Array.isArray(arr)) arr.forEach(add);
  }
  return [...out];
}

// 동영상 업로드 → 다운로드 URL. Storage chat-video/ 아래. 파일이 커서 진행률 콜백 지원(resumable).
export async function uploadChatVideo(file: File, onProgress?: (pct: number) => void): Promise<string> {
  if (isPractice() || isDemo()) { onProgress?.(1); return URL.createObjectURL(file); }
  const key = `chat-video/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.mp4`;
  const r = sRef(storage, key);
  const meta = { contentType: file.type || 'video/mp4' };
  if (!onProgress) { await uploadBytes(r, file, meta); return getDownloadURL(r); }
  const task = uploadBytesResumable(r, file, meta);
  await new Promise<void>((resolve, reject) => {
    task.on('state_changed',
      (snap) => onProgress(snap.totalBytes ? snap.bytesTransferred / snap.totalBytes : 0),
      reject,
      () => resolve(),
    );
  });
  return getDownloadURL(r);
}

// 타임캡슐 — 미래 도착 시각을 createdAt으로 저장. 도착 전엔 클라가 (내 것 빼고) 숨김.
export async function sendCapsule(from: string, text: string, deliverAt: Date): Promise<void> {
  if (isPractice()) { practiceBlocked('타임캡슐'); return; }
  const t = text.trim();
  if (!t) return;
  // 보통 톡처럼 보관함을 거친다 — 예전엔 끊긴 동안 예약하면 「예약됨」이 떠도 앱을 다시 켤 때 사라졌다(12/25).
  await enqueue(from, { from, text: t.slice(0, 2000), capsule: true }, '', deliverAt.getTime());
}

// 음성 업로드 → 다운로드 URL. Storage chat-audio/ 아래.
export async function uploadChatAudio(blob: Blob): Promise<string> {
  if (isPractice() || isDemo()) return URL.createObjectURL(blob);
  const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('webm') ? 'webm' : 'dat';
  const key = `chat-audio/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const r = sRef(storage, key);
  await uploadBytes(r, blob, { contentType: blob.type || 'audio/webm' });
  return getDownloadURL(r);
}

// 입력 중 — RTDB(휘발성). onDisconnect로 앱 죽어도 자동 해제.
export function setTyping(userKey: string, typing: boolean): void {
  if (isPractice() || isDemo()) return;
  const r = dbRef(rtdb, `chatTyping/${userKey}`);
  if (typing) { onDisconnect(r).set(false); dbSet(r, true).catch(() => {}); }
  else { dbSet(r, false).catch(() => {}); }
}
export function subscribeTyping(partnerKey: string, cb: (typing: boolean) => void): () => void {
  if (isDemo()) { cb(false); return () => {}; }
  const r = dbRef(rtdb, `chatTyping/${partnerKey}`);
  return onValue(r, (snap) => cb(snap.val() === true), () => cb(false));
}

// 읽음 — 내가 채팅 보는 순간 내 lastRead 갱신. 상대 lastRead로 내 메시지 '읽음' 판정.
export async function markRead(userKey: string): Promise<void> {
  if (isPractice()) return;
  await settleDemoWrite(setDoc(doc(db, 'chatReads', userKey), { at: isDemo() ? Timestamp.now() : serverTimestamp() }).catch(() => {}));
}
export function subscribeRead(partnerKey: string, cb: (at: Date | null) => void): () => void {
  return onSnapshot(
    doc(db, 'chatReads', partnerKey),
    (snap) => { const d = snap.data() as { at?: Timestamp } | undefined; cb(d?.at?.toDate?.() ?? null); },
    () => cb(null),
  );
}

// 메시지 반응(이모지) — 유저당 1개, 같은 이모지 다시 누르면 취소.
export async function toggleReaction(messageId: string, userKey: string, emoji: string): Promise<void> {
  if (isPractice()) { practiceBlocked(`반응 ${emoji}`); return; }
  const ref = doc(db, 'messages', messageId);
  const snap = await getDoc(ref);
  const cur = ((snap.data()?.reactions ?? {}) as Record<string, string>)[userKey];
  await settleDemoWrite(updateDoc(ref, { [`reactions.${userKey}`]: cur === emoji ? deleteField() : emoji }));
}

// 메시지 삭제 — 양쪽에서 '삭제된 메시지'로 표시(soft delete).
// 메시지 삭제 — 필드만 비우지 않고 Storage 파일(사진·영상·음성)도 함께 지운다.
//   예전엔 필드만 deleteField 해서 파일이 Storage에 남고, 저장해 둔 다운로드 URL로 계속 열렸다(고아).
//   'firebasestorage' URL만 지운다 — 스티커(로컬 경로)·레거시 base64 음성은 건드리지 않는다.
//   ref(storage, downloadUrl)은 Firebase 다운로드 URL을 그대로 받아 레퍼런스를 만든다.
export async function deleteMessage(messageId: string): Promise<void> {
  if (isPractice()) { practiceBlocked('삭제'); return; }
  const ref = doc(db, 'messages', messageId);
  // 아직 안 간 톡이면 보관함에서도 뺀다 — 안 빼면 앱을 다시 켤 때 지운 톡이 상대에게 갔다(12/25).
  const waiting = !isDemo() && readOutbox().find((x) => x.id === messageId);
  if (waiting) {
    cancelled.add(messageId);
    dropOutbox(messageId);
    void Promise.all(chatFileUrls(waiting.payload).map((url) => deleteObject(sRef(storage, url)).catch(() => {})));
    // 서버가 이미 받았는데 답만 못 들었을 수도 있어 지움 표시는 그대로 남긴다. 문서가 없으면 조용히 넘어간다.
    await updateDoc(ref, deletedFields()).catch(() => {});
    return;
  }
  try {
    const snap = await getDoc(ref);
    // ⚠️ 묶음 사진(imageUrls)·작은 판(imageThumbs)까지 지운다 — 안 하면 2번째 이후 사진이 고아로 남아 주소로 계속 열린다.
    if (!isDemo()) await Promise.all(chatFileUrls(snap.data()).map((url) =>
      deleteObject(sRef(storage, url)).catch(() => { /* 이미 없거나 접근불가 — 문서 삭제는 계속 */ })));
  } catch { /* 문서 조회 실패해도 아래 필드 비우기는 진행 */ }
  await settleDemoWrite(updateDoc(ref, deletedFields()));
}
const deletedFields = () => ({
  deleted: true, text: '',
  imageUrl: deleteField(), imageUrls: deleteField(), imageThumbs: deleteField(),
  sticker: deleteField(), videoUrl: deleteField(),
  audioUrl: deleteField(), audioDur: deleteField(),
});

// 메시지 수정 — 내 텍스트 메시지 본문만. editedAt 기록 → 말풍선에 '수정됨' 표시.
//   상대 글은 고칠 수 없다(남의 이름으로 안 한 말이 남으니까 — UI에서도 내 것만 수정 버튼).
export async function editMessage(messageId: string, text: string): Promise<void> {
  if (isPractice()) { practiceBlocked('수정'); return; }
  const t = text.trim();
  if (!t) return;
  const box = isDemo() ? [] : readOutbox();
  if (box.some((x) => x.id === messageId)) {   // 아직 안 간 톡 — 보관함의 글도 고쳐야 다시 켰을 때 고친 글로 간다
    writeOutbox(box.map((x) => (x.id === messageId ? { ...x, payload: { ...x.payload, text: t.slice(0, 2000) }, pushText: t.slice(0, 140) } : x)));
    await updateDoc(doc(db, 'messages', messageId), { text: t, editedAt: serverTimestamp() }).catch(() => {});
    return;
  }
  await settleDemoWrite(updateDoc(doc(db, 'messages', messageId), { text: t, editedAt: isDemo() ? Timestamp.now() : serverTimestamp() }));
}

// 별표(추억 보관함) 토글 — 둘 중 누구나 별표 가능(공유).
export async function toggleStar(messageId: string): Promise<void> {
  if (isPractice()) { practiceBlocked('별표'); return; }
  const ref = doc(db, 'messages', messageId);
  const snap = await getDoc(ref);
  const cur = snap.data()?.starred === true;
  await settleDemoWrite(updateDoc(ref, { starred: !cur }));
}

// 추억 보관함용 — 최근 max개 한 번 조회(별표/사진 필터는 호출처에서, 오래된→최신).
export async function fetchRecentMessages(max = 300): Promise<ChatMessage[]> {
  const snap = await getDocs(query(collection(db, 'messages'), orderBy('createdAt', 'desc'), limit(max)));
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown> & { createdAt?: Timestamp };
      return {
        id: d.id, from: (data.from as string) ?? '', text: (data.text as string) ?? '',
        imageUrl: data.imageUrl as string | undefined, sticker: data.sticker as string | undefined,
        imageUrls: Array.isArray(data.imageUrls) ? (data.imageUrls as string[]) : undefined,
        imageThumbs: Array.isArray(data.imageThumbs) ? (data.imageThumbs as string[]) : undefined,
        audioUrl: data.audioUrl as string | undefined, audioDur: data.audioDur as number | undefined,
        videoUrl: data.videoUrl as string | undefined, videoDur: data.videoDur as number | undefined,
        replyTo: data.replyTo as ReplyRef | undefined, reactions: data.reactions as Record<string, string> | undefined,
        deleted: data.deleted as boolean | undefined, starred: data.starred as boolean | undefined,
        capsule: data.capsule as boolean | undefined, kind: errandKind(data.kind), ...errandFields(data),
        calendarDate: typeof data.calendarDate === 'string' ? data.calendarDate : undefined, calendarEventId: typeof data.calendarEventId === 'string' ? data.calendarEventId : undefined,
        createdAt: data.createdAt?.toDate?.() ?? null,
      } as ChatMessage;
    })
    .reverse();
}

// ── 지난 대화(우댕 2026-11-18 「오래전 대화 볼 때 불편해. 갑자기 위쪽 대화가 뚝 끊겨서 안 보여 … 카톡처럼」) ──
// 실시간 구독은 최근 것만 고정으로 두고, 그 앞쪽은 이걸로 한 번씩 받아 이어 붙인다(구독을 다시 거는 일 없음).
function toChatMessage(id: string, data: Record<string, unknown> & { createdAt?: Timestamp; editedAt?: Timestamp }): ChatMessage {
  return {
    id, from: (data.from as string) ?? '', text: (data.text as string) ?? '',
    imageUrl: data.imageUrl as string | undefined, sticker: data.sticker as string | undefined,
    imageUrls: Array.isArray(data.imageUrls) ? (data.imageUrls as string[]) : undefined,
    imageThumbs: Array.isArray(data.imageThumbs) ? (data.imageThumbs as string[]) : undefined,
    audioUrl: data.audioUrl as string | undefined, audioDur: data.audioDur as number | undefined,
    videoUrl: data.videoUrl as string | undefined, videoDur: data.videoDur as number | undefined,
    replyTo: data.replyTo as ReplyRef | undefined, reactions: data.reactions as Record<string, string> | undefined,
    deleted: data.deleted as boolean | undefined, starred: data.starred as boolean | undefined,
    capsule: data.capsule as boolean | undefined, kind: errandKind(data.kind), ...errandFields(data),
    calendarDate: typeof data.calendarDate === 'string' ? data.calendarDate : undefined,
    calendarEventId: typeof data.calendarEventId === 'string' ? data.calendarEventId : undefined,
    createdAt: data.createdAt?.toDate?.() ?? null,
    editedAt: data.editedAt?.toDate?.() ?? null,
  };
}

/** before 보다 앞선 메시지 n개(오래된→최신). 같은 시각은 id까지 커서로 삼아 빠짐을 막는다. */
export async function fetchMessagesBefore(before: Pick<ChatMessage, 'id' | 'createdAt'>, n = 60): Promise<{ msgs: ChatMessage[]; done: boolean }> {
  if (!before.createdAt) return { msgs: [], done: true };
  const snap = await getDocs(query(
    collection(db, 'messages'),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    startAfter(Timestamp.fromDate(before.createdAt), before.id),
    limit(n),
  ));
  return { msgs: snap.docs.map((d) => toChatMessage(d.id, d.data())).reverse(), done: snap.size < n };
}

/** 날짜 또는 마지막 메시지 뒤부터 n개(오래된→최신). 같은 시각은 id까지 이어 간다. */
export async function fetchMessagesFrom(
  from: Date | Pick<ChatMessage, 'id' | 'createdAt'>,
  n = 80,
): Promise<{ msgs: ChatMessage[]; done: boolean; fromCache: boolean }> {
  const base = collection(db, 'messages');
  const q = from instanceof Date
    ? query(base, where('createdAt', '>=', Timestamp.fromDate(from)), orderBy('createdAt', 'asc'), orderBy(documentId(), 'asc'), limit(n))
    : from.createdAt
      ? query(base, orderBy('createdAt', 'asc'), orderBy(documentId(), 'asc'), startAfter(Timestamp.fromDate(from.createdAt), from.id), limit(n))
      : null;
  if (!q) return { msgs: [], done: true, fromCache: false };
  const snap = await getDocs(q);
  return { msgs: snap.docs.map((d) => toChatMessage(d.id, d.data())), done: snap.size < n, fromCache: snap.metadata.fromCache };
}

/** 찾기 첫 수집의 진행률 분모. 본문은 받지 않고 Firestore의 개수 집계만 읽는다. */
export async function fetchMessageCount(): Promise<number> {
  const snap = await getCountFromServer(collection(db, 'messages'));
  return snap.data().count;
}

// 최근 max개 실시간 구독 (오래된→최신 순으로 콜백).
/** opts.pending — 서버가 아직 안 받은 내 톡도 「보내는 중」(sending)으로 알려 준다(대기 중 시각은 폰 시계로 어림).
 *  꼼톡 화면만 켠다(useChatMessages). 다른 곳은 받은 것만 보면 된다. */
export function subscribeMessages(cb: (msgs: ChatMessage[], fromCache: boolean) => void, max = 60, opts?: { pending?: boolean }): () => void {
  const q = query(collection(db, 'messages'), orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc'), limit(max));
  const pending = opts?.pending === true;
  return onSnapshot(
    q,
    { includeMetadataChanges: pending },
    (snap) => {
      const msgs: ChatMessage[] = snap.docs
        .map((d) => {
          const data = (pending ? d.data({ serverTimestamps: 'estimate' }) : d.data()) as {
            from?: string; text?: string; imageUrl?: string; imageUrls?: string[]; imageThumbs?: string[]; sticker?: string;
            audioUrl?: string; audioDur?: number; videoUrl?: string; videoDur?: number;
            replyTo?: ReplyRef; reactions?: Record<string, string>; deleted?: boolean; starred?: boolean; capsule?: boolean; kind?: unknown; calendarDate?: unknown; calendarEventId?: unknown; createdAt?: Timestamp; editedAt?: Timestamp;
          };
          return {
            id: d.id, from: data.from ?? '', text: data.text ?? '',
            imageUrl: data.imageUrl, sticker: data.sticker,
            imageUrls: Array.isArray(data.imageUrls) ? data.imageUrls : undefined,
            imageThumbs: Array.isArray(data.imageThumbs) ? data.imageThumbs : undefined,
            audioUrl: data.audioUrl, audioDur: data.audioDur,
            videoUrl: data.videoUrl, videoDur: data.videoDur, replyTo: data.replyTo,
            reactions: data.reactions, deleted: data.deleted, starred: data.starred, capsule: data.capsule, kind: errandKind(data.kind), ...errandFields(data as Record<string, unknown>),
            calendarDate: typeof data.calendarDate === 'string' ? data.calendarDate : undefined, calendarEventId: typeof data.calendarEventId === 'string' ? data.calendarEventId : undefined,
            createdAt: data.createdAt?.toDate?.() ?? null,
            editedAt: data.editedAt?.toDate?.() ?? null,
            ...(pending && d.metadata.hasPendingWrites ? { sending: true } : {}),
          };
        })
        .reverse();
      cb(msgs, snap.metadata.fromCache);
    },
    () => cb([], true),
  );
}
