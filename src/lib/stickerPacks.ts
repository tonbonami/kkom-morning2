// 큰 이모티콘 팩 — 꼼톡 서랍과 편지(큰 이모티콘)가 같이 쓴다. 2026-11-07 ChatPanel 에서 옮김(우댕 「이모티콘도 큰거 다양하게」).
//   ⚠️ 그림 주소(파일 이름)는 바꾸지 말 것 — 꼼톡 옛 메시지는 주소를, 편지는 주소에서 만든 id(src/lib/emoticons.ts)를 저장한다.
//   새 그림은 여기 목록에 한 줄 넣으면 꼼톡 서랍과 편지 고르는 창에 같이 뜬다.
// 꼼이(별) 탭 — 움직이는 이모티콘 모음(사이담 제작, 투명 배경 애니 webp). 서랍의 첫 탭.
// ⚠️ 서랍(피커)엔 정지컷(-still.png)만 띄우고, 보낼 때/채팅에선 webp가 재생된다.
//    6개 움짤을 서랍에서 동시에 디코딩하면 저사양 기기가 버벅여서(사이담 경고).
import { isReleased } from './stickerRelease';

const ANIM_RAW: { word: string; image: string; still: string }[] = [
  { word: '안녕!',     image: '/emo/sai-anim/hi.webp',      still: '/emo/sai-anim/hi-still.png' },
  { word: '좋은 아침',  image: '/emo/sai-anim/sunrise.webp', still: '/emo/sai-anim/sunrise-still.png' },
  { word: '두근두근',   image: '/emo/sai-anim/doki.webp',    still: '/emo/sai-anim/doki-still.png' },
  { word: '사랑해',     image: '/emo/sai-anim/love.webp',    still: '/emo/sai-anim/love-still.png' },
  { word: '보고싶어',   image: '/emo/sai-anim/missyou.webp', still: '/emo/sai-anim/missyou-still.png' },
  { word: '고마워',     image: '/emo/sai-anim/thanks.webp',  still: '/emo/sai-anim/thanks-still.png' },
  { word: '삐짐',       image: '/emo/sai-anim/sulk.webp',    still: '/emo/sai-anim/sulk-still.png' },
  { word: '흥!',        image: '/emo/sai-anim/wave.webp',    still: '/emo/sai-anim/wave-still.png' },
  { word: '미안해',     image: '/emo/sai-anim/sorry.webp',   still: '/emo/sai-anim/sorry-still.png' },
  { word: '잘자',       image: '/emo/sai-anim/night.webp',   still: '/emo/sai-anim/night-still.png' },
  { word: '씻고 올게',  image: '/emo/sai-anim/bath.webp',    still: '/emo/sai-anim/bath-still.png' },
  { word: '아파',       image: '/emo/sai-anim/sick.webp',    still: '/emo/sai-anim/sick-still.png' },
  { word: '좋아!',      image: '/emo/sai-anim/yay.webp',     still: '/emo/sai-anim/yay-still.png' },
  { word: '으악',       image: '/emo/sai-anim/yell.webp',    still: '/emo/sai-anim/yell-still.png' },
  { word: '축하해!',    image: '/emo/sai-anim/party.webp',   still: '/emo/sai-anim/party-still.png' },
  { word: '선물',       image: '/emo/sai-anim/gift.webp',    still: '/emo/sai-anim/gift-still.png' },
  { word: '부끄',       image: '/emo/sai-anim/shy.webp',     still: '/emo/sai-anim/shy-still.png' },
  { word: '꼬옥',       image: '/emo/sai-anim/hug.webp',     still: '/emo/sai-anim/hug-still.png' },   // ⚠️ 새 커플 캐릭터(남↔여) — 기존 꼼이 한 마리와 다름
  { word: '빼꼼',       image: '/emo/sai-anim/peek.webp',    still: '/emo/sai-anim/peek-still.png' },  // ⚠️ 장면 스티커(배경 그려진 둥근 카드, 투명 컷아웃 아님)
  { word: '일어나기 싫어', image: '/emo/sai-anim/bed.webp',   still: '/emo/sai-anim/bed-still.png' },   // 장면 카드 — 이불 속
  { word: '비온다',     image: '/emo/sai-anim/rain.webp',    still: '/emo/sai-anim/rain-still.png' },  // 장면 카드 — 창밖 비
  // 꼼모닝이 Kling으로 만든 것(사이담 제작 아님) — 원본·키프레임은 art/kling/puff, art/kling/sleepy
  { word: '힘내!',      image: '/emo/sai-anim/himnae.webp',  still: '/emo/sai-anim/himnae-still.png' }, // 털 펑
  { word: '졸려',       image: '/emo/sai-anim/doze.webp',    still: '/emo/sai-anim/doze-still.png' },   // 콧방울 펑(반복 고리)
  { word: '뽀뽀',       image: '/emo/sai-anim/kiss.webp',    still: '/emo/sai-anim/kiss-still.png' },   // 귀로 하트(반복 고리) — art/kling/kiss
  { word: '퇴근!',      image: '/emo/sai-anim/offwork.webp', still: '/emo/sai-anim/offwork-still.png' }, // 6시 땡 → 귀 날개로 날아 퇴근(꼼이 퇴근 23번, 거의 18시) — art/kling/offwork
  { word: '의기냥냥!',  image: '/emo/sai-anim/kkom-nyang.webp', still: '/emo/sai-anim/kkom-nyang-still.png' }, // 둘만의 다짐 구호 — 냥! 냥! 펀치 → 뿌듯한데 귀가 코끝에 찰싹(art/nyang, Kling 19·20, 우댕 「넣어」 2026-10-30). 꿀됑 판은 KKUL_ANIM
];
// ⚠️ sai-anim webp/still을 사이담이 같은 이름으로 재인코딩(알파 복구·재작업)할 때마다 EMO_V를 +1 → 기기 캐시 무효화(전역).
//   2026-09-11 알파 복구(라이트에서 눈 회색) 14종 반영으로 3. (사이담 EMO_V와 별개, 값만 맞춰 올리면 됨)
//   2026-09-13 크기 74% 통일(캐릭터키 기준) 15종 + still 재생성 → 4. 폭죽 59%→74% 등. 으악은 우리는 팩에 남김(사이담은 리타이어).
export const EMO_V = 4;
export const ANIM_STICKERS = ANIM_RAW.map((s) => ({ ...s, image: `${s.image}?v=${EMO_V}`, still: `${s.still}?v=${EMO_V}` }));

