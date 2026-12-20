// 꼼트리스 그리기(캔버스) — 체험판 그대로: 깅엄 담요 판, 얼굴 도장 칸, 하트 칸, 장난 구름, 낙하산.
import { COLS, ROWS, type Cell, type Grid, type Who } from '@/lib/kkomtris/engine';

export const COL: Record<Who, { f: string; s: string; b: string }> = {
  k: { f: '#ffdbe4', s: '#f09ab2', b: '#fff3f6' },
  u: { f: '#ffe39a', s: '#e0a51a', b: '#fff8de' },
};
export type Faces = Record<Who, HTMLImageElement>;
export const FACE_SRC: Record<Who, string> = { k: '/kkomtris/face-kkomi.webp', u: '/kkomtris/face-kkul.webp' };

export function loadFaces(): Faces {
  const f = { k: new Image(), u: new Image() };
  f.k.src = FACE_SRC.k; f.u.src = FACE_SRC.u;
  return f;
}
const ready = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;

export function sizeCanvas(c: HTMLCanvasElement, W: number, H: number): CanvasRenderingContext2D {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.style.width = W + 'px'; c.style.height = H + 'px';
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const x = c.getContext('2d')!;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  return x;
}

export function rrect(c2: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c2.beginPath(); c2.moveTo(x + r, y);
  c2.arcTo(x + w, y, x + w, y + h, r); c2.arcTo(x + w, y + h, x, y + h, r);
  c2.arcTo(x, y + h, x, y, r); c2.arcTo(x, y, x + w, y, r); c2.closePath();
}
export function heartPath(c2: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  c2.beginPath(); c2.moveTo(cx, cy + s * 0.75);
  c2.bezierCurveTo(cx - s * 1.5, cy - s * 0.2, cx - s * 0.65, cy - s * 1.25, cx, cy - s * 0.45);
  c2.bezierCurveTo(cx + s * 0.65, cy - s * 1.25, cx + s * 1.5, cy - s * 0.2, cx, cy + s * 0.75);
  c2.closePath();
}
export function blanket(c2: CanvasRenderingContext2D, ox: number, oy: number, s: number) {
  const W = s * COLS, H = s * ROWS;
  c2.fillStyle = '#FFFDFC'; c2.fillRect(ox, oy, W, H);
  c2.fillStyle = 'rgba(236,125,156,.075)';
  for (let c = 0; c < COLS; c++) c2.fillRect(ox + c * s + s * 0.35, oy, s * 0.3, H);
  for (let r = 0; r < ROWS; r++) c2.fillRect(ox, oy + r * s + s * 0.35, W, s * 0.3);
}

export function drawCell(c2: CanvasRenderingContext2D, faces: Faces, q: Cell, x: number, y: number, s: number, sc: [number, number] | null) {
  const pad = s * 0.06, w = s - pad * 2, rad = w * 0.28;
  c2.save(); c2.translate(x + s / 2, y + s / 2); if (sc) c2.scale(sc[0], sc[1]);
  if (q.t === 'c') {
    c2.fillStyle = '#f2f5f9'; c2.strokeStyle = '#b9c6d6'; c2.lineWidth = 1.75;
    c2.beginPath(); c2.arc(-w * 0.2, w * 0.1, w * 0.26, 0, 7); c2.arc(w * 0.2, w * 0.1, w * 0.26, 0, 7); c2.fill();
    c2.beginPath(); c2.arc(0, -w * 0.1, w * 0.3, 0, 7); c2.fill();
    c2.beginPath(); c2.arc(-w * 0.2, w * 0.1, w * 0.26, 0.5 * Math.PI, 1.5 * Math.PI); c2.stroke();
    c2.beginPath(); c2.arc(w * 0.2, w * 0.1, w * 0.26, 1.5 * Math.PI, 0.5 * Math.PI); c2.stroke();
    c2.beginPath(); c2.arc(0, -w * 0.1, w * 0.3, 1.1 * Math.PI, 1.9 * Math.PI); c2.stroke();
    if (s > 24) {
      c2.fillStyle = '#7d8da1'; c2.font = `700 ${Math.round(s * 0.28)}px -apple-system,sans-serif`;
      c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(String(q.n), 0, w * 0.05);
    }
  } else if (q.t === 'h') {
    rrect(c2, -w / 2, -w / 2, w, w, rad); c2.fillStyle = '#ffb3c6'; c2.fill();
    c2.lineWidth = 1.75; c2.strokeStyle = '#ef7896'; c2.stroke();
    heartPath(c2, 0, w * 0.02, w * 0.24); c2.fillStyle = '#fff'; c2.fill();
  } else {
    const k = COL[q.t];
    rrect(c2, -w / 2, -w / 2, w, w, rad); c2.fillStyle = k.f; c2.fill();
    c2.lineWidth = 1.75; c2.strokeStyle = k.s; c2.stroke();
    const fr = w * 0.33;
    c2.beginPath(); c2.arc(0, w * 0.04, fr, 0, 7); c2.fillStyle = 'rgba(255,255,255,.82)'; c2.fill();
    c2.save(); c2.clip();
    if (ready(faces[q.t])) c2.drawImage(faces[q.t], -fr, w * 0.04 - fr, fr * 2, fr * 2);
    c2.restore();
  }
  c2.restore();
}

