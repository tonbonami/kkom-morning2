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
  // ── 젠스파크 다꾸 팩(12/9, 본사 생성 · 그림 수요 D1~D6) — 우댕 「다꾸 스티커는 한꺼번에 다 열어」 ──
  //   고르기 페이지 claude.ai/artifact/35XCQYcABm7kkqK9FFjvXu(기본 모두 넣기). 자홍·초록 바탕을 art/genspark/key_prop.py·key_green.py 로 빼서
  //   art/genspark/out/D/<묶음>/ → 512px webp. 캐릭터 없는 팩은 shared — 우댕 「꿀됑꼼이 없는 버전은 사이담에서도 쓰도록 하자」.
  {
    id: 'spring', label: '봄 소풍', shared: true,
    items: [
      { id: 'cherry-blossom', label: '벚꽃 가지', ratio: 0.855, w: 0.26 },
      { id: 'tulip', label: '튤립', ratio: 1.099, w: 0.24 },
      { id: 'picnic-mat', label: '돗자리', ratio: 0.775, w: 0.26 },
      { id: 'lunch-box', label: '도시락', ratio: 0.959, w: 0.26 },
      { id: 'picnic-basket', label: '피크닉 바구니', ratio: 1.196, w: 0.24 },
      { id: 'butterfly', label: '나비', ratio: 0.83, w: 0.22 },
      { id: 'rainbow', label: '무지개', ratio: 0.686, w: 0.28 },
      { id: 'kite', label: '연', ratio: 1.718, w: 0.18 },
      { id: 'strawberry-sandwich', label: '딸기 샌드위치', ratio: 1.156, w: 0.22 },
      { id: 'lemonade', label: '레모네이드', ratio: 1.636, w: 0.16 },
      { id: 'sun-hat', label: '밀짚모자', ratio: 0.746, w: 0.26 },
      { id: 'daisy', label: '데이지 꽃다발', ratio: 1.069, w: 0.24 },
      { id: 'bicycle', label: '바구니 자전거', ratio: 0.725, w: 0.3 },
      { id: 'watering-can', label: '물뿌리개', ratio: 0.951, w: 0.24 },
      { id: 'clover', label: '네잎클로버', ratio: 1.096, w: 0.2 },
      { id: 'ice-cream', label: '아이스크림', ratio: 2.0, w: 0.14 },
    ],
  },
  {
    id: 'home', label: '집콕·요리', shared: true,
    items: [
      { id: 'pot', label: '냄비', ratio: 0.971, w: 0.24 },
      { id: 'apron', label: '앞치마', ratio: 1.106, w: 0.24 },
      { id: 'ramen', label: '라면', ratio: 0.924, w: 0.26 },
      { id: 'kimbap', label: '김밥', ratio: 0.74, w: 0.26 },
      { id: 'popcorn', label: '팝콘', ratio: 1.123, w: 0.22 },
      { id: 'remote', label: '리모컨', ratio: 1.778, w: 0.14 },
      { id: 'blanket', label: '담요', ratio: 0.748, w: 0.26 },
      { id: 'cocoa', label: '코코아', ratio: 1.096, w: 0.22 },
      { id: 'egg-pan', label: '계란 프라이', ratio: 0.766, w: 0.26 },
      { id: 'rice-cooker', label: '밥솥', ratio: 1.006, w: 0.24 },
      { id: 'slippers', label: '실내화', ratio: 0.777, w: 0.26 },
      { id: 'candle', label: '향초', ratio: 1.099, w: 0.2 },
    ],
  },
  {
    id: 'doodle', label: '손그림 낙서', shared: true,
    items: [
      { id: 'star', label: '별', ratio: 1.058, w: 0.16 },
      { id: 'heart', label: '하트', ratio: 0.963, w: 0.16 },
      { id: 'arrow', label: '휘어진 화살표', ratio: 0.76, w: 0.22 },
      { id: 'sparkles', label: '반짝이', ratio: 1.008, w: 0.18 },
      { id: 'circle', label: '동그라미 표시', ratio: 0.691, w: 0.3 },
      { id: 'bubble-round', label: '빈 말풍선(둥근)', ratio: 1.082, w: 0.3 },
      { id: 'bubble-cloud', label: '빈 생각 구름', ratio: 0.822, w: 0.32 },
      { id: 'bubble-square', label: '빈 말풍선(네모)', ratio: 0.756, w: 0.34 },
      { id: 'underline', label: '물결 밑줄', ratio: 0.201, w: 0.34 },
      { id: 'exclaim', label: '느낌표', ratio: 3.368, w: 0.06 },
      { id: 'flower', label: '작은 꽃', ratio: 1.222, w: 0.14 },
      { id: 'swirl', label: '소용돌이', ratio: 1.016, w: 0.16 },
      { id: 'check', label: '체크 표시', ratio: 0.891, w: 0.16 },
      { id: 'crown', label: '왕관', ratio: 0.744, w: 0.18 },
      { id: 'music', label: '음표', ratio: 1.089, w: 0.16 },
      { id: 'sun', label: '해', ratio: 1.016, w: 0.18 },
      { id: 'moon', label: '달과 별', ratio: 0.988, w: 0.18 },
      { id: 'cloud', label: '작은 구름', ratio: 0.436, w: 0.22 },
      { id: 'leaf', label: '잎사귀', ratio: 1.196, w: 0.14 },
      { id: 'zigzag', label: '지그재그', ratio: 0.32, w: 0.32 },
    ],
  },
  {
    id: 'washi', label: '마스킹테이프', shared: true,
    items: [
      { id: 'pink-gingham', label: '분홍 체크', ratio: 0.133, w: 0.55 },
      { id: 'green-dots', label: '연두 땡땡이', ratio: 0.145, w: 0.55 },
      { id: 'lavender-stripe', label: '보라 줄무늬', ratio: 0.174, w: 0.55 },
      { id: 'tiny-flowers', label: '작은 꽃무늬', ratio: 0.15, w: 0.55 },
      { id: 'sky-clouds', label: '하늘 구름', ratio: 0.146, w: 0.55 },
      { id: 'little-hearts', label: '작은 하트', ratio: 0.133, w: 0.55 },
      { id: 'yellow-gingham', label: '노랑 체크', ratio: 0.148, w: 0.55 },
      { id: 'peach-dots', label: '복숭아 땡땡이', ratio: 0.137, w: 0.55 },
      { id: 'mint-stripe', label: '민트 줄무늬', ratio: 0.17, w: 0.55 },
      { id: 'strawberries', label: '딸기', ratio: 0.154, w: 0.55 },
      { id: 'night-stars', label: '밤하늘 별', ratio: 0.17, w: 0.55 },
      { id: 'lemons', label: '레몬', ratio: 0.102, w: 0.55 },
    ],
  },
  {
    // 기념일 소품 — 12/9 2장 먼저, 12/12 나머지 6장(젠스파크 D6, 우댕 「스티커도 넣어줘」).
    id: 'anniv', label: '기념일', shared: true,
    items: [
      { id: 'cake', label: '초 꽂은 케이크', ratio: 1.234, w: 0.26 },
      { id: 'balloons', label: '풍선 다발', ratio: 1.299, w: 0.24 },
      { id: 'popper', label: '폭죽', ratio: 1.237, w: 0.22 },
      { id: 'gift', label: '선물 상자', ratio: 1.073, w: 0.22 },
      { id: 'bouquet', label: '꽃다발', ratio: 1.21, w: 0.24 },
      { id: 'cheers', label: '건배 잔 둘', ratio: 1.199, w: 0.24 },
      { id: 'ribbon-heart', label: '리본 하트', ratio: 0.932, w: 0.2 },
      { id: 'crown', label: '왕관', ratio: 0.775, w: 0.2 },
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
  {
    // 꿀됑·꼼이 둘 장면(12/9 젠스파크 D5) — 손발 수 다 셈. 꼼모닝 캐릭터라 shared:false.
    id: 'duo', label: '둘이 하루', shared: false,
    items: [
      { id: 'cook', label: '같이 요리', ratio: 0.971, w: 0.4 },
      { id: 'movie', label: '팝콘 영화', ratio: 0.848, w: 0.4 },
      { id: 'walk', label: '손잡고 산책', ratio: 0.928, w: 0.4 },
      { id: 'blanket-chat', label: '이불 속 수다', ratio: 0.834, w: 0.4 },
      { id: 'selfie', label: '셀카', ratio: 0.891, w: 0.4 },
      { id: 'umbrella', label: '우산 같이', ratio: 1.078, w: 0.38 },
      { id: 'cake', label: '케이크 촛불', ratio: 0.867, w: 0.4 },
      { id: 'tuck-in', label: '잠든 꼼이에게 담요', ratio: 0.982, w: 0.4 },
    ],
  },
  // ── 젠스파크 다꾸 2차(12/12, 그림 수요 D7~D9) — 우댕 「스티커도 넣어줘」. 고르기 페이지 claude.ai/artifact/279eHMAPXq5k8kPdazaMCL(기본 모두 넣기).
  //   초록·자홍 바탕을 빼서 art/genspark/out/D/<묶음>/ → 512px webp. 꼼이 앞발 셋·넷이던 2장(빼꼼·크레용)은 다시 그린 _2 로(앞발 둘 셈).
  //   꼼이·꿀됑·꽉이가 나와서 셋 다 shared:false.
  {
    id: 'photo-buddy3', label: '사진 친구 3탄', shared: false,
    items: [
      { id: 'kkul-carry-polaroid', label: '폴라로이드 앞 꿀됑', ratio: 1.249, w: 0.3 },
      { id: 'kkomi-peek-corner', label: '종이 밑 빼꼼 꼼이', ratio: 0.82, w: 0.32 },
      { id: 'kkwagi-heart-stamp', label: '하트 도장 꽉이', ratio: 1.24, w: 0.28 },
      { id: 'kkomi-shake-polaroid', label: '폴라로이드 흔드는 꼼이', ratio: 0.885, w: 0.3 },
      { id: 'kkul-push-pin', label: '압정 누르는 꿀됑', ratio: 1.323, w: 0.28 },
      { id: 'kkwagi-tape-roll', label: '테이프에 감긴 꽉이', ratio: 1.03, w: 0.28 },
      { id: 'kkomi-flashlight', label: '손전등 꼼이', ratio: 1.631, w: 0.3 },
      { id: 'kkul-frame-wave', label: '액자 속 손 흔드는 꿀됑', ratio: 1.145, w: 0.3 },
      { id: 'kkwagi-fold-corner', label: '종이 모서리 넘기는 꽉이', ratio: 0.955, w: 0.28 },
      { id: 'kkomi-crayon-rainbow', label: '크레용 무지개 꼼이', ratio: 1.082, w: 0.3 },
      { id: 'kkul-heart-clip', label: '하트 클립 위 꿀됑', ratio: 1.862, w: 0.26 },
      { id: 'trio-clap', label: '셋이 짝짝', ratio: 0.625, w: 0.4 },
      { id: 'kkwagi-photo-umbrella', label: '사진 우산 꽉이', ratio: 1.078, w: 0.3 },
      { id: 'kkomi-hug-photo', label: '사진 껴안은 꼼이', ratio: 1.185, w: 0.3 },
      { id: 'kkul-hide-behind', label: '사진 뒤에 숨은 꿀됑', ratio: 1.158, w: 0.3 },
      { id: 'clothesline', label: '사진 빨랫줄', ratio: 0.367, w: 0.5 },
    ],
  },
  {
    // 그날 무슨 날이었는지 그림만으로 — 하루 장·달력 칸에 작게.
    id: 'day-mark', label: '하루 표시', shared: false,
    items: [
      { id: 'kkomi-to-work', label: '출근하는 꼼이', ratio: 1.053, w: 0.22 },
      { id: 'kkomi-bed-dive', label: '침대로 다이빙 꼼이', ratio: 0.963, w: 0.22 },
      { id: 'kkul-overtime', label: '야근하다 조는 꿀됑', ratio: 0.898, w: 0.22 },
      { id: 'kkul-yummy', label: '맛있게 먹은 꿀됑', ratio: 1.222, w: 0.22 },
      { id: 'date-balloon', label: '데이트 하트 풍선', ratio: 1.089, w: 0.24 },
      { id: 'kkomi-home', label: '집콕 꼼이', ratio: 1.191, w: 0.22 },
      { id: 'kkul-exercise', label: '줄넘기 꿀됑', ratio: 1.103, w: 0.22 },
      { id: 'kkomi-sick', label: '아픈 꼼이', ratio: 1.053, w: 0.22 },
      { id: 'kkwagi-rain', label: '비 온 날 꽉이', ratio: 1.202, w: 0.22 },
      { id: 'kkwagi-laundry', label: '빨래한 날 꽉이', ratio: 1.062, w: 0.22 },
      { id: 'kkwagi-early-sleep', label: '일찍 잔 꽉이', ratio: 1.48, w: 0.22 },
      { id: 'kkomi-gift', label: '선물 받은 꼼이', ratio: 0.941, w: 0.22 },
    ],
  },
  {
    // 빈 칸을 캐릭터가 들고 있다 — 칸 안에 글을 쓴다(칠판은 진한 남색이라 밝은 글씨).
    id: 'text-helper', label: '글 칸 도우미', shared: false,
    items: [
      { id: 'banner', label: '빈 현수막', ratio: 0.344, w: 0.55 },
      { id: 'kkwagi-nametag', label: '빈 이름표 꽉이', ratio: 1.169, w: 0.38 },
      { id: 'kkul-bubble-board', label: '말풍선 판 든 꿀됑', ratio: 1.407, w: 0.42 },
      { id: 'kkomi-memo', label: '떡메모지 든 꼼이', ratio: 1.249, w: 0.42 },
      { id: 'trio-train', label: '셋이 기차놀이', ratio: 0.463, w: 0.6 },
      { id: 'kkwagi-wavy-line', label: '물결 밑줄 위 꽉이', ratio: 0.283, w: 0.5 },
      { id: 'kkul-check-brush', label: '붓으로 체크 꿀됑', ratio: 1.145, w: 0.3 },
      { id: 'kkomi-heart-box', label: '하트 체크 상자 꼼이', ratio: 0.756, w: 0.3 },
      { id: 'kkwagi-chalkboard', label: '칠판 앞 꽉이', ratio: 0.873, w: 0.42 },
      { id: 'frame-lean', label: '빈 액자 양옆', ratio: 0.588, w: 0.5 },
    ],
  },
];
