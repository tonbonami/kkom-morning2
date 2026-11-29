// 평일 아침 브리핑 글 만들기(순수 함수 — 시험 가능). 우댕 11/29 「월화수목금 아침 7:10 꼼이/우댕 핸드폰에 그날 기온, 강수 예보,
// 미세먼지 브리핑 가능? 잠금화면에서.」「둘다 호평동이야. 아침은 꼼이가 호평동에 있어.」
// 데이터: /api/weather(기상청 단기예보, 호평동 격자 64·128)의 hourly·today + /api/air(에어코리아 금곡동).

export type Slot = { time: string; temp: number | null; sky: string | null; pty: string | null; precipProb: number | null };
export type WeatherLite = { today?: { high?: number | null; low?: number | null } | null; hourly?: Slot[] };
export type AirLite = { grade: string; pm10?: number | null; pm25?: number | null };

const AIR_OK = ['좋음', '보통', '나쁨', '매우 나쁨'];
const airEmoji = (g: string) => (g === '매우 나쁨' ? '🚨' : g === '나쁨' ? '😷' : g === '보통' ? '🌤' : g === '좋음' ? '🌿' : '');

/** 'YYYY-MM-DDTHH…' 의 시(0~23) */
const hourOf = (iso: string) => Number(iso.slice(11, 13));
/** 13 → 「오후 1시」, 12 → 「낮 12시」, 9 → 「오전 9시」 */
export function hourLabel(h: number): string {
  if (h === 12) return '낮 12시';
  if (h === 0) return '밤 12시';
  return h < 12 ? `오전 ${h}시` : `오후 ${h - 12}시`;
}

/** 오늘(KST 날짜) 남은 시간 중 비·눈 — 처음 오는 시각과 그 사이 최고 확률. 없으면 null. */
export function rainToday(hourly: Slot[], todayYmd: string): { kind: '비' | '눈' | '비나 눈'; from: number; prob: number } | null {
  const today = hourly.filter((s) => s.time.slice(0, 10) === todayYmd);
  // PTY 1비 2비/눈 3눈 4소나기 — 하나라도 있으면 그 시각부터. 없으면 확률 60% 이상인 첫 시각.
  const wet = today.filter((s) => s.pty && s.pty !== '0');
  const first = wet[0] ?? today.find((s) => (s.precipProb ?? 0) >= 60);
  if (!first) return null;
  const from = hourOf(first.time);
  const prob = Math.max(...today.filter((s) => hourOf(s.time) >= from).map((s) => s.precipProb ?? 0));
  const kinds = new Set(wet.map((s) => s.pty));
  const kind: '비' | '눈' | '비나 눈' = kinds.has('3') && kinds.size === 1 ? '눈' : kinds.has('2') || (kinds.has('3') && kinds.size > 1) ? '비나 눈' : '비';
  return { kind, from, prob };
}

function skyEmoji(s: Slot | undefined, rain: ReturnType<typeof rainToday>): string {
  if (rain) return rain.kind === '눈' ? '❄️' : '🌂';
  if (!s) return '🌤';
  return s.sky === '1' ? '☀️' : s.sky === '3' ? '⛅' : s.sky === '4' ? '☁️' : '🌤';
}

/** 아침(호평동, 우댕·꼼이) — 비 소식이 없어도 「없어요」라고 쓴다. */
export function morningBrief(w: WeatherLite, air: AirLite, now = Date.now()): { title: string; body: string } {
  return weatherBrief('호평동', w, air, now, 'morning');
}

/** 저녁 5:50(서울 중구, 꼼이 퇴근길) — 우댕 「꼼이에게 중구 기준으로 기온과 미세먼지 똑같이, 비오면 비예보까지」.
 *  기온은 「지금 → 밤」, 비·눈은 올 때만 쓴다. */
export function eveningBrief(w: WeatherLite, air: AirLite, now = Date.now()): { title: string; body: string } {
  return weatherBrief('서울 중구', w, air, now, 'evening');
}

/** 알림 제목·본문. now = 보내는 시각(KST 날짜 판단용).
 *  11/30 우댕 「알람 이렇게만 오는거야? 온도 몇도인지, 미세먼지. 그런거 세세하게 와야지」(잠금화면 칸 사진처럼) →
 *  제목에 지금 기온·최고/밤 기온, 본문은 줄을 나눠 미세먼지 수치(미세·초미세)·비 예보(확률)·최고 기온 시각까지. */
