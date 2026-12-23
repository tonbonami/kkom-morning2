import ActivityKit
import Foundation

// Live Activity 데이터 정의 — ⚠️ 앱 타깃 + 위젯확장 타깃 둘 다에 멤버여야 함(안 그러면 렌더 안 됨).
// 제미나이 시안(대기질·기온 헤드라인) 형태. online/agoText/dday/skyEmoji는 파이프라인에서 미리 계산해 넣음.
struct KkomActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var partnerName: String
        var online: Bool
        var agoText: String
        var dday: String            // "D+1044"
        var airGrade: String?
        var airLoc: String?
        var pm10: Int?
        var pm25: Int?
        var temp: Int?
        var skyEmoji: String
        var rainEmoji: String?
        var partnerMood: String?
        var doodle: String?
        var doodleFrom: String?
        var doodleAt: Double?
        var giftIds: [String]?
        var giftFrom: String?
        var giftMsg: String?
        var airBetterUntil: Double?
        // 아침 7:10·저녁 5:50 날씨 칸(우댕 11/30 시안 「이대로 하자») — 서버 lib/morningBrief.ts weatherCard 가 채운다.
        //   기본값 nil 이라 옛 서버·옛 푸시와도 그대로 맞는다(없으면 안 그림). wxUntil(ms) 지나면 안 그림.
        var wxMain: String? = nil      // 굵게: 「낮 17°」 / 「오후 3시부터 비 70%」
        var wxSub: String? = nil       // 「오후 3시 · 비 소식 없음」
        var wxLoc: String? = nil       // 「호평동」 / 「호평동 · 낮 8°」(airLoc 자리를 대신)
        var wxScene: String? = nil     // clear | rain | mask
        var wxCaption: String? = nil   // 그림 아래 한 줄
        var wxUntil: Double? = nil
        // 슈퍼 꿀됑 미션(우댕 폰에만, 12/15 「잠금화면에도 뜨게… 꿀됑이는 깜빡하면 안되니까」) — 서버 lib/errandLive.server.ts 가 채운다.
        //   msnLeft > 0 이면 앱을 열어도 칸을 끄지 않는다(LiveActivityBridge.endOnAppOpen). 옛 서버·옛 빌드와는 기본값 nil 로 맞는다.
        var msnLeft: Int? = nil        // 남은 미션 수
        var msnDone: Int? = nil        // 오늘 끝낸 수
        var msnTitle: String? = nil    // 가장 급한 미션 제목
        var msnDue: String? = nil      // 「오늘 안에」「오후 6:00까지」「기한 지남 · …」
        // 꼼TX 아침 열차 칸(우댕 12/24 「잠금화면에도 실시간 열차」 → 시안 A안 「큰 숫자 + 작은 노선 띠」) — 서버 lib/commuteTrainLive.server.ts 가 채운다.
        //   두 폰 다(꼼이 = 탈 열차, 우댕 = 「꼼이 열차가 오고 있어요」, 단추 없음). trUntil(ms) 지나면 안 그림. 있으면 다른 칸보다 앞선다.
        // 꼼TX 아침 열차 칸(우댕 12/24 A안 + 듀엣 검수 반영) — 서버 lib/commuteTrainLive 가 채운다
        var trTitle: String? = nil     // 「꼼TX · 7:35 열차」 · 늦으면 「꼼TX · 7:35 → 7:38」 · 우댕 「꼼이가 탈 열차가 오고 있어요」
        var trBig: String? = nil       // 「4정거장 전」「곧 들어와요」「열차가 왔어요」「열차가 떠났어요」 · 위치 없으면 「7:35 예정」
        var trMin: Int? = nil          // 「약 11분 뒤」 — 역에 닿았거나 위치가 없으면 nil
        var trStops: Int? = nil        // 앞으로 설 역 수(내 역 포함) — 위치가 없으면 nil
        var trStations: [String]? = nil // 띠에 놓을 역(열차가 오는 쪽 → 내 역, 내 역이 끝)
        var trMy: Int? = nil           // 띠에서 내 역 번호
        var trPos: Double? = nil       // 띠에서 열차 자리(역 번호, 소수) — 띠보다 멀면 음수
        var trDetail: String? = nil    // 「7:17 청평역 떠남」 · 「아직 열차 소식 없음」
        var trNote: String? = nil      // 「7:20에 나가요」「지금 나가요」「집이면 다음 7:58」 · 우댕 「꼼이는 7:35 열차」
        var trTone: String? = nil      // 아래 오른쪽 말: ok | go(지금 나가요, 앰버 바탕)
        var trLate: Bool? = nil        // 늦음 — 맨 위 줄을 앰버로
        var trDep: String? = nil       // 「7:35」 — 소식이 끊기면 큰 글씨 「7:35 예정」
        var trAt: Double? = nil        // 마지막으로 열차 위치를 받은 시각(ms) — 끊기면 「7:31 뒤로 열차 소식 없음」
        var trUntil: Double? = nil
    }
}
