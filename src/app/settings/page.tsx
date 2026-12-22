'use client';

// 설정 — 우댕 11/29 「우리는 사이담처럼 설정 화면이 없는거 맞아?」 → 사이담 settings/page.tsx 의 짜임(Section·Row·NoticesRow)을
// 그대로 옮기고, 꼼모닝에 있는 것만 넣었다(사이담 방 답: 구입·가족·방·안전·선물함 설정은 사이담 전용이라 뺌).
// 입구: 홈 위쪽 오른쪽 작은 톱니(Antigravity 시안, 안 읽은 공지 있으면 주황 점).
// 앱 잠금 켜고 끄기(11/29) — 사이담처럼 기기 설정(lib/appLock.ts → 네이티브 AppLock 플러그인, TestFlight 80부터). 웹(브라우저)에선 줄을 안 그린다.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Megaphone, LayoutGrid, Smile, Smartphone, Lock, LockOpen, Info, ChevronRight, LoaderCircle, Sparkles, TrainFront } from 'lucide-react';
import { lockSupport, getLock, setLock, type LockSupport } from '@/lib/appLock';
import { honeyMe } from '@/lib/honeybrary';
import { useNoticesRead } from '@/lib/noticeRead';
import { NOTICES, NOTICE_IDS } from '@/lib/notices';

const WEB_SHA = process.env.NEXT_PUBLIC_WEB_SHA || 'local';
const WEB_BUILT = process.env.NEXT_PUBLIC_WEB_BUILT || '';

