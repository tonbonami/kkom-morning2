// 꼼TX 「열차가 들어오는 노선 띠」 계산 — 화면(LiveLineStrip)이 쓰는 순수 값.
//  · 우댕 12/23 「2안으로」(풍경 기찻길 시안, art/commute/live-strip/a2.html).
//  · 역 이름은 설정에서 받은 값을 노선 순서(GYEONGCHUN_ORDER, 공개)에 맞출 뿐, 코드엔 꼼이 역을 적지 않는다.
//  · 열차 위치는 서울시 「열차 위치」(realtimePosition)의 역 + 상태(0 진입 · 1 도착 · 2 출발) 모양을 그대로 받는다.
import { GYEONGCHUN_ORDER, LOCAL_MIN_PER_STOP } from './commuteLine';

/** 0 진입 · 1 도착 · 2 출발 (realtimePosition trainSttus 와 같은 뜻) */
export type StripStatus = 0 | 1 | 2;
export interface StripTrain {
  at: string;
  status: StripStatus;
}

/**
 * 띠에 놓을 역들 — 열차가 가는 방향(왼쪽 → 오른쪽) 순서로, 내 역 앞 before 개 + 내 역 + 뒤 after 개.
 * towardSeoul 이면 춘천 쪽에서 청량리 쪽으로 간다(노선 순서를 거꾸로). 노선 끝이면 있는 만큼만.
 */
export function stripStations(my: string, towardSeoul: boolean, before = 3, after = 1): { stations: string[]; myIndex: number } | null {
  const line = towardSeoul ? [...GYEONGCHUN_ORDER].reverse() : GYEONGCHUN_ORDER;
  const i = line.indexOf(my);
  if (i < 0) return null;
  const from = Math.max(0, i - before);
  const stations = line.slice(from, Math.min(line.length, i + after + 1));
  return { stations, myIndex: i - from };
}

/** 열차 그림 자리(역 번호, 소수) — 진입은 역 조금 앞, 도착은 역 위, 출발은 역을 지나 다음 역 쪽으로. 띠 밖이면 null */
export function stripPos(stations: string[], t: StripTrain): number | null {
  const i = stations.indexOf(t.at);
  if (i < 0) return null;
  return t.status === 0 ? i - 0.24 : t.status === 1 ? i : i + 0.46;
}

/** 큰 줄 한 마디 — 「약 7분 뒤 와요」, 「곧 들어와요」, 「도착했어요」 (12/23 뮤즈: 몇 분 뒤가 먼저 읽히게, 위치는 그림·아래 줄이)
 *  분 수는 지금 위치에서 남은 정거장으로만 센다 — 실시간 위치엔 늦은 만큼이 이미 들어 있어 지연 분을 또 더하면 두 번 셈.
 *  「n분 늦어짐」(시간표 대비)은 화면이 따로 붙인다. */
export function stripHeadline(stations: string[], myIndex: number, t: StripTrain): string {
  const i = stations.indexOf(t.at);
  if (i < 0) return '열차 위치를 찾는 중이에요';
  const n = myIndex - i;
  if (n < 0 || (n === 0 && t.status === 2)) return '내 역을 지났어요';
  if (n === 0) return t.status === 0 ? '곧 들어와요' : '도착했어요';
  const pos = stripPos(stations, t) ?? i;
  const min = Math.max(1, Math.round((myIndex - pos) * LOCAL_MIN_PER_STOP));
  return `약 ${min}분 뒤 와요`;
}

/** 아래 작은 줄 — 「청평역 출발 · 2정거장 전」 */
export function stripDetail(stations: string[], myIndex: number, t: StripTrain): string {
  const here = `${t.at}역 ${t.status === 0 ? '진입' : t.status === 1 ? '도착' : '출발'}`;
  const n = myIndex - stations.indexOf(t.at);
  return n > 0 && stations.includes(t.at) ? `${here} · ${n}정거장 전` : here;
}

// ─── 진짜 열차 위치(서울시 realtimePosition) ─────────────────────────
/** 노선 위 열차 하나 — 서버(lib/commuteLive.server.ts)가 응답을 이 모양으로 줄인다 */
export interface PosTrain {
  trainNo: string;
  at: string;
  status: StripStatus;
  /** 상행(서울 쪽, 청량리 방향) */
  towardSeoul: boolean;
  dest: string;
  /** 급행(ITX-청춘) */
  express: boolean;
  /** 서울시 상태 3 「전역 출발」 — at 앞 역을 떠나 at 으로 오는 중(status 는 0 으로 둔다). 잠금화면 칸이 「곧 들어와요」와 가른다 */
  prevDep?: boolean;
  /** 이 열차 위치를 서울시가 받은 지 몇 초 */
  ageSec?: number;
}
export interface PosResp {
  configured: boolean;
  ok: boolean;
  /** 가장 최근 위치가 몇 초 전 것인지 */
  ageSec?: number;
  /** 내 역으로 오는 가장 가까운 열차(없으면 null) */
  train: PosTrain | null;
  /** 내 역으로 오는 열차 전부(가까운 순) — 잠금화면 칸·홈 카드가 「꼼이가 탈 열차」를 고른다 */
  trains?: PosTrain[];
  /** 오늘 잠금화면 칸이 따라가는 아침 열차(/api/commute?pos=up 만) — 홈 카드가 같은 열차를 보고, 떠나기 전엔 갈아타기로 안 넘어간다 */
  track?: PosTrack | null;
}

