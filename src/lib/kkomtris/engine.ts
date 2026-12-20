// 꼼트리스 규칙(화면 없는 순수 계산) — 체험판(kkom-upgrade/kkomtris-demo, 우댕 12/21 「무슨 체험판이 이리 재밌어? 가보자」)을 그대로 옮겼다.
//   판 6칸 × 10줄. 꾸러미 = 1칸·2칸·3칸 줄·3칸 꺾임·하트(6칸). 칸마다 주인('k' 꼼이 / 'u' 꿀됑) 얼굴 도장.
//   놓을 때 순서: 놓기 → 장난 구름 세기(2번 놓으면 하트) → 꼼이·꿀됑 도장이 맞닿으면 「꼭!」(+30점, 빈칸 하나를 하트로) → 가득 찬 줄 찾기.
//   ⚠️ 테트리스를 베끼지 않는다: 일곱 조각·검은 우물·다음/보관 칸·음악 없음. 「게임 오버」라는 말도 쓰지 않는다(구름 위로 밀려 올라감).

export const COLS = 6;
export const ROWS = 10;
/** 판 위 하늘 띠(낙하산이 내려오는 자리), 칸 단위. */
export const SKY_ROWS = 1.5;
export const LINE_PTS = [0, 100, 250, 450, 700];
export const HUG_PTS = 30;
export const RELAY_PER_TURN = 8;
export const RELAY_GOAL = 10;
export const DAILY_COUNT = 14;

export type Who = 'k' | 'u';
export type Cell =
  | { t: 'k' | 'u' }
  | { t: 'h' }                 // 하트 칸
  | { t: 'c'; n: number };     // 장난 구름(n 번 더 놓으면 하트)
export type Grid = (Cell | null)[][];
export type Pt = [number, number];
export interface PieceShape { cells: Pt[]; o: Who }
export interface Piece extends PieceShape { r: number; c: number }

const SHAPES: { cells: Pt[]; w: number; heart?: boolean }[] = [
  { cells: [[0, 0]], w: 20 },
  { cells: [[0, 0], [0, 1]], w: 26 },
  { cells: [[0, 0], [0, 1], [0, 2]], w: 20 },
  { cells: [[0, 0], [1, 0], [1, 1]], w: 26 },
  { cells: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2], [2, 1]], w: 8, heart: true },
];
const WSUM = SHAPES.reduce((a, s) => a + s.w, 0);

export const other = (w: Who): Who => (w === 'k' ? 'u' : 'k');

/** 씨앗이 같으면 같은 수열(하루 한 판 — 둘이 같은 꾸러미). */
export function rng32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function norm(cs: Pt[]): Pt[] {
  const mr = Math.min(...cs.map((c) => c[0]));
  const mc = Math.min(...cs.map((c) => c[1]));
  return cs.map(([r, c]) => [r - mr, c - mc] as Pt);
}
export const rot = (cs: Pt[]): Pt[] => norm(cs.map(([r, c]) => [c, -r] as Pt));
export const widthOf = (cs: Pt[]) => Math.max(...cs.map((c) => c[1])) + 1;
export const newGrid = (): Grid => Array.from({ length: ROWS }, () => Array<Cell | null>(COLS).fill(null));
export const cloneGrid = (g: Grid): Grid => g.map((row) => row.map((q) => (q ? { ...q } : null)));

/** 이어 쌓기를 받을 때 판이 너무 높으면 맨 위 두 줄을 비운다. g를 바꾸고 비운 칸 수를 돌려준다. */
export function breathe(g: Grid): number {
  let cleared = 0;
  for (let r = 0; r < Math.min(2, g.length); r++) for (let c = 0; c < COLS; c++) {
    if (!g[r]?.[c]) continue;
    g[r][c] = null;
    cleared++;
  }
  return cleared;
}

export function makePiece(rand: () => number, owner: Who): PieceShape {
  let v = rand() * WSUM;
  let sh = SHAPES[0];
  for (const s of SHAPES) { if ((v -= s.w) < 0) { sh = s; break; } }
  let cells = norm(sh.cells);
  const turns = sh.heart ? 0 : Math.floor(rand() * 4);
  for (let i = 0; i < turns; i++) cells = rot(cells);
  return { cells, o: owner };
}

