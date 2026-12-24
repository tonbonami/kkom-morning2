import type { ChatMessage } from './chat';
import { isDemo } from './demo';

const DB_NAME = 'kkom-chat-search-v1';
const LOCAL_KEY = 'kkom-chat-search-v1';
const PAGE_SIZE = 500;

export interface ChatSearchRow {
  id: string;
  from: string;
  text: string;
  createdAt: number;
  editedAt?: number;
  deleted?: boolean;
  capsule?: boolean;
  kind?: 'calendar' | 'errand';
  links: string[];
}

export interface ChatSearchLink extends ChatSearchRow {
  url: string;
}

interface SearchCursor { id: string; createdAt: number }
interface StoredSearch { rows: ChatSearchRow[]; cursor: SearchCursor | null }

export interface SearchSyncProgress {
  collected: number;
  total?: number;
  syncing: boolean;
}

// ChatPanel의 링크 판정과 같은 범위. 끝의 문장부호는 주소에서 빼 둔다.
const URL_RE = /https?:\/\/[^\s<]+/gi;
export function extractChatLinks(text: string): string[] {
  const found = text.match(URL_RE) ?? [];
  return [...new Set(found.map((raw) => raw.replace(/[),.\]]+$/, '')).filter(Boolean))];
}

export function toSearchRow(message: ChatMessage): ChatSearchRow | null {
  if (!message.createdAt) return null;
  return {
    id: message.id,
    from: message.from,
    text: message.text ?? '',
    createdAt: message.createdAt.getTime(),
    ...(message.editedAt ? { editedAt: message.editedAt.getTime() } : {}),
    ...(message.deleted ? { deleted: true } : {}),
    ...(message.capsule ? { capsule: true } : {}),
    ...(message.kind ? { kind: message.kind } : {}),
    links: extractChatLinks(message.text ?? ''),
  };
}

export function isChatSearchVisible(row: ChatSearchRow, me: string, now = Date.now()): boolean {
  if (row.deleted || row.kind === 'calendar') return false;
  // 왜: 아직 도착하지 않은 상대 타임캡슐은 검색 결과로 먼저 새면 안 된다.
  if (row.capsule && row.from !== me && row.createdAt > now) return false;
  return true;
}

export function searchChatRows(
  rows: ChatSearchRow[], query: string, me: string, now = Date.now(), max = 200,
): ChatSearchRow[] {
  const words = query.trim().toLocaleLowerCase('ko-KR').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return rows
    .filter((row) => {
      if (!row.text || !isChatSearchVisible(row, me, now)) return false;
      const text = row.text.toLocaleLowerCase('ko-KR');
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id))
    .slice(0, max);
}

export function listChatLinks(rows: ChatSearchRow[], me: string, now = Date.now(), max = 300): ChatSearchLink[] {
  const out: ChatSearchLink[] = [];
  const sorted = [...rows].sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
  for (const row of sorted) {
    if (!isChatSearchVisible(row, me, now)) continue;
    for (const url of row.links) {
      out.push({ ...row, url });
      if (out.length >= max) return out;
    }
  }
  return out;
}

interface SearchStore {
  load: () => Promise<StoredSearch>;
  save: (rows: ChatSearchRow[], cursor?: SearchCursor) => Promise<void>;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 요청 실패'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 저장 취소'));
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 저장 실패'));
  });
}

async function openSearchDb(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB_NAME, 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains('messages')) db.createObjectStore('messages', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
  };
  return requestResult(request);
}

async function indexedDbStore(): Promise<SearchStore> {
  const db = await openSearchDb();
  return {
    load: async () => {
      const tx = db.transaction(['messages', 'meta'], 'readonly');
      const done = transactionDone(tx);
      const rowsRequest = tx.objectStore('messages').getAll() as IDBRequest<ChatSearchRow[]>;
      const cursorRequest = tx.objectStore('meta').get('cursor') as IDBRequest<(SearchCursor & { key: string }) | undefined>;
      const [rows, saved] = await Promise.all([requestResult(rowsRequest), requestResult(cursorRequest)]);
      await done;
      return { rows, cursor: saved ? { id: saved.id, createdAt: saved.createdAt } : null };
    },
    save: async (rows, cursor) => {
      const tx = db.transaction(['messages', 'meta'], 'readwrite');
      const done = transactionDone(tx);
      const messages = tx.objectStore('messages');
      rows.forEach((row) => messages.put(row));
      if (cursor) tx.objectStore('meta').put({ key: 'cursor', ...cursor });
      await done;
    },
  };
}

