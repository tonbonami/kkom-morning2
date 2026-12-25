'use client';

// 칭찬 다이어리 V2 (2026-12-08) — 하크 B 「종이 앨범」 방향, 제미나이 Pro 시안(PraiseDiaryV2) 1:1.
// 이 파일은 데이터 연결만 한다: 받은/보낸 나눔 · 달 인덱스 · 받은 조르기 쪽지 · 쓰기(가득 20 기본) · 찾기·달력 · 답장.
// 옛 칭찬은 그대로 다 보인다 — 옛 메모도 양쪽 탭에 작게. 메모 쓰기 입구는 없앰(우댕 결정 12/8).
// 옛 v3 화면(789줄)은 git 8f54c18 의 이 파일에 있다.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  PraiseAlbumScreen,
  PraiseComposeSheet,
  PraiseReplySheet,
  PraiseRequestSheet,
  PraiseSearchSheet,
  type MonthTab,
  type PraiseCardView,
  type ReplyView,
  type StickerOption,
} from '@/components/praise/PraiseDiaryV2';
import {
  PRAISE_STICKERS,
  addPraise,
  addPraiseReply,
  fetchPraiseTotals,
  markRequestAnswered,
  requestPraise,
  subscribePraise,
  totalPraiseCount,
  type PraiseItemView,
  type PraiseUser,
} from '@/lib/praise';
import { deleteCommentAt, subscribeCommentsAt, type ReactionComment } from '@/lib/reactions';
import { kstParts } from '@/lib/kst';
import { nameFromCode, partnerOf } from '@/lib/letters';
import { haptic } from '@/lib/feedback';

type Tab = 'received' | 'sent';

// V2 이전 조르기는 「답함」 기록이 없어서, 그 뒤에 내가 칭찬을 한 번이라도 보냈으면 답한 것으로 본다.
const V2_START = new Date('2026-12-08T00:00:00+09:00').getTime();
const LAST_SEEN_KEY = (me: string) => `praise-last-seen-${me}`;

// 고르는 칸: 꿀됑·꼼이 + 도장 9(12/12) + 클래식(포차코는 옛 기록 보기용으로만 남김). 키 = 그림 주소(저장된 stickerImage 와 같은 꼴).
const STICKERS: StickerOption[] = PRAISE_STICKERS.filter((s) => s.sheet !== 'pochacco' && s.image).map((s) => ({
  key: s.image as string,
  label: s.label,
  image: s.image as string,
  group: s.sheet === 'chars' ? 'chars' : s.sheet === 'dojang' ? 'dojang' : 'classic',
}));
const FIRST_CHARS_KEY = STICKERS.find((s) => s.group === 'chars')?.key ?? STICKERS[0]?.key ?? '';

function getStoredUserName(raw: string): PraiseUser {
  const user = JSON.parse(raw) as { 로그인코드?: string; code?: string; name?: string; 이름?: string };
  const code = user.로그인코드 || user.code;
  if (code) {
    const codeName = nameFromCode(code);
    if (codeName === '우댕' || codeName === '꼼이') return codeName;
  }
  const storedName = String(user.name || user.이름 || '').replace('꼼✌️', '꼼이');
  if (storedName.includes('우댕')) return '우댕';
  if (storedName.includes('꼼')) return '꼼이';
  return '꼼이';
}

const monthKeyOf = (d: Date) => {
  const p = kstParts(d);
  return `${p.year}-${String(p.month).padStart(2, '0')}`;
};

