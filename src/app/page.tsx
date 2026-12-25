'use client';

import KkulDoctorLogo from '@/components/skin/KkulDoctorLogo';
import { SleepSoundCard } from '@/components/SleepSoundCard';
import { useSleepSound } from '@/lib/sleepSound';
import { sevOf } from '@/lib/skinTypes';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion, AnimatePresence, useAnimation, Reorder, useDragControls } from 'framer-motion';
import {
  Wind, Heart, PenLine, BookOpen, ChefHat, BookText,
  BookHeart, ChevronRight, Shirt, Smile, Camera, Sparkles, Home, Building2, CheckCircle2, Award, CalendarDays,
  Library, ExternalLink, Link2, MapPin, CloudSun, Mail, LayoutGrid, GripVertical, Check, LoaderCircle, Stethoscope, Settings, StickyNote, Lock,
  type LucideIcon,
} from 'lucide-react';

// 화면에서 보는 위치 (알림 cron과 별개로 사용자가 선택)
const LOCATIONS = {
  home: { label: '호평동', station: '금곡동', region: '경기북부', nx: 64, ny: 128 },
  work: { label: '서울 중구', station: '중구', region: '서울', nx: 60, ny: 127 },
} as const;
type LocKey = keyof typeof LOCATIONS;
import TodayTomorrowWeather from '@/components/TodayTomorrowWeather';
import SkyArt from '@/components/SkyArt';
import { subscribeLatestLetterTo, nameFromCode, partnerOf, vocativeOf, getLastReadLetterId, subscribeLastReadLetterId, type Voice } from '@/lib/letters';
import { getEmoticonsByIds } from '@/lib/emoticons';
import { formatKstTime, formatKstMonthDay, kstDayKey } from '@/lib/kst';
import { subscribeLatestMemory, fetchMemoryCount, type Memory } from '@/lib/memories';
import { subscribeShareList, type ShareItemView } from '@/lib/share';
import { subscribeWishlist } from '@/lib/wishlist';
import { subscribeAgain } from '@/lib/again';
import { subscribeRecipes, type RecipeItemView } from '@/lib/recipes';
import { subscribePoems, countNewPoems, readPoemsLastSeen, type PoemItemView } from '@/lib/poems';
import VoicePlayer from '@/components/VoicePlayer';
// ⏱ 임시 — D-day 카드 어텐션 (테두리 펄스 + Tap! 뱃지 + 리플). 24h 후 자동 안 뜸.
import DdayAttentionV2 from '@/components/DdayAttentionV2';
import QuickReplyBar from '@/components/QuickReplyBar';
import TodayDigest from '@/components/TodayDigest';
import LivingKkom from '@/components/LivingKkom';
import NoticeCard from '@/components/NoticeCard';
import { useNoticesRead } from '@/lib/noticeRead';
import { NOTICE_IDS } from '@/lib/notices';
import { subscribeTodayStats } from '@/lib/dailyStats';
import { kstToday as skinKstToday, medOfDay } from '@/lib/skinClient';
import LiveHeartLayer from '@/components/LiveHeartLayer';
import { subscribeTodayMoods, moodFromKey, moodImage, type MoodMap } from '@/lib/moods';
import { touchPresence, subscribePresence, subscribeWatchPresence, formatPresenceRelative, isTogetherNow, isWatchOnlineNow, type Presence } from '@/lib/presence';
import { subscribeLive, liveKey, DEFAULT_BOARD, DEFAULT_BOOK, subscribeCurrentPage, subscribeStrokes, type BoardStroke } from '@/lib/canvasBoard';
import DoodleThumb from '@/components/DoodleThumb';
import { pushWidgetSnapshot, clearWidgetSnapshot } from '@/lib/widget';
import { registerNativePush } from '@/lib/nativePush';
import { subscribeCalendar } from '@/lib/calendar';
import { useToday } from '@/lib/useToday';
import { getPushState, enablePush, disablePush, type PushState } from '@/lib/push';
import AirSkyVisual from '@/components/AirSkyVisual';
import AirWeatherCard from '@/components/AirWeatherCard';
import { metroTomorrowLine } from '@/lib/airTomorrow';
import { subscribeHomeLayout, saveHomeLayout, type HomeLayout } from '@/lib/homeLayout';
import { Bell, BellOff, MessageCircle } from 'lucide-react';
import { preview } from '@/lib/chatPreview';
import { keepTrying, lazyPart, whenIdle } from '@/lib/lazyPart';
import SuperErrandCard from '@/components/errand/SuperErrandCard';
import SuperErrandSheetHost from '@/components/errand/SuperErrandSheet';
import { sendMessage, sendCapsule, isSealedCapsule, lastArrived } from '@/lib/chat';
import { useChatMessages } from '@/lib/useChatMessages';
import { noteSnowSaid, saysSnowing } from '@/lib/snowNow';
import type { WeatherData } from '@/types';
import { HoneybraryHomeCard } from '@/components/honeybrary/HoneybraryHomeCard';
import { DiaryHomeCard } from '@/components/diary/DiaryHomeCard';
import { resendDaily as resendKkomtrisDaily, subscribeDaily as subscribeKkomtrisDaily, subscribeRelay as subscribeKkomtrisRelay, whoOf as kkomtrisWhoOf, type DailyDoc, type RelayState } from '@/lib/kkomtris/store';
import { other as kkomtrisOther } from '@/lib/kkomtris/engine';
import { calendarHref } from '@/lib/calendarLink';
import { subscribeDiaryMonthMeta, diaryPageId, type DiaryMeta } from '@/lib/diary';
import { subscribeHoneyBooks, backfillHoneyVisibility, type HoneyBook } from '@/lib/honeybrary';
import { enterDemo, isDemo, leaveDemo } from '@/lib/demo';
import CommuteHomeCard from '@/components/commute/CommuteHomeCard';
import KkomTxCard from '@/components/commute/KkomTxCard';
import { airFamily, isBadAir } from '@/lib/airGrade';
import HeaderFaces from '@/components/home/HeaderFaces';

// 홈이 먼저 뜨고 나서 받는 것들(12/25 속도) — 꼼톡 화면이 홈 전체의 3분의 1이었고, 나머지는 며칠만 쓰는 카드다.
const loadChat = () => import('@/components/ChatPanel');
const ChatPanel = lazyPart(loadChat);
const ChristmasHero = lazyPart(() => import('@/components/ChristmasHero'));
const ChristmasPrep = lazyPart(() => import('@/components/ChristmasPrep'));
const BirthdayHero = lazyPart(() => import('@/components/BirthdayHero'));
const BirthdayPrep = lazyPart(() => import('@/components/BirthdayPrep'));
const SurveyCard = lazyPart(() => import('@/components/survey/SurveyCard'));

// 등급별 테마 (배경 그라데이션·텍스트·막대 색을 한 색으로 통일)
// 12/1부터 WHO 8단계 — 색은 네 묶음 그대로(lib/airGrade.ts airFamily)
const getAirTheme = (grade?: string) => {
  switch (airFamily(grade)) {
    case '좋음': return { text: 'text-[#10B981]', bar: 'bg-[#10B981]', gradient: 'from-[#EAF8F5]' };
    case '보통': return { text: 'text-[#0ea5b7]', bar: 'bg-[#22b8cf]', gradient: 'from-[#E7F7FA]' };
    case '나쁨': return { text: 'text-[#F97316]', bar: 'bg-[#F97316]', gradient: 'from-[#FFF7ED]' };
    case '매우 나쁨': return { text: 'text-[#EF4444]', bar: 'bg-[#EF4444]', gradient: 'from-[#FEF2F2]' };
    default: return { text: 'text-slate-500', bar: 'bg-slate-400', gradient: 'from-[#EAF8F5]' };
  }
};

// 기분별 미세 모션은 사이담과 동일하게 CSS 클래스(.mood-*, globals.css)로 처리.
// 어느 기분이 움직이는지는 moods.ts 의 MoodOption.anim 에 있다(여섯뿐).

// ── 홈 모듈 시스템 (사이담 space/[id]/page.tsx 구조 그대로) ───────────────
// 카드는 1x1 / 2x1 / 2x2 를 섞는다. 순서·크기·on-off는 settings/home 에 저장(둘이 같은 배치).
type CardSize = '1x1' | '2x1' | '2x2';
interface ModuleDef { id: string; name: string }
// 순서 = 기본 배치. 상단은 '지금'(낙서장/꼼톡/미세먼지/날씨 풀폭) → 조각 → 짝지은 1칸들 → 추억 → 보관 리스트.
// ⚠️ 1칸(1x1) 카드는 반드시 짝수쌍으로 이웃하게 둔다(2x1이 더 높아 옆에 1칸이 오면 반칸이 빈다 — 사이담 함정).
const MODULES: ModuleDef[] = [
  { id: 'doodle',   name: '낙서장' },
  { id: 'chat',     name: '꼼톡' },
  { id: 'air',      name: '미세먼지' },
  { id: 'weather',  name: '오늘 밖' },
  { id: 'skin',     name: '꿀닥터' },     // 꼼이 피부 일지 — 둘 다 보임, 안은 PIN 잠금(/skin)
  { id: 'sleep',    name: 'AS꼼R' },     // 「잠 소리」→「AS꼼R」(우댕 12/8) · 잘 때 빗소리·백색소음 — 소리는 아이폰 앱이 냄(화면 잠가도 계속), 자세히는 /sleep
  { id: 'mood',     name: '오늘의 기분' },
  { id: 'dday',     name: '함께한 지' },
  { id: 'calendar', name: '달력' },     // 꼼캘(/calendar) — 2026-11-19 「달력 합치지 말자 … 꼼캘은 원래대로」로 되살림
  { id: 'letter',   name: '편지' },
  { id: 'memories', name: '추억' },
  { id: 'library',  name: '허니브러리' }, // 둘의 책장(사이담 사이브러리를 옮김, /library) — 2x1, 로고+요즘 읽는 책
  { id: 'diary',    name: '다이어리' },  // 다꾸 다이어리(/diary) — 2x1, 오늘 내 장 한 줄 + 다음 일정 한 줄(누르면 다이어리 달력). 꼼캘과 따로 쓴다(사이캘·사이어리처럼)
  { id: 'commute',  name: '꼼TX' },     // 출퇴근 열차 입구(12/22 우댕 「꼼tx 카드 만들어」→「우선 칭찬 카드 위에」) — 기관사 꿀됑 + 한 줄, 누르면 출퇴근 설정 시트
  { id: 'praise',   name: '칭찬' },
  { id: 'share',    name: '공유 리스트' },
  { id: 'wishlist', name: '위시리스트' },
  { id: 'again',    name: '또 갈래' },
  { id: 'recipes',  name: '레시피' },
  { id: 'poems',    name: '시집' },
];
// ⚠️ 2x1 이 1x1 보다 높다(핵심). 풀폭 카드 = 2x1, 짝지은 1칸 = 1x1.
const DEFAULT_SIZE: Record<string, CardSize> = {
  doodle: '2x1', chat: '2x1', air: '2x1', weather: '2x1', memories: '2x1', skin: '2x1', sleep: '2x1', library: '2x1', diary: '2x1', commute: '2x1',
  mood: '1x1', dday: '1x1', calendar: '1x1', letter: '1x1',
  praise: '1x1', share: '1x1', wishlist: '1x1', again: '1x1', recipes: '1x1', poems: '1x1',
};
const SIZE_CLASS: Record<CardSize, string> = {
  '1x1': 'col-span-1 row-span-1 min-h-[104px]',
  '2x1': 'col-span-2 row-span-1 min-h-[140px]',
  '2x2': 'col-span-2 row-span-2 min-h-[220px]',
};
const SIZE_CYCLE: CardSize[] = ['1x1', '2x1', '2x2'];
// 순백으로 둘 카드(눈 쉬는 자리). 나머지는 --m-{id} 옅은 틴트.
const WHITE_CARDS = new Set(['chat', 'weather', 'mood', 'air', 'letter']);
// enabledModules 저장 뒤 '나중에' 추가할 모듈 id를 여기 넣으면 기존 사용자도 기본 켬(사이담 함정 대응).
// 지금은 첫 배포라 저장된 배치가 없음(=전부 켬) → 비워둠. 향후 카드 추가 시 그 id를 넣을 것.
const ADDED_LATER: string[] = ['skin', 'sleep', 'library', 'diary', 'commute'];
// 저장된 배치에 없던 카드를 기본 순서 자리 대신 「이 카드 바로 위」에 끼울 것(우댕 12/22 「우선 칭찬 카드 위에 놓아줘」).
const INSERT_BEFORE: Record<string, string> = { commute: 'praise' };
// 저장된 순서를 적용하되 그 뒤 추가된 모듈은 기본 순서상 '제자리'에 끼운다(맨 밑 밀림 방지).
function applyModuleOrder(order: string[] | undefined): ModuleDef[] {
  if (!order?.length) return MODULES;
  const byId = new Map(MODULES.map((m) => [m.id, m]));
  const result = order.map((id) => byId.get(id)).filter((m): m is ModuleDef => !!m);
  const present = new Set(result.map((m) => m.id));
  MODULES.forEach((m, i) => {
    if (present.has(m.id)) return;
    const before = INSERT_BEFORE[m.id] ? result.findIndex((r) => r.id === INSERT_BEFORE[m.id]) : -1;
    if (before >= 0) { result.splice(before, 0, m); present.add(m.id); return; }
    let insertAt = result.length;
    for (let j = i - 1; j >= 0; j--) {
      const idx = result.findIndex((r) => r.id === MODULES[j].id);
      if (idx >= 0) { insertAt = idx + 1; break; }
    }
    result.splice(insertAt, 0, m);
    present.add(m.id);
  });
  return result;
}

function KkomtrisIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <g transform="translate(0 1)">
        <path d="M4 8a8 8 0 0 1 16 0" />
        <path d="M4 8c1.3-1.2 2.7-1.2 4 0 1.3-1.2 2.7-1.2 4 0 1.3-1.2 2.7-1.2 4 0 1.3-1.2 2.7-1.2 4 0" />
        <path d="m6.5 8.5 3 3.5m8-3.5-3 3.5" />
        <rect x="9.5" y="12" width="5" height="4" rx="1" />
        <rect x="5" y="17.5" width="6" height="3.5" rx="1" />
        <rect x="13" y="17.5" width="6" height="3.5" rx="1" />
      </g>
    </svg>
  );
}

// (11/17 달력 합치기 4단계에서 'calendar' 를 화면에서만 'diary' 로 읽던 mergeCalendarCard·closeGaps 는 11/19 합치기 취소로 뺐다.
//   저장된 배치 문서는 그동안 안 건드렸으므로 달력 카드가 예전 자리로 그대로 돌아온다.)

// 편집모드 한 줄 — 끌기핸들 + 크기순환 + on/off. (Reorder.Item은 훅을 쓰므로 컴포넌트로 분리)
function EditRow({ module, size, enabled, onCycleSize, onToggle }: {
  module: ModuleDef; size: CardSize; enabled: boolean; onCycleSize: () => void; onToggle: () => void;
}) {
  const controls = useDragControls();
  const sizeLabel = size === '1x1' ? '작게' : size === '2x1' ? '넓게' : '크게';
  return (
    <Reorder.Item value={module} dragListener={false} dragControls={controls}
      className="sd-card flex items-center gap-2.5 px-3 py-2.5" style={{ background: 'var(--sd-card-solid)' }}>
      <button onPointerDown={(e) => controls.start(e)} className="cursor-grab touch-none p-1 -ml-1" style={{ color: 'var(--sd-faint)' }} aria-label="끌어서 이동">
        <GripVertical size={18} />
      </button>
      <span className="flex-1 text-[14px] font-bold truncate" style={{ color: enabled ? 'var(--sd-ink)' : 'var(--sd-faint)' }}>{module.name}</span>
      <button onClick={onCycleSize} disabled={!enabled}
        className="px-2.5 py-1 rounded-full text-[12px] font-bold transition-opacity"
        style={{ background: 'var(--sd-surface-2)', color: 'var(--sd-muted)', opacity: enabled ? 1 : 0.35 }}>
        {sizeLabel}
      </button>
      <button onClick={onToggle} role="switch" aria-checked={enabled} aria-label={`${module.name} 표시`}
        className="relative w-10 h-6 rounded-full transition-colors shrink-0"
        style={{ backgroundColor: enabled ? 'var(--sd-rel)' : '#CBD5E1' }}>
        <span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform"
          style={{ transform: enabled ? 'translateX(16px)' : 'translateX(0)' }} />
      </button>
    </Reorder.Item>
  );
}