// Dang's 탭 — 단독 스티커(탭해서 크게 전송). 추가하려면 여기 { word, image } 한 줄.
export const DANG_STICKERS: { word: string; image: string }[] = [
  { word: '귀엽꼬미', image: '/pochacco_dang/cutekkomi.png' },
  { word: '앙 귀여워', image: '/pochacco_dang/angcute.png' },
  { word: '치카치카', image: '/pochacco_dang/dangchicca.png' },
  { word: '푸데데', image: '/pochacco_dang/dangpudede.png' },
];
// kkom's 탭 — 꼼이(여자 포차코) 스티커
export const KKOM_STICKERS: { word: string; image: string }[] = [
  { word: '달려가는 중', image: '/pochacco_kkom/kkomrun.png' },
  { word: '꾸미는 중', image: '/pochacco_kkom/kkommakeup.png' },
  { word: '치카치카', image: '/pochacco_kkom/kkomchicca.png' },
  { word: '얍', image: '/pochacco_kkom/kkomiyap.png' },
  { word: '푸데데', image: '/pochacco_kkom/kkomipudede.png' },
  { word: '인싸강아지', image: '/pochacco_kkom/pochaccofly.png' },
];

// 꿀됑 탭(우댕 지정 이름) — 우댕 캐릭터 '꿀댕이'(꿀벌 조끼 아기돼지) 16종. 우댕이 꼼이에게 보낸 말 2,049개를 세어 고름(2026-10-15).
//   글자는 그림 안에(주아체 배지, 사이담 규칙). 원본·초록판·만든 스크립트 메모는 art/kkuldaeng/set16.
export const KKUL_STICKERS: { word: string; image: string }[] = [
  { word: '꼼슌아',   image: '/emo/kkuldaeng/01-ggomsyun.webp' },
  { word: '사랑해',   image: '/emo/kkuldaeng/02-saranghae.webp' },
  { word: '보고싶어', image: '/emo/kkuldaeng/03-bogosipeo.webp' },
  { word: '앙귀여워', image: '/emo/kkuldaeng/04-anggwiyeowo.webp' },
  { word: 'ㅋㅋㅋ',   image: '/emo/kkuldaeng/05-kkk.webp' },
  { word: '배고파',   image: '/emo/kkuldaeng/06-baegopa.webp' },
  { word: '가는중',   image: '/emo/kkuldaeng/07-ganeunjung.webp' },
  { word: '도착!',    image: '/emo/kkuldaeng/08-dochak.webp' },
  { word: '으악',     image: '/emo/kkuldaeng/09-euak.webp' },
  { word: '꼬옥',     image: '/emo/kkuldaeng/10-kkoook.webp' },
  { word: '고마워',   image: '/emo/kkuldaeng/11-gomawo.webp' },
  { word: '진짜아?',  image: '/emo/kkuldaeng/12-jinjja.webp' },
  { word: '화이트닝', image: '/emo/kkuldaeng/13-whitening.webp' },
  { word: '응응',     image: '/emo/kkuldaeng/14-eungeung.webp' },
  { word: '괜찮아?',  image: '/emo/kkuldaeng/15-gwaenchanha.webp' },
  { word: '좋은아침', image: '/emo/kkuldaeng/16-joeunachim.webp' },
  { word: '야호!',    image: '/emo/kkuldaeng/17-yaho.webp' },   // 우댕 문장 끝 (야호) 340번 — 글 속은 TEXT_STICKER_BY_SENDER(우댕 OK 2026-10-19)
  { word: '푸데데',   image: '/emo/kkuldaeng/18-pudede.webp' }, // 둘만의 말 「푸데데」=꿀잠 — 꼼이 닮은 말티푸 인형 안고 (우댕 B안 OK 2026-10-20)
  { word: '뽀뽀',     image: '/emo/kkuldaeng/19-ppoppo.webp' },
  { word: '미안해',   image: '/emo/kkuldaeng/20-mianhae.webp' }, // 꿀단지 내밀며 울먹 — Aside 검수 "꿀됑에 미안해 없음" (우댕 A안 OK 2026-10-21) // 꼼이가 꿀됑 볼에 기습 뽀뽀, 꿀됑 더듬이가 하트로 (우댕 "1,2 둘다" 2026-10-20)
  { word: '약속!',    image: '/emo/kkuldaeng/21-yaksok.webp' },  // 하트 카드에 코 도장(콧구멍 두 개), 코끝에 잉크 — 글 속 (약속)과 같은 그림(art/yaksok)
  { word: '귀엽꼬미', image: '/emo/kkuldaeng/22-gwiyeopkkomi.webp' }, // 두 발로 서서 배 톡톡 + 반짝 — 포차코 「귀엽꼬미」(83번 씀) 대신(우댕 A안 OK 2026-11-28, 원본 kkom-upgrade/art/gwiyeop)
  { word: '치카치카', image: '/emo/kkuldaeng/23-chicca.webp' },  // 두 발로 서서 양치, 컵·거품 — 포차코 치카치카 대신(원본 kkom-upgrade/art/batch1, 우댕 「다 OK」 2026-11-28)
  { word: '헐',       image: '/emo/kkuldaeng/24-hul.webp' },    // 꼼이 「헐」의 짝 — 앞발 둘 볼에, 더듬이 공 튐 + 식은땀, 글자는 사이담 add-emo-label 값(주아체·#64493D·흰 테두리)으로 얹음(우댕 「B로 하자」 2026-12-03, 원본 art/kkuldaeng/hul)
  { word: '꼼이 해방', image: '/emo/kkuldaeng/25-haebang.webp' }, // 빨간 머리띠 1인 시위, 피켓 「꼼이를 해방하라」 — 꼼이가 일에 치일 때 우댕 장난 「꼼이 해방시켜라, 강아지를 이렇게 혹사시키는 나라가 어디 있냐」(GPT 3안 중 우댕 ①번 2026-12-03, 글자는 주아체로 직접 얹음, 원본 art/kkuldaeng/picket)
  { word: '배불러',   image: '/emo/kkuldaeng/26-baebulleo.webp' }, // 꼼이 「배불러」의 짝 — 털썩 앉아 빵빵한 배를 앞발로 두드림, 조끼 위로 분홍 배, 더듬이 축, 글자는 주아체로 얹음(Codex 3안 중 우댕 A안 「글자 넣은 버전으로 지금 넣어」 2026-12-04, 원본 art/kkuldaeng/full)
  { word: '구해줄게', image: '/emo/kkuldaeng/27-guhaejulge.webp' }, // 우댕 말버릇 「꼼이야 구해줄게!」 — 빨간 망토 꿀됑이 꼼이를 안고 달려감, 반짝 눈 씩씩한 웃음, 글자 없음(GPT 시안 C를 웃는 얼굴·꼼이로 고친 C2, 우댕 「C2로 하자」 2026-12-14, 원본 art/kkuldaeng/rescue)
  { word: '슈퍼꿀됑', image: '/emo/kkuldaeng/28-super-errand.webp' }, // 슈퍼 꿀됑 미션 그림 — 빨간 망토·하트 가방, 앞발 번쩍 들고 날아감, 글자 없음(우댕 「A로 하자」 12/15, 서랍엔 우댕 「왜 이모티콘에 새로 그린거 안넣었어」 12/15). 둘레 옅은 흰 안개는 지움
  { word: '꿀랑이', image: '/emo/kkuldaeng/29-kkulrang.webp' }, // 꿀됑이 호랑이인 척 「어흥!」 — 테이프로 붙인 종이 호랑이 귀·볼에 마커 줄무늬·호랑이 수건 망토, 앞발 발톱으로 어흥, 돼지 코·꼬불 꼬리는 그대로, 글자 없음(GPT 회의 → 2차 A, 우댕 「A로 넣어줘」 2026-12-16, 원본 art/kkuldaeng/kkulrang)
  { word: '공기 나빠', image: '/emo/kkuldaeng/air-bad.webp' },  // 창밖 먼지 보고 놀라 공기청정기 가리킴 — 글자 없음(2026-11-29)
  { word: '귀여워', image: '/emo/kkuldaeng/cute2.webp' },   // 하트 눈, 두 볼 감싸고 꺅 — 포차코 앙 귀여워 대신(글자 없음, 2026-11-29)
  { word: '졸려', image: '/emo/kkuldaeng/sleepy.webp' },     // 잠옷·고깔모자, 베개 안고 하품 — 포차코 푸데데 대신
  // 꿀됑 일상 8 — 글자 없이(우댕 「일상 24장이랑 새해 4장도 OK」 2026-11-29, 원본 kkom-upgrade/art/kkul8)
  { word: '잘자', image: '/emo/kkuldaeng/d-night.webp' },
  { word: '퇴근!', image: '/emo/kkuldaeng/d-offwork.webp' },
  { word: '씻고 올게', image: '/emo/kkuldaeng/d-shower.webp' },
  { word: '밥 먹었어?', image: '/emo/kkuldaeng/d-ate.webp' },
  { word: '잠깐만', image: '/emo/kkuldaeng/d-wait.webp' },
  { word: '힘내', image: '/emo/kkuldaeng/d-fighting.webp' },
  { word: '어디야?', image: '/emo/kkuldaeng/d-where.webp' },
  { word: '오케이', image: '/emo/kkuldaeng/d-okay.webp' },
];
// 꿀됑 움짤 탭(우댕 지시: 따로) — sai-anim 경로에 둬서 서랍은 정지컷(-still.png), 채팅은 흔들기 없이 재생(기존 움짤 규칙 그대로).
//   만든 법·원본은 art/kkuldaeng/{euak,…} (Codex 키프레임 → Kling → 편집 → make_anim.py).
export const KKUL_ANIM: { word: string; image: string }[] = [
  { word: '으악 펄쩍', image: '/emo/sai-anim/kkul-euak.webp' },
  { word: 'ㅋㅋㅋ 발라당', image: '/emo/sai-anim/kkul-kkk.webp' },   // art/kkuldaeng/kkk
  { word: '꽃 줄게', image: '/emo/sai-anim/kkul-flower.webp' },   // art/kkuldaeng/flower
  { word: '안아줘 꼬리하트', image: '/emo/sai-anim/kkul-hug.webp' },   // art/kkuldaeng/hug
  { word: '일어나 붕붕', image: '/emo/sai-anim/kkul-wake.webp' },   // art/kkuldaeng/wake — 꼼이랑 둘이 나오는 첫 움짤(우댕 OK 2026-10-18)
  // 떡 말놀이(우댕 OK 2026-10-19) — 꼼이 「찰떡!」→ 우댕 「쑥떡!」→ 꼼이 「콩떡!」→ 우댕 「개떡!」. 짝 답장이 다음 떡을 먼저 띄운다(TTEOK_NEXT).
  //   art/kkuldaeng/tteok — 낱장은 앞뒤 반복, 합친 판은 장면마다 배지가 바뀐다(make_combo.py).
  { word: '찰떡!', image: '/emo/sai-anim/kkul-tteok-chal.webp' },
  { word: '쑥떡!', image: '/emo/sai-anim/kkul-tteok-ssuk.webp' },
  { word: '콩떡!', image: '/emo/sai-anim/kkul-tteok-kong.webp' },
  { word: '개떡!', image: '/emo/sai-anim/kkul-tteok-gae.webp' },
  { word: '찰떡 쑥떡 콩떡 개떡', image: '/emo/sai-anim/kkul-tteok-all.webp' },
  // 떡 말놀이 마무리 — 개떡 다음에 둘이 같이 「멍!」 → 멍때림 「멍...」 (art/kkuldaeng/meong, Kling 18 A·B 중 가운데 뺀 판, 우댕 「②로 하자」 2026-10-27)
  { word: '멍!', image: '/emo/sai-anim/kkul-meong.webp' },
  { word: '기습 뽀뽀', image: '/emo/sai-anim/kkul-kiss.webp' },   // art/kkuldaeng/kiss — 꼼이가 볼에 쪽 → 꿀됑 더듬이 하트·빨개져 붕 뜸 (Kling 17, 우댕 "그냥 클링으로" 2026-10-20)
  // 둘만의 다짐 구호 「냥냥! 의기냥냥!」 — 고양이 발짓 → 고개 번쩍 외침 → 뿌듯한데 더듬이 방울 둘이 콩 (art/nyang, Kling 19, 우댕 「꿀됑 먼저 넣어」 2026-10-30)
  { word: '의기냥냥!', image: '/emo/sai-anim/kkul-nyang.webp' },
  // 꼼이 「좋은 아침」(수평선 위로 꼼이 얼굴이 해처럼)의 짝 — 더듬이 방울이 먼저 빼꼼 → 멍하게 떠오름 → 해 뜨며 쏙 숨었다 뿌듯 → 다시 밤으로(art/kkuldaeng/morning, Kling 21, 우댕 「넣어」 2026-11-02)
  { word: '좋은 아침', image: '/emo/sai-anim/kkul-morning.webp' },
  // 꼼이 「추워」(사이 팩)의 짝 — 덜덜 → 날개로 데우려다 찬바람 역풍 → 딱 얼어 더듬이 띠용 → 콧물 고드름 달고 멍
  //   (art/kkuldaeng/cold: GPT 회의 1순위 「자가 냉풍기」 → Codex 키프레임 → Kling 24 → make_cold.py, 우댕 「올려」 2026-11-10)
  { word: '추워', image: '/emo/sai-anim/kkul-cold.webp' },
  // 꼼이(말티푸) 「으악」(sai-anim/yell)의 짝 — 평소 → 씩 웃음 → 입이 「확」 얼굴만큼(코는 머리 꼭대기로, 귀 펄럭·더듬이 띠용·날개 쫙) → 버팀
  //   (art/kkuldaeng/yell: Codex 키프레임 3장 → Kling 25 → make_yell.py, 우댕 「꿀됑버전도 만들어」 → 「넣어」 2026-11-18)
  { word: '으악!', image: '/emo/sai-anim/kkul-yell.webp' },
  // 꼼이가 눈사람에 분홍 코 꾹 → 눈사람이 꿀됑 얼굴로 → 꿀됑 깜짝(더듬이 띠용) → 멍하게 따라 하고 꼼이 키득
  //   (art/emo-anim-1223: 안티그래비티 키프레임 → 구글 Flow 2편 → make_flow_anim.py, 우댕 「둘 다 OK 넣어」 2026-12-23). 「눈사람」 숨은 효과와 같은 그림
  { word: '눈사람 만들자', image: '/emo/sai-anim/kkul-snowman.webp' },
];
// 직장인 꼼이 탭 — 옆머리에 분홍 앞머리 찍찍이 붙인 출근길 꼼이(「출근길」, art/kkomi-subway)의 직장 일상 + 힘들어도 꿀됑 생각.
//   2026-11-26 전면 교체(우댕 「꼼이 얼굴도 잘 안보이고…아이디어도 다 별로… 헐 같은 귀여운게」「그림이 주는 메시지가 분명해야지」→「넣어. 기존에 꺼 빼고 이걸로 교체」):
//   얼굴 크게·무념무상 중심 16장, 배지는 7장만, 나머지는 그림만으로 뜻이 읽히게(빈 생각 풍선·90도 꾸벅·빈/가득 배터리 등). 원본·make_office3.py 는 art/kkomi-office.
//   ⚠️ 1차 12장(KKOM_OFFICE_RETIRED)은 서랍에서만 뺐다 — 파일은 남겨 두고 편지 id 도 숨김으로 살려 둔다(이미 보낸 꼼톡·편지·다이어리 그림이 안 깨지게).
export const KKOM_OFFICE_STICKERS: { word: string; image: string }[] = [
  { word: '멍',       image: '/emo/kkom/office/r01-meong.webp' },
  { word: '넵',       image: '/emo/kkom/office/r02-nep.webp' },
  { word: '하아',     image: '/emo/kkom/office/k03-haa.webp' },
  { word: '살려줘',   image: '/emo/kkom/office/k04-salryeojwo.webp' },
  { word: '진짜?',    image: '/emo/kkom/office/k05-jinjja.webp' },
  { word: '확인',     image: '/emo/kkom/office/r06-ok.webp' },
  { word: '칼퇴',     image: '/emo/kkom/office/k07-kaltoe.webp' },
  { word: '억지웃음', image: '/emo/kkom/office/r08-fake-smile.webp' },
  { word: '참는중',   image: '/emo/kkom/office/k09-chameum.webp' },
  { word: '힘들어',   image: '/emo/kkom/office/r10-melting.webp' },
  { word: '방전',     image: '/emo/kkom/office/r11-bangjeon.webp' },
  { word: '충전완료', image: '/emo/kkom/office/r12-revive.webp' },
  { word: '충전중',   image: '/emo/kkom/office/k13-keyring.webp' },
  { word: '보고싶어', image: '/emo/kkom/office/k14-bogosipeo.webp' },
  { word: '좋아',     image: '/emo/kkom/office/r15-secret-happy.webp' },
  { word: '찍찍이',   image: '/emo/kkom/office/o16-mirror.webp' },
];
/** 1차 직장인 꼼이(11/25~26) — 서랍엔 없음. 옛 편지가 id(kkomoff/…)로 찾으니 emoticons.ts 가 숨김으로 등록한다. */
export const KKOM_OFFICE_RETIRED: { word: string; image: string }[] = [
  { word: '넵!', image: '/emo/kkom/office/o01-nep.webp' },
  { word: '확인!', image: '/emo/kkom/office/o02-hwagin.webp' },
  { word: '잠깐만', image: '/emo/kkom/office/o03-jamkkan.webp' },
  { word: '회의중', image: '/emo/kkom/office/o04-hoeui.webp' },
  { word: '점심뭐?', image: '/emo/kkom/office/o05-jeomsim.webp' },
  { word: '퇴근각', image: '/emo/kkom/office/o07-toegeun.webp' },
  { word: '살려줘', image: '/emo/kkom/office/o08-salryeojwo.webp' },
  { word: '일하기싫어', image: '/emo/kkom/office/o09-silheo.webp' },
  { word: '눈치중', image: '/emo/kkom/office/o10-nunchi.webp' },
  { word: '보고싶어', image: '/emo/kkom/office/o12-bogosipeo.webp' },
  { word: '월요일', image: '/emo/kkom/office/o13-woryoil.webp' },
];
// 안경 꿀됑 탭 — 요즘 안경 쓰는 우댕(우댕 2026-11-25 「꿀됑 캐릭터로 안경 씌워서 팩하나 만들어줘. 지적인 컨셉으로 12개」 → 「넣어」).
//   GPT 회의 12종(배지 글자·장면) + 꿀닥터처럼 두 발로 서고 눈썹 없이(우댕 「눈썹때문에 귀엽지 않아… 꿀닥터 처럼」). 원본·지시문·make_glasses.py 는 art/kkuldaeng/glasses.
export const KKUL_GLASSES_STICKERS: { word: string; image: string }[] = [
  { word: '알겠어',   image: '/emo/kkuldaeng/glasses/g01-algesseo.webp' },
  { word: '일리있군', image: '/emo/kkuldaeng/glasses/g02-ilri.webp' },
  { word: '잠깐만',   image: '/emo/kkuldaeng/glasses/g03-jamkkan.webp' },
  { word: '확인중',   image: '/emo/kkuldaeng/glasses/g04-hwagin.webp' },
  { word: '정답!',    image: '/emo/kkuldaeng/glasses/g05-jeongdap.webp' },
  { word: '생각중',   image: '/emo/kkuldaeng/glasses/g06-saenggak.webp' },
  { word: '오호',     image: '/emo/kkuldaeng/glasses/g07-oho.webp' },
  { word: '맡겨둬',   image: '/emo/kkuldaeng/glasses/g08-matgyeo.webp' },
  { word: '집중중',   image: '/emo/kkuldaeng/glasses/g09-jipjung.webp' },
  { word: '똑똑하지', image: '/emo/kkuldaeng/glasses/g10-ttokttok.webp' },
  { word: '뭐였지',   image: '/emo/kkuldaeng/glasses/g11-mwoyeotji.webp' },
  { word: '안보여',   image: '/emo/kkuldaeng/glasses/g12-anboyeo.webp' },
];
// 우리 탭 — 꿀됑+꼼이가 같이 나오는 커플 16종(정지, 글씨 배지). GPT 회의(후보 20 → 16, 순서 = 자주 쓸 것 앞) + 우댕 OK(2026-10-27).
//   원본·회의 원문·지시문·만든 스크립트는 art/couple16 (make_couple.py: 투명 그림 → 배지 webp 320).
export const URI_STICKERS: { word: string; image: string }[] = [
  { word: '꼼모닝',     image: '/emo/uri/01-morning.webp' },   // 한 이불에서 빼꼼, 더듬이가 아침 해
  { word: '잘자',       image: '/emo/uri/02-night.webp' },     // 등 맞대고 동그랗게, 날개 이불
  { word: '사랑해',     image: '/emo/uri/03-love.webp' },      // 하트 풍선 줄이 꿀됑 꼬리에
  { word: '냠냠냠',     image: '/emo/uri/04-mukbang.webp' },   // 한 그릇 먹방, 코에 면 한 가닥
  { word: '찰칵',       image: '/emo/uri/05-selfie.webp' },    // 셀카, 더듬이 끝이 하트
  { word: '조심히 와',  image: '/emo/uri/06-takecare.webp' },  // 목도리 배웅, 끝이 더듬이 방울 귀마개
  { word: '왔어!',      image: '/emo/uri/07-arrived.webp' },   // 급브레이크 데굴
  { word: '괜찮아',     image: '/emo/uri/08-itsok.webp' },     // 볼 기대기, 더듬이도 같이 축
  { word: '수고했어',   image: '/emo/uri/09-goodjob.webp' },   // 뻗은 꿀됑에게 꽃목걸이
  { word: '삐짐',       image: '/emo/uri/10-sulk.webp' },      // 등 돌렸는데 꼬리는 몰래 닿음
  { word: '화해',       image: '/emo/uri/11-makeup.webp' },    // 사과(=사과) 물고 꽃이랑 콩
  { word: '축하해',     image: '/emo/uri/12-congrats.webp' },  // 촛불은 멀쩡, 귀·더듬이만 휙
  { word: '푸데데',     image: '/emo/uri/13-nap.webp' },       // 꿀됑 배 베고 낮잠, 콧방울
  { word: '화이트닝',   image: '/emo/uri/14-whitening.webp' }, // 둘만의 구호 — 반짝 이빨 광선 교차
  { word: '먼지 저리가', image: '/emo/uri/15-dust.webp' },     // 날개 바람에 울상 먼지들 도망
  { word: '데이트',     image: '/emo/uri/16-date.webp' },      // 셰이크 하나에 빨대 둘
  { word: '토닥토닥',   image: '/emo/uri/17-pat.webp' },       // 담요 위 꿀됑이 꼼이 머리 쓰담 — 포차코 토닥토닥 대신(원본 kkom-upgrade/art/batch1, 우댕 「다 OK」 2026-11-28)
  { word: '헹가래',     image: '/emo/uri/18-cheer.webp' },     // 꼼이가 꿀됑을 위로 번쩍, 색종이 — 포차코 헹가래 대신
  { word: '헹가래!',    image: '/emo/uri/19-cheer2.webp' },    // 거꾸로 꿀됑이 꼼이를 번쩍(우댕 「꿀됑이 꼼이 헹가래하는 것도」→「ok」 2026-11-28, 원본 kkom-upgrade/art/batch2)
  { word: '보고파',     image: '/emo/uri/20-miss.webp' },     // 구름 둘 끝에서 서로 바라봄, 하트 실 — 포차코 보고파 대신(글자 없음, 2026-11-29)
  { word: '뽀뽀',       image: '/emo/uri/21-kiss.webp' },     // 꿀됑이 꼼이 볼에 쪽 — 포차코 뽀뽀 대신
  { word: '날아가자',   image: '/emo/uri/22-fly.webp' },      // 하늘 배경 꽉 찬 장면(FULL_STICKERS) — 포차코 날아가자 대신
  // 우리 일상 8 — 글자 없이(같은 날 OK, 원본 kkom-upgrade/art/uri8)
  { word: '산책 가자',  image: '/emo/uri/23-walk.webp' },
  { word: '영화 보자',  image: '/emo/uri/24-movie.webp' },
  { word: '여행 가자',  image: '/emo/uri/25-trip.webp' },
  { word: '드라이브',   image: '/emo/uri/26-drive.webp' },
  { word: '집콕',       image: '/emo/uri/27-home.webp' },
  { word: '백허그',     image: '/emo/uri/28-backhug.webp' },
  { word: '우산 같이',  image: '/emo/uri/29-umbrella.webp' },
  { word: '짠!',        image: '/emo/uri/30-cheers.webp' },
  // 포차코 (하트)·(장미) 영상 대신 — 젠스파크 그림(초록 바탕 → art/genspark/key_green.py 로 투명), 우댕 「넣어」 2026-12-09. 원본 art/genspark/A1
  { word: '하트 꼬옥',  image: '/emo/uri/31-heart.webp' },    // 큰 분홍 하트를 둘이 같이 안기
  { word: '장미',       image: '/emo/uri/32-rose.webp' },     // 꿀됑이 꼼이에게 장미 한 송이
];