export default function PraisePage() {
  const router = useRouter();
  const [me, setMe] = useState<PraiseUser | ''>('');
  const [allItems, setAllItems] = useState<PraiseItemView[]>([]);
  const [feedItems, setFeedItems] = useState<PraiseItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('received');
  const [activeMonth, setActiveMonth] = useState(() => monthKeyOf(new Date()));
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [answeredLocal, setAnsweredLocal] = useState<Set<string>>(() => new Set());
  const lastSeenRef = useRef<number>(Date.now());
  const seenInitRef = useRef(false);

  // 시트
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeFor, setComposeFor] = useState<PraiseCardView | undefined>(undefined);
  const [requestOpen, setRequestOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [calMonth, setCalMonth] = useState(() => {
    const p = kstParts(new Date());
    return { year: p.year, month: p.month };
  });
  const [replyId, setReplyId] = useState<string | null>(null);
  const [comments, setComments] = useState<ReactionComment[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const userStr = localStorage.getItem('kkom-user');
    if (!userStr) {
      router.push('/login');
      return;
    }
    const name = getStoredUserName(userStr);
    setMe(name);
    // 「새로 왔어요」 기준 — 지난번 들어온 때. 처음이면 이틀 전부터. 한 번 들어올 때 한 번만 읽고 쓴다
    // (개발 모드는 이 효과를 두 번 돌려 방금 쓴 값을 다시 읽어 버림).
    if (!seenInitRef.current) {
      seenInitRef.current = true;
      try {
        const saved = Number(localStorage.getItem(LAST_SEEN_KEY(name)) || 0);
        lastSeenRef.current = saved > 0 ? saved : Date.now() - 2 * 86400000;
        localStorage.setItem(LAST_SEEN_KEY(name), String(Date.now()));
      } catch {}
    }
    const unsub = subscribePraise(setFeedItems); // 최신 30개는 실시간
    fetchPraiseTotals().then((items) => {
      setAllItems(items);
      setLoading(false);
    });
    return () => unsub();
  }, [router]);

  // 전체(1회 읽기) 위에 실시간 최신 30개를 덮어 하나로.
  const merged = useMemo(() => {
    const map = new Map<string, PraiseItemView>();
    allItems.forEach((it) => map.set(it.id, it));
    feedItems.forEach((it) => map.set(it.id, it));
    return Array.from(map.values()).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }, [allItems, feedItems]);

  const partner = (me ? partnerOf(me) : '꼼이') as PraiseUser;

  const isAnswered = useCallback(
    (it: PraiseItemView) => {
      if (it.answered || answeredLocal.has(it.id)) return true;
      if (it.createdAt.getTime() >= V2_START) return false;
      return merged.some((x) => x.kind === 'praise' && x.from === it.to && x.createdAt.getTime() > it.createdAt.getTime());
    },
    [merged, answeredLocal]
  );

  const toCard = useCallback(
    (it: PraiseItemView): PraiseCardView => ({
      id: it.id,
      kind: it.kind,
      from: it.from,
      to: it.to,
      reason: it.reason,
      stickerImage: it.kind === 'praise' ? it.stickerImage : undefined,
      stickerLabel: it.stickerLabel,
      stickerCount: it.stickerCount,
      createdAt: it.createdAt,
      replyCount: it.commentCount || 0,
      latestReply: it.latestReply ? { by: it.latestReplyBy, text: it.latestReply } : undefined,
      isNew: it.kind === 'praise' && it.to === me && it.createdAt.getTime() > lastSeenRef.current,
    }),
    [me]
  );

  const waitingRaw = useMemo(
    () => (me ? merged.filter((x) => x.kind === 'request' && x.to === me && !isAnswered(x)) : []),
    [merged, me, isAnswered]
  );
  const waitingIds = useMemo(() => new Set(waitingRaw.map((x) => x.id)), [waitingRaw]);

  // 탭에 들어갈 것 — 메모(옛 3건)는 둘이 같이 쓴 노트라 양쪽에. 기다리는 조르기는 맨 위 쪽지로만.
  const inTab = useCallback(
    (x: PraiseItemView, t: Tab) => {
      if (x.kind === 'memo') return true;
      if (t === 'received') return x.to === me && !waitingIds.has(x.id);
      return x.from === me;
    },
    [me, waitingIds]
  );
  const tabItems = useMemo(() => merged.filter((x) => inTab(x, tab)), [merged, inTab, tab]);

  const months: MonthTab[] = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set(monthKeyOf(new Date()), 0); // 이번 달은 비어도 탭이 있다
    tabItems.forEach((x) => {
      const k = monthKeyOf(x.createdAt);
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([key, count]) => {
        const [y, m] = key.split('-');
        return { key, label: String(Number(m)), year: Number(y), count };
      });
  }, [tabItems]);

  const items = useMemo(
    () => tabItems.filter((x) => monthKeyOf(x.createdAt) === activeMonth).map(toCard),
    [tabItems, activeMonth, toCard]
  );
  const waitingRequests = useMemo(() => waitingRaw.map(toCard), [waitingRaw, toCard]);

  // 왕관 = 받은 스티커 100장마다 하나(진행 막대는 뺌). ?preview=royal[:N] 미리보기는 그대로.
  const [previewRoyal, setPreviewRoyal] = useState(0);
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get('preview') || '';
    if (v === 'royal') setPreviewRoyal(1);
    else if (v.startsWith('royal:')) {
      const n = parseInt(v.split(':')[1] || '1');
      setPreviewRoyal(Number.isFinite(n) ? Math.max(1, Math.min(9, n)) : 1);
    }
  }, []);
  const crownCount = Math.max(me ? Math.floor(totalPraiseCount(merged, me) / 100) : 0, previewRoyal);

  // 최근에 내가 붙인 그림 순서(겹침 없이)
  const recentKeys = useMemo(() => {
    const keys: string[] = [];
    merged.forEach((x) => {
      if (x.kind !== 'praise' || x.from !== me || !x.stickerImage) return;
      if (STICKERS.some((s) => s.key === x.stickerImage) && !keys.includes(x.stickerImage)) keys.push(x.stickerImage);
    });
    return keys.slice(0, 10);
  }, [merged, me]);

  const flash = (msg: string) => {
    haptic(30);
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  };

  // 찾기·달력에서 고른 칭찬으로: 탭·달을 맞추고 테두리로 2.5초 표시 + 그 카드로 스크롤
  const jumpTo = (it: PraiseItemView) => {
    const t: Tab = inTab(it, tab) ? tab : it.to === me ? 'received' : 'sent';
    setTab(t);
    setActiveMonth(monthKeyOf(it.createdAt));
    setHighlightId(it.id);
    setSearchOpen(false);
    window.setTimeout(() => {
      document.getElementById(`praise-card-${it.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 350);
    window.setTimeout(() => setHighlightId((cur) => (cur === it.id ? null : cur)), 2800);
  };

  // 찾기
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return merged.filter((x) => x.reason.toLowerCase().includes(q)).slice(0, 60).map(toCard);
  }, [query, merged, toCard]);
  const calendarDays = useMemo(() => {
    const days = new Set<number>();
    merged.forEach((x) => {
      const p = kstParts(x.createdAt);
      if (p.year === calMonth.year && p.month === calMonth.month) days.add(p.day);
    });
    return Array.from(days).sort((a, b) => a - b);
  }, [merged, calMonth]);

  // 답장
  const replyItemRaw = useMemo(() => (replyId ? merged.find((x) => x.id === replyId) ?? null : null), [replyId, merged]);
  useEffect(() => {
    if (!replyId) {
      setComments([]);
      return;
    }
    const unsub = subscribeCommentsAt('praiseStickers', replyId, setComments);
    return () => unsub();
  }, [replyId]);
  const replies: ReplyView[] = useMemo(
    () => comments.map((c) => ({ id: c.id, by: c.by, text: c.text, createdAt: c.createdAt, mine: c.by === me })),
    [comments, me]
  );

  if (!me) return <div className="min-h-app bg-[#F1EBEA]" />;

  return (
    <>
      <PraiseAlbumScreen
        me={me}
        partner={partner}
        tab={tab}
        onTabChange={setTab}
        months={months}
        activeMonth={activeMonth}
        onMonthChange={setActiveMonth}
        items={items}
        waitingRequests={waitingRequests}
        crownCount={crownCount}
        highlightId={highlightId}
        toast={toast}
        loading={loading}
        onBack={() => router.push('/')}
        onOpenCompose={(req) => {
          setComposeFor(req);
          setComposeOpen(true);
        }}
        onOpenRequest={() => setRequestOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenReplies={(item) => setReplyId(item.id)}
      />

      <PraiseComposeSheet
        open={composeOpen}
        partner={partner}
        requestReason={composeFor?.reason}
        stickers={STICKERS}
        recentKeys={recentKeys}
        initialStickerKey={recentKeys[0] ?? FIRST_CHARS_KEY}
        initialCount={20}
        sending={sending}
        onClose={() => {
          setComposeOpen(false);
          setComposeFor(undefined);
        }}
        onSend={async ({ text, stickerKey, count }) => {
          if (sending) return;
          const sticker = PRAISE_STICKERS.find((s) => s.image === stickerKey) ?? PRAISE_STICKERS.find((s) => s.image === FIRST_CHARS_KEY)!;
          setSending(true);
          try {
            await addPraise({ from: me, reason: text, sticker, stickerCount: count });
            if (composeFor) {
              const rid = composeFor.id;
              setAnsweredLocal((prev) => new Set(prev).add(rid));
              markRequestAnswered(rid).catch((e) => console.warn('조르기 답함 표시 실패:', e));
            }
            setComposeOpen(false);
            setComposeFor(undefined);
            flash(`${partner}에게 칭찬 한 장 붙였어요`);
          } catch (e) {
            console.error(e);
            flash('못 보냈어요. 다시 한 번 눌러 주세요');
          } finally {
            setSending(false);
          }
        }}
      />

      <PraiseRequestSheet
        open={requestOpen}
        partner={partner}
        sending={sending}
        onClose={() => setRequestOpen(false)}
        onSend={async (text) => {
          if (sending) return;
          setSending(true);
          try {
            await requestPraise({ from: me, reason: text });
            setRequestOpen(false);
            flash(`${partner}에게 졸랐어요`);
          } catch (e) {
            console.error(e);
            flash('못 보냈어요. 다시 한 번 눌러 주세요');
          } finally {
            setSending(false);
          }
        }}
      />

      <PraiseSearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        query={query}
        onQueryChange={setQuery}
        results={results}
        calendar={{ year: calMonth.year, month: calMonth.month, days: calendarDays }}
        onCalendarMonth={(delta) =>
          setCalMonth(({ year, month }) => {
            const m = month + delta;
            return m < 1 ? { year: year - 1, month: 12 } : m > 12 ? { year: year + 1, month: 1 } : { year, month: m };
          })
        }
        onPickDay={(date) => {
          // 달력 칸은 그 달의 날짜 숫자 — KST 날짜로 맞춰 고른다. 지금 탭에 있는 것부터.
          const y = date.getFullYear();
          const m = date.getMonth() + 1;
          const d = date.getDate();
          const sameDay = merged.filter((x) => {
            const p = kstParts(x.createdAt);
            return p.year === y && p.month === m && p.day === d;
          });
          const pick = sameDay.find((x) => inTab(x, tab)) ?? sameDay[0];
          if (pick) jumpTo(pick);
        }}
        onPickResult={(card) => {
          const it = merged.find((x) => x.id === card.id);
          if (it) jumpTo(it);
        }}
      />

      <PraiseReplySheet
        open={!!replyId}
        item={replyItemRaw ? toCard(replyItemRaw) : null}
        replies={replies}
        sending={sending}
        onClose={() => setReplyId(null)}
        onSend={async (text) => {
          if (!replyId || sending) return false;
          setSending(true);
          try {
            await addPraiseReply(replyId, me, text);
            return true;
          } catch (e) {
            console.error(e);
            flash('답장을 못 붙였어요. 다시 해 주세요');
            return false;
          } finally {
            setSending(false);
          }
        }}
        onDelete={(commentId) => {
          if (replyId) deleteCommentAt('praiseStickers', replyId, commentId).catch((e) => console.error(e));
        }}
      />
    </>
  );
}
