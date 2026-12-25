import { DEFAULT_PAPER_ID } from './letterPapers';
import { db, storage } from './firebase';
import {
  collection,
  addDoc,
  doc,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  getDoc,
  documentId,
  serverTimestamp,
  Timestamp,
  runTransaction,
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { isDemo, settleDemoWrite } from './demo';
import { isLetterMood, type LetterMood } from './letterMoods';

export const COUPLE = ['우댕', '꼼이'] as const;

// 예전 호출부 호환 이름. 코드 표는 클라이언트에 두지 않고 서버 로그인 응답이 저장한 원본 이름만 읽는다.
export function nameFromCode(_code?: string | null): string {
  if (typeof window === 'undefined') return '꼼이';
  try {
    const user = JSON.parse(localStorage.getItem('kkom-user') || '{}');
    if (user.name === '우댕' || user.이름 === '우댕') return '우댕';
    return '꼼이';
  } catch { return '꼼이'; }
}

export function partnerOf(name: string): string {
  return COUPLE.find((u) => u !== name) ?? COUPLE[0];
}

// 한국어 호격 — 받침 있으면 '아', 없으면 '야' (우댕→우댕아, 꼼이→꼼이야)
export function vocativeOf(name: string): string {
  if (!name) return '';
  const last = name.charCodeAt(name.length - 1);
  if (last < 0xAC00 || last > 0xD7A3) return name + '야';
  const hasFinal = (last - 0xAC00) % 28 !== 0;
  return name + (hasFinal ? '아' : '야');
}

export type Voice = { mime: string; data: string; duration?: number };

// 손글씨 doodle — 캔버스 좌표+시간 스트로크 기록 (재생용)
export type DoodleStroke = { points: Array<[number, number, number]>; color: string };
export type Doodle = {
  strokes: DoodleStroke[];
  width: number;
  height: number;
  duration: number;
};

export type Letter = {
  id: string;
  from: string;
  to: string;
  body: string;
  createdAt: Timestamp | null;
  writtenAt?: Timestamp | null; // 예약편지를 쓴 때 — 도착하면 createdAt 은 도착 시각이 된다(promoteLetters)
  openAt?: Timestamp | null; // 예약 도착 시각 (없으면 즉시)
  // 예약편지 봉인 상태. 보낼 때 true — 본문은 letters 가 아니라 letterVault 에 있고,
  // 도착 시각에 cron 이 본문을 옮기며 false 로 푼다. 클라는 sealed 동안 본문을 받지 않는다.
  // (레거시 예약편지는 이 필드가 없고 본문이 인라인이라 openAt 기준으로 잠근다.)
  sealed?: boolean;
  voice?: Voice | null;      // 보이스 편지 (Storage URL 또는 레거시 base64)
  // Firestore는 '배열 안에 배열' 금지 — points: [[x,y,t],...]가 그 위반이라 JSON 문자열로 저장.
  // 읽을 때 toInboxLetter가 parse. Doodle 객체로 들어와도 그대로 통과(미래 호환).
  doodle?: Doodle | string | null;
  // 이모티콘 편지는 에셋 URL 대신 안정적인 id만 저장한다.
  // 나중에 세트 그림을 교체해도 과거 편지가 새 이미지로 자연스럽게 렌더링된다.
  emoticonIds?: string[];
  // 움직이는 포차코 스티커 — animatedStickers.ts의 id 하나. (에셋 URL 대신 안정적 id 저장)
  animatedSticker?: string | null;
  // 편지지 — letterPapers.ts 의 id 하나(우댕 「편지지 2탄」 2026-11-07). 없으면 기본 살구. 예약편지는 letterVault 에 같이 넣어 승격 때 따라온다.
  paper?: string | null;
  // 보내는 사람이 직접 고른 분위기. 없음은 옛 편지이며 기존 calm 연출을 그대로 쓴다.
  mood?: LetterMood;
  // 편지 3탄(2026-11-07) — 처음 열 때 봉투. revealVersion 1 인 편지만 봉투로 열린다(옛 편지는 없음 = 바로).
  //   firstOpenedAt = 받은 사람이 처음 연 시각(claimFirstOpen 트랜잭션, 한 기기만 봉투 재생).
  revealVersion?: number;
  firstOpenedAt?: Timestamp | null;
  hearts?: number;           // 무한 카운터
  commentCount?: number;     // 댓글 수 캐시
};

function ms(t?: Timestamp | null): number {
  return t?.toMillis?.() ?? 0;
}

// 예약 편지가 아직 도착 전인지 (잠김)
export function isLocked(letter: Letter): boolean {
  if (!letter.openAt) return false;
  return ms(letter.openAt) > Date.now();
}

// ── 홈 편지 카드 '새 편지' 읽음 추적 ──────────────
// 예전엔 '상대가 보낸 최신 편지가 존재하면' 무조건 빨간 점을 켰다 — 읽어도 안 꺼졌다.
// 상대가 보낸 '도착한 최신 편지'의 id 를 편지함 열 때 저장해 두고, 홈은 그보다 새 id 일 때만
// 점을 켠다. (사람별 — 우댕/꼼이 각자 자기 읽음 상태.)
// ⚠️ 예전엔 localStorage(기기별)에만 저장해서, 꼼이가 폰에서 읽어도 데스크톱엔 '안 읽음'으로 남아
//    편지가 안 왔는데 빨간 점이 떠 자꾸 열어 보게 됐다(2026-10-15 꼼이 제보). → Firestore letterReads/{이름}
//    에도 저장해 기기 사이에 맞춘다. localStorage 는 바로 꺼지게 하는 빠른 사본.
const letterReadKey = (me: string) => `kkom-letter-read-${me}`;

export function getLastReadLetterId(me: string): string | null {
  if (typeof window === 'undefined' || !me) return null;
  try { return localStorage.getItem(letterReadKey(me)); } catch { return null; }
}

export function setLastReadLetterId(me: string, id: string | null): void {
  if (typeof window === 'undefined' || !me || !id) return;
  try { localStorage.setItem(letterReadKey(me), id); } catch { /* 사파리 프라이빗 등 무시 */ }
  setDoc(doc(db, 'letterReads', me), { id, at: serverTimestamp() }).catch(() => { /* 오프라인 등 — 로컬 사본으로 버틴다 */ });
}

// 다른 기기에서 읽은 것까지 — 내 읽음 기록 실시간 구독.
export function subscribeLastReadLetterId(me: string, cb: (id: string | null) => void): () => void {
  if (!me) { cb(null); return () => {}; }
  return onSnapshot(
    doc(db, 'letterReads', me),
    (snap) => cb((snap.data() as { id?: string } | undefined)?.id ?? null),
    () => cb(null),
  );
}

// to == 나 이고 '이미 도착한' 최신 편지 1건을 실시간 구독.
export function subscribeLatestLetterTo(
  name: string,
  cb: (letter: Letter | null) => void
): () => void {
  // 홈 「받은 최신 편지」 — 예전엔 받은 편지 전부(목소리·그림 포함 ~1MB)를 홈 열 때마다 받았다.
  //   예약 편지가 섞여 있어 여유 있게 최근 20통만(2026-11-28, 색인 letters to↑ createdAt↓ 필요).
  const q = query(
    collection(db, 'letters'),
    where('to', '==', name),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    limit(20),
  );

  return onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Letter, 'id'>) }))
        // 예약 미도착 편지 제외. sealed 도 제외 — openAt 이 막 지났지만 cron 승격(≤5분) 전이면
        // 본문이 아직 letterVault 에 있어 빈 편지가 최신으로 뜰 수 있다.
        .filter((l) => !isLocked(l) && l.sealed !== true);
      docs.sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      cb(docs[0] ?? null);
    },
    (err) => {
      console.error('편지 구독 오류:', err);
      cb(null);
    }
  );
}