export function fits(g: Grid, cs: Pt[], r: number, c: number): boolean {
  for (const [dr, dc] of cs) {
    const y = r + dr, x = c + dc;
    if (x < 0 || x >= COLS || y >= ROWS) return false;
    if (y >= 0 && g[y][x]) return false;
  }
  return true;
}
export function dropRow(g: Grid, cs: Pt[], r: number, c: number): number {
  while (fits(g, cs, r + 1, c)) r++;
  return r;
}

/** 「꼭!」 했을 때 하트로 채울 빈칸 — 하나만 비어 있는 가장 아래 줄, 없으면 칸이 섞인 가장 아래 줄의 왼쪽 빈칸. */
export function heartSpot(g: Grid): Pt | null {
  for (let pass = 0; pass < 2; pass++) {
    for (let r = ROWS - 1; r >= 0; r--) {
      const e: number[] = []; let f = 0;
      for (let c = 0; c < COLS; c++) { if (g[r][c]) f++; else e.push(c); }
      if (!f || !e.length) continue;
      if (pass === 0 && e.length !== 1) continue;
      return [r, e[0]];
    }
  }
  return null;
}

export interface SettleResult {
  over?: boolean;
  placed: Pt[];
  turned: Pt[];          // 구름 → 하트로 바뀐 칸
  hug: [Pt, Pt] | null;  // 맞닿은 두 칸
  heartAt: Pt | null;
  full: number[];        // 가득 찬 줄(아직 안 지움)
}

/** 놓기. g 를 바꾼다. 꾸러미가 판 위로 삐져나오면 over. */
export function settle(g: Grid, p: Piece): SettleResult {
  for (const [dr] of p.cells) if (p.r + dr < 0) return { over: true, placed: [], turned: [], hug: null, heartAt: null, full: [] };
  const placed = p.cells.map(([dr, dc]) => [p.r + dr, p.c + dc] as Pt);
  for (const [y, x] of placed) g[y][x] = { t: p.o };
  const turned: Pt[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const q = g[r][c];
    if (q && q.t === 'c') { q.n--; if (q.n <= 0) { g[r][c] = { t: 'h' }; turned.push([r, c]); } }
  }
  const isP = (y: number, x: number) => placed.some(([a, b]) => a === y && b === x);
  let hug: [Pt, Pt] | null = null;
  out: for (const [y, x] of placed) {
    for (const [dy, dx] of [[1, 0], [0, -1], [0, 1], [-1, 0]]) {
      const yy = y + dy, xx = x + dx;
      if (yy < 0 || yy >= ROWS || xx < 0 || xx >= COLS || isP(yy, xx)) continue;
      const q = g[yy][xx];
      if (q && (q.t === 'k' || q.t === 'u') && q.t !== p.o) { hug = [[y, x], [yy, xx]]; break out; }
    }
  }
  let heartAt: Pt | null = null;
  if (hug) { heartAt = heartSpot(g); if (heartAt) g[heartAt[0]][heartAt[1]] = { t: 'h' }; }
  const full: number[] = [];
  for (let r = 0; r < ROWS; r++) if (g[r].every(Boolean)) full.push(r);
  return { placed, turned, hug, heartAt, full };
}

export function removeRows(g: Grid, rows: number[]): Grid {
  const k = g.filter((_, i) => !rows.includes(i));
  while (k.length < ROWS) k.unshift(Array<Cell | null>(COLS).fill(null));
  return k;
}

/** 장난 구름을 놓을 자리 — 각 열에서 떨어지면 닿을 칸 중 위에서 4번째 줄 아래. 없으면 null. */
export function cloudSpot(g: Grid, rand: () => number): Pt | null {
  const opts: Pt[] = [];
  for (let c = 0; c < COLS; c++) {
    let t = 0;
    while (t < ROWS && !g[t][c]) t++;
    const land = t - 1;
    if (land >= 3) opts.push([land, c]);
  }
  return opts.length ? opts[Math.floor(rand() * opts.length)] : null;
}