export default function KkomMorningHome() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const today = useToday();
  const sleep = useSleepSound();   // 잠 소리 카드(소리는 아이폰 앱이 냄) — ⚠️ 훅이라 아래 `if (!mounted) return` 보다 위에
  // ── 홈 모듈 배치 (settings/home 실시간 구독) ──
  const [layout, setLayout] = useState<HomeLayout>({});
  useEffect(() => subscribeHomeLayout(setLayout), []);
  const sizes = useMemo<Record<string, CardSize>>(() => ({ ...DEFAULT_SIZE, ...(layout.moduleSizes || {}) }), [layout.moduleSizes]);
  const enabledSet = useMemo(() => {
    const saved = layout.enabledModules;
    if (!saved) return new Set(MODULES.map((m) => m.id)); // 이전 배치 = 전부 켬(사이담 함정: undefined vs [])
    // 배치를 저장한 뒤에 생긴 카드만 저절로 켠다 — 저장된 순서에 이미 있는데 꺼져 있으면 직접 끈 것이다(12/25 점검: 꺼지지 않던 카드 다섯).
    const known = layout.moduleOrder ?? [];
    return new Set([...saved, ...ADDED_LATER.filter((id) => !saved.includes(id) && !known.includes(id))]);
  }, [layout.enabledModules, layout.moduleOrder]);
  const ordered = useMemo(() => applyModuleOrder(layout.moduleOrder), [layout.moduleOrder]);
  // 시연 모드(공모전 영상) — 꿀닥터(피부 일지) 카드는 빼고, 가운데 큰 하트·「지금 함께야」 말풍선도 끈다(미세먼지 카드를 가림).
  const [demoView, setDemoView] = useState(false);
  useEffect(() => setDemoView(isDemo()), []);
  const shownModules = useMemo(
    () => ordered.filter((m) => enabledSet.has(m.id) && !(demoView && m.id === 'skin')),
    [ordered, enabledSet, demoView],
  );
  const [editing, setEditing] = useState(false);
  // 설정 › 「카드 배치 바꾸기」 → /?layout=1 — 홈에 오자마자 편집을 연다(주소는 / 로 되돌려 새로고침해도 다시 안 열리게)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('layout') === '1') {
      setEditing(true);
      window.history.replaceState(null, '', '/');
    }
  }, []);
  const [draftOrder, setDraftOrder] = useState<ModuleDef[]>(MODULES);
  const [draftSizes, setDraftSizes] = useState<Record<string, CardSize>>(DEFAULT_SIZE);
  const [draftEnabled, setDraftEnabled] = useState<Set<string>>(new Set());
  const [savingLayout, setSavingLayout] = useState(false);
  useEffect(() => {
    if (editing) { setDraftOrder(ordered); setDraftSizes(sizes); setDraftEnabled(new Set(enabledSet)); }
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  const finishEditing = async () => {
    setSavingLayout(true);
    try {
      await saveHomeLayout({ moduleOrder: draftOrder.map((m) => m.id), moduleSizes: draftSizes, enabledModules: [...draftEnabled] });
      setEditing(false);
    } catch (e) { console.error('배치 저장 실패', e); alert('배치를 저장하지 못했어요.'); }
    finally { setSavingLayout(false); }
  };
  const cycleDraftSize = (id: string) => setDraftSizes((s) => {
    const cur = s[id] ?? DEFAULT_SIZE[id] ?? '1x1';
    const next = SIZE_CYCLE[(SIZE_CYCLE.indexOf(cur) + 1) % SIZE_CYCLE.length];
    return { ...s, [id]: next };
  });
  const toggleDraftEnabled = (id: string) => setDraftEnabled((prev) => {
    const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n;
  });
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [air, setAir] = useState<any>(null);
  const [dailyMessage, setDailyMessage] = useState<string>('');
  const [latestVoice, setLatestVoice] = useState<Voice | null>(null);
  const [latestLetterAt, setLatestLetterAt] = useState<Date | null>(null);
  const [latestLetterId, setLatestLetterId] = useState<string | null>(null);
  const [latestLetterHasDoodle, setLatestLetterHasDoodle] = useState(false);
  const [latestLetterEmoticonIds, setLatestLetterEmoticonIds] = useState<string[]>([]);
  const [lastReadLetterId, setLastReadLetterId] = useState<string | null>(null);        // 이 기기(localStorage)
  const [syncedReadLetterId, setSyncedReadLetterId] = useState<string | null>(null);    // 다른 기기 포함(Firestore)
  const [moods, setMoods] = useState<MoodMap>({});
  const [moodsLoaded, setMoodsLoaded] = useState(false);
  // 홈은 커버 1장 + 개수만 필요 (전체 배열 X — 코드리뷰 #8)
  const [latestMemory, setLatestMemory] = useState<Memory | null>(null);
  const [memoryCount, setMemoryCount] = useState(0);
  const [userName, setUserName] = useState('');   // 빈값이어야 [userName] 이펙트 가드가 로그인 확정 전 실행을 막음(잘못된 상대·푸시토큰 방지)
  // 공지 읽음(설정 단추 점·홈 공지 카드가 같이 쓴다)
  const [noticeRead, markNoticeRead] = useNoticesRead(userName, NOTICE_IDS);
  const hasUnreadNotice = (userName === '우댕' || userName === '꼼이') && NOTICE_IDS.some((id) => !noticeRead[id]);
  // 꼼트리스 머리 단추의 점과 할 일 띠 — 이어 쌓기 차례가 우선, 그다음 오늘 판.
  const [kkomtrisRelay, setKkomtrisRelay] = useState<RelayState | null>(null);
  const [kkomtrisDaily, setKkomtrisDaily] = useState<DailyDoc>({});
  useEffect(() => {
    if (userName !== '우댕' && userName !== '꼼이') return;
    const offRelay = subscribeKkomtrisRelay(setKkomtrisRelay);
    void resendKkomtrisDaily(kkomtrisWhoOf(userName)).catch(() => {});   // 지난번에 못 보낸 하루 한 판
    return offRelay;
  }, [userName]);
  useEffect(() => {
    if (userName !== '우댕' && userName !== '꼼이') return;
    return subscribeKkomtrisDaily(today.replace(/-/g, ''), setKkomtrisDaily);
  }, [userName, today]);
  const [dDay, setDDay] = useState(0);
  const [dateText, setDateText] = useState('');
  const [partnerPresence, setPartnerPresence] = useState<Presence>({ lastSeenAt: null, active: false });
  const [partnerWatchPresence, setPartnerWatchPresence] = useState<Presence>({ lastSeenAt: null, active: false });
  const [partnerDrawing, setPartnerDrawing] = useState(false); // 상대가 낙서장에서 실시간 필기 중 (RTDB live)
  const [chatOpen, setChatOpen] = useState(false);
  const [chatReady, setChatReady] = useState(false);   // 꼼톡 화면은 홈이 그려진 뒤에 미리 받아 둔다(누르면 바로 뜨게)
  useEffect(() => { let live = true; const stop = whenIdle(() => { void keepTrying(loadChat).then(() => { if (live) setChatReady(true); }); }); return () => { live = false; stop(); }; }, []);
  const [chatUnread, setChatUnread] = useState(false);
  const homeTouch = useRef<{ x: number; y: number } | null>(null);
  const lastReadIdRef = useRef<string | null>(null);
  const [nextEvent, setNextEvent] = useState<{ title: string; date: string; owner?: 'kkomi' | 'udaeng' | 'together' } | null>(null); // 위젯용 다음 일정
  const [heroStrokes, setHeroStrokes] = useState<BoardStroke[]>([]); // 홈 히어로 미니 썸네일용 현재 페이지 획
  const [presenceTick, setPresenceTick] = useState(0); // 매분 재계산용
  const [pushState, setPushState] = useState<PushState>('unknown');
  const [locKey, setLocKey] = useState<LocKey>('home'); // 화면 위치 선택
  const [shares, setShares] = useState<ShareItemView[]>([]);
  const [wishes, setWishes] = useState<{ id: string; title: string; createdAt: Date }[]>([]);
  const [agains, setAgains] = useState<{ id: string; title: string; createdAt: Date }[]>([]);
  const [recipes, setRecipes] = useState<RecipeItemView[]>([]);
  // 시집 — 카드 총편수 배지 + 안읽은 새 시 숫자 배지
  const [poems, setPoems] = useState<PoemItemView[]>([]);
  // 허니브러리 — 최근 놓은 책 10권만 받아 「요즘 읽는 책」 하나를 카드에(권수는 안 센다)
  const [honeyBooks, setHoneyBooks] = useState<HoneyBook[]>([]);
  // 다이어리 — 이번 달 표지(가벼운 문서)만 받아 오늘 두 사람 장을 카드에
  const [diaryMetas, setDiaryMetas] = useState<Record<string, DiaryMeta>>({});
  // 피부 일지 카드 한 줄 — PIN 쿠키가 있으면 오늘 기록 요약, 없으면 빈칸 안내
  const [skinToday, setSkinToday] = useState('');
  useEffect(() => {
    if (userName !== '꼼이' && userName !== '우댕') return;
    if (isDemo()) { setSkinToday('오늘 점수 3/10 · 약 먹음'); return; }
    let alive = true;
    fetch(`/api/skin/log?date=${skinKstToday()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive || !j) return;
        const l = j.log;
        const medText: Record<string, string> = { taken: '약 먹음', late: '약 늦게', missed: '약 거름' };
        const med = medText[medOfDay(l) ?? ''] ?? '약 기록 전';
        setSkinToday(l ? `오늘 점수 ${sevOf(l) ?? '-'}/10 · ${med}` : '오늘 기록 전');
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [userName]);
  const [poemsLastSeen, setPoemsLastSeen] = useState(0);
  // 칭찬 다이어리 카드 — 오늘 partner가 칭찬 보냈는지 (스마일 배지용)
  const [praiseCount, setPraiseCount] = useState(0);   // 오늘 partner가 준 칭찬(스티커+졸랐어) 실시간 카운트
  const [praiseSeen, setPraiseSeen] = useState(0);     // /praise를 마지막으로 연 시점의 카운트 (localStorage)
  // 날씨 카드 onboarding 힌트 (디바이스당 한 번)
  const [showWeatherHint, setShowWeatherHint] = useState(false);
  const weatherShake = useAnimation();

  useEffect(() => {
    setMounted(true);
    const userStr = localStorage.getItem('kkom-user');
    if (!userStr) { router.push('/login'); return; }
    const me = nameFromCode(JSON.parse(userStr).로그인코드);
    setUserName(me);
    // 편지 '새 편지' 점의 읽음 기준을 mount 때 불러온다. 편지함을 열면 갱신되고,
    // 홈은 /letters 이동 시 언마운트됐다 돌아올 때 remount 되어 여기서 최신 읽음값을 다시 읽는다.
    setLastReadLetterId(getLastReadLetterId(me));

    const unsubLetter = subscribeLatestLetterTo(me, (letter) => {
      setDailyMessage(letter?.body || '');
      setLatestVoice(letter?.voice ?? null);
      setLatestLetterAt(letter?.createdAt?.toDate?.() ?? null);
      setLatestLetterId(letter?.id || null);
      setLatestLetterHasDoodle(!!letter?.doodle);
      setLatestLetterEmoticonIds(Array.isArray(letter?.emoticonIds) ? letter.emoticonIds : []);
    });
    // 폰에서 읽어도 데스크톱 점이 꺼지게 — 읽음 기록을 기기 사이에 실시간으로 맞춘다.
    const unsubLetterRead = subscribeLastReadLetterId(me, setSyncedReadLetterId);
    const unsubMoods = subscribeTodayMoods((nextMoods) => {
      setMoods(nextMoods);
      setMoodsLoaded(true);
    });
    // 최신 1장만 실시간, 개수는 getCountFromServer(문서 다운로드 없음). 새 사진 오면 개수 재조회.
    const unsubMemories = subscribeLatestMemory((m) => {
      setLatestMemory(m);
      fetchMemoryCount().then(setMemoryCount);
    });
    const unsubShares = subscribeShareList(setShares);
    // 위시리스트 — 카드 배지 + 매일매일 꼼모닝 헤더 정확한 오늘 카운트용 (dailyStats 대신)
    const unsubWishes = subscribeWishlist((items) => {
      setWishes(items.filter((i) => !i.done).map((i) => ({ id: i.id, title: i.title, createdAt: i.createdAt })));
    });
    // 또갈래 — 카드 배지용
    const unsubAgains = subscribeAgain((items) => {
      setAgains(items.map((i) => ({ id: i.id, title: i.title, createdAt: i.sentAt })));
    });
    // 레시피 — 카드 NEW 배지 + 매일매일 꼼모닝 헤더 정확한 오늘 카운트용
    const unsubRecipes = subscribeRecipes(setRecipes);
    // 시집 — 새 시 배지. lastSeen은 /poems를 열 때 갱신되므로, 볼 때까지 배지가 남음
    setPoemsLastSeen(readPoemsLastSeen());
    const unsubPoems = subscribePoems(setPoems);
    // 허니브러리 — 내 화면에 보이는 책만(상대의 혼자 보는 책은 안 내려온다). 옛 책 채우기는 한 번만.
    const honeyMe = (me === '우댕' || me === '꼼이') ? me : null;
    if (honeyMe) void backfillHoneyVisibility();
    const unsubHoney = honeyMe ? subscribeHoneyBooks(honeyMe, 10, (b) => setHoneyBooks(b)) : () => {};

    // 칭찬 — 오늘 partner가 준 칭찬(스티커+졸랐어)을 실시간 구독. 안읽음 숫자 배지용.
    // (지역변수 me 사용 — userName은 setUserName 직후라 클로저에서 초기값 고정되는 이슈 회피)
    // 안읽음 = 지금 카운트 − 내가 /praise를 마지막으로 연 시점의 카운트(localStorage, 날짜별).
    const praisePartner = (me === '우댕' ? '꼼이' : '우댕') as '우댕' | '꼼이';
    const unsubPraise = subscribeTodayStats((s) => {
      setPraiseCount(((s.praiseStickers as any)[praisePartner] || 0) + ((s.praiseRequests as any)[praisePartner] || 0));
    });

    // 저장된 위치 선택 복구
    const savedLoc = localStorage.getItem('kkom-loc');
    if (savedLoc === 'home' || savedLoc === 'work') setLocKey(savedLoc);

    // 날씨 카드 onboarding — 처음 한 번만
    // Claude 참고(코드리뷰 #4): 예전엔 여기서 return () => clearTimeout(t)로 조기 반환해서
    // 아래 구독 7개 cleanup이 등록 안 됐음 (첫 방문·StrictMode마다 리스너 누수). hintTimer도 같은 cleanup에서 정리.
    let hintTimer: ReturnType<typeof setTimeout> | null = null;
    const hintShown = localStorage.getItem('kkom-weather-hint-shown');
    if (!hintShown) {
      hintTimer = setTimeout(() => {
        setShowWeatherHint(true);
        weatherShake.start({
          x: [0, -6, 6, -4, 4, 0],
          transition: { duration: 0.8, ease: 'easeInOut' },
        });
        localStorage.setItem('kkom-weather-hint-shown', '1');
        setTimeout(() => setShowWeatherHint(false), 3500);
      }, 1500);
    }

    return () => {
      if (hintTimer) clearTimeout(hintTimer);
      unsubLetter(); unsubLetterRead(); unsubMoods(); unsubMemories(); unsubShares();
      unsubWishes(); unsubAgains(); unsubRecipes(); unsubPoems(); unsubHoney(); unsubPraise();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  // 날짜에 딸린 것 — 자정을 넘기거나 다음 날 그대로 다시 열면 today 가 바뀌어 여기가 다시 돈다.
  useEffect(() => {
    const start = isDemo() ? new Date(Date.now() - 419 * 86400000) : new Date('2023-09-28');
    const day = new Date();
    start.setHours(0, 0, 0, 0); day.setHours(0, 0, 0, 0);
    setDDay(Math.floor((day.getTime() - start.getTime()) / 86400000) + 1);
    setDateText(new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Seoul' }));
    setPraiseSeen(Number(localStorage.getItem(`praiseSeen:${kstDayKey(new Date())}`) || 0));
  }, [today]);
  const diaryMonth = today.slice(0, 7);
  useEffect(() => {
    if (userName !== '우댕' && userName !== '꼼이') return;
    return subscribeDiaryMonthMeta(diaryMonth, setDiaryMetas);
  }, [userName, diaryMonth]);

  // 접속 — 내 presence (active/inactive 명시) + 상대 구독
  useEffect(() => {
    if (!userName) return;
    const partner = partnerOf(userName);
    // presence 쓰기(heartbeat)는 전역 PresenceHeartbeat가 담당 → 여기선 구독만.
    const unsub = subscribePresence(partner, setPartnerPresence);
    const unsubWatch = subscribeWatchPresence(partner, setPartnerWatchPresence);   // 상대 워치 접속(별개)
    // 상대가 낙서장에서 실시간 필기 중인지 (RTDB live)
    const unsubLive = subscribeLive(DEFAULT_BOARD, liveKey(partner as '우댕' | '꼼이'), (s) => {
      setPartnerDrawing(!!s && Array.isArray(s.points) && s.points.length > 0);
    });
    // "N분 전"·「지금 함께」 표시 20초마다 재계산 — 1분이면 상대가 나가도 머리 줄이 1분 넘게 「지금 함께」로 남았다(12/9).
    const tick = setInterval(() => setPresenceTick((x) => x + 1), 20_000);
    getPushState(userName).then(setPushState);
    registerNativePush(liveKey(userName as '우댕' | '꼼이'));   // 네이티브 앱 APNs 푸시 등록
    return () => { clearInterval(tick); unsub(); unsubWatch(); unsubLive(); };
  }, [userName]);

  // Live Activity — 내가 접속 중이면 상대 activity에 "나 접속 💚" 실시간 푸시(앱 닫혀 있어도 잠금화면에 뜸).
  // mount + 80초 주기 + 앱 복귀 시. 서버 쿨다운 25초로 스팸 방지.
  useEffect(() => {
    if (!userName) return;
    const ping = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetch('/api/live-activity/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: userName }),
      }).catch(() => {});
    };
    ping();
    const iv = setInterval(ping, 80_000);
    const onVis = () => { if (document.visibilityState === 'visible') ping(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', onVis); };
  }, [userName]);

  // 위젯용 다음 일정 (가장 가까운 미래 일정)
  useEffect(() => {
    const unsub = subscribeCalendar((events) => {
      const up = events
        .filter((e) => e.endDate >= today)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
      setNextEvent(up ? { title: up.title, date: up.startDate, owner: up.owner } : null);
    });
    return () => unsub();
  }, [today]);

  // 홈 히어로 썸네일 — 현재 페이지 획 구독 (페이지 바뀌면 재구독)
  useEffect(() => {
    let unsubStrokes: (() => void) | undefined;
    const unsubPage = subscribeCurrentPage(DEFAULT_BOOK, (pageId) => {
      unsubStrokes?.();
      if (pageId) unsubStrokes = subscribeStrokes(pageId, setHeroStrokes);
      else setHeroStrokes([]);
    });
    return () => { unsubPage(); unsubStrokes?.(); };
  }, []);

  // 홈 위젯 스냅샷 push (네이티브만) — 접속·D-day·일정·미세·기분
  useEffect(() => {
    if (!userName) return;
    const partnerName = partnerOf(userName) as '우댕' | '꼼이';
    const grade = air?.grade;
    const rainEmoji = (() => {
      const wx = weather as any;
      const pty = String(wx?.current?.pty ?? wx?.today?.pty ?? '0');
      const prob = wx?.today?.precipitation?.probability as number | null | undefined;
      if (pty === '3') return '🌨️';                              // 눈
      if (pty === '1' || pty === '2' || pty === '4') return '☔'; // 비/비눈/소나기
      if (prob != null && prob >= 60) return '☔';                // 강수확률 높음
      return undefined;
    })();
    pushWidgetSnapshot({
      partnerName,
      partnerLastSeenMs: partnerPresence.lastSeenAt ? partnerPresence.lastSeenAt.getTime() : 0,
      partnerActive: partnerPresence.active,
      nextEventTitle: nextEvent?.title,
      nextEventDate: nextEvent?.date,
      airGrade: grade && grade !== '정보 없음' && grade !== '조회 실패' ? grade : undefined,
      airPm10: air?.pm10 ?? undefined,
      airPm25: air?.pm25 ?? undefined,
      airLoc: air?.location ?? undefined,
      weatherTemp: weather?.current?.temp ?? undefined,
      weatherSky: weather?.current?.sky ?? undefined,
      weatherRainEmoji: rainEmoji,
      partnerMood: moods[partnerName]?.emoji,
    });
  }, [userName, partnerPresence, partnerDrawing, nextEvent, air, weather, moods]);

  // 채팅 — 최근 것은 실시간, 지난 대화는 위로 올리며 이어 붙이기(lib/useChatMessages.ts — 우댕 11/18 「위쪽 대화가 뚝 끊겨서」)
  const { messages, hasMore: chatHasMore, loadingMore: loadingOlder, loadMore: loadOlderMessages } = useChatMessages(userName);
  // 꼼톡에 「눈 와」「눈 엄청 많이 와」가 세 시간 안에 올라왔으면 두 사람 폰 모든 화면에 눈(lib/snowNow — 기상청이 「비」라고 해도)
  useEffect(() => {
    const cut = Date.now() - 3 * 60 * 60 * 1000;
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      const at = m.createdAt?.getTime?.() ?? 0;
      if (at && at < cut) break;
      if (at && !m.capsule && saysSnowing(m.text)) { noteSnowSaid(at); break; }
    }
  }, [messages]);

  // 안 읽음 표시 — 채팅 열려있으면 읽음 처리, 닫혀있고 상대 새 메시지면 뱃지
  useEffect(() => {
    const last = lastArrived(messages);
    if (!userName || !last) return;
    if (chatOpen) {
      lastReadIdRef.current = last.id;
      if (chatUnread) setChatUnread(false);
    } else if (last.from !== userName && last.id !== lastReadIdRef.current) {
      setChatUnread(true);
    }
  }, [messages, chatOpen, userName, chatUnread]);

  // (둘 다 접속하면 대화창을 자동으로 열던 기능은 뺐다 — 2026-10-12 우댕 요청. 상대가 앱을 켤 때마다
  //  내 화면에 채팅이 불쑥 떠서 하던 일을 끊었다. 채팅은 꼼톡 카드·말풍선 아이콘·왼쪽 스와이프로만 연다.)

  const togglePush = async () => {
    if (pushState === 'on') {
      await disablePush(userName);
      setPushState('off');
      return;
    }
    if (pushState === 'denied') {
      alert('알림 권한이 차단돼있어요. 폰 설정 > Safari/브라우저 > 알림 에서 허용해주세요.');
      return;
    }
    const r = await enablePush(userName);
    if (r.ok) setPushState('on');
    else alert(r.error || '알림을 켤 수 없어요.');
  };

  // 미세먼지: locKey 바뀔 때마다 재구독 (5분 갱신).
  // ⚠️ 카드를 껐거나(모듈 off) 화면이 안 보일 때(백그라운드)는 폴링 안 함 — data.go.kr 일 호출한도 아낌.
  useEffect(() => {
    if (!enabledSet.has('air')) return;
    const loc = LOCATIONS[locKey];
    let active = true;
    const url = `/api/air?station=${encodeURIComponent(loc.station)}&region=${encodeURIComponent(loc.region)}`;
    const load = () => { if (document.hidden) return; fetch(url).then((r) => r.json()).then((a) => { if (active) setAir(a); }).catch(() => {}); };
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    const onVis = () => { if (!document.hidden) load(); }; // 다시 보이면 즉시 갱신
    document.addEventListener('visibilitychange', onVis);
    return () => { active = false; clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [locKey, enabledSet]);

  // 날씨: locKey 바뀔 때마다 재구독 (10분 갱신). 카드 off·백그라운드면 폴링 안 함(위 미세먼지와 동일).
  useEffect(() => {
    if (!enabledSet.has('weather')) return;
    const loc = LOCATIONS[locKey];
    let active = true;
    const url = `/api/weather?nx=${loc.nx}&ny=${loc.ny}`;
    const load = () => {
      if (document.hidden) return;
      fetch(url)
        .then((r) => r.json())
        .then((w) => { if (active && w && (w.current || w.today)) setWeather(w as any); })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, 10 * 60 * 1000);
    const onVis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { active = false; clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [locKey, enabledSet]);

  const changeLoc = (k: LocKey) => {
    setLocKey(k);
    try { localStorage.setItem('kkom-loc', k); } catch {}
  };

  const getPochacco = () => {
    // 사이담 말티푸 8종. 우선순위: 미세먼지 > 더위/추위 > 강수 > 기본
    if (isBadAir(air?.grade)) {
      return '/pochacco/sai_cloudy.png'; // 나쁜 공기 = 우중충 (전용 마스크 포즈는 없음)
    }
    const t = weather?.current?.temp ?? 0;
    // /api/weather의 current엔 pty가 있으나 WeatherData 타입엔 없어 캐스팅으로 읽음
    const pty = (weather?.current as { pty?: string | null } | null | undefined)?.pty;
    if (t >= 28) return '/pochacco/sai_hot.png';   // 아주 더움
    if (t <= -1) return '/pochacco/sai_cold.png';  // 아주 추움
    if (pty === '1' || pty === '2' || pty === '4') return '/pochacco/sai_rain.png'; // 비
    if (pty === '3') return '/pochacco/sai_snow.png'; // 눈
    if (t >= 10) return '/pochacco/sai_sunny.png';  // 따뜻·맑음
    return '/pochacco/sai_partly.png';              // 선선한 기본
  };

  const partner = partnerOf(userName);
  const kkomtrisMe = userName === '꼼이' ? 'k' : 'u';
  const kkomtrisMyTurn = !!kkomtrisRelay && kkomtrisRelay.status === 'playing' && kkomtrisRelay.turn === kkomtrisMe;
  const kkomtrisPartnerName = kkomtrisOther(kkomtrisMe) === 'k' ? '꼼이' : '우댕';
  const kkomtrisPartnerSubj = kkomtrisPartnerName === '꼼이' ? '꼼이가' : '우댕이';
  const kkomtrisDailyWaiting = !kkomtrisDaily[userName === '꼼이' ? '꼼이' : '우댕'] && !!kkomtrisDaily[kkomtrisPartnerName];
  const theme = getAirTheme(air?.grade);
  const hasGrade = air && air.grade && air.grade !== '정보 없음' && air.grade !== '조회 실패';
  const hasWeather = weather?.current?.temp != null;
  const allHourly = (air?.hourly || []).filter((h: any) => h.pm10 != null);
  const trend = allHourly.slice(-6);
  const maxPm = Math.max(50, ...allHourly.map((h: any) => h.pm10 || 0));

  // 저장된 키(신규 id 또는 옛날 이모지) → 화면 표시. 애니메이션은 사이담과 동일한
  // CSS 클래스(mood-*). 홈엔 내/상대 각 1개뿐이라 시끄럽지 않고, 여섯 기분만 움직인다.
  const renderMoodFace = (key: string | undefined, size = 64, owner?: string) => {
    const m = moodFromKey(key);
    if (!m) return <span className="text-4xl drop-shadow-sm">{key || '…'}</span>;
    return (
      <Image
        src={moodImage(m, owner)}
        alt={m.label}
        width={size}
        height={size}
        className={m.anim ? `mood-${m.anim} drop-shadow-sm` : 'drop-shadow-sm'}
        style={{ maxWidth: 'none' }}
      />
    );
  };

  if (!mounted) return <div className="sd-app min-h-app max-w-md mx-auto" />;

  // 홈에서 왼쪽으로 스와이프 → 꼼톡 열기. 가로 스크롤 요소(미니 이모티콘 줄 등) 위에선 무시.
  const onHomeTouchStart = (e: any) => {
    if (chatOpen || e.touches.length !== 1) { homeTouch.current = null; return; }
    const t = e.touches[0]; homeTouch.current = { x: t.clientX, y: t.clientY };
  };
  const onHomeTouchEnd = (e: any) => {
    const s = homeTouch.current; homeTouch.current = null;
    if (!s) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!(dx < -70 && Math.abs(dx) > Math.abs(dy) * 1.5)) return;
    let el = e.target as HTMLElement | null;
    while (el && el !== e.currentTarget) {
      if (el.scrollWidth > el.clientWidth + 4) {
        const ov = getComputedStyle(el).overflowX;
        if (ov === 'auto' || ov === 'scroll') return;
      }
      el = el.parentElement;
    }
    setChatOpen(true); setChatUnread(false);
  };

  // 낙서장 열기 — 네이티브면 KkomCanvas, 웹이면 /canvas (doodle 노드·편집모드 공용)
  const openDoodle = async () => {
    if (isDemo()) { router.push('/canvas'); return; }
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      try {
        await (registerPlugin('Canvas') as { open(o: { me: string }): Promise<void> })
          .open({ me: userName === '우댕' ? 'udaeng' : 'kkomi' });
      } catch { router.push('/canvas'); }
    } else {
      router.push('/canvas');
    }
  };

  // ── 리스트 카드 '알림' = 숫자 뱃지 대신 사이담식 최근 항목 제목 + 개수 노출 ──
  const shareTop = shares[0];
  const shareText = shareTop
    ? (shareTop.preview?.title?.trim() || shareTop.memo?.trim() || shareTop.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])
    : '';
  const wishText = wishes[0]?.title ?? '';
  const againText = agains[0]?.title ?? '';
  const recipeText = recipes[0]?.title ?? '';
  const poemText = poems[0]?.title ?? '';
  const newPoemN = countNewPoems(poems, poemsLastSeen);
  const newRecipe = (() => { const now = Date.now(); const DAY = 864e5; return recipes.some((r) => r.by !== userName && (now - r.createdAt.getTime() < DAY)); })();
  const praiseUnread = praiseCount - praiseSeen;


  // 리스트 카드 한 장(사이담식): 라벨 → 최근 제목(굵게) → 개수(새 글이면 강조색). 코너 숫자뱃지 제거.
  const renderListCard = (o: {
    Icon: LucideIcon; name: string; onClick: () => void; bg: string; ac: string;
    recent: string; empty: string; count: number; unit: string; newText?: string;
    title?: React.ReactNode;   // 아이콘+이름 대신 로고(꿀닥터)
  }) => (
    <button onClick={o.onClick}
      className="sd-card w-full h-full px-4 py-4 flex flex-col relative text-left transition-transform active:scale-[.98]"
      style={{ background: o.bg }}>
      {o.title ?? (
        <div className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
          <o.Icon size={16} strokeWidth={2.2} /> {o.name}
        </div>
      )}
      <div className="mt-auto pt-2">
        {o.recent ? (
          <p className="text-[13.5px] font-bold line-clamp-1" style={{ color: 'var(--sd-ink)' }}>{o.recent}</p>
        ) : (
          <p className="text-[12.5px] font-semibold leading-snug break-keep" style={{ color: 'var(--sd-faint)' }}>{o.empty}</p>
        )}
        {o.count > 0 && (
          <p className="text-[12px] font-bold mt-0.5 tabular-nums" style={{ color: o.newText ? o.ac : 'var(--sd-faint)' }}>
            {o.count}{o.unit}{o.newText ? ` · ${o.newText}` : ''}
          </p>
        )}
      </div>
    </button>
  );

  // 편지 '새 편지' 점 — 상대가 보낸 도착한 최신 편지가 '마지막으로 읽은' 것보다 새로울 때만.
  // (편지함을 열면 lastReadLetterId 가 갱신되고, 홈은 remount 시 그 값을 다시 읽어 점이 꺼진다.)
  //   어느 기기에서든 읽었으면(로컬 또는 동기화 기록) 끈다.
  const hasLetter = !!latestLetterId && latestLetterId !== lastReadLetterId && latestLetterId !== syncedReadLetterId;

  // ── 모듈 카드 본문 — 틀만 사이담식, 안의 데이터·onClick·이모티콘 전부 그대로. 각 카드는 h-full로 격자칸을 채운다.
  const moduleNodes: Record<string, React.ReactNode> = {
    doodle: (
      <button
        onClick={openDoodle}
        className="sd-card relative w-full h-full min-h-[150px] px-4 py-4 flex flex-col text-left active:scale-[.98] transition-transform"
        style={{ background: 'var(--m-doodle)' }}
        aria-label="우리 낙서장 열기"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
            <PenLine size={16} /> 낙서장
          </span>
          <span className="font-handwriting text-[26px] leading-none shrink-0" style={{ color: 'var(--sd-muted)' }}>우리 낙서장 ✏️</span>
        </div>
        <div className="relative flex-1 min-h-[100px] rounded-2xl overflow-hidden" style={{ background: '#FFFCF5', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.05)' }}>
          <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(rgba(200,190,185,.55) 1.4px, transparent 1.4px)', backgroundSize: '22px 22px' }} />
          <DoodleThumb strokes={heroStrokes} />
          <span className="absolute bottom-2 right-2 h-9 px-3.5 rounded-[18px] inline-flex items-center shadow-[0_4px_12px_rgba(0,0,0,.12)]" style={{ background: 'var(--m-doodle-ac)' }}>
            <span className="font-handwriting text-[22px] leading-none text-white">종이 펼치기</span>
          </span>
        </div>
      </button>
    ),
    chat: (
      <button
        onClick={() => { setChatOpen(true); setChatUnread(false); }}
        className="sd-card relative w-full h-full min-h-[140px] px-4 py-4 flex flex-col text-left active:scale-[.98] transition-transform"
        style={{ background: 'var(--sd-card-solid)' }}
        aria-label="꼼톡 열기"
      >
        <span className="sd-tape -top-[7px] left-7 w-[52px] h-[17px] rounded-[2px] -rotate-[7deg]" />
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
            <MessageCircle size={16} /> 꼼톡
            {chatUnread && <span className="inline-flex h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}
          </span>
          <ChevronRight size={14} style={{ color: 'var(--sd-faint)' }} />
        </div>
        {messages.length > 0 ? (() => {
          const recent = messages.filter((m) => !isSealedCapsule(m)).slice(-3);
          const last = recent[recent.length - 1];
          const rel = (() => {
            const d = last?.createdAt;
            if (!d) return '';
            const s = Math.floor((Date.now() - d.getTime()) / 1000);
            if (s < 60) return '방금';
            if (s < 3600) return `${Math.floor(s / 60)}분 전`;
            if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
            return `${Math.floor(s / 86400)}일 전`;
          })();
          return (
            <div className="mt-2.5 flex-1 flex flex-col justify-end gap-1.5">
              {recent.map((m, i) => {
                const mine = m.from === userName;
                // 사이담 스타일: 미리보기에서도 스티커를 '이모티콘' 텍스트가 아니라 그림으로.
                // 높이 38px·폭 자동, 말풍선 없음(투명 그림에 배경 깔면 상자에 갇혀 보임). 좌우 정렬은 유지.
                const isVid = m.sticker ? /\.(mp4|webm|mov)$/i.test(m.sticker) : false;
                return (
                  <div key={m.id ?? i} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    {m.sticker ? (
                      isVid ? (
                        <video src={m.sticker} muted loop playsInline autoPlay className="h-[38px] w-auto block rounded-md" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.sticker} alt="이모티콘" className="h-[38px] w-auto block" />
                      )
                    ) : (
                      <span className="max-w-[82%] rounded-2xl px-3 py-1.5 text-[12.5px] font-semibold leading-snug line-clamp-2"
                        style={mine ? { background: 'var(--sd-ink-btn)', color: 'var(--sd-card-solid)' } : { background: 'var(--sd-rel-soft)', color: 'var(--sd-ink)' }}>
                        {preview(m)}
                      </span>
                    )}
                  </div>
                );
              })}
              {rel && <p suppressHydrationWarning className="text-[12.5px] mt-0.5" style={{ color: 'var(--sd-faint)' }}>{rel}</p>}
            </div>
          );
        })() : (
          <p className="mt-auto text-[12.5px]" style={{ color: 'var(--sd-faint)' }}>탭해서 대화를 시작해요</p>
        )}
      </button>
    ),
    air: (
      <div className="sd-card overflow-hidden w-full h-full flex flex-col" style={{ background: 'var(--sd-card-solid)' }}>
        <button onClick={() => router.push('/air')} className="block w-full text-left px-4 pt-4 pb-1 active:opacity-90" aria-label="미세먼지 상세">
          <span className="flex items-center justify-between gap-x-2 gap-y-0.5 flex-wrap">
            <span className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
              <Wind size={16} /> {air?.location || '금곡동'} 미세먼지
            </span>
            <span className="text-[10.5px] whitespace-nowrap" style={{ color: 'var(--sd-faint)' }}>출처: 한국환경공단 에어코리아</span>
          </span>
          <div className="mt-2 flex items-baseline gap-2.5 flex-wrap">
            <span className={`text-[34px] font-extrabold leading-none tracking-tight ${theme.text}`}>{hasGrade ? air.grade : '불러오는 중'}</span>
            {air && (
              <span className="text-[12.5px]" style={{ color: 'var(--sd-muted)' }}>
                PM10 <b style={{ color: 'var(--sd-ink)' }}>{air.pm10 ?? '--'}</b> · PM2.5 <b style={{ color: 'var(--sd-ink)' }}>{air.pm25 ?? '--'}</b>
              </span>
            )}
          </div>
        </button>
        <div className="mt-3 overflow-hidden flex-1">
          <AirSkyVisual grade={air?.grade} height={132} />
          {/* 내일 예보 — 등급은 오른쪽에 짧게, 에어코리아 설명은 아래 두 줄까지(긴 설명이 「내일 예보」 글자를 세로로 찌그러뜨리던 것) */}
          <div className="px-4 py-3 text-[12.5px]" style={{ borderTop: '1px solid rgba(0,0,0,.06)' }}>
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold shrink-0 whitespace-nowrap" style={{ color: 'var(--sd-muted)' }}>내일 예보</span>
              <span className="text-right" style={{ color: 'var(--sd-faint)' }}>
                {air?.tomorrow?.grade ? <><b style={{ color: 'var(--sd-ink)' }}>{air.tomorrow.grade}</b> 예상</> : air?.tomorrow?.summary ? null : '준비 중'}
              </span>
            </div>
            {air?.tomorrow?.summary && (
              <p className="mt-1 line-clamp-2 leading-snug" style={{ color: 'var(--sd-faint)' }}>{air.tomorrow.summary}</p>
            )}
          </div>
          {pushState !== 'unknown' && pushState !== 'unsupported' && (
            <div className="px-4 py-3 flex items-center justify-between text-[12.5px]" style={{ borderTop: '1px solid rgba(0,0,0,.06)' }}>
              <div className="flex items-center gap-2" style={{ color: 'var(--sd-muted)' }}>
                {pushState === 'on' ? <Bell size={14} strokeWidth={2.5} style={{ color: 'var(--m-air-ac)' }} /> : <BellOff size={14} strokeWidth={2.5} style={{ color: 'var(--sd-faint)' }} />}
                <span className="font-bold">미세먼지 알림</span>
                <span className="text-[11px]" style={{ color: 'var(--sd-faint)' }}>매일 아침 7시</span>
              </div>
              {pushState === 'denied' ? (
                <span className="text-[11px] font-bold" style={{ color: 'var(--sd-faint)' }}>권한 차단됨</span>
              ) : (
                <button onClick={togglePush} role="switch" aria-checked={pushState === 'on'} aria-label="미세먼지 알림 토글"
                  className="relative w-10 h-6 rounded-full transition-colors duration-200 shrink-0"
                  style={{ backgroundColor: pushState === 'on' ? 'var(--m-air-ac)' : '#CBD5E1' }}>
                  <span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200"
                    style={{ transform: pushState === 'on' ? 'translateX(16px)' : 'translateX(0)' }} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    ),
    weather: (
      <motion.button
        animate={weatherShake}
        onClick={() => router.push('/weather')}
        className="sd-card w-full h-full min-h-[140px] px-4 py-4 flex flex-col text-left active:scale-[0.99] transition-transform relative"
        style={{ background: 'var(--sd-card-solid)' }}
        aria-label="날씨 상세 보기"
      >
        {(() => {
          const w = (weather as any)?.current as { temp: number | null; sky: string | null; pty: string | null; humidity: number | null } | undefined;
          const td = (weather as any)?.today as { high: number | null; low: number | null; precipProb: number | null } | undefined;
          const tm = (weather as any)?.tomorrow as { high: number | null; low: number | null; precipProb: number | null } | undefined;
          const skyText = (w?.pty === '1' || w?.pty === '2') ? '비' : w?.pty === '3' ? '눈'
            : w?.sky === '1' ? '맑음' : w?.sky === '3' ? '구름많음' : w?.sky === '4' ? '흐림' : '';
          const chip = 'text-[11.5px] rounded-full px-2.5 py-1 whitespace-nowrap';
          return (
            <div className="flex-1 flex flex-col" style={{ ['--m-ac' as string]: 'var(--m-weather-ac)', ['--m-tile' as string]: 'var(--m-weather-tile)' } as React.CSSProperties}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
                  <CloudSun size={16} /> 오늘 밖
                </span>
                <span className="flex items-center gap-1">
                  <span className="text-[10.5px] whitespace-nowrap" style={{ color: 'var(--sd-faint)' }}>출처: 기상청</span>
                  <ChevronRight size={14} style={{ color: 'var(--sd-faint)' }} />
                </span>
              </div>
              {w ? (
                <>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <div className="flex items-end gap-2.5">
                      <p className="text-[38px] font-extrabold leading-none tabular-nums" style={{ color: 'var(--sd-ink)' }}>{w.temp ?? '—'}°</p>
                      <p className="text-[13.5px] font-bold pb-1" style={{ color: 'var(--sd-muted)' }}>{skyText}</p>
                    </div>
                    <SkyArt sky={w.sky} pty={w.pty} size={64} className="shrink-0 -my-1" />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {td?.high != null && <span className={chip} style={{ background: 'var(--m-tile)', color: 'var(--sd-ink)' }}>최고 <b>{td.high}°</b>{td.low != null ? <> · 최저 <b>{td.low}°</b></> : null}</span>}
                    {td?.precipProb != null && <span className={chip} style={{ background: 'var(--m-tile)', color: 'var(--sd-ink)' }}>비 <b>{td.precipProb}%</b></span>}
                    {w.humidity != null && <span className={chip} style={{ background: 'var(--m-tile)', color: 'var(--sd-ink)' }}>습도 <b>{w.humidity}%</b></span>}
                  </div>
                  {(tm?.high != null || tm?.precipProb != null) && (
                    <p className="mt-2.5 pt-2.5 text-[12.5px] font-semibold flex items-center gap-1.5 flex-wrap" style={{ borderTop: '1px solid rgba(0,0,0,.06)', color: 'var(--sd-muted)' }}>
                      <span style={{ color: 'var(--m-ac)' }}>내일</span>
                      {tm?.high != null && <span>↑{tm.high}° ↓{tm.low}°</span>}
                      {tm?.precipProb != null && <span>· 비 {tm.precipProb}%</span>}
                      {(tm?.precipProb ?? 0) >= 50 && <span className="rounded-full px-2 py-0.5 text-[11.5px] font-extrabold" style={{ background: 'var(--m-tile)', color: 'var(--m-ac)' }}>우산 챙겨!</span>}
                    </p>
                  )}
                </>
              ) : <p className="mt-2.5 text-[12.5px]" style={{ color: 'var(--sd-faint)' }}>불러오는 중…</p>}
            </div>
          );
        })()}
        <AnimatePresence>
          {showWeatherHint && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="absolute -top-3 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[12px] font-bold px-3 py-1.5 rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.2)] whitespace-nowrap z-10">
              💡 탭하면 시간대별 날씨가 나와!
            </motion.div>
          )}
        </AnimatePresence>
      </motion.button>
    ),
    // 꼼캘 — 11/17 다이어리 카드로 합쳤다가 11/19 되살림(「꼼캘은 원래대로 살려주고」). 예전 카드 그대로.
    calendar: (
      <button
        onClick={() => router.push('/calendar')}
        aria-label="달력 보기"
        className="sd-card w-full h-full px-4 py-4 flex flex-col relative text-left transition-transform active:scale-[.98]"
        style={{ background: 'var(--m-calendar)' }}
      >
        <span className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
          <CalendarDays size={16} /> 달력
        </span>
        {nextEvent ? (
          <div className="mt-auto">
            <p className="text-[14px] font-semibold line-clamp-1" style={{ color: 'var(--sd-ink)' }}>{nextEvent.title}</p>
            <span className="text-[12.5px]" style={{ color: 'var(--sd-faint)' }}>{(() => { const p = nextEvent.date.split('-'); return `${+p[1]}월 ${+p[2]}일`; })()}</span>
          </div>
        ) : (
          <p className="mt-2.5 text-[12.5px]" style={{ color: 'var(--sd-faint)' }}>다가오는 일정이 없어요</p>
        )}
      </button>
    ),
    mood: (
      // 사이담과 동일 — 얼굴이 주인공. 카드 전체를 눌러 /quick/mood 로 간다(인라인 피커 X).
      // 흰 면 + 가운데 + 큰 얼굴 + 제목 위 숨쉴 자리. 상대 얼굴을 눌러도 내 기분 고르기로 가고,
      // 규칙상 내 기분만 바꿀 수 있으니 '· 바꾸기' 힌트는 내 쪽에만 단다.
      <button
        onClick={() => router.push('/quick/mood')}
        aria-label="오늘 내 기분 고르기"
        className="sd-card w-full h-full px-4 py-4 flex flex-col text-left transition-transform active:scale-[.98]"
        style={{ background: 'var(--sd-card-solid)' }}
      >
        <span className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
          <Smile size={16} /> 오늘의 기분
        </span>
        <div className="mt-4 mb-auto flex w-full items-center justify-center gap-6">
          {[userName, partner].filter(Boolean).map((person) => {
            const isMe = person === userName;
            const key = moods[person]?.emoji;
            return (
              <div key={person} className="flex flex-col items-center gap-1">
                <span className="grid h-16 w-16 place-items-center">
                  {key ? renderMoodFace(key, 64, person) : (
                    <span className="flex items-end gap-[6px]" aria-label="아직 기분을 안 골랐어요">
                      {[0, 1, 2].map((i) => (<span key={i} className="h-[7px] w-[7px] rounded-full" style={{ background: 'var(--sd-faint)', opacity: 0.55 }} />))}
                    </span>
                  )}
                </span>
                {/* 얼굴만으론 무슨 기분인지 헷갈릴 때가 있어(우댕 2026-10-19) 이름을 작게 한 줄 */}
                {key && moodFromKey(key) && (
                  <span className="text-[12.5px] font-bold leading-tight" style={{ color: 'var(--sd-ink)' }}>{moodFromKey(key)!.label}</span>
                )}
                <span className="text-[11px] font-bold" style={{ color: 'var(--sd-faint)' }}>
                  {isMe ? '나' : person}
                  {isMe && <span className="ml-1" style={{ opacity: 0.7 }}>· 바꾸기</span>}
                </span>
              </div>
            );
          })}
        </div>
      </button>
    ),
    dday: (
      <button
        onClick={() => router.push('/dday')}
        aria-label="우리 D-day 상세 보기"
        className="sd-card w-full h-full px-4 py-4 flex flex-col justify-center relative text-left transition-transform active:scale-[.98]"
        style={{ background: 'var(--sd-card-solid)' }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-rose-300">
            <Heart size={16} strokeWidth={2.5} fill="currentColor" />
            <span className="text-xs font-bold">함께한 지</span>
          </div>
          <ChevronRight size={14} className="text-slate-300" />
        </div>
        <p className="text-2xl font-extrabold text-slate-800 tracking-tight">D+{dDay}</p>
      </button>
    ),
    letter: (
      <button
        onClick={() => router.push(latestLetterId ? `/letters?open=${latestLetterId}` : '/letters')}
        aria-label="편지"
        className="sd-card w-full h-full px-4 py-4 flex flex-col relative text-left transition-transform active:scale-[.98]"
        style={{ background: 'var(--sd-card-solid)', ['--m-ac' as string]: 'var(--m-letter-ac)' } as React.CSSProperties}
      >
        <span className="sd-tape -top-[7px] left-6 w-[52px] h-[17px] rounded-[2px] rotate-[9deg]" />
        {hasLetter && <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}
        <span className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
          <Mail size={16} /> 편지
        </span>
        {hasLetter ? (
          <p className="mt-auto text-[13.5px] font-semibold" style={{ color: 'var(--m-ac)' }}>💌 {partner}에게서 새 편지</p>
        ) : (
          <p className="mt-2.5 text-[12.5px]" style={{ color: 'var(--sd-faint)' }}>마음이 생기면 천천히</p>
        )}
      </button>
    ),
    memories: (
      <button
        onClick={() => router.push('/memories')}
        aria-label="추억"
        className="sd-card w-full h-full min-h-[140px] px-4 py-4 flex flex-col relative text-left transition-transform active:scale-[.98]"
        style={{ background: 'var(--m-memories)', ['--m-ac' as string]: 'var(--m-memories-ac)' } as React.CSSProperties}
      >
        <span className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
          <Camera size={16} /> 추억
        </span>
        {latestMemory ? (
          <div className="relative flex-1 min-h-[92px] mt-2 rounded-2xl overflow-hidden" style={{ background: 'var(--sd-card)' }}>
            <img src={latestMemory.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 px-3 pt-6 pb-2" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.55), transparent)' }}>
              <p className="text-[12.5px] font-bold text-white line-clamp-1">{latestMemory.title || '추억'}</p>
            </div>
            {memoryCount > 0 && (
              <span className="absolute top-2 right-2 text-[11px] font-extrabold px-2 py-0.5 rounded-full tabular-nums" style={{ background: 'rgba(255,255,255,.9)', color: 'var(--m-ac)' }}>
                {memoryCount > 99 ? '99+' : memoryCount}장
              </span>
            )}
          </div>
        ) : (
          <p className="mt-2.5 text-[12.5px]" style={{ color: 'var(--sd-faint)' }}>같이 찍은 사진을 모아요</p>
        )}
      </button>
    ),
    praise: (
      <button
        onClick={() => { localStorage.setItem(`praiseSeen:${kstDayKey(new Date())}`, String(praiseCount)); setPraiseSeen(praiseCount); router.push('/praise'); }}
        className="sd-card w-full h-full px-4 py-4 flex flex-col relative text-left transition-transform active:scale-[.98]"
        style={{ background: 'var(--m-praise)' }}
      >
        <div className="flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: 'var(--sd-cardlabel)' }}>
          <Award size={16} strokeWidth={2.2} /> 칭찬
        </div>
        <div className="mt-auto pt-2">
          {praiseCount > 0 ? (
            <p className="text-[13.5px] font-bold line-clamp-1" style={{ color: 'var(--sd-ink)' }}>오늘 받은 칭찬</p>
          ) : (
            <p className="text-[12.5px] font-semibold leading-snug" style={{ color: 'var(--sd-faint)' }}>칭찬 다이어리</p>
          )}
          {praiseCount > 0 && (
            <p className="text-[12px] font-bold mt-0.5 tabular-nums" style={{ color: praiseUnread > 0 ? 'var(--m-praise-ac)' : 'var(--sd-faint)' }}>
              {praiseCount}개{praiseUnread > 0 ? ` · 새 ${praiseUnread}` : ''}
            </p>
          )}
        </div>
      </button>
    ),
    share: renderListCard({
      Icon: Link2, name: '공유 리스트', onClick: () => router.push('/share'),
      bg: 'var(--m-share)', ac: 'var(--m-share-ac)',
      recent: shareText, empty: `${vocativeOf(userName)} 이거 봐봐 💚`,
      count: shares.length, unit: '개',
      newText: (() => { const u = shares.filter((s) => !s.seenBy.includes(userName as '우댕' | '꼼이')).length; return u > 0 ? `새 ${u}` : undefined; })(),
    }),
    wishlist: renderListCard({
      Icon: Heart, name: '위시리스트', onClick: () => router.push('/wishlist'),
      bg: 'var(--m-wishlist)', ac: 'var(--m-wishlist-ac)',
      recent: wishText, empty: '먹고싶은 곳 · 가고싶은 곳',
      count: wishes.length, unit: '개',
    }),
    again: renderListCard({
      Icon: MapPin, name: '또 갈래', onClick: () => router.push('/again'),
      bg: 'var(--m-again)', ac: 'var(--m-again-ac)',
      recent: againText, empty: '또 가고 싶은 곳 · 단골',
      count: agains.length, unit: '개',
    }),
    recipes: renderListCard({
      Icon: ChefHat, name: '레시피', onClick: () => router.push('/recipes'),
      bg: 'var(--m-recipes)', ac: 'var(--m-recipes-ac)',
      recent: recipeText, empty: '같이 해먹은 걸 적어요',
      count: recipes.length, unit: '개',
      newText: newRecipe ? '새 글' : undefined,
    }),
    sleep: (
      <SleepSoundCard playing={sleep.playing} soundName={sleep.soundName} endText={sleep.endText}
        available={sleep.available} onToggle={() => { void sleep.toggle(); }} onOpen={() => router.push('/sleep')} />
    ),
    commute: userName === '우댕' || userName === '꼼이' ? <CommuteHomeCard me={userName} place="grid" /> : <KkomTxCard />,
    skin: renderListCard({
      Icon: Stethoscope, name: '꿀닥터', onClick: () => router.push('/skin'),
      // 바깥 배너 = 꿀닥터 로고(걷는 의사 꿀됑 + 글씨, 우댕 2026-10-24 「바깥 들어가는 배너를 바꾸라는 뜻」). 카드 크기 그대로.
      // 예전 청진기 꿀됑 선화 배경(lineart.svg)은 로고의 꿀됑과 겹쳐 뺐다(파일은 남겨 둠).
      title: <KkulDoctorLogo height={84} text={0.58} />,
      bg: 'var(--sd-card)', ac: 'var(--sd-rel)',
      recent: skinToday, empty: '오늘 피부 점수 · 약 30초 기록',
      count: 0, unit: '',
    }),
    // 허니브러리 — 내가 읽는 중인 책 먼저, 없으면 「요즘」 칸의 아무 책. 별·권수·새 감상 수는 안 그린다.
    library: (
      <HoneybraryHomeCard
        book={honeyBooks.find((b) => b.readers[userName as '우댕' | '꼼이']?.status === 'reading')
          ?? honeyBooks.find((b) => Object.values(b.readers).some((r) => r?.status === 'reading'))}
        onOpen={() => router.push('/library')}
      />
    ),
    // 다이어리 — 오늘 내 장의 첫 줄·그림, 상대가 오늘 썼는지만(횟수·연속 기록은 안 센다).
    diary: (() => {
      const t = today, dt = new Date(t + 'T00:00:00');
      const who = userName === '꼼이' ? '꼼이' : '우댕';
      const mineToday = diaryMetas[diaryPageId(t, who)];
      return (
        <DiaryHomeCard
          dateLabel={`${dt.getMonth() + 1}월 ${dt.getDate()}일 ${['일', '월', '화', '수', '목', '금', '토'][dt.getDay()]}요일`}
          excerpt={mineToday ? (mineToday.excerpt || '오늘 한 장 꾸몄어요') : undefined}
          thumbSrc={mineToday?.thumb}
          partnerWroteToday={!!diaryMetas[diaryPageId(t, who === '우댕' ? '꼼이' : '우댕')]}
          nextEvent={nextEvent ? {
            title: nextEvent.title, owner: nextEvent.owner ?? 'together',
            whenLabel: (() => { const n = Math.round((new Date(nextEvent.date + 'T00:00:00').getTime() - dt.getTime()) / 86400000); return n < 0 ? '진행 중' : n === 0 ? '오늘' : n === 1 ? '내일' : `${n}일 뒤`; })(),
          } : null}
          onOpen={() => router.push('/diary')}
          onOpenMonth={() => router.push('/diary?view=month')}
          onOpenArchive={() => router.push('/diary?view=archive')}
        />
      );
    })(),
    poems: renderListCard({
      Icon: BookText, name: '시집', onClick: () => router.push('/poems'),
      bg: 'var(--m-poems)', ac: 'var(--m-poems-ac)',
      recent: poemText, empty: '오늘 마음은 어떤 시',
      count: poems.length, unit: '편',
      newText: newPoemN > 0 ? `새 ${newPoemN}편` : undefined,
    }),
  };

  // 「오늘 밖 + 미세먼지」 한 장(우댕 11/30 C안 OK) — 두 카드가 다 켜져 있으면 앞에 있는 카드 자리에 한 장으로.
  //   하나만 켜 둔 사람은 예전 카드 그대로(배치 설정을 안 깬다).
  const airWeatherMerged = shownModules.some((m) => m.id === 'air') && shownModules.some((m) => m.id === 'weather');
  const airWeatherFirst = airWeatherMerged ? shownModules.find((m) => m.id === 'air' || m.id === 'weather')?.id ?? null : null;
  const airWeatherNode = (() => {
    const w = (weather as any)?.current as { temp: number | null; sky: string | null; pty: string | null; humidity: number | null } | undefined;
    const td = (weather as any)?.today as { high: number | null; low: number | null; precipProb: number | null } | undefined;
    const tm = (weather as any)?.tomorrow as { high: number | null; low: number | null; precipProb: number | null } | undefined;
    const at = typeof air?.dataTime === 'string' ? (air.dataTime as string).slice(11, 16) : undefined;
    const grade = air?.grade && air.grade !== '정보 없음' && air.grade !== '조회 실패' ? air.grade as string : null;
    return (
      <AirWeatherCard
        placeLabel={LOCATIONS[locKey].label}
        stationLabel={air?.location || LOCATIONS[locKey].station}
        measuredAt={at || undefined}
        weather={w ? { temp: w.temp, sky: w.sky, pty: w.pty, humidity: w.humidity, high: td?.high ?? null, low: td?.low ?? null, precipProb: td?.precipProb ?? null,
          tmHigh: tm?.high ?? null, tmLow: tm?.low ?? null, tmPrecip: tm?.precipProb ?? null } : null}
        air={air ? { grade, pm10: air.pm10 ?? null, pm25: air.pm25 ?? null } : null}
        tomorrowAirLine={metroTomorrowLine(air?.tomorrow?.summary)}
        onOpenWeather={() => router.push('/weather')}
        onOpenAir={() => router.push('/air')}
      />
    );
  })();

  // 위치 토글은 미세먼지 카드 위(없으면 날씨 위)에 작게. 둘 다 꺼져 있으면 안 띄움.
  const locAnchorId = shownModules.some((m) => m.id === 'air') ? 'air'
    : shownModules.some((m) => m.id === 'weather') ? 'weather' : null;
  const locToggleEl = (
    <div key="__loc" className="col-span-2 flex justify-start -mb-2">
      <div className="inline-flex bg-white/70 backdrop-blur-md rounded-full p-0.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        {(['home', 'work'] as const).map((k) => {
          const active = locKey === k;
          const loc = LOCATIONS[k];
          const Icon = k === 'home' ? Home : Building2;
          return (
            <button key={k} onClick={() => changeLoc(k)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                active ? 'bg-[#E4685E] text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}>
              <Icon size={11} strokeWidth={2.5} />
              {loc.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="sd-app w-full max-w-md mx-auto min-h-app text-slate-800 relative overflow-x-hidden pb-[calc(110px+env(safe-area-inset-bottom))] selection:bg-[#99E6D9]/40"
      onTouchStart={onHomeTouchStart} onTouchEnd={onHomeTouchEnd}>
      {/* 상단 등급색 그라데이션 — 전체를 하나의 흐름으로 */}
      {/* 사이담은 페이지 바탕이 .sd-app 그라디언트 하나뿐 — 여분 상단 wash 제거(더 진해 보이던 원인) */}

      {/* 1. Header — 12/5 우댕 「안녕, 우댕... 이거 너무 커. 간단하게 꿀됑, 꼼이 프로필」 → Antigravity(Pro) 시안 C 그대로
          (원본 briefs: 스크래치 ag-header-*). 큰 인사 대신 날짜·상대 접속 한 줄 + 두 얼굴 + 단추 다섯(노트 새로). */}
      <header className="relative z-10 pt-12 px-6 pb-4">
        {/* 위: 날짜(좌) + 상대 접속 상태(우) — presenceTick 으로 매 1분 재계산 */}
        <div className="flex items-center justify-between gap-2 text-[11px] mb-2">
          <span className="font-semibold text-[#6E5457]">{dateText}</span>
          <div className="flex items-center gap-1.5 font-bold text-[#6E5457]">
            {/* 연결 보완: 시안엔 「지금 보는 중」 초록 점만 있어, 자리 비움일 땐 같은 점을 회색으로 */}
            <span className={`w-2 h-2 rounded-full ${
              isTogetherNow(partnerPresence) || isWatchOnlineNow(partnerWatchPresence)
                ? 'bg-emerald-500 ring-2 ring-emerald-500/20'
                : 'bg-slate-300 ring-2 ring-slate-300/20'
            }`} aria-hidden="true" />
            <span suppressHydrationWarning><span className="text-[#E4685E]">{partner}</span> · {
              !isTogetherNow(partnerPresence) && isWatchOnlineNow(partnerWatchPresence)
                ? '⌚ 워치로 보는 중'
                : formatPresenceRelative(partnerPresence)
            }</span>
            <span className="hidden">{presenceTick}</span>
          </div>
        </div>

        {/* 아래: 큰 두 얼굴(좌) + 원래 크기 단추 5개(우) */}
        <div className="flex items-center justify-between gap-2 min-[410px]:gap-3">
          <HeaderFaces
            me={userName}
            moods={moods}
            moodsLoaded={moodsLoaded}
            partnerPresence={partnerPresence}
            partnerWatchPresence={partnerWatchPresence}
            onChooseMood={() => router.push('/quick/mood')}
            onOpenChat={() => { setChatOpen(true); setChatUnread(false); }}
          />

          <div className="flex items-center gap-1 min-[410px]:gap-1.5 shrink-0">
            {/* 연결 보완: after:-inset-1 은 눈에 안 보이는 손가락 자리 넓히기(예전 단추와 같음) */}
            {/* 12/21 꼼트리스 단추를 더해 여섯 — 375pt 에 들어가게 400pt 아래에선 단추 32·사이 4 */}
            <button type="button" onClick={() => { setChatOpen(true); setChatUnread(false); }} aria-label="꼼톡" title="꼼톡"
              className="relative w-8 h-8 min-[410px]:w-9 min-[410px]:h-9 rounded-full bg-white/55 backdrop-blur-md flex items-center justify-center text-[#FB7BA8] shadow-sm after:content-[''] after:absolute after:-inset-1">
              <MessageCircle className="w-5 h-5" aria-hidden="true" />
              {chatUnread && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" aria-hidden="true" />}
            </button>

            <button type="button" onClick={() => router.push(calendarHref())} aria-label="공유 캘린더"
              className="relative w-8 h-8 min-[410px]:w-9 min-[410px]:h-9 rounded-full bg-white/55 backdrop-blur-md flex items-center justify-center text-purple-500 shadow-sm after:content-[''] after:absolute after:-inset-1">
              <CalendarDays className="w-5 h-5" aria-hidden="true" />
            </button>

            <button type="button" onClick={() => router.push('/diary')} aria-label="꼼이어리" title="꼼이어리"
              className="relative w-8 h-8 min-[410px]:w-9 min-[410px]:h-9 rounded-full bg-white/55 backdrop-blur-md flex items-center justify-center text-[#D9822B] shadow-sm after:content-[''] after:absolute after:-inset-1">
              <BookHeart className="w-5 h-5" aria-hidden="true" />
            </button>

            {/* 나만 보는 노트(12/5 우댕 「노트가 있었으면 좋겠어 … 혼자만 쓰는 기능」) */}
            {/* 자물쇠 배지(12/8 사이담 65da720) — 꼼이어리·캘린더처럼 둘이 보는 곳이 아니라 나만 보는 곳이라는 표시 */}
            <button type="button" onClick={() => router.push('/notes')} aria-label="나만 보는 노트" title="나만 보는 노트"
              className="relative w-8 h-8 min-[410px]:w-9 min-[410px]:h-9 rounded-full bg-white/55 backdrop-blur-md flex items-center justify-center text-teal-600 shadow-sm after:content-[''] after:absolute after:-inset-1">
              <StickyNote className="w-5 h-5" aria-hidden="true" />
              <span aria-hidden="true" className="absolute right-[3px] bottom-[3px] w-3.5 h-3.5 rounded-full grid place-items-center bg-white text-teal-700 shadow-sm">
                <Lock className="w-[9px] h-[9px]" strokeWidth={2.8} />
              </span>
            </button>

            {/* 꼼트리스 — 낙하산 아래 세 칸 아이콘. */}
            <button type="button" onClick={() => router.push(kkomtrisMyTurn ? '/kkomtris?m=relay' : '/kkomtris')} aria-label={kkomtrisMyTurn ? '꼼트리스 · 내 차례' : '꼼트리스'} title="꼼트리스"
              className="relative w-8 h-8 min-[410px]:w-9 min-[410px]:h-9 rounded-full bg-white/55 backdrop-blur-md flex items-center justify-center text-sky-500 shadow-sm after:content-[''] after:absolute after:-inset-1">
              <KkomtrisIcon className="w-5 h-5" />
              {kkomtrisMyTurn && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" aria-hidden="true" />}
            </button>

            <button type="button" onClick={() => router.push('/settings')}
              aria-label={hasUnreadNotice ? '설정 · 새 공지 있음' : '설정'}
              title={hasUnreadNotice ? '설정 · 새 공지 있음' : '설정'}
              className="relative w-7 h-7 min-[410px]:w-8 min-[410px]:h-8 rounded-full bg-white/35 flex items-center justify-center text-slate-500 after:content-[''] after:absolute after:-inset-1.5">
              <Settings className="w-[17px] h-[17px]" aria-hidden="true" />
              {hasUnreadNotice && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {(kkomtrisMyTurn || kkomtrisDailyWaiting) && (
        <button
          type="button"
          onClick={() => router.push(kkomtrisMyTurn ? '/kkomtris?m=relay' : '/kkomtris?m=daily')}
          className="relative z-10 mx-6 mt-2 mb-4 w-[calc(100%-3rem)] rounded-full px-4 py-2.5 flex items-center justify-between gap-2 active:scale-[0.98] transition-all"
          style={{ background: 'rgba(255,255,255,.82)', color: '#2E1D26', boxShadow: '0 4px 16px rgba(116,70,84,.11)', border: '1px solid rgba(240,201,213,.9)' }}
        >
          <span className="flex items-center gap-1.5 text-[13px] font-bold">
            <KkomtrisIcon className="w-4 h-4 text-sky-500" />
            {kkomtrisMyTurn ? (kkomtrisRelay?.lastBy === kkomtrisOther(kkomtrisMe) ? `${kkomtrisPartnerSubj} 판을 넘겼어요 · 내 차례` : '이어 쌓기 내 차례예요 · 이어서 하기') : `${kkomtrisPartnerSubj} 오늘 판을 끝냈어요 · 나도 하기`}
          </span>
          <ChevronRight size={16} strokeWidth={2.5} />
        </button>
      )}

      {/* Share List 알림 바 — 미확인 카드 있을 때만 (홈 only) */}
      {(() => {
        const unseen = shares.filter((s) => !s.seenBy.includes(userName as '우댕' | '꼼이')).length;
        if (unseen <= 0) return null;
        return (
          <button
            onClick={() => router.push('/share')}
            className="relative z-10 mx-6 mt-2 mb-4 w-[calc(100%-3rem)] bg-[#FCD34D]/95 hover:bg-[#FCD34D] text-yellow-900 rounded-full px-4 py-2.5 flex items-center justify-between gap-2 shadow-[0_4px_16px_rgba(252,211,77,0.35)] active:scale-[0.98] transition-all"
          >
            <span className="flex items-center gap-1.5 text-[13px] font-bold">
              <Sparkles size={14} fill="currentColor" /> 새로운 Share List {unseen}개 있어요
            </span>
            <ChevronRight size={16} strokeWidth={2.5} />
          </button>
        );
      })()}

      {/* 위치 토글(호평동/중구)은 미세먼지 카드 바로 위로 이동 — 아래 그리드 안에서 렌더 */}

      {/* 3. 대시보드 본문 — 사이담식 모듈 그리드 (순서·크기·표시 = settings/home, 둘이 같은 배치) */}
      <main className="relative z-10 px-5 flex flex-col gap-4">
        {editing ? (
          /* ── 편집 모드: 끌어서 순서 · 칩으로 크기 · 스위치로 표시 ── */
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between px-1 pb-0.5">
              <p className="text-[12.5px] font-semibold" style={{ color: 'var(--sd-muted)' }}>끌어서 순서 · 칩으로 크기 · 스위치로 표시</p>
              <button onClick={finishEditing} disabled={savingLayout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-bold text-white active:scale-95 transition-transform"
                style={{ background: 'var(--sd-ink-btn)' }}>
                {savingLayout ? <LoaderCircle size={15} className="animate-spin" /> : <Check size={15} strokeWidth={2.5} />}
                완료
              </button>
            </div>
            <Reorder.Group axis="y" values={draftOrder} onReorder={setDraftOrder} className="flex flex-col gap-2.5">
              {draftOrder.map((m) => (
                <EditRow key={m.id} module={m}
                  size={draftSizes[m.id] ?? DEFAULT_SIZE[m.id] ?? '1x1'}
                  enabled={draftEnabled.has(m.id)}
                  onCycleSize={() => cycleDraftSize(m.id)}
                  onToggle={() => toggleDraftEnabled(m.id)} />
              ))}
            </Reorder.Group>
          </div>
        ) : (
          <>
            {/* 슈퍼 꿀됑 「오늘의 미션」 — 홈 맨 위(꼼이Now·크리스마스·생일보다 위). 미션이 있을 때만 뜬다(lib/errands.ts).
                우댕 12/15 「슈퍼 꿀댕 카드는, 최상단에 떠야해. 꼼이 나우보다도 위에.」 */}
            {(userName === '우댕' || userName === '꼼이') && !demoView && (
              <SuperErrandCard me={userName} />
            )}
            {/* 크리스마스 — 12/24·25 히어로(거실 장면·눈·편지), 12/10~24 둘 다 편지 미리 쓰기(lib/christmas.ts, 미리보기 ?xmas=eve|day|prep) */}
            {(userName === '우댕' || userName === '꼼이') && (
              <ChristmasHero me={userName} partner={partner} />
            )}
            {(userName === '우댕' || userName === '꼼이') && (
              <ChristmasPrep me={userName} partner={partner} />
            )}
            {/* 생일 — 당일이면 히어로(배너·파티헐·편지), 다가오면(D-14~1) 우댕에게 편지 준비 카드 */}
            {(userName === '우댕' || userName === '꼼이') && (
              <BirthdayHero me={userName} partner={partner} />
            )}
            {(userName === '우댕' || userName === '꼼이') && (
              <BirthdayPrep me={userName} partner={partner} />
            )}
            {/* 살아있는 꼼이 — 홈 최상단 마스코트. 공간의 온기를 움짤 기분으로 비춤(다그치지 않음) */}
            {(userName === '우댕' || userName === '꼼이') && (
              <LivingKkom presence={partnerPresence} partner={partner} me={userName} tick={presenceTick} onOpenDoodle={openDoodle} />
            )}
            {/* 출퇴근 열차 — 몰리는 때(평일 7:20~8:00·18:00~19:00)만 꼼이Now 바로 아래, 그 밖엔 아래 「칭찬」 위 꼼TX 칸(place="grid").
                우댕 12/23 「꼼tx 가 최우선이라서, 꼼이나우 바로 밑에 위치해야해. 그시간에는. 평소에는 칭찬 위에.」 설정 시트는 늘 이 위쪽 것이 가진다. */}
            {(userName === '우댕' || userName === '꼼이') && (
              <CommuteHomeCard me={userName} place="top" />
            )}
            {/* 공지 한 장 — 꼼이Now 바로 아래(사이담 홈 공지 카드, lib/notices.ts). 한 번에 한 장, ✕ = 읽음 */}
            {/* 시연 모드엔 안 띄움 — 「TestFlight 79 이상」 같은 줄이 공모전 영상·검수 화면에 그대로 떴다(피클 2편, 11/30) */}
            {(userName === '우댕' || userName === '꼼이') && !demoView && (
              <NoticeCard read={noticeRead} markRead={markNoticeRead} />
            )}
            {/* 1분 설문 — surveys/{id} 가 열려 있고 내 차례일 때만, 다 하면 사라짐(components/survey, 12/23 꼼TX 2차용) */}
            {/* 시연 모드엔 안 뜸(useSurvey 가 isDemo 면 안 읽음) — ?surveyPreview={id} 일 때만 초안으로 */}
            {(userName === '우댕' || userName === '꼼이') && (
              <SurveyCard me={userName} />
            )}
            {/* 오늘의 조각 — 헤더 바로 아래(옛 위치토글 자리). 오늘 새로 생긴 것부터 */}
            {(userName === '우댕' || userName === '꼼이') && (
              <TodayDigest me={userName as '우댕' | '꼼이'} />
            )}
            <div className="grid grid-cols-2 gap-4 auto-rows-min">
              {shownModules.flatMap((m) => {
                if (airWeatherMerged && (m.id === 'air' || m.id === 'weather')) {
                  if (m.id !== airWeatherFirst) return [];
                  return [locToggleEl, <div key="air-weather" className="col-span-2">{airWeatherNode}</div>];
                }
                const cell = (
                  <div key={m.id} className={`${SIZE_CLASS[sizes[m.id] ?? DEFAULT_SIZE[m.id] ?? '1x1']}${m.id === 'commute' ? ' empty:hidden' : ''}`}>
                    {moduleNodes[m.id]}
                  </div>
                );
                // 위치 토글(호평동/중구)을 미세먼지(없으면 날씨) 카드 바로 위에 작게 띄운다
                if (m.id === locAnchorId) return [locToggleEl, cell];
                return [cell];
              })}
            </div>
            {/* 카드 배치 바꾸기 — 사이담과 동일 위치(그리드 하단). 옆에 「이모티콘 관리」(꼼톡 서랍 「관리」와 같은 화면 — 서랍을 안 열어 본 사람용 입구) */}
            <div className="mt-1 flex items-center justify-center gap-2 self-center">
              <button onClick={() => setEditing(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-bold active:scale-95 transition-transform"
                style={{ background: 'var(--sd-surface-2)', color: 'var(--sd-muted)' }}>
                <LayoutGrid size={15} strokeWidth={2.3} /> 카드 배치 바꾸기
              </button>
              <button onClick={() => router.push('/settings/emoticons')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-bold active:scale-95 transition-transform"
                style={{ background: 'var(--sd-surface-2)', color: 'var(--sd-muted)' }}>
                <Smile size={15} strokeWidth={2.3} /> 이모티콘 관리
              </button>
            </div>
          </>
        )}

        {!editing && (<>
        {/* 댕's 서재 — 외부 영어 원서 읽기 사이트(새 탭). 시집 아래, 옛 서재 자리 */}
        <a
          href="https://dang-s-library.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
          className="relative w-full bg-emerald-50/60 rounded-2xl p-4 shadow-[2px_3px_0px_rgba(0,0,0,0.05)] border border-emerald-100/60 flex items-center gap-4 text-left active:scale-[0.98] transition-all"
        >
          <div className="tape absolute -top-2 right-6 w-14 -rotate-3 z-10" />
          <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0 text-emerald-600">
            <Library size={22} strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-emerald-500 mb-1">
              <span className="text-xs font-bold tracking-wider uppercase">Dang&apos;s Library</span>
            </div>
            <p className="text-sm font-bold text-emerald-900">댕's 서재 · 영어 원서 읽기</p>
          </div>
          <ExternalLink size={18} className="text-emerald-400 shrink-0" />
        </a>

        {/* 우리들의 서재 — memory project-novel-hidden.md 참고. 코드 유지, 카드만 숨김 */}
        {false && (<button onClick={() => router.push('/novel')} className="relative w-full flex items-center justify-between p-6 rounded-2xl bg-slate-800 text-white shadow-[2px_3px_0px_rgba(0,0,0,0.12)] border border-slate-700 active:scale-[0.98] transition-transform text-left -rotate-[0.5deg]">
          <div className="tape absolute -top-2 left-8 w-12 rotate-3 z-10" />
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/10 rounded-2xl"><BookOpen size={22} className="text-[#99E6D9]" strokeWidth={2} /></div>
            <div>
              <p className="text-[11px] font-bold text-[#99E6D9] mb-1 tracking-wider uppercase">Relay Novel</p>
              <p className="text-[16px] font-bold">우리들의 서재</p>
            </div>
          </div>
          <ChevronRight size={20} className="text-slate-400" />
        </button>)}

        {/* 로그아웃 — 페이지 맨 아래 우측에 작고 옅게 (실수로 꼼이 계정 들어갔을 때만 쓰는 안전망) */}
        <div className="flex items-center justify-end gap-1 pt-2 pb-1">
          {!isDemo() && (
            <button
              type="button"
              onClick={() => enterDemo(userName === '꼼이' ? '꼼이' : '우댕')}
              className="text-[10px] font-bold text-[#d291a9] hover:text-[#b45b7b] active:text-[#9d4666] transition-colors px-2 py-1"
            >
              시연 모드
            </button>
          )}
          {isDemo() && (
            <button
              type="button"
              onClick={leaveDemo}
              className="text-[10px] font-bold text-[#d291a9] hover:text-[#b45b7b] active:text-[#9d4666] transition-colors px-2 py-1"
            >
              시연 끝내기
            </button>
          )}
          {!isDemo() && <button
            onClick={async () => {
              if (!confirm(`현재 ${userName} 계정으로 로그인됨. 로그아웃할까?`)) return;
              const { logoutUser } = await import('@/lib/auth');
              await logoutUser();
              // 위젯이 옛 상대를 계속 보여주지 않게 네이티브 앱그룹 스냅샷도 지운다(계정 교체 대비).
              clearWidgetSnapshot();
              router.push('/login');
            }}
            className="text-[10px] font-bold text-slate-300 hover:text-slate-500 active:text-slate-600 transition-colors px-2 py-1"
            aria-label="로그아웃"
          >
            {userName} 로그아웃
          </button>}
        </div>
        </>)}
      </main>

      {/* 라이브 하트 — 둘 다 접속 중일 때만 중앙 큰 하트 + 양방향 폭탄 */}
      {(userName === '우댕' || userName === '꼼이') && !demoView && (
        // isTogetherNow = active + 최근 70초 (serverNow 시계보정). 접속 뱃지와 동일 판정으로 통일
        // — 이전엔 여기만 Date.now()라 기기 시계 어긋나면 왕하트가 안 떴음. 하트는 안에서 5초마다 다시 따진다.
        <LiveHeartLayer me={userName} partnerPresence={partnerPresence} onOpenChat={() => { setChatOpen(true); setChatUnread(false); }} />
      )}

      {/* 하단 고정 퀵메세지 바 — 한 탭 푸시 (보고싶어/사랑해/뽀뽀/잘 자) */}
      <QuickReplyBar me={userName} partner={partner} />

      {/* 슈퍼 꿀됑 맡기기·고치기·목록 창 — openErrandSheet() 로 어디서든 연다(꼼톡 위에도 뜸) */}
      {(userName === '우댕' || userName === '꼼이') && <SuperErrandSheetHost me={userName} />}

      {/* 실시간 대화창 — 둘 다 접속하면 자동으로 뜸. 기록은 Firestore에 쌓임 */}
      {(userName === '우댕' || userName === '꼼이') && chatOpen && !chatReady && (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-[#fff8fa] text-sm font-semibold text-[#a45172]">
          <span role="status">꼼톡을 여는 중이에요</span>
          <button onClick={() => setChatOpen(false)} className="min-h-11 rounded-full px-5 text-[#a45172]/70">닫기</button>
        </div>
      )}
      {(userName === '우댕' || userName === '꼼이') && chatReady && (
        <ChatPanel
          me={userName}
          partner={partner}
          messages={messages}
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          onSend={(text, imageUrl, sticker, replyTo, audio, video) => sendMessage(userName, text, isTogetherNow(partnerPresence), imageUrl, sticker, replyTo, audio, video)}
          partnerOnline={isTogetherNow(partnerPresence)}
          partnerOnWatch={!isTogetherNow(partnerPresence) && isWatchOnlineNow(partnerWatchPresence)}
          onLoadMore={loadOlderMessages}
          hasMore={chatHasMore}
          loadingMore={loadingOlder}
          onSendCapsule={(text, deliverAt) => sendCapsule(userName, text, deliverAt)}
        />
      )}
    </div>
  );
}