// 바구니 비행 큰 장면(하늘 배경 꽉 찬 그림, 22-fly 와 같은 FULL_STICKERS) — 꼼이가 제일 좋아하는 「꿀됑이 바구니 태워 날기」.
//   젠스파크 J줄 19장 중 우댕이 고른 8장(2026-12-09 고르기 페이지). 원본 art/genspark/J/.
//   ⚠️ 한꺼번에 풀지 않고 openOn(KST 아침 6시)에 하나씩 열린다 — lib/stickerRelease, 우댕 「꼼이 매일매일 기쁘게」.
//   꼼톡 서랍 「우리」 탭·검색에만 나온다(편지·다꾸 답장 목록인 URI_STICKERS 에는 안 넣음).
export const FLY_SCENES: { word: string; image: string; openOn: string }[] = [
  { word: '눈길 출근',     image: '/emo/uri/33-fly-snow.webp',    openOn: '2026-12-10' },  // 목도리·보온병, 눈 쌓인 기찻길
  { word: '미세먼지 탈출', image: '/emo/uri/34-fly-dust.webp',    openOn: '2026-12-11' },  // 공기청정기 싣고 맑은 하늘로
  { word: '빗소리 자장가', image: '/emo/uri/35-fly-rain.webp',    openOn: '2026-12-12' },  // 비 오는 밤, 차양 달린 바구니
  { word: '붕어빵 퇴근',   image: '/emo/uri/36-fly-bungeo.webp',  openOn: '2026-12-13' },  // 붕어빵 봉지, 저녁 동네
  // 12/12 우댕 고르기(J 13 1판·11 2판) 「바구니 비행 넣어줘 고른거」 — 14 첫눈 선물은 안 고름.
  { word: '달빛 이불택시', image: '/emo/uri/41-fly-moon.webp',    openOn: '2026-12-14' },  // 초승달 별밤, 이불 덮은 꼼이를 집까지
  { word: '좋은 아침 배달', image: '/emo/uri/42-fly-morning.webp', openOn: '2026-12-15' },  // 해님 인형 안고 아침 구름 위로
  { word: '1200일',        image: '/emo/uri/37-fly-1200.webp',    openOn: '2027-01-09' },  // 케이크·꽃 바구니 — 사귄 지 1200일(시작일=1일)
  { word: '설날 비행',     image: '/emo/uri/38-fly-seol.webp',    openOn: '2027-02-06' },  // 한복·복주머니·떡국 구름 — 설 연휴 첫날
  { word: '벚꽃 출근',     image: '/emo/uri/39-fly-cherry.webp',  openOn: '2027-03-29' },  // 벚꽃길·기찻길
  { word: '봄소풍',        image: '/emo/uri/40-fly-picnic.webp',  openOn: '2027-04-24' },  // 딸기·샌드위치, 꽃밭
];