export function paintBoard(c2: CanvasRenderingContext2D, faces: Faces, g: Grid, s: number, ox: number, oy: number) {
  blanket(c2, ox, oy, s);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const q = g[r][c]; if (q) drawCell(c2, faces, q, ox + c * s, oy + r * s, s, null); }
}

/** 하늘 띠(판 위 SKY 칸) — 하늘색 + 구름 네 덩이. */
export function sky(c2: CanvasRenderingContext2D, W: number, top: number, s: number) {
  const g = c2.createLinearGradient(0, 0, 0, top);
  g.addColorStop(0, '#c6e3ff'); g.addColorStop(1, '#eef7ff');
  c2.fillStyle = g; c2.fillRect(0, 0, W, top);
  c2.fillStyle = 'rgba(255,255,255,.85)';
  for (const [x, y, r] of [[0.14, 0.42, 0.16], [0.22, 0.38, 0.12], [0.78, 0.3, 0.14], [0.86, 0.34, 0.1]]) {
    c2.beginPath(); c2.arc(W * x, top * y, s * r * 2, 0, 7); c2.fill();
  }
}

/** 두 판 합친 한 장면 — 왼쪽 a(우댕), 오른쪽 b(꼼이), 같은 자리에 둘 다 놓은 칸엔 하트. */
export function paintMerged(cv: HTMLCanvasElement, faces: Faces, a: Grid, b: Grid, s: number) {
  const top = 2.4 * s, W = s * 12, H = Math.round(top + s * ROWS);
  const c2 = sizeCanvas(cv, W, H);
  sky(c2, W, top, s);
  c2.fillStyle = '#ffd36e'; c2.beginPath(); c2.arc(s * 1.3, s * 1.1, s * 0.75, 0, 7); c2.fill();
  for (const [w, dx] of [['u', -1], ['k', 1]] as [Who, number][]) {
    const r = s * 0.85, x = W / 2 + dx * r * 1.05, y = top - r * 0.95;
    c2.save(); c2.beginPath(); c2.arc(x, y, r, 0, 7); c2.fillStyle = '#fff'; c2.fill(); c2.clip();
    if (ready(faces[w])) c2.drawImage(faces[w], x - r, y - r, r * 2, r * 2);
    c2.restore();
    c2.lineWidth = 2; c2.strokeStyle = COL[w].s; c2.beginPath(); c2.arc(x, y, r, 0, 7); c2.stroke();
  }
  paintBoard(c2, faces, a, s, 0, top); paintBoard(c2, faces, b, s, s * COLS, top);
  c2.fillStyle = 'rgba(236,125,156,.5)'; c2.fillRect(W / 2 - 1, top, 2, s * ROWS);
  // 같은 자리에 둘 다 놓은 칸 — 판 속 하트 칸과 헷갈리지 않게 금색 테두리 + 별(피클 검수 「합친 장면」, 우댕 고르기 바로)
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!(a[r][c] && b[r][c])) continue;
    for (const ox of [0, s * COLS]) {
      rrect(c2, ox + c * s + 1, top + r * s + 1, s - 2, s - 2, s * 0.22);
      c2.lineWidth = 2; c2.strokeStyle = '#d99a00'; c2.stroke();
      starPath(c2, ox + c * s + s * 0.76, top + r * s + s * 0.26, s * 0.24);
      c2.fillStyle = '#ffc21a'; c2.fill(); c2.lineWidth = 1.2; c2.strokeStyle = '#fff'; c2.stroke();
    }
  }
}
function starPath(c2: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
  c2.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? R * 0.45 : R, t = -Math.PI / 2 + (i * Math.PI) / 5;
    c2.lineTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
  }
  c2.closePath();
}
