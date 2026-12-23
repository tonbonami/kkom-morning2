'use client';
// 홈 「꼼TX」 카드 — 출퇴근 열차로 들어가는 늘 있는 입구(12/22 우댕 「입구가 없잖아. 꼼모닝 하단에 꼼tx 카드 만들어.
// 기관사는 꿀됑. 귀엽게 열차 타고 운행하는 모습의 그림과 함께. 꿀닥터 참고해서.」「gpt랑 상의 후 그려.」)
// 틀은 꿀닥터 카드 그대로: 위에 로고(기관사 꿀됑 그림 + 진짜 글자 「꼼TX」), 아래 한 줄 상태.
// GPT 회의(art/kkuldaeng/kkomtx/plan/gpt-answer.md): 꼼이는 그림에 안 넣음(작게 뭉개짐), 정지 그림 먼저, 누르면 기존 설정 시트.
// 누르면 홈 위쪽 CommuteHomeCard 가 가진 설정 시트를 연다(window 이벤트 — 시트는 그 카드가 document.body 로 띄움).
import React, { useEffect, useState } from 'react';
import { ChevronRight, Train } from 'lucide-react';
import { commuteDayAhead, commuteEntryLines, leftToday, useCommuteSettings, withMissed } from '@/lib/commute';
import { isDemo } from '@/lib/demo';
import { PREVIEW_SETTINGS, previewNowOf, previewTtOf, readCommutePreview, type Preview } from './commutePreview';

export const COMMUTE_SETTINGS_EVENT = 'kkom:commute-settings';
const DRIVER = '/emo/kkuldaeng/kkomtx/driver.webp';

export function KkomTxLogo({ height = 84, text = 0.6 }: { height?: number; text?: number }) {
  const h = height;
  const f = Math.round(h * text);
  const stroke = Math.max(1.5, f * 0.07);
  const [imgOk, setImgOk] = useState(true);
  return (
    <span className="inline-flex items-center select-none" style={{ height: h }} role="img" aria-label="꼼TX">
      {imgOk ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={DRIVER} alt="" draggable={false} onError={() => setImgOk(false)}
          style={{ height: h, width: 'auto', maxWidth: 'none' }} />
      ) : (
        <Train size={Math.round(h * 0.5)} strokeWidth={2} style={{ color: 'var(--sd-cardlabel)' }} aria-hidden />
      )}
      <span aria-hidden className="font-bold whitespace-nowrap"
        style={{
          fontFamily: "'Dongle', sans-serif", fontSize: f, lineHeight: 1, marginLeft: Math.round(f * 0.28),
          marginTop: Math.round(f * 0.28), letterSpacing: Math.round(f * 0.02),
          WebkitTextStroke: `${stroke}px #6B3F1D`, paintOrder: 'stroke fill',
        }}>
        <span style={{ color: '#FFE3A8' }}>꼼</span>
        <span style={{ color: '#F9B6A6' }}>TX</span>
      </span>
    </span>
  );
}

export default function KkomTxCard() {
  const [demo, setDemo] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // 미리보기(?commute=…, 검수용): 홈 출퇴근 카드와 같은 가짜 설정·시간표. &commuteAt=ISO 로 시각을 바꿔 볼 수 있다.
  const [preview, setPreview] = useState<{ pv: Preview; at: Date; off: boolean } | null>(null);
  useEffect(() => {
    setDemo(isDemo());
    const pv = readCommutePreview();
    if (pv) {
      setPreview({ pv, at: previewNowOf(pv), off: new URLSearchParams(window.location.search).get('commuteOff') === '1' });
      return;
    }
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const saved = useCommuteSettings(demo || preview !== null);
  const at = preview ? preview.at : now;
  // 「열차 놓쳤어요」로 오늘 바꾼 열차가 있으면 그 열차로
  const settings = preview ? (preview.pv === 'setup' ? { ...PREVIEW_SETTINGS, morningTrains: [] } : PREVIEW_SETTINGS) : withMissed(saved.settings, saved.missed, at);
  const timetable = preview ? previewTtOf(preview.pv) : saved.timetable;
  // 쉬는 날(userPrefs/kkomi.commuteOff). 미리보기는 &commuteOff=1 이면 그때 「쉬기」가 가리키는 날.
  const previewOffDay = preview && preview.off ? commuteDayAhead(settings, at)?.ymd : undefined;
  const offDays = preview ? (previewOffDay ? [previewOffDay] : []) : saved.offDays;
  const { main, sub } = commuteEntryLines(settings, timetable, at, offDays, preview ? null : leftToday(saved.left, at));
  return (
    <button
      onClick={() => window.dispatchEvent(new Event(COMMUTE_SETTINGS_EVENT))}
      className="sd-card w-full h-full px-4 py-4 flex flex-col relative text-left transition-transform active:scale-[.98]"
      style={{ background: 'var(--sd-card)' }}
      aria-label={`꼼TX 출퇴근 열차 설정 열기 · ${main}`}>
      <KkomTxLogo />
      {/* 12/22 피클·듀엣: 누르면 설정이 열린다는 표시가 없음 */}
      <span aria-hidden className="absolute top-3 right-3 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11.5px] font-bold"
        style={{ color: 'var(--sd-faint)', background: 'var(--sd-cardlabel-bg, rgba(0,0,0,.04))' }}>
        설정<ChevronRight size={13} strokeWidth={2.4} />
      </span>
      <div className="mt-auto pt-2">
        <p className="text-[13.5px] font-bold line-clamp-1" style={{ color: 'var(--sd-ink)' }}>{main}</p>
        <p className="text-[12px] font-bold mt-0.5 line-clamp-1" style={{ color: 'var(--sd-faint)' }}>{sub}</p>
      </div>
    </button>
  );
}