// 꼼톡 새 이모티콘 9 — 최근 꼼톡에서 자주 치는 말을 그림으로(GPT 회의 art/emo-talk-1217 → 젠스파크 P줄, 원본 art/genspark/P/clean).
//   우댕 「새이모티콘 올려줘. 공고 올리지는 말고」 2026-12-17 — 홈 공지(notices.ts) 없이 조용히. 처음엔 하루 한 장씩이었다가
//   같은 날 우댕 「9장 다열어.」 → 전부 12/17 공개(서랍 탭마다 「새」·점은 하루 동안).
//   tab = 들어갈 꼼톡 서랍 탭(꼼이 혼자 = 말티푸, 꿀됑 혼자 = 꿀됑, 둘이 = 우리). 글자 없음.
//   편지 큰 이모티콘·꼼이어리 답장 목록에는 dailyReleased(tab) 로 열린 것만 붙인다(우댕 12/17 「편지랑 다꾸에도 넣어줘」).
export const DAILY_STICKERS: { tab: 'maltipoo' | 'kkul' | 'uri'; word: string; image: string; openOn: string }[] = [
  { tab: 'uri',      word: '내 강아지',   image: '/emo/uri/44-mydoggy.webp',       openOn: '2026-12-17' }, // 꿀됑이 꼼이를 머리 위로 번쩍, 자랑하듯 ^^
  { tab: 'maltipoo', word: '다녀올게',    image: '/emo/sai/goodbye.webp',          openOn: '2026-12-17' }, // 가방 메고 문 밖으로 달려가며 뒤돌아 손 흔듦
  { tab: 'kkul',     word: '꺄',          image: '/emo/kkuldaeng/31-kya.webp',     openOn: '2026-12-17' }, // > < 눈, 빨간 볼 누르고 발 동동
  { tab: 'maltipoo', word: '우와',        image: '/emo/sai/wow.webp',              openOn: '2026-12-17' }, // 뒤로 폴짝, 두 앞발 번쩍, 입 O, 큰 별빛
  { tab: 'uri',      word: '똑댕이',      image: '/emo/uri/45-ttokdaeng.webp',     openOn: '2026-12-17' }, // 꼼이가 꿀됑 머리에 왕관, 전구 반짝
  { tab: 'kkul',     word: '다녀와',      image: '/emo/kkuldaeng/30-seeyou.webp',  openOn: '2026-12-17' }, // 문 앞에서 두 앞발 흔들어 배웅, 하트가 날아감
  { tab: 'maltipoo', word: '맛있게 먹어', image: '/emo/sai/eatwell.webp',          openOn: '2026-12-17' }, // 김이 하트로 피는 큰 밥그릇을 안고 웃음
  { tab: 'kkul',     word: '부끄',        image: '/emo/kkuldaeng/32-shy.webp',     openOn: '2026-12-17' }, // 얼굴 가리고 한 눈 빼꼼, 발끝으로 바닥에 동그라미
  { tab: 'uri',      word: '걱정마',      image: '/emo/uri/43-noworry.webp',       openOn: '2026-12-17' }, // 꿀됑이 부채로 꼼이 머리 위 걱정 구름을 날려 보냄
];

