'use client';

// 꼼톡 말풍선 줄 — 손가락으로 **왼쪽으로 밀면 답장**(카톡처럼).
// 우댕 2026-12-21 「4탄 고르기」에서 고름: 답장 인용이 60일 497번인데 지금은 탭 → 0.26초 기다림 → 메뉴 → 답장.
//
// 방향을 왼쪽으로 한 까닭: 꼼톡 창 전체가 **오른쪽으로 밀면 닫힘**(ChatPanel motion drag 'x', 왼쪽 탄성 0)이라
//   오른쪽 밀기 답장은 창 닫기와 부딪친다. 왼쪽 밀기는 창이 안 움직이고 onDragEnd 도 오른쪽(+110)만 닫는다.
// - 손가락(터치)일 때만. 마우스·펜은 글자 고르기·끌기와 섞여서 끈다(넓은 화면은 메뉴 답장 그대로).
// - 가로로 10px 먼저, 그리고 세로보다 1.4배 넘게 움직여야 잡는다 → 대화 위아래 스크롤은 그대로.
// - 56px 넘게 밀고 놓으면 답장. 그 전엔 손을 따라오다가 놓으면 제자리로. 최대 84px(넘으면 무겁게).
// - 민 뒤에 따라오는 click(탭 메뉴·하트·사진 크게 보기)은 한 번 막는다.
// 지금 메뉴의 「답장」은 그대로 둔다(보조 길).
import { useRef, useState, type ReactNode, type PointerEvent as RPE, type MouseEvent as RME } from 'react';
import { CornerDownRight } from 'lucide-react';
import { tapHaptic } from '@/lib/nativeHaptics';

const SLOP = 10;
const COMMIT = 56;
const MAX = 84;

export default function SwipeReplyRow({ enabled, onReply, className, children }: {
  enabled: boolean;
  onReply: () => void;
  className?: string;
  children: ReactNode;
}) {
  const g = useRef<{ id: number; x: number; y: number; on: boolean; dead: boolean; armed: boolean; swiped: boolean } | null>(null);
  const eat = useRef(false);
  const [dx, setDx] = useState(0);
  const [back, setBack] = useState(false);   // 놓았을 때만 부드럽게 돌아가게(따라올 땐 즉시)

  const end = (commit: boolean) => {
    const s = g.current;
    g.current = null;
    if (s?.swiped) {
      eat.current = true;
      window.setTimeout(() => { eat.current = false; }, 350);
    }
    setBack(true);
    setDx(0);
    if (commit) onReply();
  };

  const onPointerDown = (e: RPE<HTMLDivElement>) => {
    if (!enabled || e.pointerType !== 'touch') return;
    g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, dead: false, armed: false, swiped: false };
  };
  const onPointerMove = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId || s.dead) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(mx) < SLOP && Math.abs(my) < SLOP) return;
      // 세로가 먼저거나 오른쪽(창 닫기)이면 이 손짓은 놓아 준다
      if (mx > -SLOP || Math.abs(mx) < Math.abs(my) * 1.4) { s.dead = true; return; }
      s.on = true; s.swiped = true;
      setBack(false);
    }
    const raw = Math.min(0, mx + SLOP);
    const d = raw < -MAX ? -MAX - (-raw - MAX) * 0.25 : raw;
    setDx(d);
    const armed = -d >= COMMIT;
    if (armed && !s.armed) void tapHaptic();
    s.armed = armed;
  };
  const onPointerUp = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    end(s.on && s.armed);
  };
  const onPointerCancel = () => { if (g.current) end(false); };
  const onClickCapture = (e: RME<HTMLDivElement>) => {
    if (eat.current) { eat.current = false; e.stopPropagation(); e.preventDefault(); }
  };

  const shown = Math.min(1, -dx / COMMIT);
  return (
    <div className="relative" onClickCapture={onClickCapture}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
      style={{ touchAction: 'pan-y' }}>
      {dx !== 0 && (
        <span aria-hidden className="pointer-events-none absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full"
          style={{ opacity: shown, transform: `translateY(-50%) scale(${0.6 + 0.4 * shown})`, background: shown >= 1 ? '#FB7BA8' : 'rgba(148,163,184,.25)', color: shown >= 1 ? '#fff' : '#94A3B8' }}>
          <CornerDownRight size={16} strokeWidth={2.4} />
        </span>
      )}
      <div className={className}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: back ? 'transform .22s cubic-bezier(.2,.9,.3,1.2)' : 'none' }}>
        {children}
      </div>
    </div>
  );
}