/** 꿀방울로 녹일 칸 — 아래 빈칸을 덮은 가장 낮은 뚜껑, 없으면 가장 위 칸. */
export function meltTarget(g: Grid): Pt | null {
  for (let r = ROWS - 1; r >= 0; r--) for (let c = 0; c < COLS; c++) {
    if (g[r][c]) continue;
    let a = r - 1;
    while (a >= 0 && !g[a][c]) a--;
    if (a >= 0) return [a, c];
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (g[r][c]) return [r, c];
  return null;
}

function shapeScore(g: Grid) {
  let holes = 0, agg = 0, bump = 0, prev: number | null = null;
  for (let c = 0; c < COLS; c++) {
    let h = 0, seen = false;
    for (let r = 0; r < ROWS; r++) {
      if (g[r][c]) { if (!seen) { h = ROWS - r; seen = true; } } else if (seen) holes++;
    }
    agg += h;
    if (prev !== null) bump += Math.abs(h - prev);
    prev = h;
  }
  return { holes, agg, bump };
}

/** 컴퓨터가 꾸러미를 놓아 본 판(시연 모드에서 상대 판 대신). */
export function botPlay(seq: PieceShape[], rand: () => number): Grid { return botRun(seq, rand).grid; }
/** 컴퓨터가 놓아 본 판 + 점수(시연 모드 하루 한 판의 상대 몫). */
export function botRun(seq: PieceShape[], rand: () => number): { grid: Grid; score: number; lines: number; hugs: number } {
  let g = newGrid(), score = 0, lines = 0, hugs = 0;
  for (const pc of seq) {
    let best: { s: number; g: Grid; n: number; hug: boolean } | null = null;
    let cs = pc.cells;
    for (let t = 0; t < 4; t++) {
      for (let c = 0; c <= COLS - widthOf(cs); c++) {
        if (!fits(g, cs, 0, c)) continue;
        const r = dropRow(g, cs, 0, c);
        const gg = cloneGrid(g);
        const res = settle(gg, { cells: cs, r, c, o: pc.o });
        if (res.over) continue;
        const g2 = res.full.length ? removeRows(gg, res.full) : gg;
        const e = shapeScore(g2);
        const s = res.full.length * 8 + (res.hug ? 3 : 0) - e.holes * 4 - e.agg * 0.35 - e.bump * 0.25 + rand() * 1.2;
        if (!best || s > best.s) best = { s, g: g2, n: res.full.length, hug: !!res.hug };
      }
      cs = rot(cs);
    }
    if (!best) break;
    g = best.g; lines += best.n; score += LINE_PTS[Math.min(4, best.n)];
    if (best.hug) { hugs++; score += HUG_PTS; }
  }
  return { grid: g, score, lines, hugs };
}

/** 한국 날짜 'YYYYMMDD'(하루 한 판 열쇠·씨앗). */
export function kstYmd(d = new Date()): string {
  const k = new Date(d.getTime() + 9 * 3600_000);
  return `${k.getUTCFullYear()}${String(k.getUTCMonth() + 1).padStart(2, '0')}${String(k.getUTCDate()).padStart(2, '0')}`;
}

/** 오늘의 꾸러미 14개(둘이 똑같이 받는다). */
export function dailySeq(ymd: string): PieceShape[] {
  const r = rng32(Number(ymd));
  return Array.from({ length: DAILY_COUNT }, () => {
    const o: Who = r() < 0.5 ? 'k' : 'u';
    return makePiece(r, o);
  });
}

/** 같은 자리에 둘 다 놓은 칸(두 판 합친 한 장면의 하트). */
export function overlap(a: Grid, b: Grid): Pt[] {
  const both: Pt[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (a[r][c] && b[r][c]) both.push([r, c]);
  return both;
}

// ── 저장용 글자(60자): '.' 빈칸 · k · u · h · 구름은 남은 횟수 숫자('1'·'2') ──
export function encodeGrid(g: Grid): string {
  let s = '';
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const q = g[r][c];
    s += !q ? '.' : q.t === 'c' ? String(Math.max(1, Math.min(9, q.n))) : q.t;
  }
  return s;
}
export function decodeGrid(s: string | undefined | null): Grid {
  const g = newGrid();
  if (typeof s !== 'string' || s.length !== ROWS * COLS) return g;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i], r = Math.floor(i / COLS), c = i % COLS;
    if (ch === 'k' || ch === 'u' || ch === 'h') g[r][c] = { t: ch };
    else if (ch >= '1' && ch <= '9') g[r][c] = { t: 'c', n: Number(ch) };
  }
  return g;
}