/** 하루씩 여는 새 이모티콘 중 이미 열린 것 — 편지 큰 이모티콘·꼼이어리 답장 목록 끝에 붙인다(그쪽엔 날짜 장치가 없다).
 *  편지 id 는 '팩/파일이름' 이라 나중에 SAI/KKUL/URI_STICKERS 로 옮겨도 그대로다. 목록은 앱을 켤 때 한 번 센다. */
export function dailyReleased(tab: 'maltipoo' | 'kkul' | 'uri'): { word: string; image: string }[] {
  return DAILY_STICKERS.filter((s) => s.tab === tab && isReleased(s.openOn)).map(({ word, image }) => ({ word, image }));
}

// 겨울 탭 — 크리스마스 8 + 겨울 일상 8 + 연말 인사 4 + 새해 4(꿀됑·꼼이). 우댕 「크리스마스 그림 다 OK」「겨울·연말도 다 OK, 꼼톡에 넣어줘」 2026-11-29.
//   원본 kkom-upgrade/art/{xmas8,winter8,ye8}, 만드는 스크립트 art/winter-pack.py. ⚠️ 파일 이름 = 편지 이모티콘 id 라 바꾸지 말 것.
export const WINTER_STICKERS: { word: string; image: string }[] = [
  { word: '메리크리스마스', image: '/emo/winter/w01-merry.webp' },
  { word: '산타 왔다', image: '/emo/winter/w02-santa.webp' },
  { word: '루돌프', image: '/emo/winter/w03-rudolph.webp' },
  { word: '선물이야', image: '/emo/winter/w04-gift.webp' },
  { word: '눈사람', image: '/emo/winter/w05-snowman.webp' },
  { word: '눈싸움!', image: '/emo/winter/w06-snowball.webp' },
  { word: '따뜻해', image: '/emo/winter/w07-cocoa.webp' },
  { word: '징글벨', image: '/emo/winter/w08-carol.webp' },
  { word: '추워', image: '/emo/winter/w09-cold.webp' },
  { word: '붕어빵', image: '/emo/winter/w10-bungeo.webp' },
  { word: '반띵', image: '/emo/winter/w11-goguma.webp' },
  { word: '핫팩 줄게', image: '/emo/winter/w12-hotpack.webp' },
  { word: '첫눈!', image: '/emo/winter/w13-firstsnow.webp' },
  { word: '손잡자', image: '/emo/winter/w14-mittens.webp' },
  { word: '빵빵', image: '/emo/winter/w15-padding.webp' },
  { word: '이불 밖 위험', image: '/emo/winter/w16-blanket.webp' },
  { word: '올해도 고마워', image: '/emo/winter/w17-thanks.webp' },
  { word: '내년에도 함께', image: '/emo/winter/w18-nextyear.webp' },
  { word: '해피뉴이어', image: '/emo/winter/w19-fireworks.webp' },
  { word: '송년회', image: '/emo/winter/w20-party.webp' },
  // 새해 4(같은 날 OK, 원본 kkom-upgrade/art/ny8)
  { word: '새해 복 많이', image: '/emo/winter/w21-bow.webp' },
  { word: '떡국', image: '/emo/winter/w22-tteokguk.webp' },
  { word: '해돋이', image: '/emo/winter/w23-sunrise.webp' },
  { word: '복 받아', image: '/emo/winter/w24-luck.webp' },
];

