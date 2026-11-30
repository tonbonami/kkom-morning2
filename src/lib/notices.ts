// 공지 및 업데이트 — **한 곳에만 적는다.** 홈(꼼이Now 아래 한 장)과 설정 › 「공지 및 업데이트」(전부)가 이 목록 하나에서 그린다.
//
// 우댕 2026-11-29 「기능 업데이트 하면 사이담처럼 안내화면 뜨게 해주면 안돼?」 → 사이담 lib/notices.ts 를 옮겼다(사이담 방 답).
// 사이담의 교훈 그대로:
//   · 홈에는 **한 번에 한 장만**(여럿 쌓이면 홈을 밀어내고 다 무시된다). important 먼저, 같으면 최신.
//   · ✕ = 읽음(lib/noticeRead.ts — 기기 + userPrefs/{udaeng|kkomi}.noticesRead, 폰을 바꿔도 남는다).
//   · `homeUntil` 이 지나면 홈에서 내려가고 목록에만 남는다.
// ⭐ 올리는 기준: 두 분이 알아챌 **큰** 새 기능·쓰는 법이 바뀐 것·중요한 고침만. 작은 수정은 안 올린다(사이담 「공지 남발」).
// ⚠️ **id 는 절대 바꾸지 않는다** — 읽음이 id 로 기억된다. 오탈자만 고치고, 뜻이 바뀌면 새 id 로 새 글.
// ⚠️ 날짜는 **+09:00 절대 시각**. ⚠️ 이모지 금지.
// ⭐ 꼼모닝만: `minBuild` — 아이폰 앱(TestFlight) 새 빌드가 있어야 쓰는 기능이면 적는다. 카드·목록에 「TestFlight N 이상」 한 줄이 붙는다.
//    웹만 바뀐 기능은 앱을 완전히 끄고 다시 열면 바로 반영되니 적지 않는다.

export type NoticeType = 'notice' | 'update' | 'fix';
export const NOTICE_TYPE_LABEL: Record<NoticeType, string> = {
  notice: '안내', update: '새 기능', fix: '문제 해결',
};

export type NoticeAction = { kind: 'link'; label: string; href: string };

export interface Notice {
  /** 읽음 기억의 열쇠. ⚠️ 바꾸지 말 것. */
  id: string;
  type: NoticeType;
  title: string;
  /** 줄바꿈(\n)으로 문단을 나눈다. 홈 카드엔 이것만(짧게). */
  body: string;
  /** 나간 날(한국 날짜). 'YYYY-MM-DD' */
  date: string;
  /** 이 시각까지 홈(꼼이Now 아래)에 뜬다. 없으면 목록에만. +09:00 로 적을 것. */
  homeUntil?: string;
  important?: boolean;
  /** 아이폰 앱 TestFlight 빌드가 이 번호 이상이어야 쓸 수 있는 기능. */
  minBuild?: number;
  action?: NoticeAction;
  /** 「자세히 보기」로 펼쳤을 때 보이는 단계 설명. */
  detail?: { title: string; text: string }[];
  detailImage?: { src: string; alt: string; caption?: string };
}

