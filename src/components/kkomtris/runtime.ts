// 꼼트리스 놀이 판(캔버스·손가락·시간) — 체험판의 움직임을 그대로 옮겼다. 화면 위 글·창은 React(KkomtrisGame)가 그린다.
import {
  COLS, ROWS, SKY_ROWS, LINE_PTS, HUG_PTS, RELAY_GOAL, dropRow, fits, makePiece, newGrid, removeRows, rot, settle, widthOf,
  meltTarget, type Grid, type PieceShape, type Who,
} from '@/lib/kkomtris/engine';
import { tapHaptic } from '@/lib/nativeHaptics';
import { COL, blanket, drawCell, heartPath, rrect, sizeCanvas, sky, type Faces } from './draw';

export type RunCfg =
  | { mode: 'solo'; limit: 60 | 120 | 0 }   // 0 = 끝까지(시간 없음)
  | { mode: 'relay'; me: Who; grid: Grid; left: number; team: number; hugs: number; honey: boolean }
  | { mode: 'daily'; seq: PieceShape[] };

export interface Snap { grid: Grid; score: number; lines: number; team: number; hugs: number; placed: number; left: number; honey: boolean }
export type EndKind = 'solo' | 'over' | 'pass' | 'won' | 'daily';
export type HudItem = [label: string, value: string];
export interface Hud { a: HudItem; b: HudItem; c: HudItem; next: PieceShape | null }
export interface Callbacks {
  onHud: (h: Hud) => void;
  onEnd: (kind: EndKind, s: Snap) => void;
  onLock?: (s: Snap) => void;
  onHug?: (who: Who, row: number, col: number) => void;   // 안은 자리(판 줄·칸, 0이 맨 위·왼쪽)
  onLines?: (n: number, row: number) => void;
}

interface Falling extends PieceShape { r: number; c: number; vy: number; vx: number }
type Fx = { k: 'text'; x: number; y: number; txt: string; t: number } | { k: 'heart'; x0: number; y0: number; x1: number; y1: number; t: number };
interface Anim { k: 'pop' | 'squish'; r: number; c: number; t: number }

const easeBack = (k: number) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);

export class KkomtrisRuntime {
  private ctx: CanvasRenderingContext2D;
  private cell = 44;
  private cfg: RunCfg | null = null;
  private grid: Grid = newGrid();
  private piece: Falling | null = null;
  private next: PieceShape | null = null;
  private score = 0; private lines = 0; private team = 0; private hugs = 0; private placed = 0;
  private left = 8; private honey = false; private idx = 0;
  private running = false; private paused = false; private held = false;   // held = 「그만할까요?」 묻는 동안 멈춤
  private acc = 0; private speed = 760; private time = 0;
  private clear: { rows: number[]; t: number } | null = null;
  private fx: Fx[] = []; private anim: Anim[] = [];
  private bumpT = -1e9; private now = 0; private lastT = 0; private raf = 0;
  private hudCache = '';
  private rm: boolean;
  private tp: { x: number; y: number; ax: number; t: number; moved: boolean; dropped: boolean } | null = null;
  private off: (() => void)[] = [];

