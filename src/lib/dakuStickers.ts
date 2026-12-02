/**
 * 다꾸 전용 스티커 팩 목록 — 그림은 public/stickers/daku/{팩}/{id}.webp(512px 안쪽, 투명, 씰·라벨류만 흰 칼선).
 *
 * 우댕 2026-11-18: 「지금 다꾸 스티커는 너무 허접해 … 전용 스티커 개발이 시급해」 → 조사(Antigravity)·화풍 시험(GPT) →
 *   「화풍 좋아」 → 「스티커 20개도 넣어」. 계획·그림: claude.ai/artifact/Bg7SJJFVUGxZpDLD3AGp6q, 원본·자르는 스크립트 art/daku/.
 *
 * ⭐ shared = 사이담에도 넘기는 팩(캐릭터 없음). 우댕: 「꿀됑, 꼼이 캐릭터는 여기에서 밖에 못써 … 사이담에서도 많이 쓸 수 있도록」
 *    → 공용 팩엔 꼼이·꿀됑·커플 이름·꼼모닝 글자를 넣지 않는다. 사이담엔 shared 팩 폴더와 이 목록의 그 팩만 넘긴다.
 * ⭐ ratio = 그림의 높이/폭(마테는 길쭉), w = 종이에 처음 붙일 때 폭(종이 폭 비율).
 * ⚠️ 그림을 바꿔도 파일 이름(id)은 바꾸지 말 것 — 이미 붙인 장은 그림 주소를 직접 들고 있다.
 */
export interface DakuSticker { id: string; label: string; ratio: number; w: number }
export interface DakuPack { id: string; label: string; shared: boolean; items: DakuSticker[] }

export const dakuSrc = (pack: string, id: string) => `/stickers/daku/${pack}/${id}.webp`;
export const isDakuSrc = (src?: string) => !!src && src.startsWith('/stickers/daku/');