/** 최신이 위. 새 글은 **맨 위에** 더한다. */
export const NOTICES: Notice[] = [
  {
    // 우댕 12/1 「왜 꼼모닝은 미세미세에 비해 한 단계 낮아?」 → 「WHO 기준으로 보여줘. 경보도 그걸로 띄우고. 나쁨일 때부터.」
    //   등급이 갑자기 한 단계 나빠 보이니 이유를 홈에서 먼저(이 목록 맨 위 = 같은 날 important 중 먼저).
    id: 'air-who-2026-12',
    type: 'update',
    title: '미세먼지를 WHO 기준으로 보여 드려요',
    body: '미세미세처럼 WHO 기준 8단계(최고·좋음·양호·보통·나쁨·상당히 나쁨·매우 나쁨·최악)로 바꿨어요. 초미세먼지 26부터 「나쁨」이라 전보다 한 단계 나쁘게 보일 수 있어요.\n마스크 안내와 「방금 나빠졌어」 알림도 이제 WHO 「나쁨」부터 와요.',
    date: '2026-12-01',
    homeUntil: '2026-12-08T00:00:00+09:00',
    important: true,
    action: { kind: 'link', label: '미세먼지 보기', href: '/air' },
    detail: [
      { title: '왜 바꿨나', text: '예전엔 네이버처럼 환경부 기준(초미세 35까지 보통)이었어요. WHO 기준은 25까지만 보통이라 더 일찍 알려 줘요.' },
      { title: '내일 예보', text: '내일 예보는 에어코리아가 등급 글자만 줘서 지금처럼 환경부 기준이에요.' },
      { title: '잠금화면·워치 색', text: '새 이름(최고·양호·상당히 나쁨·최악)의 색은 TestFlight 83부터 맞게 보여요.' },
    ],
  },
  {
    // 꼼이 11/30 「오늘 상담 정리하기가 안 보이고 11/24만 떠 — 날짜가 밀린다」 → 고친 걸 꼼이가 홈에서 보게(우댕 「안내로 꼼이가 볼 수 있게」).
    //   같은 날 important 끼리는 이 목록 순서 — 이게 이모티콘 공지보다 먼저 뜨고, ✕ 하면 이모티콘 → 위젯 순.
    id: 'skin-summary-day-2026-11',
    type: 'fix',
    title: '꿀닥터 「상담 정리하기」가 오늘 것으로 떠요',
    body: '지난 날짜(11/24, 11/25…)가 먼저 뜨던 걸 고쳤어요. 이제 오늘 상담을 했으면 「오늘 상담 정리하기」가 바로 떠요.\n오늘 상담이 없을 때만 어제 정리 안 한 상담이 떠요. 지난번에 누른 11/24 정리는 일지에 반영하지 않았다면 그냥 두면 돼요.',
    date: '2026-11-30',
    homeUntil: '2026-12-04T00:00:00+09:00',
    important: true,
    action: { kind: 'link', label: '꿀닥터 열기', href: '/skin' },
  },
  {
    // 우댕 11/30 「사진 상황에 맞게 꿀됑, 꼼이가 포즈 취하는거 … 하루 최대 2건」 → OpenAI(꼬미지와 같은 모델). 두 분 사진 6장 시험 뒤 켬.
    //   꿀닥터 고침(꼼이용) 다음, 모아 보기 공지보다 먼저.
    id: 'pose-photo-2026-11',
    type: 'update',
    title: '사진을 포즈 그림으로 보낼 수 있어요',
    body: '꼼이Now 카메라로 사진을 고르고 「포즈 그림으로」를 누르면, 그 장면에 맞게 꿀됑이나 꼼이가 포즈를 잡은 그림으로 바뀌어 상대 위젯에 가요.\n한 사람 하루 2번까지예요. 그림은 「우리 사진」에 남고 사진 앱에 저장할 수 있어요.',
    date: '2026-11-30',
    homeUntil: '2026-12-14T00:00:00+09:00',
    important: true,
    detail: [
      { title: '걸리는 시간', text: '20초쯤 걸려요. 기다리는 동안 시트를 닫아도 다 그리면 보내져요.' },
      { title: '못 그렸을 때', text: '횟수는 줄지 않아요. 다시 그리거나 사진 그대로 보낼 수 있어요.' },
      { title: '누가 나오나', text: '우댕이 보내면 꿀됑, 꼼이가 보내면 꼼이가 그림에 들어가요. 사진 원본은 상대에게 가지 않아요.' },
    ],
  },
  {
    // 우댕 11/30 「사진 위젯으로 보낸 사진 저장 되게 해줘. 지금은 날아가는 거 아냐? 모아서 볼 수 있게.」
    //   꿀닥터 고침(꼼이용) 다음, 이모티콘 공지보다 먼저(같은 날 important 끼리는 목록 순서).
    id: 'photo-album-2026-11',
    type: 'update',
    title: '보낸 사진이 다 남아요 — 「우리 사진」',
    body: '꼼이Now 카메라로 서로 보낸 사진이 이제 지워지지 않고 다 남아요. 달마다 모아 보고, 누르면 크게 볼 수 있어요.\n그동안 남아 있던 사진 4장도 찾아서 넣어 뒀어요.',
    date: '2026-11-30',
    homeUntil: '2026-12-10T00:00:00+09:00',
    important: true,
    action: { kind: 'link', label: '모아 보기', href: '/photos' },
    detail: [
      { title: '여는 곳', text: '꼼이Now 카메라 단추 → 「지금까지 보낸 사진」.' },
      { title: '위젯에서 바로', text: '홈 화면 「우리 사진」 위젯의 사진을 누르면 모아 보기가 열려요(TestFlight 82부터).' },
    ],
  },
  {
    // 우댕 11/30 「꼼이가 이모티콘 찾기 너무 어렵다고 해」 — 꼼이가 바로 알게 홈에 한 주(important: 위젯 글보다 먼저, ✕ 하면 위젯 글로).
    id: 'emoticon-find-2026-11',
    type: 'update',
    title: '이모티콘이 찾기 쉬워졌어요',
    body: '이모티콘 서랍에 「상황」 탭이 생겼어요. 사랑·대답·아침밤·밥·데이트처럼 상황을 고르면 모든 캐릭터 그림이 한곳에 모여요.\n찾기도 넓어졌어요. 「자동차」 「우산 챙겨」처럼 그림 속 물건이나 문장으로 쳐도 나와요.',
    date: '2026-11-30',
    homeUntil: '2026-12-07T00:00:00+09:00',
    important: true,
    detail: [
      { title: '상황 탭', text: '꼼톡 입력칸 오른쪽 웃는 얼굴 → 탭 줄의 「상황」 → 칩을 골라요. 「더보기」를 누르면 인사·고마워·응원·날씨·둘만의 말이 더 있어요.' },
      { title: '캐릭터 탭', text: '각 캐릭터 탭 안도 상황 순서로 다시 줄 세웠어요(인사 → 아침·밤 → 사랑 → …).' },
    ],
  },
  {
    // 우댕 11/30 시안 「이대로 하자」 — 아침 날씨를 글 알림 대신 잠금화면 칸으로. 목록에만(홈은 위젯·낙서장 글이 떠 있다).
    id: 'weather-card-2026-11',
    type: 'update',
    title: '아침 날씨가 잠금화면 칸으로 와요',
    body: '평일 아침 7시 10분, 글 알림 대신 잠금화면 아래 칸에 오늘 기온·미세먼지·낮 기온·비 소식이 떠요. 그날 챙길 것(우산·마스크)은 그림으로 보여 줘요.\n폰을 켤 때마다 보이고, 앱을 열면 사라져요. 꼼이는 저녁 5시 50분에 서울 중구 날씨로 한 번 더 와요.',
    date: '2026-11-30',
    minBuild: 81,
    detail: [
      { title: '켜 두기', text: '아이폰 설정 › 꼼모닝 › 「실시간 현황」이 켜져 있어야 떠요. 꺼져 있으면 전처럼 글 알림으로 와요.' },
    ],
  },
  {
    // 우댕 11/29 「월화수목금 아침 7:10 … 그날 기온, 강수 예보, 미세먼지」「저녁 5:50은 꼼이에게 중구 기준으로」 — 목록에만.
    id: 'weekday-brief-2026-11',
    type: 'update',
    title: '평일 아침·저녁에 날씨까지 알려 드려요',
    body: '월~금 아침 7시 10분, 두 분 폰에 호평동 기온·비 소식·미세먼지가 한 번에 와요.\n저녁 5시 50분엔 꼼이에게 서울 중구 기온·미세먼지(비 오면 비 예보까지)가 가요. 주말 아침은 전처럼 7시에 미세먼지만.',
    date: '2026-11-29',
  },
  {
    // 설정 화면과 같이 생긴 것 — 홈에는 안 띄우고(한 번에 한 장 — 위젯·낙서장 글이 떠 있다) 목록에만.
    id: 'settings-applock-2026-11',
    type: 'update',
    title: '설정이 생겼어요 — 앱 잠금도 켜고 끌 수 있어요',
    body: '홈 위쪽 톱니를 누르면 설정이에요. 지난 공지·카드 배치·이모티콘 관리를 한곳에서 찾을 수 있어요.\nFace ID 앱 잠금을 끄면 앱을 열 때 바로 들어가요.',
    date: '2026-11-29',
    minBuild: 80,
    action: { kind: 'link', label: '설정 열기', href: '/settings' },
  },
  {
    // 11/29 하루치 큰 것 셋을 한 장으로(사이담 「한 번에 한 장」) — 우리 사진 위젯(76)·브이 캐릭터(77)·낙서장 보냄 표시(78)·붓(79).
    id: 'widget-doodle-2026-11',
    type: 'update',
    title: '사진과 낙서가 상대 홈 화면까지 가요',
    body: '꼼이Now 카메라 단추로 사진을 보내면 상대 홈 화면 위젯에 떠요. 보낸 사람 캐릭터가 사진 구석에서 브이를 해요.\n낙서장엔 연필·크레파스·형광펜이 생기고, 보냈는지 위쪽에 보여요.',
    date: '2026-11-29',
    homeUntil: '2026-12-13T00:00:00+09:00',
    important: true,
    minBuild: 79,
    detail: [
      { title: '위젯 놓기', text: '아이폰 홈 화면 빈 곳을 꾹 → 왼쪽 위 「편집」 → 「위젯 추가」 → 꼼모닝 → 「우리 사진」.' },
      { title: '사진 보내기', text: '홈 꼼이Now 카드의 카메라 단추 → 사진 고르기 → 한 줄 메모(안 써도 돼요) → 보내기. 「꿀됑도 같이 보내기」를 끄면 사진만 가요.' },
      { title: '낙서장 붓', text: '도구 줄 색 동그라미 옆 붓 단추 → 펜·연필·크레파스·형광펜. 상대 낙서장에도 같은 붓으로 보여요.' },
      { title: '보냈는지 확인', text: '그리면 위쪽에 「저장됐어」가 뜨고, 손을 멈추거나 「지금 보내기」를 누르면 「잠금화면에 보냈어」로 바뀌어요.' },
      { title: '받고 바로 답하기', text: '잠금화면에 뜬 낙서 칸이나 위젯 낙서를 누르면 낙서장이 바로 열려요.' },
    ],
  },
  {
    id: 'lock-card-2026-11',
    type: 'update',
    title: '잠금화면 칸은 일 생길 때만 떠요',
    body: '낙서·선물·공기 소식이 올 때만 상대 잠금화면에 칸이 뜨고, 앱을 열면 사라져요.\n알림 옆 얼굴도 새 꼼이·꿀됑으로 바뀌었어요.',
    date: '2026-11-29',
    minBuild: 75,
    detail: [
      { title: '켜 두기', text: '아이폰 설정 › 꼼모닝 › 「실시간 현황」이 켜져 있어야 떠요.' },
    ],
  },
  {
    id: 'air-detail-2026-11',
    type: 'update',
    title: '미세먼지 카드를 누르면 자세히 볼 수 있어요',
    body: '호평동과 서울 중구를 나란히 비교하고, 24시간 흐름과 내일 예보를 볼 수 있어요.\n갑자기 나빠지면 바로, 좋아지면 「공기 나아졌어」로 알려 드려요.',
    date: '2026-11-29',
    action: { kind: 'link', label: '미세먼지 보기', href: '/air' },
  },
];

/** 지금이 그 시각 전인가(+09:00 절대 시각이라 기기 시간대와 상관없다). */
function before(iso: string, now = Date.now()): boolean {
  const t = Date.parse(iso);
  return Number.isFinite(t) && now < t;
}

/** 홈(꼼이Now 아래)에 띄울 **한 장** — 기한 안, 안 읽은 것 중 important 먼저, 그다음 최신. */
export function homeNotice(read: Record<string, boolean>, now = Date.now()): Notice | null {
  const cands = NOTICES.filter((n) => n.homeUntil && before(n.homeUntil, now) && !read[n.id]);
  cands.sort((a, b) => Number(!!b.important) - Number(!!a.important) || b.date.localeCompare(a.date));
  return cands[0] ?? null;
}

export const NOTICE_IDS = NOTICES.map((n) => n.id);

/** 「TestFlight 79 이상」 같은 한 줄 */
export function minBuildLine(n: Notice): string | null {
  return n.minBuild ? `아이폰은 TestFlight ${n.minBuild} 이상에서 돼요 — 업데이트 후 앱을 완전히 껐다 켜 주세요.` : null;
}
