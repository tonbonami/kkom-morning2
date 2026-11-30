'use client';

// 미세먼지 상세 — 홈 미세먼지 카드가 날씨 화면을 열던 것(피클 검수 11/29: 꼼이 1순위 관심사인데 자세히 볼 곳이 없었다).
// 화면은 Antigravity 시안(AirDetailV1) 그대로, 여기는 두 동네 /api/air 를 불러 넘기기만 한다.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AirDetailV1, { type AirHourlyPoint, type AirPlace, type AirTomorrow } from '@/components/AirDetailV1';
import { airFamily, isBadAir, isVeryBadAir } from '@/lib/airGrade';

// 홈(page.tsx LOCATIONS)과 같은 짝 — 측정소·예보 권역.
const LOCATIONS = {
  home: { label: '호평동', station: '금곡동', region: '경기북부' },
  work: { label: '서울 중구', station: '중구', region: '서울' },
} as const;
type LocKey = keyof typeof LOCATIONS;

type AirResponse = {
  grade?: string; pm10?: number | null; pm25?: number | null; dataTime?: string | null;
  hourly?: AirHourlyPoint[]; tomorrow?: AirTomorrow;
};

// 등급 → 말티푸 그림(이미 쓰는 미세먼지 스티커·날씨 캐스터) + 한마디. 의학적 단정은 하지 않는다.
function pickCaster(grade: string | undefined): { src: string; message: string } {
  // 12/1부터 WHO 8단계 — 마스크는 「나쁨」부터(lib/airGrade.ts)
  if (isVeryBadAir(grade)) return { src: '/emo/sai/air-mask.webp', message: '오늘은 마스크 꼭! 밖은 짧게만 😷' };
  if (isBadAir(grade)) return { src: '/emo/sai/air-mask.webp', message: '마스크 챙겨 가자 😷' };
  if (airFamily(grade) === '보통') return { src: '/pochacco/sai_partly.png', message: '무난한 공기예요. 민감한 날엔 마스크 하나' };
  if (airFamily(grade) === '좋음') return { src: '/emo/sai/air-clear.webp', message: '숨 쉬기 좋은 날이야 🌿' };
  return { src: '/pochacco/sai_cloudy.png', message: '측정값을 기다리는 중이에요' };
}

export default function AirPage() {
  const router = useRouter();
  const [selectedKey, setSelectedKey] = useState<LocKey>('home');
  const [data, setData] = useState<Record<LocKey, AirResponse | null>>({ home: null, work: null });

  // 홈에서 고른 동네로 시작(날씨 화면과 같은 localStorage 값).
  useEffect(() => {
    try {
      const saved = localStorage.getItem('kkom-loc');
      if (saved === 'home' || saved === 'work') setSelectedKey(saved);
    } catch { /* 저장소 막힘 — 호평동으로 */ }
  }, []);

  // 두 동네를 같이 불러야 비교 줄이 채워진다. 5분마다, 화면이 안 보이면 쉼(data.go.kr 하루 한도).
  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.hidden) return;
      (Object.keys(LOCATIONS) as LocKey[]).forEach((k) => {
        const loc = LOCATIONS[k];
        fetch(`/api/air?station=${encodeURIComponent(loc.station)}&region=${encodeURIComponent(loc.region)}`)
          .then((r) => r.json())
          .then((a: AirResponse) => { if (active) setData((d) => ({ ...d, [k]: a })); })
          .catch(() => {});
      });
    };
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    const onVis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { active = false; clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  const places: AirPlace[] = (Object.keys(LOCATIONS) as LocKey[]).map((k) => ({
    key: k,
    label: LOCATIONS[k].label,
    station: LOCATIONS[k].station,
    grade: data[k]?.grade ?? '정보 없음',
    pm10: data[k]?.pm10 ?? null,
    pm25: data[k]?.pm25 ?? null,
    dataTime: data[k]?.dataTime ?? null,
  }));
  const sel = data[selectedKey];
  const caster = pickCaster(sel?.grade);

  const select = (k: LocKey) => {
    setSelectedKey(k);
    try { localStorage.setItem('kkom-loc', k); } catch { /* 무시 */ }
  };

  return (
    <AirDetailV1
      places={places}
      selectedKey={selectedKey}
      onSelect={select}
      hourly={sel?.hourly ?? []}
      tomorrow={sel?.tomorrow ?? null}
      casterSrc={caster.src}
      casterMessage={caster.message}
      onBack={() => router.push('/')}
    />
  );
}