  constructor(private cv: HTMLCanvasElement, private faces: Faces, private cb: Callbacks) {
    this.ctx = cv.getContext('2d')!;
    this.rm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Document | Window, ev: K | string, fn: EventListener) => {
      el.addEventListener(ev, fn); this.off.push(() => el.removeEventListener(ev, fn));
    };
    on(cv, 'pointerdown', ((e: PointerEvent) => {
      if (!this.live()) return;
      cv.setPointerCapture(e.pointerId);
      this.tp = { x: e.clientX, y: e.clientY, ax: e.clientX, t: performance.now(), moved: false, dropped: false };
    }) as EventListener);
    on(cv, 'pointermove', ((e: PointerEvent) => {
      const tp = this.tp; if (!tp) return;
      const dx = e.clientX - tp.ax, tx = e.clientX - tp.x, dy = e.clientY - tp.y, step = Math.max(22, this.cell * 0.55);
      if (Math.abs(tx) > 10 || Math.abs(dy) > 10) tp.moved = true;
      if (!tp.dropped && dy >= this.cell * 0.8 && dy >= Math.abs(tx) * 1.15) { tp.dropped = true; this.hard(); return; }
      if (!tp.dropped && Math.abs(dx) >= step) {
        const n = Math.trunc(dx / step);
        for (let i = 0; i < Math.abs(n); i++) this.move(Math.sign(n));
        tp.ax += n * step;
      }
    }) as EventListener);
    on(cv, 'pointerup', (() => { if (this.tp && !this.tp.moved && performance.now() - this.tp.t <= 280) this.rotate(); this.tp = null; }) as EventListener);
    on(cv, 'pointercancel', (() => { this.tp = null; }) as EventListener);
    on(window, 'keydown', ((e: KeyboardEvent) => {
      if (!this.live()) return;
      const k = e.key;
      if (k === 'ArrowLeft') this.move(-1); else if (k === 'ArrowRight') this.move(1);
      else if (k === 'ArrowUp' || k === 'x') this.rotate(); else if (k === 'ArrowDown') this.soft();
      else if (k === ' ') this.hard(); else return;
      e.preventDefault();
    }) as EventListener);
    on(document, 'visibilitychange', (() => { this.paused = document.hidden; this.lastT = 0; }) as EventListener);
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() { cancelAnimationFrame(this.raf); this.off.forEach((f) => f()); this.off = []; this.running = false; }

  fit(cell: number) { this.cell = cell; sizeCanvas(this.cv, cell * COLS, Math.round(cell * (ROWS + SKY_ROWS))); }
  get cellSize() { return this.cell; }

  /** 놀지 않을 때 판만 보여 준다(상대 차례 기다리기·끝난 판). */
  show(grid: Grid) { this.running = false; this.piece = null; this.clear = null; this.grid = grid.map((r) => r.map((q) => (q ? { ...q } : null))); }

  start(cfg: RunCfg) {
    this.cfg = cfg;
    this.score = 0; this.lines = 0; this.placed = 0; this.idx = 0; this.time = 0; this.acc = 0;
    this.fx = []; this.anim = []; this.clear = null; this.piece = null; this.next = null; this.held = false; this.hudCache = '';
    if (cfg.mode === 'relay') {
      this.grid = cfg.grid.map((r) => r.map((q) => (q ? { ...q } : null)));
      this.team = cfg.team; this.hugs = cfg.hugs; this.left = cfg.left; this.honey = cfg.honey; this.speed = 680;
    } else {
      this.grid = newGrid(); this.team = 0; this.hugs = 0; this.left = 0; this.honey = false;
      this.speed = cfg.mode === 'solo' ? 760 : 680;
    }
    this.running = true;
    this.next = this.takeNext();
    this.spawn();
  }

  snap(): Snap {
    return { grid: this.grid.map((r) => r.map((q) => (q ? { ...q } : null))), score: this.score, lines: this.lines, team: this.team, hugs: this.hugs, placed: this.placed, left: this.left, honey: this.honey };
  }

  private live() { return this.running && !this.clear && !this.paused && !this.held && !!this.piece; }
  /** 잠깐 멈춤(그만할까요? 창). 풀면 시간·낙하가 이어진다. */
  hold(on: boolean) { this.held = on; this.lastT = 0; }

  private takeNext(): PieceShape | null {
    const cfg = this.cfg; if (!cfg) return null;
    if (cfg.mode === 'daily') {
      if (this.idx >= cfg.seq.length) return null;
      return cfg.seq[this.idx++];
    }
    const o: Who = cfg.mode === 'relay' ? (Math.random() < 0.7 ? cfg.me : (cfg.me === 'k' ? 'u' : 'k')) : (Math.random() < 0.5 ? 'k' : 'u');
    return makePiece(Math.random, o);
  }

  private spawn() {
    const cfg = this.cfg; if (!cfg) return;
    const pc = this.next;
    if (!pc) return this.end(cfg.mode === 'daily' ? 'daily' : 'over');
    this.next = cfg.mode === 'relay' && this.left <= 1 ? null : this.takeNext();
    const c = Math.floor((COLS - widthOf(pc.cells)) / 2);
    const p: Falling = { cells: pc.cells, o: pc.o, r: 0, c, vy: -1.3, vx: c };
    if (!fits(this.grid, p.cells, p.r, p.c)) { this.piece = null; return this.end(cfg.mode === 'daily' ? 'daily' : 'over'); }
    this.piece = p; this.acc = 0;
  }