// 보관함: 두 사람 사이 모든 편지를 최신순으로 실시간 구독 (잠긴 것도 포함, UI에서 표시)
export function subscribeAllLetters(cb: (letters: Letter[]) => void): () => void {
  return onSnapshot(
    collection(db, 'letters'),
    (snap) => {
      const docs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Letter, 'id'>) }));
      docs.sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      cb(docs);
    },
    (err) => {
      console.error('편지 목록 구독 오류:', err);
      cb([]);
    }
  );
}

// 보관함 (페이지네이션 버전): 최신 N개만 구독 + 더 있는지 여부 반환.
// "더 보기" 누를 때마다 pageSize를 늘려서 재구독하면 됨.
// createdAt가 null(서버시간 막 저장된 직후) 인 문서는 orderBy에 포함되지 않을 수 있음 — 정상이고
// 잠시 후 서버 타임스탬프가 채워지면 다음 스냅샷에 자연스럽게 들어옴.
export function subscribeRecentLetters(
  pageSize: number,
  cb: (letters: Letter[], hasMore: boolean) => void
): () => void {
  const q = query(
    collection(db, 'letters'),
    orderBy('createdAt', 'desc'),
    limit(pageSize + 1) // +1로 다음 페이지 존재 여부 확인
  );
  return onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Letter, 'id'>) }));
      const hasMore = docs.length > pageSize;
      cb(hasMore ? docs.slice(0, pageSize) : docs, hasMore);
    },
    (err) => {
      console.error('편지 페이지 구독 오류:', err);
      cb([], false);
    }
  );
}

