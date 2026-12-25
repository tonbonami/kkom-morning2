import Foundation
import Capacitor
import SwiftUI
#if canImport(ActivityKit)
import ActivityKit
#endif

// Live Activity 수명 관리 — 서버가 새 일에만 원격 시작·갱신하고, 앱을 열면 즉시 끝낸다.
// 푸시토큰은 RTDB liveActivityTokens/{userKey}에 저장한다.
final class LiveActivityManager {
    static let shared = LiveActivityManager()
    private let APP_GROUP = "group.com.tonbonami.kkommorning"

    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    private var current: Activity<KkomActivityAttributes>? {
        get { _current as? Activity<KkomActivityAttributes> }
        set { _current = newValue }
    }
    private var _current: Any?
    private var tokenTask: Task<Void, Never>?
    private var activityStateTask: Task<Void, Never>?
    private var activityUpdatesTask: Task<Void, Never>?
    private var pushToStartTask: Task<Void, Never>?
    private var currentStartedAt = Date()
    // 서버에 닿을 때까지 기억하는 칸 주소 둘(전부 메인에서 만진다)
    private var startToken: String?
    private var startSaved = false
    private var updateToken: (hex: String, startedAt: Date)?
    private var updateSaved = false
    private var endingOnOpen = false

    func startObservers() {
        guard Thread.isMainThread else { DispatchQueue.main.async { self.startObservers() }; return }
        guard #available(iOS 16.2, *) else { return }
        guard activityUpdatesTask == nil else { return }
        activityUpdatesTask = Task { [weak self] in
            for await activity in Activity<KkomActivityAttributes>.activityUpdates {
                guard let self = self else { return }
                await MainActor.run {
                    self.current = activity
                    self.rememberStartedAt(activity)
                    self.observeToken(activity)
                    self.observeState(activity)
                }
                for extra in Activity<KkomActivityAttributes>.activities where extra.id != activity.id {
                    await extra.end(nil, dismissalPolicy: .immediate)
                }
            }
        }
        if #available(iOS 17.2, *) {
            pushToStartTask = Task { [weak self] in
                for await data in Activity<KkomActivityAttributes>.pushToStartTokenUpdates {
                    let hex = data.map { String(format: "%02x", $0) }.joined()
                    await MainActor.run { self?.startToken = hex; self?.startSaved = false; self?.uploadTokens() }
                }
            }
        }
    }

    func refreshTokenOwner() {
        DispatchQueue.main.async { self.startSaved = false; self.uploadTokens() }
        reportCaps()   // 웹이 로그인 뒤 매 실행마다 register 를 부른다 → 사용자 키가 정해진 뒤 한 번씩
    }

    @available(iOS 16.2, *)
    private func rememberStartedAt(_ activity: Activity<KkomActivityAttributes>) {
        let key = "liveActivityStartedAt.\(activity.id)"
        let defaults = UserDefaults(suiteName: APP_GROUP)
        let saved = defaults?.double(forKey: key) ?? 0
        if saved > 0 {
            currentStartedAt = Date(timeIntervalSince1970: saved / 1000)
        } else {
            currentStartedAt = Date()
            defaults?.set(currentStartedAt.timeIntervalSince1970 * 1000, forKey: key)
        }
    }

    // 2026-11-29부터 평소에는 칸을 만들지 않는다. 원격 이벤트만 시작하므로 이 함수는 더 이상 호출하지 않는다.
    func upsert(from d: [String: Any]) {
        guard #available(iOS 16.2, *) else { return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }

        // 파생값 계산(online/agoText/dday/skyEmoji) — 제미나이 ContentState 형태에 맞춤
        let partnerActive = d["partnerActive"] as? Bool ?? false
        let lastSeen = (d["partnerLastSeenMs"] as? Double) ?? 0
        let serverMs = (d["snapshotServerMs"] as? Double) ?? 0
        let deviceMs = (d["snapshotDeviceMs"] as? Double) ?? 0
        let serverNow = serverMs + (Date().timeIntervalSince1970 * 1000 - deviceMs)
        let online = partnerActive && lastSeen > 0 && (serverNow - lastSeen < 90_000)

        startObservers()
        if current?.activityState == .ended || current?.activityState == .dismissed {
            tokenTask?.cancel()
            current = nil
        }
        let previous = current?.content.state
        let nowMs = Date().timeIntervalSince1970 * 1000
        let keepDoodle = (previous?.doodleAt ?? 0) > nowMs - 12 * 60 * 60 * 1000
        let snapshotGiftIds = d["giftIds"] as? [String]
        let giftIds = snapshotGiftIds.map { $0.isEmpty ? nil : Array($0.suffix(3)) } ?? previous?.giftIds
        let state = KkomActivityAttributes.ContentState(
            partnerName: d["partnerName"] as? String ?? "",
            online: online,
            agoText: online ? "지금 함께" : Self.agoText(lastSeen, serverNow),
            dday: Self.ddayText(d["ddayDate"] as? String ?? "2023-09-28", serverNow),
            airGrade: d["airGrade"] as? String,
            airLoc: d["airLoc"] as? String,
            pm10: d["airPm10"] as? Int,
            pm25: d["airPm25"] as? Int,
            temp: d["weatherTemp"] as? Int,
            skyEmoji: Self.skyEmoji(d["weatherSky"] as? String),
            rainEmoji: d["rainEmoji"] as? String,
            partnerMood: d["partnerMood"] as? String,
            doodle: keepDoodle ? previous?.doodle : nil,
            doodleFrom: keepDoodle ? previous?.doodleFrom : nil,
            doodleAt: keepDoodle ? previous?.doodleAt : nil,
            giftIds: giftIds,
            giftFrom: snapshotGiftIds != nil ? (giftIds == nil ? nil : d["giftFrom"] as? String) : previous?.giftFrom,
            giftMsg: snapshotGiftIds != nil ? (giftIds == nil ? nil : d["giftMsg"] as? String) : previous?.giftMsg,
            airBetterUntil: previous?.airBetterUntil
        )
        // 왜: 서버 갱신 기준과 같은 150초 뒤 온라인·날씨를 오래된 정보로 표시한다.
        let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(150))

        // 프로세스 재시작하면 current가 nil → 이미 떠있는 activity를 채택(중복 생성 방지 + 여분 정리).
        if current == nil {
            let existing = Activity<KkomActivityAttributes>.activities
            if let first = existing.first {
                current = first
                rememberStartedAt(first)
                observeToken(first)
                for extra in existing.dropFirst() { Task { await extra.end(nil, dismissalPolicy: .immediate) } }
            }
        }

        if let act = current {
            Task { await act.update(content) }
        } else {
            do {
                let act = try Activity.request(attributes: KkomActivityAttributes(),
                                               content: content, pushType: .token)
                current = act
                rememberStartedAt(act)
                observeToken(act)
            } catch {
                NSLog("LiveActivity 시작 실패: \(error.localizedDescription)")
            }
        }
    }

    // ── 파생값 헬퍼 ──
    private static func agoText(_ lastSeenMs: Double, _ serverNowMs: Double) -> String {
        if lastSeenMs <= 0 { return "대기 중" }
        let m = max(1, Int(max(0, serverNowMs - lastSeenMs) / 60_000))
        if m < 60 { return "\(m)분 전" }
        let h = m / 60; if h < 24 { return "\(h)시간 전" }
        let dd = h / 24; if dd == 1 { return "어제" }; if dd < 7 { return "\(dd)일 전" }
        return "\(dd / 7)주 전"
    }
    private static func ddayText(_ ymd: String, _ serverNowMs: Double) -> String {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.timeZone = TimeZone(identifier: "Asia/Seoul")
        guard let target = f.date(from: ymd) else { return "D-day" }
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(identifier: "Asia/Seoul")!
        let now = Date(timeIntervalSince1970: serverNowMs / 1000)
        let n = cal.dateComponents([.day], from: cal.startOfDay(for: target), to: cal.startOfDay(for: now)).day ?? 0
        return "D+\(n + 1)"   // 사귄 당일 D+1
    }
    private static func skyEmoji(_ code: String?) -> String {
        switch code { case "1": return "☀️"; case "3": return "⛅"; case "4": return "☁️"; default: return "🌤️" }
    }

    func end() {
        guard Thread.isMainThread else { DispatchQueue.main.async { self.end() }; return }
        guard #available(iOS 16.2, *) else { return }
        let content = current?.content
        Task {
            for act in Activity<KkomActivityAttributes>.activities {
                if let c = content { await act.end(c, dismissalPolicy: .immediate) }
                else { await act.end(nil, dismissalPolicy: .immediate) }
            }
        }
        current = nil
    }

    func endOnAppOpen() {
        guard Thread.isMainThread else { DispatchQueue.main.async { self.endOnAppOpen() }; return }
        #if DEBUG
        // 시뮬레이터 견본(-laDemo)은 웹이 뜨자마자 칸을 닫지 않게 — 출시 빌드엔 없음
        if ProcessInfo.processInfo.arguments.contains("-laDemo") { return }
        #endif
        guard #available(iOS 16.2, *), !endingOnOpen else { return }
        let visible = Activity<KkomActivityAttributes>.activities.filter {
            $0.activityState == .active || $0.activityState == .stale
        }
        guard !visible.isEmpty else { return }
        // 슈퍼 꿀됑 미션이 남아 있는 칸은 끄지 않는다(우댕 12/15 「꿀됑이는 깜빡하면 안되니까」).
        //   봤으면 끝나는 것(낙서·날씨 칸·공기 회복)만 칸에서 지우고, 미션·선물은 남긴다. 마지막 미션을 끝내면 서버가 칸을 닫는다.
        //   꼼TX 아침 열차 칸(12/24)도 열차가 떠날 때까지 남긴다 — 앱을 열어 봤다고 끝나는 정보가 아니다(서버가 닫음).
        let nowMs = Date().timeIntervalSince1970 * 1000
        let keepIt: (Activity<KkomActivityAttributes>) -> Bool = {
            ($0.content.state.msnLeft ?? 0) > 0 || (($0.content.state.trUntil ?? 0) > nowMs && $0.content.state.trBig != nil)
        }
        let keep = visible.filter(keepIt)
        let drop = visible.filter { !keepIt($0) }
        let needClean = keep.contains { Self.hasSeenOnlyInfo($0.content.state) }
        guard !drop.isEmpty || needClean else { return }   // 미션 칸만 떠 있고 지울 게 없으면 아무것도 안 한다(웹이 자주 부른다)
        endingOnOpen = true
        if keep.isEmpty {
            tokenTask?.cancel()
            activityStateTask?.cancel()
            current = nil
        }
        Task { [weak self] in
            for activity in drop {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            for activity in keep where Self.hasSeenOnlyInfo(activity.content.state) {
                var s = activity.content.state
                s.doodle = nil; s.doodleFrom = nil; s.doodleAt = nil; s.airBetterUntil = nil
                s.wxMain = nil; s.wxSub = nil; s.wxLoc = nil; s.wxScene = nil; s.wxCaption = nil; s.wxUntil = nil
                await activity.update(ActivityContent(state: s, staleDate: nil))
            }
            await MainActor.run { self?.endingOnOpen = false }
            self?.notifySeen(keepToken: !keep.isEmpty)
        }
    }

    /// 앱을 열어 봤으면 끝나는 정보가 칸에 있나(낙서·공기 회복·아침/저녁 날씨 칸).
    @available(iOS 16.2, *)
    private static func hasSeenOnlyInfo(_ s: KkomActivityAttributes.ContentState) -> Bool {
        s.doodle != nil || s.airBetterUntil != nil || s.wxMain != nil || s.wxSub != nil || s.wxUntil != nil
    }

    /// 서버에 「이 폰은 미션·꼼TX 열차 칸을 그릴 줄 안다」고 알린다 — 옛 빌드엔 미션 칸을 보내지 않게(서버 liveActivityCaps).
    func reportCaps() {
        let userKey = UserDefaults(suiteName: APP_GROUP)?.string(forKey: "pushUser") ?? ""
        guard userKey == "udaeng" || userKey == "kkomi",
              let url = URL(string: "https://kkommorning-v2.vercel.app/api/live-activity/event") else { return }
        let from = userKey == "udaeng" ? "우댕" : "꼼이"
        var req = URLRequest(url: url); req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["from": from, "kind": "caps", "caps": ["mission", "train"]])
        Self.send(req)
    }

    @available(iOS 16.2, *)
    private func observeToken(_ act: Activity<KkomActivityAttributes>) {
        tokenTask?.cancel()
        tokenTask = Task {
            for await data in act.pushTokenUpdates {
                let hex = data.map { String(format: "%02x", $0) }.joined()
                await MainActor.run {
                    self.updateToken = (hex, self.currentStartedAt); self.updateSaved = false
                    self.uploadTokens()
                }
            }
        }
    }

    @available(iOS 16.2, *)
    private func observeState(_ act: Activity<KkomActivityAttributes>) {
        activityStateTask?.cancel()
        activityStateTask = Task { [weak self] in
            for await state in act.activityStateUpdates {
                guard state == .ended || state == .dismissed else { continue }
                let wasCurrent = await MainActor.run { () -> Bool in
                    guard self?.current?.id == act.id else { return false }
                    self?.tokenTask?.cancel()
                    self?.current = nil
                    return true
                }
                // 왜: 밀어서 지웠거나 시스템이 끝낸 칸의 토큰에 서버가 계속 update하지 않게 한다.
                if wasCurrent { self?.removeUpdateToken() }
                return
            }
        }
    }

    private func removeUpdateToken() {
        DispatchQueue.main.async { self.updateToken = nil }   // 올리던 중이었으면 그만
        let userKey = UserDefaults(suiteName: APP_GROUP)?.string(forKey: "pushUser") ?? ""
        guard !userKey.isEmpty else { return }
        Task {
            guard let url = await KkomAuth.authenticatedRTDBURL("\(RTDB_URL)/liveActivityTokens/\(userKey).json") else { return }
            var req = URLRequest(url: url); req.httpMethod = "DELETE"
            URLSession.shared.dataTask(with: req).resume()
        }
    }

    private func notifySeen(keepToken: Bool = false) {
        let userKey = UserDefaults(suiteName: APP_GROUP)?.string(forKey: "pushUser") ?? ""
        guard userKey == "udaeng" || userKey == "kkomi",
              let url = URL(string: "https://kkommorning-v2.vercel.app/api/live-activity/event") else { return }
        let from = userKey == "udaeng" ? "우댕" : "꼼이"
        var req = URLRequest(url: url); req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        // keepToken: 미션 칸이 남아 있으니 서버가 update 토큰을 지우면 안 된다(지우면 체크해도 칸이 안 바뀜).
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["from": from, "kind": "seen", "keep": keepToken])
        Self.send(req)
    }
    private static func send(_ req: URLRequest) {
        Task { _ = try? await URLSession.shared.data(for: await KkomAuth.authorized(req)) }
    }

    /// 아직 서버에 안 닿은 칸 주소를 올린다(메인에서) — 새 주소를 받았을 때·사람이 정해졌을 때·로그인 열쇠가 생겼을 때.
    func uploadTokens() {
        // userKey: PushManager가 앱그룹에 저장한 pushUser(udaeng|kkomi)
        let userKey = UserDefaults(suiteName: APP_GROUP)?.string(forKey: "pushUser") ?? ""
        guard !userKey.isEmpty else { return }
        let now = Int(Date().timeIntervalSince1970 * 1000)
        if let hex = startToken, !startSaved {
            Task {
                let ok = await KkomAuth.putRTDB("\(RTDB_URL)/liveActivityStartTokens/\(userKey).json", ["token": hex, "t": now]) {
                    await MainActor.run { self.startToken == hex }
                }
                await MainActor.run { if ok && self.startToken == hex { self.startSaved = true } }
            }
        }
        if let u = updateToken, !updateSaved {
            let body: [String: Any] = ["token": u.hex, "t": now, "startedAt": Int(u.startedAt.timeIntervalSince1970 * 1000)]
            Task {
                let ok = await KkomAuth.putRTDB("\(RTDB_URL)/liveActivityTokens/\(userKey).json", body) {
                    await MainActor.run { self.updateToken?.hex == u.hex }
                }
                await MainActor.run { if ok && self.updateToken?.hex == u.hex { self.updateSaved = true } }
            }
        }
    }
    #if DEBUG
    // 시뮬레이터 확인용 — `simctl launch … -laDemo doodle|gift|mask|better` 로 예시 칸을 로컬에서 띄운다(서버·푸시 없이 모양만). 출시 빌드엔 없음.
    func startDemo(_ scene: String) {
        guard #available(iOS 16.2, *) else { return }
        Task {
            for a in Activity<KkomActivityAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            let now = Date().timeIntervalSince1970 * 1000
            var s = KkomActivityAttributes.ContentState(
                partnerName: "우댕", online: false, agoText: "12분 전", dday: "D+1159",
                airGrade: "보통", airLoc: "서울 중구", pm10: 42, pm25: 21, temp: 3, skyEmoji: "⛅",
                rainEmoji: nil, partnerMood: "🥰",
                doodle: nil, doodleFrom: nil, doodleAt: nil, giftIds: nil, giftFrom: nil, giftMsg: nil, airBetterUntil: nil)
            switch scene {
            case "doodle":
                // 하트 하나 + 웃는 입 — 손으로 그린 것처럼 두 획
                let heart: [CGPoint] = stride(from: 0.0, through: 2 * Double.pi, by: 0.12).map { t in
                    let x = 16 * pow(sin(t), 3)
                    let y = 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)
                    return CGPoint(x: 0.5 + x / 40, y: 0.45 - y / 40)
                }
                let smile: [CGPoint] = stride(from: 0.2, through: Double.pi - 0.2, by: 0.15).map { t in
                    CGPoint(x: 0.5 + cos(t) * 0.12 * -1, y: 0.47 + sin(t) * 0.06)
                }
                s.doodle = encodeDoodle([
                    DoodleStroke(color: Color(red: 0.98, green: 0.48, blue: 0.66), width: 0.012, points: heart),
                    DoodleStroke(color: Color(red: 0.2, green: 0.25, blue: 0.33), width: 0.008, points: smile),
                ])
                s.doodleFrom = "우댕"; s.doodleAt = now
            case "gift":
                s.giftIds = ["blanket", "cocoa", "kkuldoll"]; s.giftFrom = "우댕"; s.giftMsg = "나 대신 꼭 안고 자 🐷"
            case "mask":
                s.airGrade = "나쁨"; s.pm10 = 96; s.pm25 = 48
            case "better":
                s.airGrade = "좋음"; s.pm10 = 24; s.pm25 = 12; s.airBetterUntil = now + 30 * 60 * 1000
            // 아침 7:10 날씨 칸(우댕 11/30 시안) — 서버 weatherCard 가 보내는 모양 그대로
            case "wx-clear":
                s.airLoc = "호평동"; s.airGrade = "좋음"; s.pm10 = 20; s.pm25 = 11; s.temp = 3; s.skyEmoji = "☀️"
                s.wxMain = "낮 17°"; s.wxSub = "오후 3시 · 비 소식 없음"; s.wxLoc = "호평동"; s.wxScene = "clear"; s.wxCaption = "숨 쉬기 좋은 날"; s.wxUntil = now + 3600 * 1000
            case "wx-rain":
                s.airLoc = "호평동"; s.airGrade = "보통"; s.pm10 = 40; s.pm25 = 18; s.temp = 4; s.skyEmoji = "🌂"; s.rainEmoji = "☔"
                s.wxMain = "오후 3시부터 비 70%"; s.wxSub = nil; s.wxLoc = "호평동 · 낮 8°"; s.wxScene = "rain"; s.wxCaption = "우산 챙겨"; s.wxUntil = now + 3600 * 1000
            case "wx-mask":
                s.airLoc = "호평동"; s.airGrade = "나쁨"; s.pm10 = 95; s.pm25 = 40; s.temp = 6; s.skyEmoji = "☁️"
                s.wxMain = "낮 12°"; s.wxSub = "오후 2시 · 비 소식 없음"; s.wxLoc = "호평동"; s.wxScene = "mask"; s.wxCaption = "마스크 꼭 챙겨"; s.wxUntil = now + 3600 * 1000
            case "mission", "mission-one", "mission-wx", "mission-late":
                // 슈퍼 꿀됑 미션 칸(우댕 폰) — 견본 제목은 일반 예시
                s.partnerName = "꼼이"
                s.msnLeft = scene == "mission-one" ? 1 : 2; s.msnDone = scene == "mission-one" ? 1 : 0
                s.msnTitle = "세탁소에 겨울 코트 맡기기"; s.msnDue = scene == "mission-late" ? "기한 지남 · 12월 14일" : "오늘 안에"
                if scene == "mission-wx" {
                    s.wxMain = "낮 7°"; s.wxSub = "오후 3시 · 비 소식 없음"; s.wxLoc = "호평동"; s.wxScene = "clear"; s.wxCaption = "숨 쉬기 좋은 날"; s.wxUntil = now + 3600 * 1000
                }
            // 꼼TX 아침 열차 칸(우댕 12/24 A안 + 듀엣) — 역 이름·시각은 지어낸 견본(실제 역은 서버 설정에만)
            case "train", "train-go", "train-late", "train-udaeng", "train-wait", "train-stale", "train-in":
                let udaeng = scene == "train-udaeng"
                s.partnerName = udaeng ? "꼼이" : "우댕"
                s.trStations = ["가평", "상천", "청평", "대성리", "마석"]; s.trMy = 4
                s.trDep = "7:35"; s.trAt = now - 40 * 1000; s.trUntil = now + 3600 * 1000
                s.trTitle = udaeng ? "꼼이가 탈 열차가 오고 있어요" : "꼼TX · 7:35 열차"
                s.trBig = "3정거장 전"; s.trStops = 3; s.trMin = 18; s.trPos = 1.5
                s.trDetail = "7:12 상천역 떠남"; s.trNote = udaeng ? "꼼이는 7:20에 나가요" : "7:20에 나가요"; s.trTone = "ok"
                if scene == "train-go" {
                    s.trBig = "2정거장 전"; s.trStops = 2; s.trMin = 12; s.trPos = 2.5
                    s.trDetail = "7:18 청평역 떠남"; s.trNote = "지금 나가요"; s.trTone = "go"
                }
                if scene == "train-late" {
                    s.trTitle = "꼼TX · 7:35 → 7:39"; s.trLate = true
                    s.trBig = "2정거장 전"; s.trStops = 2; s.trMin = 12; s.trPos = 2
                    s.trDetail = "7:27 청평역 도착"; s.trNote = "집이면 다음 7:58"
                }
                if scene == "train-in" {
                    s.trBig = "곧 들어와요"; s.trStops = 1; s.trMin = nil; s.trPos = 3.8
                    s.trDetail = "마석역 들어오는 중"; s.trNote = "집이면 다음 7:58"
                }
                if scene == "train-wait" {
                    s.trBig = "7:35 예정"; s.trStops = nil; s.trMin = nil; s.trPos = nil
                    s.trDetail = "아직 열차 소식 없음"
                }
            default: break
            }
            do {
                let stale: Date? = scene == "train-stale" ? Date().addingTimeInterval(-5) : nil
                _ = try Activity.request(attributes: KkomActivityAttributes(),
                                         content: ActivityContent(state: s, staleDate: stale), pushType: nil)
            } catch { NSLog("laDemo 실패: \(error.localizedDescription)") }
        }
    }
    #endif
    #else
    func upsert(from d: [String: Any]) {}
    func end() {}
    func endOnAppOpen() {}
    func startObservers() {}
    func refreshTokenOwner() {}
    func uploadTokens() {}
    #endif
}

// JS에서 명시적으로 종료하고 싶을 때용(선택). 시작·갱신은 서버 원격 이벤트만 한다.
@objc(LiveActivityBridgePlugin)
public class LiveActivityBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiveActivityBridgePlugin"
    public let jsName = "LiveActivityBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise)
    ]
    @objc func end(_ call: CAPPluginCall) {
        LiveActivityManager.shared.end()
        call.resolve()
    }
}