  move(d: number) { if (!this.live()) return; const p = this.piece!; if (fits(this.grid, p.cells, p.r, p.c + d)) p.c += d; }
  rotate() {
    if (!this.live()) return;
    const p = this.piece!, cs = rot(p.cells);
    for (const k of [0, -1, 1, -2, 2]) if (fits(this.grid, cs, p.r, p.c + k)) { p.cells = cs; p.c += k; void tapHaptic(); return; }
    if (p.r > 0) for (const k of [0, -1, 1]) if (fits(this.grid, cs, p.r - 1, p.c + k)) { p.cells = cs; p.c += k; p.r--; void tapHaptic(); return; }
  }
  soft() { if (!this.live()) return; const p = this.piece!; if (fits(this.grid, p.cells, p.r + 1, p.c)) { p.r++; this.acc = 0; } else this.lock(); }
  hard() { if (!this.live()) return; const p = this.piece!; p.r = dropRow(this.grid, p.cells, p.r, p.c); this.lock(); }

  /** 꿀방울 — 막힌 칸 하나 녹이기. 녹였으면 true. */
  melt(): boolean {
    if (!this.honey || !this.running || this.paused || this.held) return false;
    const tg = meltTarget(this.grid);
    if (!tg) return false;
    const p = this.piece;
    if (p && p.cells.some(([dr, dc]) => p.r + dr === tg[0] && p.c + dc === tg[1])) return false;
    this.grid[tg[0]][tg[1]] = null; this.honey = false;
    this.fx.push({ k: 'text', x: tg[1] + 0.5, y: tg[0] + 0.5, txt: '사르르', t: this.now });
    this.cb.onLock?.(this.snap());
    return true;
  }
  get hasHoney() { return this.honey; }

  private lock() {
    const p = this.piece!; this.piece = null;
    const res = settle(this.grid, p);
    if (res.over) return this.end(this.cfg?.mode === 'daily' ? 'daily' : 'over');
    this.placed++; this.bumpT = this.now;
    if (this.cfg?.mode === 'relay') this.left--;
    for (const [r, c] of res.turned) { this.anim.push({ k: 'pop', r, c, t: this.now }); this.fx.push({ k: 'text', x: c + 0.5, y: r + 0.5, txt: '하트!', t: this.now }); }
    if (res.hug) {
      this.hugs++; this.score += HUG_PTS;
      for (const [r, c] of res.hug) this.anim.push({ k: 'squish', r, c, t: this.now });
      const [a, b] = res.hug, cx = (a[1] + b[1]) / 2 + 0.5, cy = (a[0] + b[0]) / 2 + 0.5;
      this.fx.push({ k: 'text', x: cx, y: cy, txt: '꼭!', t: this.now + (res.full.length ? 300 : 0) });
      if (res.heartAt) {
        this.fx.push({ k: 'heart', x0: cx, y0: cy, x1: res.heartAt[1] + 0.5, y1: res.heartAt[0] + 0.5, t: this.now });
        this.anim.push({ k: 'pop', r: res.heartAt[0], c: res.heartAt[1], t: this.now + 380 });
      }
      this.cb.onHug?.(p.o, cy, cx);
    }
    if (res.full.length) {
      this.lines += res.full.length; this.team += res.full.length;
      this.score += LINE_PTS[Math.min(4, res.full.length)];
      const cl = { rows: res.full, t: this.now };
      this.clear = cl;
      setTimeout(() => this.finishClear(cl), 330);
      this.fx.push({ k: 'text', x: COLS / 2, y: Math.max(0.6, res.full[0] - 0.9), txt: `${res.full.length}줄!`, t: this.now });
      this.cb.onLines?.(res.full.length, res.full[0]);
    } else this.afterLock();
    if (!res.hug && !res.full.length) void tapHaptic();
  }
  private finishClear(cl: { rows: number[]; t: number }) {
    if (this.clear !== cl || !this.running) return;
    this.grid = removeRows(this.grid, cl.rows); this.clear = null; this.afterLock();
  }
  private afterLock() {
    if (this.cfg?.mode === 'relay') {
      this.cb.onLock?.(this.snap());
      if (this.team >= RELAY_GOAL) return this.end('won');
      if (this.left <= 0) return this.end('pass');
    }
    this.spawn();
  }
  private end(kind: EndKind) { this.running = false; this.piece = null; this.cb.onEnd(kind, this.snap()); }

