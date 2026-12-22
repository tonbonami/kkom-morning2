'use client';
// 홈 「출퇴근 열차」 카드 — 계산은 lib/commute.ts, 그림은 CommuteCards(제미나이 시안 C 판단 도우미형).
//  · 꼼이: 아침엔 「7:43에 나가요」 카드, 저녁엔 갈아타는 역 실시간, 그 밖의 평일엔 한 줄, 주말·공휴일엔 없음.
//  · 우댕: 아침엔 「7:43에 출발하면 돼요 · 목표 7:58」 한 줄(누르면 카드), 저녁엔 같은 카드, 나머진 안 보임.
//  · 설정 시트는 body 로 portal(홈은 main.z-10 안이라 안 그러면 이모티콘 바 z-40 에 가린다).
//  · 설정 화면 「출퇴근 열차」 → /?commuteSettings=1 로 시트를 연다(카드를 꺼 둬도 다시 켤 수 있게).
//  · 미리보기: ?commute=morning|evening|itx|fail|setup|line (+ &commuteAs=kkomi 면 꼼이 화면) — 가짜 값, Firestore·실시간 안 부름.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Settings2, TrainFront, ChevronRight } from 'lucide-react';
import { CommuteCardHelper, UdaengDriveLine, type CommuteCardProps } from './CommuteCards';
import { CommuteSettingsSheet } from './CommuteSettingsSheet';
import {
  commuteDayKey, etaMinOf, fmtMin, planCommute, ridingStops, useCommuteSettings,
  LOCAL_MIN_PER_STOP, ITX_MIN_PER_STOP,
  type CommuteSettings, type LiveResp, type LiveTrain,
} from '@/lib/commute';
import { isDemo } from '@/lib/demo';
import { kstParts } from '@/lib/kst';

const FOLD_KEY = 'kkom-commute-fold';
const ITX_URL = 'https://www.korail.com/';
const POLL_MS = 30_000;
const STALE_SEC = 180;

const PREVIEWS = ['morning', 'evening', 'itx', 'fail', 'setup', 'line'] as const;
type Preview = (typeof PREVIEWS)[number];

// 미리보기 값 — 실제 역 이름(설정에만 있음) 대신 노선 끝쪽 역을 쓴다.
const PREVIEW_SETTINGS: CommuteSettings = {
  enabled: true, morningTrains: ['07:35', '07:58', '08:21'], driveMin: 10, bufferMin: 5,
  eveningFrom: '17:30', eveningTo: '21:00', homeStation: '마석', eveningStation: '청량리',
};
const PREVIEW_NOW: Record<Preview, string> = {
  morning: '2026-12-22T07:20:00+09:00', setup: '2026-12-22T07:20:00+09:00', line: '2026-12-22T13:00:00+09:00',
  evening: '2026-12-22T18:10:00+09:00', itx: '2026-12-22T18:10:00+09:00', fail: '2026-12-22T18:10:00+09:00',
};
const PREVIEW_LIVE: Partial<Record<Preview, LiveResp>> = {
  evening: { configured: true, ok: true, ageSec: 20, trains: [
    { dest: '춘천', kind: 'local', stopsAway: 3, etaSec: 540 },
    { dest: '춘천', kind: 'local', stopsAway: 9, etaSec: null },
  ] },
  itx: { configured: true, ok: true, ageSec: 20, trains: [
    { dest: '춘천', kind: 'itx', stopsAway: 2, etaSec: 360 },
    { dest: '춘천', kind: 'local', stopsAway: 8, etaSec: 1620 },
  ] },
  fail: { configured: true, ok: false, trains: [] },
};

type Live = { resp: LiveResp; at: number } | null;

const kstMin = (d: Date) => {
  const p = kstParts(d);
  return p.hour * 60 + p.minute;
};

