// 「우리 사진」 모아 보기 — 위젯으로 보낸 사진을 모두 남겨 한곳에서 본다.
//
// 우댕 2026-11-30 「사진 위젯으로 보낸 사진 저장 되게 해줘. 지금은 날아가는 거 아냐? 모아서 볼 수 있게.」
//   예전: 위젯 칸(widgetPhoto/{받는 사람})은 한 장뿐이고, 새 사진을 보내면 이전 파일을 지웠다.
//   단 그 사이 낙서가 위젯을 덮으면(widgetPhotoServer) 칸에서 주소가 사라져 이전 파일이 안 지워지고 남았다.
//   이제: 보낼 때마다 widgetPhotoLog 에 한 줄씩 남기고 파일은 지우지 않는다.
//   11/30 이전에 남아 있던 파일 4장은 한 번 기록으로 옮겼다(backfilled: true — Storage 파일 이름이 보낸 시각 ms).
// 모아 보기는 두 곳을 합친다 — ① widgetPhotoLog(전부) ② 지금 위젯 칸 두 개(그 한 장의 메모를 채운다).
// ⚠️ Storage listAll 로 폴더를 훑지 않는다: 지금 storage.rules 는 v1 이라 목록이 거절되고,
//    v2 로 올리면 읽기가 열려 있는 규칙에서 공개 설정만으로 모든 폴더 파일 이름을 뽑을 수 있게 된다.
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db, demoReady } from './firebase';
import type { AlbumPhoto } from '@/components/WidgetPhotoAlbum';

export type AlbumPerson = '우댕' | '꼼이';
export const ALBUM_LOG = 'widgetPhotoLog';
const PEOPLE: AlbumPerson[] = ['우댕', '꼼이'];

const isPerson = (v: unknown): v is AlbumPerson => v === '우댕' || v === '꼼이';
const partnerOf = (p: AlbumPerson): AlbumPerson => (p === '우댕' ? '꼼이' : '우댕');

/** 기록 문서 id — 보낸 시각 + 보낸 사람(같은 ms 에 둘이 보내도 안 겹친다). */
export const albumLogId = (atMs: number, from: AlbumPerson) => `${atMs}_${from}`;

/** 기록·위젯 칸 문서에서 읽는 모양(필드가 빠졌거나 틀린 값이어도 걸러 낸다). */
export type AlbumSource = { path?: unknown; url?: unknown; caption?: unknown; from?: unknown; to?: unknown; atMs?: unknown; kind?: unknown; withChar?: unknown };

/**
 * 기록 + 위젯 칸을 합쳐 최신순으로. 같은 파일(path)은 한 장만 — 주소·메모는 먼저 있는 것, 비어 있으면 뒤의 것으로 채운다.
 * 낙서 칸(kind 'doodle')·주소 없는 것·보낸 사람이나 시각을 모르는 것은 뺀다.
 */
export function mergeAlbum(logs: AlbumSource[], current: AlbumSource[]): AlbumPhoto[] {
  const byKey = new Map<string, AlbumPhoto>();
  const charKnown = new Set<string>();   // withChar 를 실제로 적어 둔 곳에서 읽었나(옮긴 옛 기록엔 없다)
  const take = (s: AlbumSource) => {
    if (s.kind !== undefined && s.kind !== 'photo') return;
    const url = typeof s.url === 'string' && s.url ? s.url : null;
    if (!url) return;
    const path = typeof s.path === 'string' && s.path ? s.path : null;
    const from = isPerson(s.from) ? s.from : isPerson(s.to) ? partnerOf(s.to) : null;
    const atMs = typeof s.atMs === 'number' && Number.isFinite(s.atMs) ? s.atMs : null;
    if (!from || atMs === null) return;
    const key = path ?? `log-${albumLogId(atMs, from)}`;
    const caption = typeof s.caption === 'string' ? s.caption : '';
    // 보낸 사람 브이(위젯이 얹는 캐릭터) — 보내기 화면 기본값이 켬이라 모르면 켬.
    const withChar = typeof s.withChar === 'boolean' ? s.withChar : undefined;
    const had = byKey.get(key);
    if (had) {
      if (!had.caption && caption) had.caption = caption;
      if (!charKnown.has(key) && withChar !== undefined) { had.withChar = withChar; charKnown.add(key); }
      return;
    }
    if (withChar !== undefined) charKnown.add(key);
    byKey.set(key, { key, url, caption, from, atMs, withChar: withChar ?? true });
  };
  logs.forEach(take);
  current.forEach(take);
  return [...byKey.values()].sort((a, b) => b.atMs - a.atMs);
}

/** 모아 보기 한 번 불러오기 — 기록을 못 읽으면 오류(위젯 칸만으로는 「모아 보기」가 안 된다). */
export async function loadWidgetAlbum(): Promise<AlbumPhoto[]> {
  await demoReady;
  const logs = await getDocs(query(collection(db, ALBUM_LOG), orderBy('atMs', 'desc'), limit(1000)))
    .then((s) => s.docs.map((d) => d.data() as AlbumSource))
    .catch((e) => { console.warn('[album] 기록', e); throw new Error('사진을 불러오지 못했어'); });
  const current = await Promise.all(PEOPLE.map((p) => getDoc(doc(db, 'widgetPhoto', p))
    .then((s) => (s.exists() ? [{ ...(s.data() as AlbumSource), to: p }] : []))
    .catch(() => [] as AlbumSource[]))).then((a) => a.flat());
  return mergeAlbum(logs, current);
}