// 사이 탭 — 사이담 말티푸 '사이' 팩(하루에 제일 많이 하는 말). 글자가 그림 안에 들어있음.
// 순서는 사이담 EMOTICONS(setId=SAI) 정의 순서 그대로(우댕 지시 "순서도 그대로").
export const SAI_STICKERS: { word: string; image: string }[] = [
  { word: '맛점', image: '/emo/sai/lunch.webp' },
  { word: 'ㅋㅋㅋ', image: '/emo/sai/kkk.webp' },
  { word: '뭐해?', image: '/emo/sai/what.webp' },
  { word: '굿모닝', image: '/emo/sai/goodmorning.webp' },
  { word: '출근중', image: '/emo/sai/towork.webp' },
  { word: '배고파', image: '/emo/sai/hungry.webp' },
  { word: '졸려', image: '/emo/sai/sleepy.webp' },
  { word: '도착!', image: '/emo/sai/arrival.webp' },
  { word: '미안', image: '/emo/sai/apple.webp' },
  { word: '배불러', image: '/emo/sai/full.webp?v=2' },
  { word: '심심해', image: '/emo/sai/simsim.webp' },
  { word: '헐', image: '/emo/sai/hul.webp' },
  { word: 'ㄴㄴ', image: '/emo/sai/nono.webp' },
  { word: '가는중', image: '/emo/sai/ontheway.webp' },
  { word: '굿밤', image: '/emo/sai/goodnight.webp' },
  { word: '바빠', image: '/emo/sai/busy.webp' },
  { word: '헤헤', image: '/emo/sai/hehe.webp' },   // 꼼이 말버릇 헤헤(73번, 전부 꼼이) — A안: 두 앞발로 입 가리고 눈웃음(우댕 OK 2026-10-19)
  { word: '약속!', image: '/emo/sai/yaksok.webp' }, // 하트 카드에 발바닥 도장 — 글 속 (약속)과 같은 그림(art/yaksok)
  { word: '꼼돌아', image: '/emo/sai/kkomdol.webp' }, // 꼼이가 우댕을 부름 — 꿀됑 「꼼슌아」를 좌우로 뒤집은 짝(art/kkom-call A안, 우댕 OK 2026-10-30)
  { word: '추워', image: '/emo/sai/cold.webp' },   // 웅크려 떠는 꼼이(파란 반다나) — 사이담 sai_cold 그림 그대로(우댕 「사이담에 있는 추워, 꼼모닝에도」 2026-11-10)
  // 옆머리에 분홍 앞머리 찍찍이 붙인 채 아무렇지 않게 지하철 손잡이 — 장면 카드(배경 있는 둥근 320, 글자 없음).
  //   Codex 그림, 원본 art/kkomi-subway(scene-v2 — 찍찍이 반 길이로 왼쪽 귀 위, 리본은 오른쪽 귀). 우댕 「올려」→ 이모티콘 서랍 2026-11-23
  { word: '출근길', image: '/emo/sai/velcro-subway.webp' },
  // 포차코 꼼이 팩 대신 새로(그림만으로 읽히게 과장 동작·소품, 원본 kkom-upgrade/art/batch1, 우댕 「다 OK」 2026-11-28)
  { word: '얍', image: '/emo/sai/yap.webp' },           // 수박 크게 한 입(포차코 「얍」 78번 씀)
  { word: '치카치카', image: '/emo/sai/chicca.webp' },  // 분홍 칫솔·컵
  { word: '푸데데', image: '/emo/sai/pudede.webp' },    // 잠옷·고깔모자 하품, 베개
  { word: '인싸강아지', image: '/emo/sai/insa.webp' },  // 선글라스·가방 메고 당당히, 하트
  // 미세먼지·쓰담쓰담 — 글자 없이 그림만(우댕 「미세먼지 3장이랑 쓰담쓰담도 OK」 2026-11-29, 원본 kkom-upgrade/art/ye8, art/plain_sticker.py)
  { word: '마스크 챙겨', image: '/emo/sai/air-mask.webp' },   // 마스크 쓰고 엄지, 울상 먼지들 도망
  { word: '공기 좋아', image: '/emo/sai/air-clear.webp' },    // 파란 하늘 아래 크게 숨 들이쉬기
  { word: '쓰담쓰담', image: '/emo/sai/pat.webp' },           // 머리 내밀며 쓰다듬어 달라고
  // 포차코 대신 — 글자 없이(우댕 「포차코 대신 8장도 OK, 꼼톡에 넣어줘」 2026-11-29, 원본 kkom-upgrade/art/chat8)
  { word: '달려가는 중', image: '/emo/sai/run.webp' },       // 귀 날리며 달려옴, 먼지
  // 손거울·볼터치, 리본. ?v=2 — 왼쪽 앞발이 둘로 그려져 「손이 하나 더」(우댕 2026-12-02) → 앞발 둘로 다시 그림(art/kkomi-makeup)
  { word: '꾸미는 중', image: '/emo/sai/makeup.webp?v=2' },
  { word: '야호!', image: '/emo/sai/yaho.webp' },            // 펄쩍, 색종이
  // 꼼이 일상 7 — 글자 없이(같은 날 OK, 원본 kkom-upgrade/art/kkom8 — 그 안 쓰담쓰담은 어색해 다시 그린 ye8 판을 위에 씀)
  { word: '사랑해', image: '/emo/sai/d-love.webp' },
  { word: '고마워', image: '/emo/sai/d-thanks.webp' },
  { word: '보고싶어', image: '/emo/sai/d-miss.webp' },
  { word: '아파', image: '/emo/sai/d-sick.webp' },
  { word: '오케이', image: '/emo/sai/d-ok.webp' },
  { word: '기다릴게', image: '/emo/sai/d-wait.webp' },
  { word: '최고야', image: '/emo/sai/d-best.webp' },
  // 분홍 내복 꼼이 — 꼼이는 분홍 내복 입으면 우댕 앞에서 부끄러워하고, 우댕은 귀엽다고 쫓아다닌다(우댕 2026-12-02).
  //   연분홍 민무늬 내복(우댕이 보여 준 아동 내복 사진처럼) · 들켰다 → 추격전 → 잡았다. GPT 회의·원본 art/kkomi-naebok(clean-d), 글자 없이.
  { word: '보지 마!', image: '/emo/sai/naebok-caught.webp' },  // 웅크려 두 앞발로 얼굴 가렸는데 눈 하나 빼꼼, 땀
  { word: '귀여워!!', image: '/emo/sai/naebok-chase.webp' },   // 얼굴 가리고 도망가는 꼼이, 하트 띄우고 쫓는 꿀됑
  { word: '잡았다!', image: '/emo/sai/naebok-gotcha.webp' },   // 꿀됑 백허그, 꼼이 얼굴 가리고 김 폴폴
  // 슈퍼꼼이 — 꿀됑 「구해줄게」(27)의 짝, 빨간 망토 세트. GPT 아이디어 4개 중 A·C(우댕 「A랑 C 둘 다 넣어」 2026-12-15, 원본 art/kkomi-super), 글자 없이.
  { word: '슈퍼꼼이', image: '/emo/sai/super-fly.webp' },        // 망토 휘날리며 앞발 뻗고 날아감
  { word: '내가 구해줄게', image: '/emo/sai/super-rescue.webp' }, // 작은 꿀됑을 안고 달려감(꿀됑 구해줄게를 거꾸로)
];

