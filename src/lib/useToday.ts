import { useEffect, useState } from 'react';
import { todayYmd } from './calendarLayout';

/** 오늘(한국 날짜 'YYYY-MM-DD') — 앱을 켜 둔 채 자정을 넘기거나 다음 날 그대로 다시 열어도 바뀐다(12/25 점검: 홈이 어제에 머물렀다). */
export function useToday(): string {
  const [day, setDay] = useState(todayYmd);
  useEffect(() => {
    const check = () => setDay(todayYmd());
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    check();
    const t = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  return day;
}