function builtLabel(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '올린 시각 모름';
  const d = new Date(t + 9 * 3600e3);   // 한국 시각
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}에 올린 화면`;
}

export default function SettingsPage() {
  const router = useRouter();
  const [me, setMe] = useState('');
  useEffect(() => { const who = honeyMe(); if (!who) { router.replace('/'); return; } setMe(who); }, [router]);
  const back = () => { if (window.history.length > 1) router.back(); else router.replace('/'); };
  // 버전 줄을 누르면 화면을 새로 받는다(앱이 옛 화면을 붙들고 있을 때 — 사이담과 같은 쓰임)
  const reloadFresh = () => { try { window.location.reload(); } catch { /* 무시 */ } };

  // 앱 잠금 — 'native' 면 스위치, 'old'(80 전 빌드)면 안내만, 'web' 이면 줄 없음
  const [support, setSupport] = useState<LockSupport | null>(null);
  const [lock, setLockState] = useState<boolean | null>(null);
  const [lockBusy, setLockBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);   // 끄기 확인 상자(사이담 Confirm — 시스템 확인창은 단추가 영어로 나와서)
  useEffect(() => {
    let alive = true;
    void lockSupport().then(async (s) => {
      if (!alive) return;
      setSupport(s);
      if (s === 'native') { const v = await getLock(); if (alive) setLockState(v ?? true); }   // 모르면 켬(실제 기본값)
    });
    return () => { alive = false; };
  }, []);
  async function toggleLock(confirmed = false) {
    if (lock === null || lockBusy) return;
    // 끄는 쪽만 한 번 묻는다 — 잠금을 끄면 폰을 연 사람은 누구나 바로 들어온다. 켜는 쪽은 안전해지는 방향이라 묻지 않는다.
    if (lock && !confirmed) { setConfirmOff(true); return; }
    setConfirmOff(false);
    setLockBusy(true);
    try {
      const now = await setLock(!lock);   // ⚠️ 바뀐 뒤의 실제 상태 — false 는 「끄기 성공」이다(사이담에서 실패로 읽던 실수)
      if (now === null) alert('바꾸지 못했어요. 앱을 완전히 껐다 켜고 다시 해 주세요.');
      else setLockState(now);
    } finally { setLockBusy(false); }
  }

  return (
    <main className="sd-app min-h-screen px-5"
          style={{ background: 'var(--sd-bg, #FCFAF7)', paddingTop: 'calc(env(safe-area-inset-top) + 20px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 28px)' }}>
      <div className="w-full max-w-[440px] mx-auto">
        <header className="flex items-center gap-2 mb-6">
          <button onClick={back} aria-label="뒤로" className="w-11 h-11 -ml-2 grid place-items-center rounded-full" style={{ color: 'var(--sd-ink)' }}>
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[22px] font-extrabold" style={{ color: 'var(--sd-ink)' }}>설정</h1>
        </header>

        <div className="mb-7">
          <NoticesRow me={me} onClick={() => router.push('/settings/notices')} />
        </div>

        <Section title="홈">
          <Row icon={<LayoutGrid size={17} />} label="카드 배치 바꾸기"
               desc="홈 카드 순서·크기·보이기를 바꿔요" onClick={() => router.push('/?layout=1')} />
          <Row icon={<Smile size={17} />} label="이모티콘 관리"
               desc="서랍에 띄울 팩·입력할 때 추천·탭 순서" onClick={() => router.push('/settings/emoticons')} />
          <Row icon={<TrainFront size={17} />} label="출퇴근 열차"
               desc="평소 타는 열차·역 이름·꼼이 폰 기차 알림 · 카드 켜고 끄기" onClick={() => router.push('/?commuteSettings=1')} />
        </Section>

        {/* 숨은 말 효과 — 우댕만(꼼이에겐 숨은 효과라 줄 자체를 안 그린다, 12/19 우댕 「나만」) */}
        {me === '우댕' && (
          <Section title="꼼톡">
            <Row icon={<Sparkles size={17} />} label="숨은 말 효과"
                 desc="어떤 말에 어떤 장면이 뜨는지 보고, 효과마다 켜고 꺼요 · 우댕에게만 보여요" onClick={() => router.push('/settings/chat-fx')} />
          </Section>
        )}

        <Section title="잠금화면">
          <Row icon={<Smartphone size={17} />} label="잠금화면 칸"
               desc="낙서·선물·공기 소식이 있을 때만 상대 잠금화면에 떠요. 아이폰 설정 › 꼼모닝 › 「실시간 현황」에서 켜고 꺼요." />
        </Section>

        {support === 'native' && lock !== null && (
          <Section title="앱 잠금">
            <Row icon={lockBusy ? <LoaderCircle size={17} className="animate-spin" /> : lock ? <Lock size={17} /> : <LockOpen size={17} />}
                 label={lock ? 'Face ID로 잠겨 있어요' : '잠금 꺼져 있어요'}
                 desc={lock
                   ? '앱을 30초 넘게 떠나 있다 돌아오면 Face ID(또는 암호)로 열어요 · 눌러서 끄기'
                   : '앱을 열 때 바로 들어가요 · 눌러서 켜기'}
                 onClick={() => toggleLock()} />
            {confirmOff && (
              <Confirm title="잠금을 끌까요?"
                       body={'잠금을 끄면 이 폰을 연 사람은 누구나 꼼모닝을 바로 볼 수 있어요.\n언제든 여기서 다시 켤 수 있어요.'}
                       okLabel="끄기" busy={lockBusy}
                       onCancel={() => setConfirmOff(false)} onOk={() => toggleLock(true)} />
            )}
          </Section>
        )}
        {support === 'old' && (
          <Section title="앱 잠금">
            <Row icon={<Lock size={17} />} label="Face ID로 잠겨 있어요"
                 desc="켜고 끄기는 TestFlight 80부터 돼요 — 업데이트 후 앱을 완전히 껐다 켜 주세요." />
          </Section>
        )}

        <Section title="버전">
          <Row icon={<Info size={17} />} label={`꼼모닝 웹 ${WEB_SHA}`}
               desc={`${builtLabel(WEB_BUILT)} · 눌러서 새로 받기`} onClick={reloadFresh} />
        </Section>
      </div>
    </main>
  );
}

// ── 사이담 settings/page.tsx 맨 아래 조각들을 그대로(Section·NoticesRow·Row) ──
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-7">
      <h2 className="text-[12.5px] font-extrabold mb-2.5 px-1" style={{ color: 'var(--sd-faint)' }}>{title}</h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function NoticesRow({ me, onClick }: { me: string; onClick: () => void }) {
  const [read] = useNoticesRead(me, NOTICE_IDS);
  const unread = me ? NOTICE_IDS.filter((id) => !read[id]).length : 0;
  const latest = NOTICES[0];
  return (
    <button onClick={onClick} className="w-full rounded-[18px] px-4 py-3.5 flex items-center gap-3 text-left"
            style={{ background: 'var(--sd-notice-bg, var(--sd-rel-soft))', border: '2px solid var(--sd-notice-line, transparent)', color: 'var(--sd-notice-ink, var(--sd-ink))' }}>
      <span style={{ color: 'var(--sd-rel)' }}><Megaphone size={18} /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14.5px] font-extrabold">공지 및 업데이트</span>
        <span className="block text-[12px] mt-0.5 truncate font-semibold" style={{ opacity: 0.85 }}>
          {latest ? `최근: ${latest.title}` : '알려 드린 것을 모아 봐요'}
        </span>
      </span>
      {unread > 0 && <span aria-label="안 읽은 공지 있음" className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--sd-crit, #E5484D)' }} />}
      <ChevronRight size={16} style={{ color: 'var(--sd-faint)' }} />
    </button>
  );
}

// 사이담 Confirm 을 줄여서(지우기 확인용 칸들은 뺌) — 위험한 쪽으로 바꿀 때만 쓴다
function Confirm({ title, body, onCancel, onOk, busy, okLabel }: {
  title: string; body: string; onCancel: () => void; onOk: () => void; busy?: boolean; okLabel: string;
}) {
  return (
    <div className="sd-card px-4 py-4">
      <p className="text-[14.5px] font-extrabold mb-1.5" style={{ color: 'var(--sd-crit)' }}>{title}</p>
      <p className="text-[13px] leading-relaxed mb-3.5 whitespace-pre-line" style={{ color: 'var(--sd-muted)' }}>{body}</p>
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl text-[13.5px] font-bold"
                style={{ background: 'var(--sd-card-solid)', color: 'var(--sd-muted)' }}>
          그만두기
        </button>
        <button onClick={onOk} disabled={busy}
                className="flex-1 py-2.5 rounded-xl text-[13.5px] font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-40"
                style={{ background: 'var(--sd-crit)', color: '#fff' }}>
          {busy && <LoaderCircle size={14} className="animate-spin" />}
          {okLabel}
        </button>
      </div>
    </div>
  );
}

function Row({ icon, label, desc, onClick }: { icon: React.ReactNode; label: string; desc: string; onClick?: () => void }) {
  const inner = (
    <>
      <span style={{ color: 'var(--sd-muted)' }}>{icon}</span>
      <span className="flex-1">
        <span className="block text-[14px] font-bold" style={{ color: 'var(--sd-ink)' }}>{label}</span>
        <span className="block text-[12px] mt-0.5 leading-snug break-keep" style={{ color: 'var(--sd-faint)' }}>{desc}</span>
      </span>
      {onClick && <ChevronRight size={16} style={{ color: 'var(--sd-faint)' }} />}
    </>
  );
  // 누를 데가 없는 안내 줄은 단추로 만들지 않는다(눌러도 아무 일 없는 단추는 헷갈린다)
  return onClick
    ? <button onClick={onClick} className="sd-card px-4 py-3.5 flex items-center gap-3 text-left w-full">{inner}</button>
    : <div className="sd-card px-4 py-3.5 flex items-center gap-3 text-left">{inner}</div>;
}