// 꽉이 탭 — 사이담 오리 「꽉이」 12종 그대로(우댕 2026-11-19 「꽉이 이모티콘도 전부 우리걸로 가져다 줘」).
//   그림은 사이담 public/emo/kkwagi 를 복사. 순서·이름은 사이담 EMOTICONS(dk_) 정의 그대로. 파일 이름은 바꾸지 말 것(꼼톡·편지가 주소로 저장).
export const KKWAGI_STICKERS: { word: string; image: string }[] = [
  { word: '기억해',     image: '/emo/kkwagi/remember.webp' },
  { word: '알겠오',     image: '/emo/kkwagi/ok.webp' },
  { word: '오리와',     image: '/emo/kkwagi/come.webp' },
  { word: '할 수 있다', image: '/emo/kkwagi/cando.webp' },
  { word: '납작',       image: '/emo/kkwagi/flat.webp' },
  { word: '굿럭',       image: '/emo/kkwagi/luck.webp' },
  { word: '완전무장',   image: '/emo/kkwagi/padding.webp' },
  { word: '준비중',     image: '/emo/kkwagi/ready.webp' },
  { word: '붕어빵',     image: '/emo/kkwagi/bungeo.webp' },
  { word: '잘자',       image: '/emo/kkwagi/night.webp' },
  { word: '가는 중',    image: '/emo/kkwagi/otw.webp' },
  { word: '밥도둑',     image: '/emo/kkwagi/thief.webp' },
];
