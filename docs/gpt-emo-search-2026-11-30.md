## 총평

가장 큰 반대는 두 가지입니다. 첫째, 현행에는 입력칸 위 “추천 줄”이 없고 추천 1위 한 장이 이모티콘 버튼으로 표시될 뿐입니다. 6~8장 줄을 새로 만들면 대화를 가려 이미 폐기한 UI를 되살리게 됩니다.  
둘째, “그림 카드 한 표”는 맞지만 검색어·입력 추천어·짝 답장 관계를 같은 태그로 합치면 안 됩니다. 한 파일 안에서 `searchTerms`, `triggerTerms`, `pairGroup`을 분리해야 합니다.  
서랍은 (a)가 낫지만, 기존 팩 안에 소제목까지 넣는 것은 분류법을 이중으로 만들어 오히려 복잡합니다. `최근 → 상황 → 기존 팩`만 추가하고 기존 팩은 조용히 재정렬하는 안을 권합니다.

## 1. 서랍 구조

판단: **(a)의 단순화 버전**입니다.

추천 구조:

`🔍 찾기 | 최근·자주 | 상황 | 기존 캐릭터·팩 탭`

- `상황`은 고정된 가상 탭입니다. `CHAT_PACKS`에 실제 팩처럼 넣지 말고 `최근·자주`처럼 별도로 두세요.
- 상황 안에서만 분류 칩을 사용합니다.
- 기존 팩은 주분류 순으로 한 번 재정렬하되 소제목은 넣지 않습니다. 작은 서랍에서 소제목은 그림 영역을 줄이고, 사용자가 `상황→칩`과 `팩→소제목` 두 구조를 배워야 합니다.
- (b)는 팩 위치 기억을 깨고 같은 그림의 위치가 여러 상황에 중복됩니다.
- (c)는 검색할 단어를 떠올리지 못하는 문제를 해결하지 못합니다.