export const DAKU_PACKS: DakuPack[] = [
  {
    id: 'paper', label: '종이·테이프', shared: true,
    items: [
      { id: 'memo-grid', label: '모눈 떡메', ratio: 1.018, w: 0.42 },
      { id: 'memo-lined', label: '줄 떡메', ratio: 1.013, w: 0.42 },
      { id: 'kraft-torn', label: '찢은 크라프트지', ratio: 0.811, w: 0.42 },
      { id: 'note-sage', label: '세이지 포스트잇', ratio: 1.034, w: 0.38 },
      { id: 'tape-gingham', label: '깅엄 마테', ratio: 0.446, w: 0.46 },
      { id: 'tape-dots', label: '도트 마테', ratio: 0.447, w: 0.46 },
      { id: 'tape-rose', label: '더스티 핑크 마테', ratio: 0.452, w: 0.46 },
      { id: 'tape-sky', label: '하늘 줄무늬 마테', ratio: 0.444, w: 0.46 },
      { id: 'label-box', label: '빈 라벨', ratio: 0.51, w: 0.38 },
      { id: 'label-ticket', label: '티켓 라벨', ratio: 0.569, w: 0.38 },
      { id: 'index-tabs', label: '인덱스 탭', ratio: 0.307, w: 0.36 },
      { id: 'mini-calendar', label: '미니 달력 틀', ratio: 0.756, w: 0.34 },
      { id: 'mark-circle', label: '동그라미 표시', ratio: 0.794, w: 0.3 },
      { id: 'mark-arrow', label: '손그림 화살표', ratio: 0.582, w: 0.3 },
      { id: 'mark-underline', label: '물결 밑줄', ratio: 0.28, w: 0.3 },
      { id: 'mark-sparkles', label: '반짝 별', ratio: 1.059, w: 0.3 },
      { id: 'photo-corner', label: '사진 모서리', ratio: 1.003, w: 0.24 },
      { id: 'wax-seal', label: '왁스 실링', ratio: 0.989, w: 0.24 },
      { id: 'dot-seals', label: '동그라미 씰', ratio: 0.392, w: 0.3 },
      { id: 'speech-bubble', label: '빈 말풍선', ratio: 0.806, w: 0.36 },
    ],
  },
  {
    id: 'date', label: '데이트', shared: true,
    items: [
      { id: 'film-strip', label: '필름 띠', ratio: 0.555, w: 0.46 },
      { id: 'four-cut', label: '네컷 틀', ratio: 1.881, w: 0.3 },
      { id: 'cinema-ticket', label: '영화 티켓', ratio: 0.596, w: 0.4 },
      { id: 'cafe-receipt', label: '카페 영수증', ratio: 1.268, w: 0.3 },
      { id: 'postage-stamp', label: '하트 우표', ratio: 0.986, w: 0.26 },
      { id: 'star-rating', label: '별점 다섯 개', ratio: 0.379, w: 0.36 },
      { id: 'heart-gauge', label: '하트 온도계', ratio: 0.962, w: 0.26 },
      { id: 'heart-pin', label: '하트 핀', ratio: 1.164, w: 0.2 },
      { id: 'iced-americano', label: '아이스 아메리카노', ratio: 1.507, w: 0.22 },
      { id: 'strawberry-cake', label: '딸기 케이크', ratio: 0.899, w: 0.28 },
      { id: 'fork-spoon', label: '포크 숟가락', ratio: 1.293, w: 0.22 },
      { id: 'popcorn', label: '팝콘', ratio: 1.243, w: 0.26 },
      { id: 'film-camera', label: '필름 카메라', ratio: 0.727, w: 0.3 },
      { id: 'suitcase', label: '여행 가방', ratio: 0.931, w: 0.3 },
      { id: 'picnic-basket', label: '피크닉 바구니', ratio: 1.039, w: 0.3 },
      { id: 'bubble-tea', label: '버블티', ratio: 1.522, w: 0.22 },
      { id: 'ice-cream', label: '아이스크림', ratio: 1.605, w: 0.2 },
      { id: 'coffee-cheers', label: '커피 짠', ratio: 0.667, w: 0.3 },
      { id: 'opal-sparkles', label: '오팔 반짝이', ratio: 1.124, w: 0.28 },
      { id: 'confetti', label: '색종이 가루', ratio: 0.889, w: 0.34 },
    ],
  },
  {
    id: 'ribbon', label: '리본·꽃', shared: true,
    items: [
      { id: 'bow-satin', label: '새틴 리본', ratio: 0.973, w: 0.26 },
      { id: 'bow-string', label: '끈 리본', ratio: 0.87, w: 0.26 },
      { id: 'bow-gingham', label: '체크 리본', ratio: 0.771, w: 0.24 },
      { id: 'lace-band', label: '레이스 띠', ratio: 0.353, w: 0.46 },
      { id: 'tulip', label: '튤립', ratio: 1.31, w: 0.2 },
      { id: 'daisy-bouquet', label: '데이지 꽃다발', ratio: 1.207, w: 0.26 },
      { id: 'eucalyptus', label: '유칼립투스', ratio: 1.269, w: 0.26 },
      { id: 'clover', label: '네잎클로버', ratio: 1.196, w: 0.16 },
      { id: 'wreath', label: '꽃 화환', ratio: 0.934, w: 0.36 },
      { id: 'envelope', label: '편지 봉투', ratio: 0.716, w: 0.3 },
      { id: 'jewel-heart', label: '보석 하트', ratio: 0.887, w: 0.2 },
      { id: 'double-hearts', label: '겹친 하트', ratio: 0.823, w: 0.24 },
      { id: 'wash-peach', label: '살구 물감', ratio: 0.723, w: 0.5 },
      { id: 'wash-sky', label: '하늘 물감', ratio: 0.695, w: 0.5 },
      { id: 'star-dust', label: '별가루 띠', ratio: 0.335, w: 0.46 },
      { id: 'frill-band', label: '프릴 띠', ratio: 0.305, w: 0.46 },
    ],
  },
  {
    id: 'weather', label: '날씨·기분', shared: true,
    items: [
      { id: 'sun', label: '맑음', ratio: 0.992, w: 0.2 },
      { id: 'cloud', label: '구름', ratio: 0.679, w: 0.2 },
      { id: 'rain', label: '비', ratio: 0.96, w: 0.2 },
      { id: 'snowflake', label: '눈송이', ratio: 1.086, w: 0.2 },
      { id: 'rainbow', label: '무지개', ratio: 0.683, w: 0.2 },
      { id: 'moon', label: '달과 별', ratio: 0.932, w: 0.2 },
      { id: 'umbrella', label: '우산', ratio: 0.928, w: 0.2 },
      { id: 'mittens', label: '벙어리장갑', ratio: 0.763, w: 0.2 },
      { id: 'mood-happy', label: '행복', ratio: 0.997, w: 0.16 },
      { id: 'mood-flutter', label: '설렘', ratio: 0.895, w: 0.16 },
      { id: 'mood-sleepy', label: '졸림', ratio: 1.098, w: 0.16 },
      { id: 'mood-sad', label: '슬픔', ratio: 1.009, w: 0.16 },
      { id: 'spring-blossom', label: '봄 벚꽃', ratio: 0.846, w: 0.22 },
      { id: 'summer-watermelon', label: '여름 수박', ratio: 0.856, w: 0.22 },
      { id: 'autumn-leaf', label: '가을 단풍', ratio: 1.07, w: 0.22 },
      { id: 'winter-snowman', label: '겨울 눈사람', ratio: 1.228, w: 0.22 },
    ],
  },
  {
    // 꼼모닝 전용 — 꼼이·꿀됑은 둘만의 캐릭터(우댕 11/18 「여기에서 밖에 못써」). 사이담에 넘기지 않는다.
    id: 'couple', label: '꼼이·꿀됑', shared: false,
    items: [
      { id: 'walk-hands', label: '손잡고 걷기', ratio: 0.822, w: 0.42 },
      { id: 'popcorn', label: '팝콘 나눠 먹기', ratio: 0.821, w: 0.42 },
      { id: 'umbrella', label: '우산 하나', ratio: 1.046, w: 0.42 },
      { id: 'hug', label: '꼭 안기', ratio: 1.13, w: 0.42 },
      { id: 'cafe', label: '카페 데이트', ratio: 0.912, w: 0.42 },
      { id: 'photo', label: '사진 찍어 주기', ratio: 0.787, w: 0.42 },
      { id: 'picnic', label: '피크닉', ratio: 0.779, w: 0.42 },
      { id: 'blanket', label: '이불 속', ratio: 0.885, w: 0.42 },
    ],
  },
  // ── 사이어리에서 데려온 팩(우댕 2026-11-19 「사이어리에서 만든 스티커 너무 예쁘다 우리껄로 가지고 오자」) ──
  //   그림은 사이담 public/stickers/sai/{팩} 그대로 복사(꼬까 하루 = 사이담 제작, 사진 친구 = 꼼모닝이 그려 넘긴 것).
  //   shared:false — 원래 사이담 것이라 다시 넘길 필요 없음. 사진 친구의 「꼼이」는 사이담 푸들 꼼이.
  {
    id: 'kkoka-day', label: '꼬까 하루', shared: false,
    items: [
      { id: 'tandem-bike', label: '자전거', ratio: 0.85, w: 0.34 },
      { id: 'cook-together', label: '같이 요리', ratio: 0.92, w: 0.34 },
      { id: 'back-to-back-books', label: '책 읽기', ratio: 0.801, w: 0.34 },
      { id: 'stargazing', label: '별 보기', ratio: 0.971, w: 0.34 },
      { id: 'ginkgo-toss', label: '은행잎', ratio: 1.004, w: 0.34 },
      { id: 'goodbye-wave', label: '배웅', ratio: 0.912, w: 0.34 },
      { id: 'shared-earphones', label: '이어폰', ratio: 0.861, w: 0.34 },
      { id: 'snowman', label: '눈사람', ratio: 0.945, w: 0.34 },
    ],
  },
  {
    id: 'photo-buddy', label: '사진 친구', shared: false,
    items: [
      { id: 'kkomi-corner', label: '꼼이 모서리 껴안기', ratio: 0.92, w: 0.28 },
      { id: 'kkomi-peek', label: '꼼이 빼꼼', ratio: 0.639, w: 0.3 },
      { id: 'kkomi-lift', label: '꼼이 받쳐 들기', ratio: 0.988, w: 0.3 },
      { id: 'kkomi-point', label: '꼼이 꼬리로 가리키기', ratio: 0.854, w: 0.3 },
      { id: 'kkwagi-circle', label: '꽉이 크레용 동그라미', ratio: 0.857, w: 0.3 },
      { id: 'kkwagi-arrow', label: '꽉이 화살표', ratio: 0.805, w: 0.3 },
      { id: 'kkwagi-tape', label: '꽉이 테이프 당기기', ratio: 0.582, w: 0.32 },
      { id: 'kkwagi-spot', label: '꽉이 여기 봐', ratio: 1.079, w: 0.26 },
      { id: 'kkoka-tape', label: '꼬까 테이프 들기', ratio: 0.909, w: 0.34 },
      { id: 'kkoka-corner', label: '꼬까 모서리 껴안기', ratio: 1.128, w: 0.28 },
      { id: 'kkappi-rest', label: '까삐 문진', ratio: 0.562, w: 0.32 },
      { id: 'kkappi-peek', label: '까삐 빼꼼', ratio: 0.804, w: 0.28 },
    ],
  },
  // ── 우리 사진 친구(12/3, 우댕 「꼬미어리는 스티커 위주로 … 그 조사 결과 바탕으로 gpt한테 스티커 더 만들라고」 → 「스티커는 배포해줘」) ──
  //   실제 사용 1·2등(사진 친구 14 · 둘 장면 9)을 GPT 회의(art/daku/pack6/gpt-answer.md)에 넘겨 고른 16개: 꿀됑 첫 사진 친구 4 · 꼼이 4 · 꽉이 4 · 함께 4.
  //   Codex 처음부터 투명(테두리도 Codex 가 그림 — cut.py border:false), 덩어리별 자르기. 꼼모닝 캐릭터라 shared:false.
  {
    id: 'photo-buddy2', label: '우리 사진 친구', shared: false,
    items: [
      { id: 'kkul-push', label: '꿀됑 사진 밀기', ratio: 1.148, w: 0.3 },
      { id: 'kkul-clip', label: '꿀됑 집게 고정', ratio: 1.202, w: 0.3 },
      { id: 'kkul-hang', label: '꿀됑 매달리기', ratio: 1.213, w: 0.3 },
      { id: 'kkul-magnifier', label: '꿀됑 돋보기', ratio: 1.058, w: 0.3 },
      { id: 'kkomi-tape', label: '꼼이 테이프 꾹꾹', ratio: 1.008, w: 0.3 },
      { id: 'kkomi-petals', label: '꼼이 꽃잎 뿌리기', ratio: 0.922, w: 0.3 },
      { id: 'kkomi-ribbon', label: '꼼이 리본 묶기', ratio: 1.034, w: 0.3 },
      { id: 'kkomi-nap', label: '꼼이 사진 위 낮잠', ratio: 0.822, w: 0.3 },
      { id: 'kkwagi-clip', label: '꽉이 클립 끼우기', ratio: 0.902, w: 0.3 },
      { id: 'kkwagi-duster', label: '꽉이 먼지 털기', ratio: 0.875, w: 0.3 },
      { id: 'kkwagi-steps', label: '꽉이 발자국', ratio: 0.896, w: 0.3 },
      { id: 'kkwagi-sit', label: '꽉이 사진 위 앉기', ratio: 0.98, w: 0.3 },
      { id: 'lift-photo', label: '둘이 사진 들기', ratio: 0.914, w: 0.38 },
      { id: 'flower-necklace', label: '꽃목걸이', ratio: 0.877, w: 0.4 },
      { id: 'cheek-trio', label: '셋이 볼 맞대기', ratio: 0.971, w: 0.38 },
      { id: 'deco-trio', label: '셋이 사진 꾸미기', ratio: 0.742, w: 0.4 },
    ],
  },
];