  private scaleAt(r: number, c: number): [number, number] | null {
    let sc: [number, number] | null = null;
    for (const a of this.anim) {
      if (a.r !== r || a.c !== c) continue;
      const k = (this.now - a.t) / (a.k === 'pop' ? 280 : 360);
      if (a.k === 'pop') { if (k < 0) return [0, 0]; if (k < 1) { const v = Math.max(0, easeBack(k)); sc = [v, v]; } }
      else if (k >= 0 && k < 1) { const v = Math.sin(k * Math.PI); sc = [1 + 0.28 * v, 1 - 0.22 * v]; }
    }
    return sc;
  }

  private drawChute(p: Falling, s: number) {
    const ctx = this.ctx;
    const w = widthOf(p.cells), px = (p.vx + w / 2) * s, py = p.vy * s, k = COL[p.o];
    const cw = Math.max(0.8, w * 0.5) * s, cy = -s * 1.05, chh = s * 0.42, fy = -s * 0.42, fr = s * 0.6;
    // 판 가장자리에선 천·얼굴을 안쪽으로 밀고 줄만 꾸러미에 닿게(잘림 방지 — Aside 검수 15)
    const half = Math.max(cw, fr) + 3, W = COLS * s, cx = Math.min(W - half, Math.max(half, px)), dx = px - cx;
    ctx.save(); ctx.translate(cx, py); if (!this.rm) ctx.rotate(Math.sin(this.now / 300) * 0.06);
    ctx.strokeStyle = 'rgba(110,90,100,.5)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-cw * 0.95, cy); ctx.lineTo(dx - w * s / 2 + s * 0.15, 0); ctx.moveTo(cw * 0.95, cy); ctx.lineTo(dx + w * s / 2 - s * 0.15, 0); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, cy, cw, chh, 0, Math.PI, 0); ctx.closePath(); ctx.fillStyle = k.f; ctx.fill();
    ctx.lineWidth = Math.max(1.2, s * 0.05); ctx.strokeStyle = k.s; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, cy - chh); ctx.lineTo(0, cy); ctx.moveTo(-cw * 0.5, cy - chh * 0.86); ctx.lineTo(-cw * 0.5, cy); ctx.moveTo(cw * 0.5, cy - chh * 0.86); ctx.lineTo(cw * 0.5, cy); ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, fy, fr, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.save(); ctx.clip();
    const im = this.faces[p.o];
    if (im.complete && im.naturalWidth > 0) ctx.drawImage(im, -fr, fy - fr, fr * 2, fr * 2);
    ctx.restore();
    ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.strokeStyle = k.s; ctx.beginPath(); ctx.arc(0, fy, fr, 0, 7); ctx.stroke();
    ctx.restore();
  }

  private draw(dt: number) {
    const ctx = this.ctx, s = this.cell, W = s * COLS, top = SKY_ROWS * s, H = top + s * ROWS;
    ctx.clearRect(0, 0, W, H);
    sky(ctx, W, top, s);
    const bk = (this.now - this.bumpT) / 220, by = !this.rm && bk < 1 ? Math.sin(bk * Math.PI) * s * 0.06 : 0;
    ctx.save(); ctx.translate(0, top + by);
    blanket(ctx, 0, 0, s);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const q = this.grid[r][c]; if (q) drawCell(ctx, this.faces, q, c * s, r * s, s, this.scaleAt(r, c)); }
    if (this.clear) {
      const k = Math.min(1, (this.now - this.clear.t) / 330);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * Math.sin(k * Math.PI)})`;
      for (const r of this.clear.rows) ctx.fillRect(0, r * s, W, s);
    }
    const p = this.piece;
    if (p) {
      const f = Math.min(1, dt * 0.025);
      p.vy += (p.r - p.vy) * Math.max(f, 0.18); p.vx += (p.c - p.vx) * Math.max(f, 0.35);
      if (Math.abs(p.vy - p.r) < 0.01) p.vy = p.r; if (Math.abs(p.vx - p.c) < 0.01) p.vx = p.c;
      const gr = dropRow(this.grid, p.cells, p.r, p.c);
      if (gr > p.r) {
        for (const [dr, dc] of p.cells) {
          rrect(ctx, (p.c + dc) * s + s * 0.08, (gr + dr) * s + s * 0.08, s * 0.84, s * 0.84, s * 0.22);
          ctx.fillStyle = 'rgba(75,57,64,.07)'; ctx.fill();
          ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(75,57,64,.38)'; ctx.setLineDash([s * 0.12, s * 0.1]); ctx.stroke(); ctx.setLineDash([]);
        }
      }
      for (const [dr, dc] of p.cells) drawCell(ctx, this.faces, { t: p.o }, (p.vx + dc) * s, (p.vy + dr) * s, s, null);
      this.drawChute(p, s);
    }
    this.fx = this.fx.filter((f) => this.now - f.t < (f.k === 'heart' ? 380 : 800));
    for (const f of this.fx) {
      const k = (this.now - f.t) / (f.k === 'heart' ? 380 : 800);
      if (k < 0) continue;
      if (f.k === 'heart') {
        const x = (f.x0 + (f.x1 - f.x0) * k) * s, y = (f.y0 + (f.y1 - f.y0) * k) * s - Math.sin(k * Math.PI) * s * 1.2;
        heartPath(ctx, x, y, s * 0.32); ctx.fillStyle = '#ff5f88'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      } else {
        ctx.globalAlpha = Math.min(1, (1 - k) * 2);
        ctx.font = `${Math.round(s * 0.62)}px "Do Hyeon",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const y = f.y * s - k * s * 0.9, hw = ctx.measureText(f.txt).width / 2 + 4;
        const x = Math.min(COLS * s - hw, Math.max(hw, f.x * s));
        ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.strokeText(f.txt, x, y);
        ctx.fillStyle = '#e0577d'; ctx.fillText(f.txt, x, y); ctx.globalAlpha = 1;
      }
    }
    this.anim = this.anim.filter((a) => this.now - a.t < 700);
    ctx.restore();
  }

  private hud() {
    const cfg = this.cfg; if (!cfg) return;
    const sec = Math.floor(this.time / 1000);
    const a: [string, string] = cfg.mode === 'solo' ? (cfg.limit ? ['남은 시간', `${Math.max(0, Math.ceil(cfg.limit - this.time / 1000))}초`] : ['버틴 시간', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`])
      : cfg.mode === 'relay' ? ['내 차례', `${Math.max(0, this.left)}개`]
      : ['남은', `${Math.max(0, cfg.seq.length - this.placed)}개`];
    const b: [string, string] = cfg.mode === 'relay' ? ['지운 줄', `${Math.min(RELAY_GOAL, this.team)}/${RELAY_GOAL}`] : ['점수', String(this.score)];
    const c: [string, string] = ['꼭!', String(this.hugs)];
    const nextKey = this.next ? `${this.next.o}:${this.next.cells.map((p) => p.join('.')).join('/')}` : '-';
    const key = a.join() + b.join() + c.join() + nextKey;
    if (key !== this.hudCache) { this.hudCache = key; this.cb.onHud({ a, b, c, next: this.next }); }
  }

  private update(dt: number, rdt: number) {
    const cfg = this.cfg;
    if (!cfg || !this.running || this.paused || this.held) return;
    if (cfg.mode === 'solo') {
      this.time += rdt;
      if (cfg.limit && this.time >= cfg.limit * 1000) return this.end('solo');
      // 끝까지는 2분 넘어서도 조금 더 빨라진다(끝이 나도록)
      this.speed = Math.max(cfg.limit ? 430 : 320, 760 - (this.time / 1000) * 3);
    }
    if (this.clear) return;
    if (!this.piece) return;
    this.acc += dt;
    if (this.acc >= this.speed) { this.acc = 0; this.soft(); }
  }

  private frame = (t: number) => {
    this.now = t;
    const rdt = this.lastT ? Math.min(1000, t - this.lastT) : 16, dt = Math.min(50, rdt);
    this.lastT = t;
    this.update(dt, rdt); this.draw(dt); this.hud();
    this.raf = requestAnimationFrame(this.frame);
  };
}