// Firestore Letter → LetterInboxV2 / VoicePlayer 가 기대하는 형태로 변환.
// - createdAt/openAt: Timestamp → Date
// - voice: { mime, data(base64) } → { src: data URL, mime, duration }
// from/to는 '우댕'|'꼼이' 외 값이 들어올 일이 없지만 타입은 string인 채로 들어와도 그대로 통과.
export type InboxLetter = {
  id: string;
  from: '우댕' | '꼼이';
  to: '우댕' | '꼼이';
  body: string;
  createdAt: Date;
  writtenAt?: Date | null;
  openAt?: Date | null;
  sealed?: boolean; // 예약편지 봉인(도착 전) — 본문 없음, 열면 안 됨
  voice?: { src: string; mime?: string; duration?: number } | null;
  doodle?: Doodle | null;
  emoticonIds?: string[];
  animatedSticker?: string | null;
  paper?: string | null;
  mood?: LetterMood;
  revealVersion?: number;
  firstOpenedAt?: Date | null;
  hearts?: number;
  commentCount?: number;
};

export function toInboxLetter(l: Letter): InboxLetter {
  const createdAt = l.createdAt?.toDate?.() ?? new Date();
  const openAt = l.openAt?.toDate?.() ?? null;
  let voice: InboxLetter['voice'] = null;
  if (l.voice && l.voice.data) {
    // base64면 data URL로 감싸고, 이미 https URL(향후 Storage)이면 그대로 사용
    const isUrl = /^https?:\/\//i.test(l.voice.data);
    voice = {
      src: isUrl ? l.voice.data : `data:${l.voice.mime};base64,${l.voice.data}`,
      mime: l.voice.mime,
      duration: l.voice.duration,
    };
  }
  // doodle: 저장된 형태가 JSON 문자열이면 parse, 객체면 그대로 (미래 호환)
  let doodle: Doodle | null = null;
  if (l.doodle) {
    if (typeof l.doodle === 'string') {
      try { doodle = JSON.parse(l.doodle) as Doodle; } catch { doodle = null; }
    } else {
      doodle = l.doodle as Doodle;
    }
  }

  return {
    id: l.id,
    from: l.from as '우댕' | '꼼이',
    to: l.to as '우댕' | '꼼이',
    body: l.body || '',
    createdAt,
    writtenAt: l.writtenAt?.toDate?.() ?? null,
    openAt,
    sealed: l.sealed === true,
    voice,
    doodle,
    emoticonIds: Array.isArray(l.emoticonIds) ? l.emoticonIds.filter((id) => typeof id === 'string') : [],
    animatedSticker: typeof l.animatedSticker === 'string' ? l.animatedSticker : null,
    paper: typeof l.paper === 'string' ? l.paper : null,
    mood: isLetterMood(l.mood) ? l.mood : undefined,
    revealVersion: typeof l.revealVersion === 'number' ? l.revealVersion : undefined,
    firstOpenedAt: l.firstOpenedAt?.toDate?.() ?? null,
    hearts: l.hearts,
    commentCount: l.commentCount,
  };
}