function localStorageStore(): SearchStore {
  let memory: StoredSearch = { rows: [], cursor: null };
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null') as StoredSearch | null;
    if (parsed && Array.isArray(parsed.rows)) memory = parsed;
  } catch { /* 깨진 예전 값은 빈 자료로 다시 만든다. */ }
  return {
    load: async () => memory,
    save: async (rows, cursor) => {
      const byId = new Map(memory.rows.map((row) => [row.id, row]));
      rows.forEach((row) => byId.set(row.id, row));
      memory = { rows: [...byId.values()], cursor: cursor ?? memory.cursor };
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(memory));
      } catch {
        // 왜: 5MB를 넘겼다고 검색 화면까지 죽이지 않는다. 이번 실행의 메모리 자료는 그대로 쓴다.
        try { localStorage.removeItem(LOCAL_KEY); } catch { /* noop */ }
      }
    },
  };
}

function memoryStore(): SearchStore {
  let memory: StoredSearch = { rows: [], cursor: null };
  return {
    load: async () => memory,
    save: async (rows, cursor) => {
      const byId = new Map(memory.rows.map((row) => [row.id, row]));
      rows.forEach((row) => byId.set(row.id, row));
      memory = { rows: [...byId.values()], cursor: cursor ?? memory.cursor };
    },
  };
}

async function createStore(): Promise<SearchStore> {
  // 시연 데이터는 새로 심을 때마다 바뀔 수 있어 기기에 남기지 않는다.
  if (isDemo() || typeof window === 'undefined') return memoryStore();
  if (!('indexedDB' in window)) return localStorageStore();
  try { return await indexedDbStore(); }
  catch { return localStorageStore(); }
}

export function startChatSearchSync({
  onRows,
  onProgress,
  onError,
}: {
  onRows: (rows: ChatSearchRow[], replace?: boolean) => void;
  onProgress: (progress: SearchSyncProgress) => void;
  onError?: () => void;
}): () => void {
  let stopped = false;
  let unsubscribe: (() => void) | null = null;

  void (async () => {
    try {
      const { fetchMessageCount, fetchMessagesFrom, subscribeMessages } = await import('./chat');
      const store = await createStore();
      if (stopped) return;
      const saved = await store.load();
      if (stopped) return;
      onRows(saved.rows, true);
      const known = new Set(saved.rows.map((row) => row.id));
      let total: number | undefined;
      let syncing = true;
      const report = () => onProgress({ collected: known.size, total, syncing });
      report();
      // 개수 집계는 본문을 내려받지 않는다. 시연은 오프라인 Firestore라 건너뛴다.
      if (!isDemo()) void fetchMessageCount().then((count) => {
        if (stopped) return;
        total = count;
        report();
      }).catch(() => { /* 오프라인이면 모은 개수만 보여 준다. */ });

      // 최근 200개는 열린 동안 계속 덮어써 수정·삭제를 반영한다(열 때마다 읽는 양 — 500 은 많아서 Claude 가 줄임).
      unsubscribe = subscribeMessages((messages) => {
        if (stopped || messages.length === 0) return;
        const rows = messages.map(toSearchRow).filter((row): row is ChatSearchRow => row != null);
        rows.forEach((row) => known.add(row.id));
        onRows(rows);
        void store.save(rows);
      }, 200);

      // 도착 전 타임캡슐은 저장 시각이 미래라 「여기까지 모았음」이 미래로 넘어간다 — 그 뒤 새 톡이 찾기에서 빠졌다(12/25).
      //   이미 미래로 저장된 표시는 버리고 처음부터 다시 모은다.
      let cursor = saved.cursor && saved.cursor.createdAt <= Date.now() ? saved.cursor : undefined;
      while (!stopped) {
        const from = cursor ? { id: cursor.id, createdAt: new Date(cursor.createdAt) } : new Date(0);
        const page = await fetchMessagesFrom(from, PAGE_SIZE);
        if (stopped) return;
        const rows = page.msgs.map(toSearchRow).filter((row): row is ChatSearchRow => row != null);
        const last = [...page.msgs].reverse().find((message) => message.createdAt && message.createdAt.getTime() <= Date.now());
        if (last?.createdAt) cursor = { id: last.id, createdAt: last.createdAt.getTime() };
        rows.forEach((row) => known.add(row.id));
        if (rows.length) onRows(rows);
        // 왜: 첫 실행이 오프라인이면 Firestore 캐시에 최근 일부만 있어도 done처럼 보인다.
        // 그 커서를 영구 저장하면 다음 온라인 실행에서도 그보다 오래된 대화를 건너뛰므로, 서버 응답 커서만 남긴다.
        const safeCursor = isDemo() || !page.fromCache ? cursor : undefined;
        await store.save(rows, safeCursor ?? undefined);
        if (stopped) return;
        syncing = !page.done;
        report();
        if (page.done || !last) break;
        // 긴 첫 수집 중에도 화면 입력과 스크롤이 끊기지 않게 한 프레임 양보한다.
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
      if (!stopped) { syncing = false; report(); }
    } catch {
      if (!stopped) { onProgress({ collected: 0, syncing: false }); onError?.(); }
    }
  })();

  return () => { stopped = true; unsubscribe?.(); };
}
