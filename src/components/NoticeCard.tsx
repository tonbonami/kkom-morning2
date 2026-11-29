'use client';

// 홈 공지 한 장 — 꼼이Now 바로 아래. 사이담 components/FreeBanner.tsx(홈 공지 카드)를 꼼모닝으로 옮김(11/29, 사이담 방 답).
// ⚠️ 한 번에 **한 장만**. ✕ = 홈에서 숨김 + 읽음(lib/noticeRead.ts). 설정 › 공지 목록의 점도 같이 사라진다.
// 꼼모닝만: minBuild 가 있으면 「TestFlight N 이상」 한 줄(아이폰 앱 새 빌드가 있어야 쓰는 기능).
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { NOTICE_TYPE_LABEL, homeNotice, minBuildLine } from '@/lib/notices';

// 읽음은 홈(page.tsx)의 useNoticesRead 하나를 받아 쓴다 — 여기서 ✕ 하면 위쪽 설정 단추의 점도 같이 사라지게.
export default function NoticeCard({ read, markRead }: { read: Record<string, boolean>; markRead: (id: string) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const n = homeNotice(read, Date.now());
  if (!n) return null;
  const buildLine = minBuildLine(n);

  return (
    <div className="relative z-10 mb-4 rounded-[22px] px-5 py-4"
         style={{ background: 'var(--sd-card-solid)', boxShadow: '0 10px 26px -16px rgba(70,55,60,.35)' }}>
      <button onClick={() => markRead(n.id)} aria-label="안내 닫기"
              className="absolute top-2 right-2 w-9 h-9 grid place-items-center text-[14px] leading-none" style={{ color: 'var(--sd-faint)' }}>✕</button>
      <p className="text-[11.5px] font-bold mb-0.5" style={{ color: 'var(--sd-rel)' }}>{NOTICE_TYPE_LABEL[n.type]}</p>
      <p className="text-[15px] font-extrabold pr-6" style={{ color: 'var(--sd-ink)' }}>{n.title}</p>
      {n.body.split('\n').map((line, i) => (
        <p key={i} className="text-[12.5px] mt-1 leading-snug break-keep" style={{ color: 'var(--sd-muted)' }}>{line}</p>
      ))}
      {buildLine && (
        <p className="text-[11.5px] mt-1.5 leading-snug break-keep font-semibold" style={{ color: 'var(--sd-faint)' }}>{buildLine}</p>
      )}
      {(n.detail?.length || n.detailImage) && (
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open}
                className="mt-2 text-[12.5px] font-bold flex items-center gap-1" style={{ color: 'var(--sd-rel)' }}>
          {open ? '접기' : '자세히 보기'}
          <span aria-hidden className="inline-block transition-transform" style={{ transform: open ? 'rotate(180deg)' : 'none' }}>⌄</span>
        </button>
      )}
      {open && (
        <div className="mt-2">
          {n.detailImage && (
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={n.detailImage.src} alt={n.detailImage.alt} className="w-full rounded-2xl"
                   style={{ aspectRatio: '4 / 3', objectFit: 'cover', background: 'var(--sd-surface-2)' }} />
              {n.detailImage.caption && (
                <figcaption className="text-[11.5px] mt-1.5" style={{ color: 'var(--sd-faint)' }}>{n.detailImage.caption}</figcaption>
              )}
            </figure>
          )}
          {n.detail?.length ? (
            <ol className="mt-3 flex flex-col gap-2.5">
              {n.detail.map((st, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="w-5 h-5 shrink-0 rounded-full grid place-items-center text-[11px] font-extrabold tabular-nums"
                        style={{ background: 'var(--sd-rel-soft)', color: 'var(--sd-rel)' }}>{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold" style={{ color: 'var(--sd-ink)' }}>{st.title}</span>
                    <span className="block text-[12.5px] leading-relaxed break-keep mt-0.5" style={{ color: 'var(--sd-muted)' }}>{st.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      )}
      <div className="mt-3 flex items-center gap-3">
        {n.action?.kind === 'link' && (
          <button onClick={() => { markRead(n.id); router.push(n.action!.href); }}
                  className="text-[13px] font-extrabold px-4 py-2 rounded-full"
                  style={{ background: 'var(--sd-rel-soft)', color: 'var(--sd-rel)' }}>
            {n.action.label}
          </button>
        )}
        <button onClick={() => router.push('/settings/notices')}
                className="text-[12.5px] font-semibold min-h-[36px]" style={{ color: 'var(--sd-faint)' }}>
          지난 공지 보기
        </button>
      </div>
    </div>
  );
}
