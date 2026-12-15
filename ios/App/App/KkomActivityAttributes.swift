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
    }
}