// 상대에게 편지 전송 (openAt 주면 예약 편지, voice 주면 음성 편지, doodle 주면 손글씨)
// voice.data 에는 base64(레거시) 또는 Storage URL(신규) 둘 다 가능.
export async function sendLetter(
  from: string,
  body: string,
  openAt?: Date | null,
  voice?: Voice | null,
  doodle?: Doodle | null,
  emoticonIds: string[] = [],
  animatedSticker?: string | null,
  paper?: string | null,
  mood: LetterMood = 'default'
): Promise<void> {
  const to = partnerOf(from);
  const cleanEmoticonIds = emoticonIds.filter((id) => typeof id === 'string' && id.trim().length > 0);
  const isScheduled = !!openAt;

  // 편지 '내용'(서프라이즈 대상). 예약편지면 이걸 letters 가 아니라 letterVault 로 뺀다.
  const content: Record<string, unknown> = { body: body.trim() };
  if (voice && voice.data) content.voice = voice;
  // Firestore '배열 안에 배열' 금지 회피 — doodle을 JSON 문자열로 직렬화
  if (doodle && doodle.strokes && doodle.strokes.length > 0) content.doodle = JSON.stringify(doodle);
  if (cleanEmoticonIds.length > 0) content.emoticonIds = cleanEmoticonIds;
  if (animatedSticker && typeof animatedSticker === 'string') content.animatedSticker = animatedSticker;
  // 편지지 — 기본(살구)이면 안 넣는다(옛 편지와 똑같이 보이게). 예약편지면 content 째로 vault 로 가서 도착 때 같이 풀린다.
  if (paper && typeof paper === 'string' && paper !== DEFAULT_PAPER_ID) content.paper = paper;
  // 기본도 명시해 새 편지와 mood 없는 옛 편지를 구분한다. 예약편지는 이 묶음째 vault로 간다.
  content.mood = mood;
  // 새 편지는 처음 열 때 봉투(편지 3탄). 예약편지는 content 째로 vault → 도착 때 같이 풀린다.
  content.revealVersion = 1;

  let letterId: string;

  if (isScheduled) {
    // ⚠️ 예약편지: 본문·음성·손글씨·이모티콘을 letters 에 넣지 않는다.
    //    Firestore 규칙이 열려 있고 받는 사람 앱이 letters 를 통째로 구독하므로,
    //    letters 에 넣으면 '도착 전에' 본문이 받는 사람 기기로 내려간다(화면만 잠금).
    //    내용은 letterVault 에 두고, 도착 시각에 cron(notify-pending-letters)이 letters 로 옮긴다.
    //    letters 엔 봉투(누가·언제 도착)만 + sealed:true.  (받는 앱은 letterVault 를 안 읽는다.)
    const ref = doc(collection(db, 'letters'));
    letterId = ref.id;
    await settleDemoWrite(setDoc(doc(db, 'letterVault', letterId), content));
    await settleDemoWrite(setDoc(ref, {
      from,
      to,
      createdAt: isDemo() ? Timestamp.now() : serverTimestamp(),
      openAt: Timestamp.fromDate(openAt!),
      sealed: true,
    }));
  } else {
    if (isDemo()) {
      const ref = doc(collection(db, 'letters'));
      letterId = ref.id;
      await settleDemoWrite(setDoc(ref, { from, to, createdAt: Timestamp.now(), ...content }));
    } else {
      const ref = await addDoc(collection(db, 'letters'), { from, to, createdAt: serverTimestamp(), ...content });
      letterId = ref.id;
    }
  }

  // "매일매일 꼼모닝" 헤더용 카운트 (실패해도 본 기능 망치지 않게 fire-and-forget).
  // 예약편지도 보낸 날 집계한다 — 받는 사람은 어차피 '도착 예정' 봉인 카드로 예약 사실을 이미 안다.
  import('./dailyStats').then(({ incrementLetter }) => {
    if (from === '우댕' || from === '꼼이') incrementLetter(from);
  }).catch(() => {});

  // 도착 푸시 — 즉시 편지면 곧바로, 예약 편지면 cron이 도착 시각에 보냄(notify-letter는 isScheduled면 skip).
  // KST 22-07시(방해 금지)면 서버에서 push 미루고 다음날 07:05 배치로.
  fetch('/api/notify-letter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      letterId,
      to,
      from,
      hasBody: !!body.trim(),
      hasVoice: !!(voice && voice.data),
      hasEmoticons: cleanEmoticonIds.length > 0,
      emoticonIds: cleanEmoticonIds,
      isScheduled,
    }),
  }).catch(() => {});
}