export function weatherBrief(label: string, w: WeatherLite, air: AirLite, now: number, mode: 'morning' | 'evening'): { title: string; body: string } {
  const todayYmd = new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
  const hourly = (w.hourly ?? []).filter((s) => s.time);
  // 보내는 시각부터 오늘 밤까지의 칸만(예보는 다음 날까지 온다)
  const nowHour = new Date(now + 9 * 3600e3).toISOString().slice(0, 13);
  const todaySlots = hourly.filter((s) => s.time.slice(0, 10) === todayYmd && s.time.slice(0, 13) >= nowHour);
  const nowSlot = todaySlots[0];
  const temps = todaySlots.map((s) => s.temp).filter((t): t is number => typeof t === 'number');
  const cur = nowSlot?.temp ?? (temps.length ? temps[0] : null);
  // 낮 최고: 예보의 오늘 최고(TMX)가 있으면 그것, 없으면 남은 시간 중 최고
  const high = typeof w.today?.high === 'number' ? w.today.high : (temps.length ? Math.max(...temps) : null);
  const peak = todaySlots.find((s) => typeof s.temp === 'number' && high != null && Math.round(s.temp) === Math.round(high));
  const low = temps.length ? Math.min(...temps) : null;
  const pops = todaySlots.map((s) => s.precipProb ?? 0);
  const popMax = pops.length ? Math.max(...pops) : null;
  const rain = rainToday(todaySlots, todayYmd);
  const r = (n: number) => Math.round(n);

  let tempPart = '';
  if (mode === 'morning') {
    tempPart = cur != null && high != null && r(high) > r(cur) ? `지금 ${r(cur)}° · 낮 ${r(high)}°` : cur != null ? `지금 ${r(cur)}°` : '';
  } else {
    tempPart = cur != null && low != null && r(low) < r(cur) ? `지금 ${r(cur)}° · 밤 ${r(low)}°` : cur != null ? `지금 ${r(cur)}°` : '';
  }
  const title = `${skyEmoji(nowSlot, rain)} ${label}${tempPart ? ` ${tempPart}` : ''}`;

  const lines: string[] = [];
  // ① 미세먼지 — 등급 + 수치(잠금화면 칸과 같은 「미세 42 · 초미세 21」)
  if (AIR_OK.includes(air.grade)) {
    const way = mode === 'evening' ? '퇴근길 ' : '';
    const tip = air.grade === '매우 나쁨' ? ` — ${way}KF94 꼭` : air.grade === '나쁨' ? ` — ${way}마스크 챙겨` : '';
    const nums = [air.pm10 != null ? `미세 ${air.pm10}` : '', air.pm25 != null ? `초미세 ${air.pm25}` : ''].filter(Boolean).join(' · ');
    lines.push(`미세먼지 ${air.grade}${airEmoji(air.grade)}${nums ? `  ${nums}` : ''}${tip}`);
  }
  // ② 비·눈 — 오면 시각·확률, 아침엔 안 와도 「없어요(최고 확률)」
  if (rain) lines.push(`☂️ ${hourLabel(rain.from)}부터 ${rain.kind} ${rain.prob}% — 우산 챙겨`);
  else if (mode === 'morning') lines.push(`비 소식 없어요${popMax != null ? ` · 강수확률 최고 ${popMax}%` : ''}`);
  // ③ 기온 흐름 — 아침: 최고가 언제쯤 / 저녁: 밤 몇 도까지
  if (mode === 'morning' && high != null && peak && cur != null && r(high) > r(cur)) {
    lines.push(`낮 최고 ${r(high)}°는 ${hourLabel(Number(peak.time.slice(11, 13)))}쯤`);
  }
  return { title, body: lines.join('\n') };
}

/** 받아 온 값이 쓸 만한가 — 7:10 정각엔 기상청·에어코리아가 빈 값을 줄 때가 있어 보내기 전에 본다(11/30 첫 알림 사고). */
export function briefDataReady(w: WeatherLite, air: AirLite, now: number): { weather: boolean; air: boolean } {
  const todayYmd = new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
  const nowHour = new Date(now + 9 * 3600e3).toISOString().slice(0, 13);
  const weather = (w.hourly ?? []).some((s) => s.time?.slice(0, 10) === todayYmd && s.time.slice(0, 13) >= nowHour && typeof s.temp === 'number');
  return { weather, air: AIR_OK.includes(air.grade) };
}
