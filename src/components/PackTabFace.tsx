// 꼼톡 서랍 팩 탭 한 칸 — 얼굴 + 움짤 ▶·미니 ✦ 배지 + 선택 표시선. Antigravity 제미나이 시안(2026-11-29, GPT 회의 결정).
//   B안(2026-12-03): 얼굴 밑에 짧은 이름(label) — Aside 「탭에 이름이 없고 꼼이 탭 아이콘 4개가 다 흰 털 얼굴이라 구분이 안 된다」.
//   이름이 있으면 칸 50px(얼굴 32 + 이름 9.5px), 없으면 예전 44px.
//   버튼·끌기는 DraggableTabs 가 맡고 여기는 겉모습(span)만.
export default function PackTabFace({
  src,
  fallback,
  badge,
  on,
  dragging,
  label,
  fresh,
}: {
  src?: string;
  fallback: string;
  label?: string;
  badge?: 'play' | 'sparkle';
  on: boolean;
  dragging: boolean;
  /** 오늘 새 그림이 열렸는데 아직 안 열어 봄 → 얼굴 오른쪽 위 분홍 점(2026-12-09 하루씩 여는 스티커) */
  fresh?: boolean;
}) {
  const hasFace = Boolean(src);
  const freshEl = fresh && (
    <span aria-hidden="true" className="pointer-events-none absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#FF5C8A] ring-2 ring-white" />
  );

  const badgeEl = badge && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0.5 right-0.5 grid h-3 w-3 place-items-center rounded-full text-white ring-1 ring-white/75 shadow-sm ${
            badge === 'sparkle' ? 'bg-[#FB7BA8]' : 'bg-black/65'
          }`}
        >
          {badge === 'play' ? (
            <svg viewBox="0 0 8 8" className="h-2 w-2 fill-current">
              <path d="M2.3 1.4L6.7 4 2.3 6.6Z" />
            </svg>
          ) : (
            <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
              <path d="M5 0.8L6.1 3.9 9.2 5 6.1 6.1 5 9.2 3.9 6.1 0.8 5 3.9 3.9Z" />
            </svg>
          )}
        </span>
  );
  if (label) {
    // 이름 붙은 칸 — 얼굴(32px, 배지는 얼굴 오른쪽 아래) 위, 이름 아래
    return (
      <span
        className={`relative flex h-[50px] w-12 flex-col items-center justify-center gap-1 rounded-xl transition-all duration-150 ${
          on || dragging ? '' : 'active:bg-black/5'
        } ${dragging ? 'z-10 scale-105 shadow-md' : ''}`}
        style={on || dragging ? { background: 'var(--ct-tab-active)' } : undefined}
      >
        <span className="relative grid h-8 w-8 place-items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src || fallback} alt="" draggable={false}
            className={`pointer-events-none object-contain ${hasFace ? 'h-8 w-8' : 'h-6 w-6'}`} />
          {badgeEl}
          {freshEl}
        </span>
        <span className="pointer-events-none max-w-[46px] truncate text-[9.5px] font-bold leading-none" style={{ color: 'var(--ct-label)' }}>
          {label}
        </span>
      </span>
    );
  }
  return (
    <span
      className={`relative grid h-11 w-11 place-items-center rounded-xl transition-all duration-150 ${
        on || dragging ? '' : 'active:bg-black/5'
      } ${dragging ? 'z-10 scale-105 shadow-md' : ''}`}
      style={on || dragging ? { background: 'var(--ct-tab-active)' } : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src || fallback}
        alt=""
        draggable={false}
        className={`pointer-events-none object-contain ${hasFace ? 'h-9 w-9' : 'h-7 w-7'}`}
      />
      {badgeEl}
      {freshEl}
      {on && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0.5 left-1/2 h-[2px] w-4 -translate-x-1/2 rounded-full bg-[#FB7BA8]"
        />
      )}
    </span>
  );
}