카카오는 공식적으로 팩을 없애기보다 입력 자동 추천과 `고마워·미안해·배고파·퇴근·잘자` 같은 감정·상황별 모아보기를 함께 제공한다고 설명합니다. LINE도 대표 아이콘 기준 팩, 순서 변경, 즐겨찾기, 자동 추천을 함께 둡니다. 즉 익숙한 모델은 “팩을 유지하고 보조 탐색을 추가”하는 쪽입니다. 다만 최신 카카오톡의 정확한 서랍 배치까지 공식 자료로 확인한 것은 아닙니다. [카카오 설명](https://www.kakaocorp.com/page/detail/9556), [LINE 공식 도움말](https://help.line.me/line/?contentId=20000182&lang=ko)

현행 탭·내 캐릭터 우선 구조는 [emoPrefs.ts:45](/Users/mydang/Claude_Code/Kkom-Morning/src/lib/emoPrefs.ts:45), 실제 탭 조립은 [ChatPanel.tsx:1013](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:1013)입니다.

## 2. 분류 체계 최종안

그림 하나에 **주분류 1개, 보조분류 최대 1개**를 허용하세요. 팩 안 위치는 주분류로만 결정하고, 상황 탭과 검색에서는 둘 다 사용합니다.

| 분류 | 정의 | 예시 # |
|---|---|---|
| 인사·안부 | 인사, 도착, 상대 상태 확인 | #1, #34, #194 |
| 아침·밤 | 기상, 아침 인사, 취침 | #2, #41, #190 |
| 사랑·스킨십 | 애정, 포옹, 입맞춤 | #4, #125, #216 |
| 기분·표정 | 현재 감정이나 몸 상태 | #73, #98, #111 |
| 대답·리액션 | 긍정·부정·놀람·웃음·확인 | #69, #140, #181 |
| 고마워·미안 | 감사, 사과, 화해 | #6, #35, #199 |
| 응원·축하 | 격려, 칭찬, 성취 축하 | #22, #57, #200 |
| 밥·생활 | 식사, 씻기, 집안 일상 | #27, #49, #156 |
| 일·이동 | 출퇴근, 업무, 이동수단 | #31, #154, #214 |
| 데이트·함께 | 둘이 놀기, 외출, 여가 | #204, #211, #212 |
| 날씨·계절 | 비·눈·추위·명절·계절 | #21, #46, #231 |
| 둘만의 말 | 실제 반복 사용하는 커플 고유어 | #50, #173, #206 |

390px에서는 12개 칩을 한 줄 가로 스크롤로 두면 뒤쪽 분류가 묻힙니다. 첫 화면에 자주 쓰는 6개와 `전체`를 보이고, `더보기`로 2행을 여는 편이 낫습니다.

## 3. 같은 말 여러 장

한 장으로 묶는 것은 반대입니다. 캐릭터, 둘이 함께 나오는지, 정지·움짤인지도 선택 의미입니다.

바로 쓸 규칙:

- `사랑해`처럼 정확히 검색하면 6장을 모두 표시합니다.
- 상황 칩을 둘러볼 때는 첫 12장 안에서 같은 의미를 최대 2장만 보여 다양성을 확보합니다.
- 나머지는 삭제하지 않고 뒤에 계속 표시합니다.
- 순위는 `의미 정확도 → 내 캐릭터 → 즐겨찾기·최근 사용 → 고정 순서`입니다.
- “사랑해 4개 더” 같은 접힌 묶음은 현재 250장 규모에서는 탭만 늘립니다. 우선 넣지 마세요.

## 4. 추천 규칙

대표어/검색어 두 층만으로는 부족합니다. 다음 세 층이 필요합니다.

```ts
StickerMeta {
  mode, key, image,          // 기존 값 보존
  scene, primaryCategory, secondaryCategory,
  searchTerms,              // 넓은 서랍 찾기
  conceptIds,               // 엄격한 입력 추천
  pairGroup?                // 짝 답장 전용
}
```

현행 추천 결과는 최대 12개를 계산하지만([ChatPanel.tsx:443](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:443)), 화면에는 1위 한 장만 입력 버튼으로 표시합니다([ChatPanel.tsx:1709](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:1709), [ChatPanel.tsx:2618](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:2618)). 이 구조를 유지하세요.

| 층 | 무엇으로 맞추나 | 점수·문턱 | 최대 개수 |
|---|---|---:|---:|
| 입력 추천 단추 | 문맥 규칙 정확 일치 | 120 / 문턱 95 | 화면 1장 |
| 입력 추천 단추 | 대표어 정확 | 110 | 화면 1장 |
| 입력 추천 단추 | 대표어 2음절 이상 접두·자모 | 95 | 화면 1장 |
| 엄격 추천 영역 | 위 결과의 같은 뜻 그림 | 같은 의미 등급 안에서 정렬 | 서랍 상단 6장 |
| 서랍 찾기 | 이름 정확 120, 대표어 110 | 문턱 60 | 전체 최대 48장 |
| 서랍 찾기 | 물건·직접 장면 95, 추론 상황 85 |  |  |
| 서랍 찾기 | 2음절 이상 접두 75, 중간 포함 60 |  |  |
| 상황 탐색 | 분류 일치 55 | 검색 결과 뒤 확장 | 칩별 전체 |

`SUGGEST_RULES`는 없애지 말고 10~20개의 **다단어 문맥 보정**만 남기세요. 일반 동의어는 `triggerTerms`로 옮깁니다. 지금은 전체 문장을 처리하는 것처럼 보이지만 실제 호출에서 `lastWord`만 넘깁니다([ChatPanel.tsx:1035](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:1035)). 문맥을 살리려면 `draft`와 `lastWord`를 별도 인자로 받아야 합니다.

`약속` 규칙:

- `약속`, `약속해`, `꼭 지킬게` → 도장·손가락 약속만 추천.
- `친구 약속`, `저녁 약속`, `약속 장소`, `약속 있어` → 만남·데이트.
- 서랍 검색에서는 양쪽을 허용하되 직접 “약속” 그림이 먼저입니다.

## 5. 넓이와 정확도

- 한 음절은 접두·부분 일치를 금지합니다. `차`가 `차가워`에 걸리면 안 됩니다.
- `차`처럼 필요한 한 음절은 수동 허용 목록에서 **정확히 `차`라고 입력했을 때만** 자동차 결과를 냅니다.
- 물건어·배경어는 서랍 찾기에만 사용합니다. 입력 추천으로 올리지 않습니다.
- 그림에 직접 보이는 `자동차`는 95점, 추론인 `여행`은 85점처럼 차등을 둡니다.
- 두 단어 검색은 토큰별로 계산합니다. `자동차 여행`이면 한 토큰은 직접 일치 90점 이상, 나머지도 60점 이상이어야 통과시키세요.
- 초성 한 글자는 현행 수동 단축키만 유지합니다([ChatPanel.tsx:421](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:421)). 새 검색 태그 전체에 초성 한 글자를 적용하면 오탐이 폭증합니다.
- 즐겨찾기·빈도·내 캐릭터 가산점은 관련성 등급을 뒤집지 말고 같은 등급의 동점 정렬에만 사용하세요. 현재는 관련성 점수에 바로 더합니다([ChatPanel.tsx:454](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:454)).

## 6. 피클에게 맡길 일

두 편으로 나누는 게 맞습니다.

1차, 태그 보완:

- 전체가 아니라 다의어·장면형·기존 실패 후보 40~60장.
- 이름과 기존 태그를 가리고 무작위로 제시.
- `처음 떠오르는 검색어 3개`, `보낼 상황 1개`, `그림에 직접 보임/추론함`만 기록.
- 10~20개를 억지로 쓰게 하지 마세요. 태그 수만 늘고 오탐이 생깁니다.

2차, 사용성 시험:

- 정확어·동의어·물건·상황·다의어·결과 없음 20개 과제.
- `입력어 / 첫 관련 그림 순위 / 15초 내 성공 / 검색어 수정 횟수 / 누른 횟수 / 막힌 화면 문구`만 기록.
- 고친 뒤 동일 과제로 재시험합니다.

맡기지 말 일:

- 최종 분류와 점수 결정
- 250장 전체 최종 태깅
- 취향을 오류로 판정
- 원인 추정과 최종 합격 판정
- 실제 아이폰 키보드 가림·터치 크기·애니메이션 성능 판정

시연 모드는 포차코를 빼므로 실제 검색보다 쉬워집니다. 피클 시험과 별도로 전체 색인을 대상으로 자동 회귀 질의 60~80개가 필요합니다.

## 7. 빠뜨린 위험

- `pairCandidates`는 같은 `INTENTS`에 들어 있는 그림을 짝으로 묶습니다([ChatPanel.tsx:548](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:548)). 넓은 검색 태그를 재사용하면 짝 답장이 오염됩니다.
- 최근·자주·즐겨찾기는 `mode:key`와 이미지 주소를 저장합니다([ChatPanel.tsx:519](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:519), [ChatPanel.tsx:979](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:979)). 새 상황 탭에서도 원래 `mode/key/image`로 기록해야 합니다.
- 숨긴 팩 필터도 원래 mode로 적용해야 합니다([ChatPanel.tsx:963](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:963)).
- `rain` intent id가 두 번 선언돼 뒤 항목이 Map에서 앞 항목을 덮습니다([ChatPanel.tsx:357](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:357), [ChatPanel.tsx:416](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:416)). 중복 ID·별칭 충돌 검사가 필요합니다.
- `자동차 여행` 같은 다단어 검색은 현재 공백을 제거해 하나의 문자열로 만듭니다([hangulMatch.ts:22](/Users/mydang/Claude_Code/Kkom-Morning/src/lib/hangulMatch.ts:22)).
- 5천여 태그 비교는 성능 문제가 아닙니다. 사전 정규화하면 충분합니다. 실제 위험은 상황 탭에서 250개 이미지 DOM을 한 번에 그리는 것입니다. 칩별 지연 렌더가 필요합니다.
- 검색 회귀 테스트가 없습니다. 최소 `expectedTop1 / allowedTop6 / mustNotAppear`를 두고 `약속→인싸강아지 금지`, `차→차가워 금지`, `잘자→아침 금지`, `헐→달려가는 중 금지`를 고정해야 합니다.

## 제 조사 중 틀린 것

- 실제 한 사람의 서랍은 **262장이 아니라 250장**입니다. `기분`은 24장을 동시에 담지 않고 로그인한 사람의 12장만 렌더합니다([moods.ts:15](/Users/mydang/Claude_Code/Kkom-Morning/src/lib/moods.ts:15), [ChatPanel.tsx:1653](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:1653)).
- 입력칸 위 추천 줄은 없습니다. 12개는 내부 후보 수이고 화면에는 추천 1위 버튼만 나옵니다.
- 추천과 검색은 완전히 같은 엔진이 아닙니다. 검색은 이름·중간 포함을 먼저 계산한 뒤 `computeSuggestions` 결과를 추가합니다([ChatPanel.tsx:582](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:582)).
- `약속` 두 묶음은 매칭 등급은 100으로 같지만 최종 점수는 `yaksok`에 `pop:3`이 있어 동일하지 않습니다. 인싸강아지가 제거되지 않는다는 원인 자체는 맞습니다([ChatPanel.tsx:342](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:342), [ChatPanel.tsx:395](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:395)).
- “팩 안은 전부 만든 순서”도 정확하지 않습니다. 일부는 원본 팩 순서이고, `우리` 팩은 자주 쓸 순서로 의도적으로 정렬돼 있습니다([stickerPacks.ts:179](/Users/mydang/Claude_Code/Kkom-Morning/src/lib/stickerPacks.ts:179)).
- 별도 현행 버그가 있습니다. 통합 검색의 `기분` 12장은 우댕 그림으로 고정 색인돼 꼼이가 검색하면 꿀됑 그림이 나갈 수 있습니다([ChatPanel.tsx:527](/Users/mydang/Claude_Code/Kkom-Morning/src/components/ChatPanel.tsx:527)). 또한 꼼이의 `OWN_PACKS`에 정지 말티푸 팩이 빠져 있어 “내 캐릭터 먼저” 설명과 실제 순위가 다릅니다([emoPrefs.ts:61](/Users/mydang/Claude_Code/Kkom-Morning/src/lib/emoPrefs.ts:61)).

코드는 수정하지 않았습니다.