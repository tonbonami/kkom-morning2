// 출퇴근 카드 — 서버(/api/commute)와 화면이 같이 쓰는 순수 값(파이어베이스·리액트 없음).

// 경춘선 역 순서(청량리 → 춘천). 광운대발은 상봉에서 합류. 짧게 끊기는 열차 거르기·도착 짐작에만 쓴다.
export const GYEONGCHUN_ORDER = [
  '청량리', '회기', '중랑', '상봉', '망우', '신내', '갈매', '별내', '퇴계원', '사릉', '금곡', '평내호평',
  '천마산', '마석', '대성리', '청평', '상천', '가평', '굴봉산', '백양리', '강촌', '김유정', '남춘천', '춘천',
];
// 한 정거장에 걸리는 대략의 분 — 공식 시간표(피클 조사 중)가 오면 바꾼다.
export const LOCAL_MIN_PER_STOP = 3;
export const ITX_MIN_PER_STOP = 2.25;

export interface LiveTrain {
  dest: string;
  kind: 'local' | 'itx';
  stopsAway: number | null;
  etaSec: number | null;
}
export interface LiveResp {
  configured: boolean;
  ok: boolean;
  ageSec?: number;
  trains: LiveTrain[];
}