// 편지 3탄 — 받은 사람이 이 편지를 '처음' 여는가? 맞으면 firstOpenedAt 을 찍고 true(→ 봉투 재생).
//   트랜잭션이라 폰·데스크톱에서 동시에 열어도 한 대만 true. 보낸 사람·옛 편지(revealVersion 없음)·이미 연 편지·
//   예약 도착 전·오프라인(트랜잭션 실패)은 false → 봉투 없이 바로 편지(애니메이션 때문에 편지가 막히면 안 된다).
export async function claimFirstOpen(letterId: string, me: string): Promise<boolean> {
  if (isDemo()) {
    const ref = doc(db, 'letters', letterId);
    const snap = await getDoc(ref);
    const d = snap.data() as Partial<Letter> | undefined;
    if (!d || d.to !== me || d.revealVersion !== 1 || d.firstOpenedAt || d.sealed === true) return false;
    await settleDemoWrite(updateDoc(ref, { firstOpenedAt: Timestamp.now() }));
    return true;
  }
  try {
    return await runTransaction(db, async (tx) => {
      const ref = doc(db, 'letters', letterId);
      const snap = await tx.get(ref);
      if (!snap.exists()) return false;
      const d = snap.data() as Partial<Letter>;
      if (d.to !== me || d.revealVersion !== 1 || d.firstOpenedAt || d.sealed === true) return false;
      tx.update(ref, { firstOpenedAt: serverTimestamp() });
      return true;
    });
  } catch {
    return false;
  }
}

// 보낸 편지 수정 — 본인이 보낸 편지의 본문을 고친다. editedAt 기록(수정됨 표시용).
// 도착 푸시는 다시 보내지 않는다(수정은 조용히). 손글씨·음성·이모티콘 수정은 추후 확장.
export async function updateLetter(id: string, patch: { body?: string }): Promise<void> {
  const data: Record<string, unknown> = { editedAt: isDemo() ? Timestamp.now() : serverTimestamp() };
  if (patch.body != null) data.body = patch.body.trim();
  // updateDoc의 UpdateData 제네릭 마찰 회피
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await settleDemoWrite(updateDoc(doc(db, 'letters', id), data as any));
}

// 음성 Blob을 Firebase Storage에 올리고 다운로드 URL 반환.
// 경로: voices/{보낸사람}/{timestamp}.{ext}  (Storage 콘솔에서 정리해 보기 좋게)
export async function uploadVoice(blob: Blob, fromName: string): Promise<string> {
  if (isDemo()) return URL.createObjectURL(blob);
  const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
  const safeName = fromName.replace(/[^\w가-힣]/g, '_') || 'anon';
  const path = `voices/${safeName}/${Date.now()}.${ext}`;
  const r = storageRef(storage, path);
  await uploadBytes(r, blob, { contentType: blob.type || 'audio/webm' });
  return await getDownloadURL(r);
}