/** 실시간 → 카드 값. 카드 대신 한 줄이면 { line } */
function eveningView(s: CommuteSettings, live: Live, now: Date): { props: Partial<CommuteCardProps> } | { line: string } {
  if (!live) return { line: '집 가는 열차를 불러오는 중이에요' };
  const r = live.resp;
  if (!r.configured) return { line: '저녁 실시간은 준비 중이에요' };
  const ageSec = r.ageSec ?? Math.round((Date.now() - live.at) / 1000);
  if (!r.ok) return { props: { liveState: 'fail', updatedAgoSec: ageSec } };
  const locals = r.trains.filter((t) => t.kind === 'local');
  const itxs = r.trains.filter((t) => t.kind === 'itx');
  const target: LiveTrain | undefined = locals[0] ?? r.trains[0];
  const te = target ? etaMinOf(target) : null;
  if (!target || !te) return { line: '지금 들어오는 열차 정보가 없어요' };
  if (ageSec > STALE_SEC) return { props: { liveState: 'stale', updatedAgoSec: ageSec } };

  const nowMin = kstMin(now);
  const nextLocal = locals[1] ? etaMinOf(locals[1]) : null;
  const stops = ridingStops(s.eveningStation, s.homeStation);
  let itx: CommuteCardProps['itx'] = null;
  const it = itxs[0];
  const ie = it ? etaMinOf(it) : null;
  if (ie && stops && target.kind === 'local') {
    const fasterBy = Math.round(te.min + stops * LOCAL_MIN_PER_STOP - (ie.min + stops * ITX_MIN_PER_STOP));
    itx = { time: fmtMin(nowMin + ie.min), fasterByMin: fasterBy };
  }
  return {
    props: {
      liveState: 'ok',
      updatedAgoSec: ageSec,
      target: { time: fmtMin(nowMin + te.min), kind: target.kind, minutesLeft: te.min, approx: te.approx, stopsAway: target.stopsAway ?? undefined },
      later: nextLocal ? [{ time: fmtMin(nowMin + nextLocal.min), kind: 'local' }] : [],
      itx,
      homeArrive: stops && s.homeStation ? `${s.homeStation} 도착 약 ${fmtMin(nowMin + te.min + stops * LOCAL_MIN_PER_STOP)}` : undefined,
    },
  };
}

