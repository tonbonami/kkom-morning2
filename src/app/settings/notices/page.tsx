'use client';

// 설정 › 공지 및 업데이트 — 여태 나간 공지를 전부. 사이담 settings/notices 를 옮김(11/29). 목록은 lib/notices.ts 하나.
// ⚠️ 펼치는 순간 읽음 — 홈 ✕ 와 같은 기억(lib/noticeRead.ts). ⚠️ 숫자 배지 없이 안 읽은 글에 점 하나.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronDown } from 'lucide-react';
import { honeyMe } from '@/lib/honeybrary';
import { useNoticesRead } from '@/lib/noticeRead';
import { NOTICES, NOTICE_IDS, NOTICE_TYPE_LABEL, minBuildLine } from '@/lib/notices';

const dateLabel = (ymd: string) => {
  const [y, m, d] = ymd.split('-');
  return `${y}. ${Number(m)}. ${Number(d)}.`;
};

export default function NoticesPage() {
  const router = useRouter();
  const [me, setMe] = useState('');
  useEffect(() => { const who = honeyMe(); if (!who) { router.replace('/'); return; } setMe(who); }, [router]);
  const [read, markRead] = useNoticesRead(me, NOTICE_IDS);
  const [open, setOpen] = useState<string | null>(null);
  const back = () => { if (window.history.length > 1) router.back(); else router.replace('/settings'); };

  return (
    <main className="sd-app min-h-screen px-5"
          style={{ background: 'var(--sd-bg, #FCFAF7)', paddingTop: 'calc(env(safe-area-inset-top) + 20px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
      <div className="w-full max-w-[440px] mx-auto">
        <header className="flex items-center gap-2 mb-1">
          <button onClick={back} aria-label="뒤로" className="w-11 h-11 -ml-2 grid place-items-center rounded-full" style={{ color: 'var(--sd-ink)' }}>
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[17px] font-semibold" style={{ color: 'var(--sd-ink)' }}>공지 및 업데이트</h1>
        </header>
        <p className="text-[13px] mb-5" style={{ color: 'var(--sd-faint)' }}>
          꼼모닝에 새로 생긴 것과 알려 드린 것을 모아 뒀어요.
        </p>

        <div className="flex flex-col gap-2.5">
          {NOTICES.map((n) => {
            const on = open === n.id;
            const unread = !!me && !read[n.id];
            const buildLine = minBuildLine(n);
            return (
              <div key={n.id} className="sd-card overflow-hidden">
                <button className="w-full px-4 py-3.5 flex items-start gap-3 text-left"
                        aria-expanded={on}
                        onClick={() => { setOpen(on ? null : n.id); if (!on && unread) markRead(n.id); }}>
                  <span aria-hidden className="mt-[7px] w-[7px] h-[7px] rounded-full shrink-0"
                        style={{ background: unread ? 'var(--sd-rel)' : 'transparent' }} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[11.5px] font-bold" style={{ color: 'var(--sd-muted)' }}>
                      {NOTICE_TYPE_LABEL[n.type]}
                      {unread && <span className="sr-only"> · 안 읽음</span>}
                    </span>
                    <span className="block text-[14.5px] font-bold mt-0.5 break-keep" style={{ color: 'var(--sd-ink)' }}>{n.title}</span>
                    <span className="block text-[12px] mt-0.5 tabular-nums" style={{ color: 'var(--sd-faint)' }}>{dateLabel(n.date)}</span>
                  </span>
                  <ChevronDown size={17} className="mt-1 shrink-0 transition-transform"
                               style={{ color: 'var(--sd-faint)', transform: on ? 'rotate(180deg)' : 'none' }} />
                </button>
                {on && (
                  <div className="px-4 pb-4 pl-[38px]">
                    {n.body.split('\n').map((line, i) => (
                      <p key={i} className="text-[13.5px] leading-relaxed break-keep mt-1" style={{ color: 'var(--sd-ink)' }}>{line}</p>
                    ))}
                    {buildLine && <p className="text-[12px] mt-2 leading-snug break-keep font-semibold" style={{ color: 'var(--sd-faint)' }}>{buildLine}</p>}
                    {n.detailImage && (
                      <figure className="mt-3">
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
                    {n.action?.kind === 'link' && (
                      <button onClick={() => router.push(n.action!.href)}
                              className="mt-3 text-[13px] font-extrabold px-4 py-2 rounded-full"
                              style={{ background: 'var(--sd-rel-soft)', color: 'var(--sd-rel)' }}>
                        {n.action.label}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
