// 꼼톡 서랍 팩 탭 한 칸 — 얼굴 36px + 움짤 ▶·미니 ✦ 배지 + 선택 표시선. Antigravity 제미나이 시안 그대로(2026-11-29, GPT 회의 결정).
//   버튼·끌기는 DraggableTabs 가 맡고 여기는 겉모습(span)만.
export default function PackTabFace({
  src,
  fallback,
  badge,
  on,
  dragging,
}: {
  src?: string;
  fallback: string;
  badge?: 'play' | 'sparkle';
  on: boolean;
  dragging: boolean;
}) {
  const hasFace = Boolean(src);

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
      {badge && (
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
      )}
      {on && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0.5 left-1/2 h-[2px] w-4 -translate-x-1/2 rounded-full bg-[#FB7BA8]"
        />
      )}
    </span>
  );
}