/** 접힌 한 줄·설정 안내 한 줄 — 시안의 접힌 줄과 같은 모양 */
function OneLine({ text, action, onClick, icon = 'train' }: { text: string; action?: string; onClick?: () => void; icon?: 'train' | 'settings' }) {
  const Icon = icon === 'settings' ? Settings2 : TrainFront;
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-[14px] font-medium text-[var(--sd-muted)]">
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
        <span className="truncate">{text}</span>
      </span>
      {action && (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-medium text-[var(--sd-muted)]">
          {action}
          <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
        </span>
      )}
    </>
  );
  const cls = 'flex min-h-[52px] w-full items-center justify-between gap-2 rounded-[26px] border border-[var(--sd-line)] bg-[var(--sd-card-solid)] px-4 py-3 text-left shadow-[var(--sd-shadow-card)]';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} transition-colors active:bg-[var(--sd-surface-2)]`}>{body}</button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export default function CommuteHomeCard({ me: realMe }: { me: '우댕' | '꼼이' }) {
  const [asKkomi, setAsKkomi] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [demo, setDemo] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fold, setFold] = useState<string | null>(null);
  const [openEvening, setOpenEvening] = useState(false);
  const [udaengOpen, setUdaengOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [live, setLive] = useState<Live>(null);
  const [previewSettings, setPreviewSettings] = useState<CommuteSettings>(PREVIEW_SETTINGS);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const q = sp.get('commute');
    const pv = (PREVIEWS as readonly string[]).includes(q ?? '') ? (q as Preview) : null;
    setPreview(pv);
    setAsKkomi(Boolean(pv) && sp.get('commuteAs') === 'kkomi');
    setDemo(isDemo());
    try { setFold(localStorage.getItem(FOLD_KEY)); } catch {}
    if (sp.get('commuteSettings') === '1') {
      setSheetOpen(true);
      sp.delete('commuteSettings');
      const qs = sp.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    }
    setMounted(true);
    const id = window.setInterval(() => setNow(new Date()), POLL_MS);
    return () => window.clearInterval(id);
  }, []);

  const me = asKkomi ? '꼼이' : realMe;
  const off = !mounted || demo || preview !== null;
  const { settings: saved, loaded, save } = useCommuteSettings(off);
  const settings = preview === 'setup' ? { ...previewSettings, morningTrains: [] } : preview ? previewSettings : saved;
  const effNow = useMemo(() => (preview ? new Date(PREVIEW_NOW[preview]) : now), [preview, now]);
  const plan = planCommute(settings, effNow);
  const dayKey = commuteDayKey(effNow);
  const kind = openEvening ? 'evening' : plan.kind;
  const foldKey = `${dayKey}:${kind}`;
  const folded = (kind === 'morning' || kind === 'evening') && !openEvening && fold === foldKey;
  const wantLive = kind === 'evening' && !folded;
  const st = settings.eveningStation ?? '';
  const home = settings.homeStation ?? '';

  // 저녁 실시간 — 화면이 보일 때만 30초마다(하루 1,000번 한도, 서버도 30초 캐시)
  useEffect(() => {
    if (!wantLive) return;
    if (preview) { setLive({ resp: PREVIEW_LIVE[preview] ?? PREVIEW_LIVE.evening!, at: Date.now() }); return; }
    if (demo || !st) return;
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(`/api/commute?st=${encodeURIComponent(st)}&home=${encodeURIComponent(home)}`, { cache: 'no-store' });
        const j = (await r.json()) as LiveResp;
        if (!stop) setLive({ resp: j, at: Date.now() });
      } catch {
        if (!stop) setLive({ resp: { configured: true, ok: false, trains: [] }, at: Date.now() });
      }
    };
    void load();
    const id = window.setInterval(load, POLL_MS);
    const onVis = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [wantLive, preview, demo, st, home]);

  const setFolded = (v: boolean) => {
    const next = v ? foldKey : null;
    setFold(next);
    try { if (next) localStorage.setItem(FOLD_KEY, next); else localStorage.removeItem(FOLD_KEY); } catch {}
  };

  const sheet = mounted
    ? createPortal(
        <CommuteSettingsSheet
          open={sheetOpen}
          value={settings}
          saving={saving}
          onClose={() => setSheetOpen(false)}
          onSave={async (next) => {
            if (preview) { setPreviewSettings(next); setSheetOpen(false); return; }
            setSaving(true);
            const ok = await save(next);
            setSaving(false);
            if (ok) setSheetOpen(false);
          }}
        />,
        document.body,
      )
    : null;

  // 시연 모드엔 안 띄움(미리보기 주소만 예외). 설정을 아직 못 읽었으면 잠깐 비워 둔다(설정 안내가 번쩍이지 않게).
  if (!mounted || (demo && !preview) || (!preview && !loaded)) return sheet;

  const openSettings = () => setSheetOpen(true);
  const toggle = () => {
    if (openEvening) { setOpenEvening(false); return; }
    setFolded(true);
  };

  let content: React.ReactNode = null;
  if (kind === 'setup' && plan.kind === 'setup') {
    content = <OneLine text={plan.text} action="설정" icon="settings" onClick={openSettings} />;
  } else if (folded) {
    content = me === '꼼이' || kind === 'evening'
      ? <OneLine text="열차 안내를 접어 뒀어요" action="보기" onClick={() => setFolded(false)} />
      : null;
  } else if (kind === 'morning' && plan.kind === 'morning') {
    const props: CommuteCardProps = {
      phase: 'morning', source: 'timetable',
      stationName: settings.homeStation || '집 앞역', directionLabel: '서울 방향',
      leaveAt: plan.leaveAt ?? undefined, driveMin: settings.driveMin, bufferMin: settings.bufferMin,
      target: { time: plan.target, kind: 'local' },
      later: plan.later ? [{ time: plan.later, kind: 'local' }] : [],
      onToggle: me === '우댕' ? () => setUdaengOpen(false) : toggle,
      onOpenSettings: openSettings,
    };
    content = me === '우댕' && plan.leaveAt && !udaengOpen
      ? <UdaengDriveLine departAt={plan.leaveAt} targetTime={plan.target} onOpen={() => setUdaengOpen(true)} />
      : <CommuteCardHelper {...props} />;
  } else if (kind === 'evening') {
    const v = eveningView(settings, live, effNow);
    content = 'line' in v
      ? <OneLine text={v.line} action={openEvening ? '접기' : undefined} onClick={openEvening ? () => setOpenEvening(false) : undefined} />
      : <CommuteCardHelper
          phase="evening" source="live"
          stationName={settings.eveningStation || '갈아타는 역'} directionLabel="집 방향"
          {...v.props}
          onToggle={toggle}
          onOpenSettings={openSettings}
          onOpenItx={() => window.open(ITX_URL, '_blank', 'noopener')}
        />;
  } else if (plan.kind === 'line' && me === '꼼이') {
    content = <OneLine text={plan.text} action={plan.expandable ? '보기' : undefined}
      onClick={plan.expandable ? () => setOpenEvening(true) : undefined} />;
  }

  return (
    <>
      {content}
      {sheet}
    </>
  );
}