export interface PosTrack {
  day: string;
  /** 시간표 출발(분, 초는 소수) */
  dep: number;
  trainNo: string | null;
  /** 집 앞역을 떠나는 걸 본 시각(ms) */
  departedAt: number | null;
  /** 잠금화면 칸을 닫음(떠남 확인·못 찾음·시간 다 됨) */
  done: boolean;
}

/** 가는 방향 순서 안의 자리(역 번호, 소수) — stripPos 와 같은 규칙 */
const posIn = (line: readonly string[], t: StripTrain): number => {
  const i = line.indexOf(t.at);
  return i < 0 ? -1 : t.status === 0 ? i - 0.24 : t.status === 1 ? i : i + 0.46;
};

/**
 * 내 역으로 오는 열차 중 가장 가까운 것 — 방향이 맞고, 아직 내 역을 안 떠났고, 내 역 전에 끝나지 않는 열차.
 * 급행(ITX)은 express 를 켤 때만. 노선에 없는 종착(광운대 등 경춘선 밖)은 내 역 너머로 본다.
 */
export function approachingTrain(list: PosTrain[], my: string, towardSeoul: boolean, express = false): PosTrain | null {
  return approachingTrains(list, my, towardSeoul, express)[0] ?? null;
}

/** 내 역으로 오는 열차 전부 — 가까운 순. express: false 일반만 · true 둘 다 · 'only' 급행만 */
export function approachingTrains(list: PosTrain[], my: string, towardSeoul: boolean, express: boolean | 'only' = false): PosTrain[] {
  const line = towardSeoul ? [...GYEONGCHUN_ORDER].reverse() : GYEONGCHUN_ORDER;
  const me = line.indexOf(my);
  if (me < 0) return [];
  const out: { t: PosTrain; p: number }[] = [];
  for (const t of list) {
    if (t.towardSeoul !== towardSeoul || (t.express && !express) || (express === 'only' && !t.express)) continue;
    const p = posIn(line, t);
    if (p < 0 || p > me) continue; // 노선 밖이거나 이미 내 역을 떠남
    const d = line.indexOf(t.dest);
    if (d >= 0 && d <= me) continue; // 내 역 전(또는 내 역)에서 끝나는 열차
    out.push({ t, p });
  }
  return out.sort((a, b) => b.p - a.p).map((x) => x.t);
}

/** 띠에 놓을 역들 — 열차가 멀면 그 역까지 늘린다(최대 before 6). 더 멀면 null(아직 띠에 안 띄움) */
export function stripWindowFor(my: string, towardSeoul: boolean, t: StripTrain | null): { stations: string[]; myIndex: number } | null {
  const line = towardSeoul ? [...GYEONGCHUN_ORDER].reverse() : GYEONGCHUN_ORDER;
  const me = line.indexOf(my);
  if (me < 0) return null;
  const ti = t ? line.indexOf(t.at) : -1;
  const gap = ti >= 0 ? me - ti : 0;
  if (gap > 6) return null;
  return stripStations(my, towardSeoul, Math.max(3, gap), 1);
}

/** 내 역까지 남은 분(짐작) — 정거장 수 × LOCAL_MIN_PER_STOP */
export function minutesToMy(stations: string[], myIndex: number, t: StripTrain): number | null {
  const p = stripPos(stations, t);
  if (p === null) return null;
  return Math.max(0, (myIndex - p) * LOCAL_MIN_PER_STOP);
}

/** 시연용 순서 — 띠 첫 역 출발부터 내 역 도착까지(진입 → 도착 → 출발을 역마다) */
export function stripDemoSteps(stations: string[], myIndex: number): StripTrain[] {
  const out: StripTrain[] = [];
  for (let i = 0; i <= myIndex; i++) {
    if (i > 0) out.push({ at: stations[i], status: 0 });
    out.push({ at: stations[i], status: 1 });
    if (i < myIndex) out.push({ at: stations[i], status: 2 });
  }
  return out.slice(1); // 첫 역 「도착」은 건너뛰고 「출발」부터
}
