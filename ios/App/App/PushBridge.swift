import Foundation
import UIKit
import Capacitor
import UserNotifications

// 커스텀 푸시 등록 — @capacitor/push-notifications 대신 (cap sync/Podfile 변경 회피).
// 흐름: JS가 PushBridge.register({user}) 호출 → APNs 권한+등록 →
//       토큰을 RTDB pushTokens/{user}에 저장 → 서버(Vercel)가 읽어 APNs 발송.
// user = 'udaeng' | 'kkomi'. RTDB_URL은 Sync.swift의 전역 상수 재사용.
final class PushManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = PushManager()
    private let APP_GROUP = "group.com.tonbonami.kkommorning"

    // 마지막 사용자 기억 — 앱 재실행 시 iOS가 자동 재등록해도 토큰을 올바른 사용자에 저장.
    private var user: String? {
        get { UserDefaults(suiteName: APP_GROUP)?.string(forKey: "pushUser") }
        set { UserDefaults(suiteName: APP_GROUP)?.set(newValue, forKey: "pushUser") }
    }

    private let WEB_BASE = "https://kkommorning-v2.vercel.app"

    func register(user: String) {
        if !user.isEmpty {
            let changed = self.user != user
            self.user = user   // 먼저 바꾸고 올린다 — 거꾸로면 앞사람 자리에 이 폰 주소가 적힌다
            if changed { DispatchQueue.main.async { self.tokenSaved = false; self.uploadToken() } }
        }
        LiveActivityManager.shared.startObservers()
        LiveActivityManager.shared.refreshTokenOwner()
        // ⚠️ delegate를 여기(웹뷰/Capacitor 로드 후 JS가 호출)서 잡아야 안 덮임 → 포그라운드 배너 뜸.
        UNUserNotificationCenter.current().delegate = self
        registerReplyCategory()
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            guard granted else { return }
            DispatchQueue.main.async { UIApplication.shared.registerForRemoteNotifications() }
        }
    }

    // 알림 꾹 누르면 뜨는 답장들. payload category="KKOM_MSG"와 매칭.
    // REPLY_TEXT = 잠금화면에서 바로 타이핑 답장(카톡급) → 채팅 메시지로 저장+발송.
    private func registerReplyCategory() {
        let reply = UNTextInputNotificationAction(identifier: "REPLY_TEXT", title: "답장", options: [],
                                                  textInputButtonTitle: "보내기", textInputPlaceholder: "메시지…")
        let love  = UNNotificationAction(identifier: "REPLY_LOVE",  title: "사랑해 ❤️", options: [])
        let hug   = UNNotificationAction(identifier: "REPLY_HUG",   title: "안아줘 🤗", options: [])
        let heart = UNNotificationAction(identifier: "REPLY_HEART", title: "하트 💚",  options: [])
        let cat = UNNotificationCategory(identifier: "KKOM_MSG", actions: [reply, love, hug, heart],
                                         intentIdentifiers: [], options: [])
        UNUserNotificationCenter.current().setNotificationCategories([cat])
    }

    // 답장 액션 탭 → 앱 안 열고 상대에게 바로 발사(me→partner). 2인이라 상대는 항상 원발신자.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                               withCompletionHandler rawCompletion: @escaping () -> Void) {
        // 다 보낼 때까지 iOS 가 앱을 재우지 않게(약 30초). 끝났다는 말은 메인에서 한 번만.
        var bg = UIBackgroundTaskIdentifier.invalid
        let endBg = { if bg != .invalid { UIApplication.shared.endBackgroundTask(bg); bg = .invalid } }
        bg = UIApplication.shared.beginBackgroundTask(withName: "reply", expirationHandler: endBg)
        let completionHandler = { DispatchQueue.main.async { rawCompletion(); endBg() } }

        // 본문 탭은 답장이 아니다. url이 없거나 허용되지 않으면 기존처럼 앱만 열린다.
        if response.actionIdentifier == UNNotificationDefaultActionIdentifier {
            DeepLink.open(response.notification.request.content.userInfo["url"] as? String)
            completionHandler(); return
        }

        // 왜: 저장된 키가 깨졌을 때 엉뚱한 이름으로 Firestore에 쓰지 않는다.
        guard let meKey = user else { completionHandler(); return }
        let meName: String
        let toName: String
        switch meKey {
        case "udaeng": meName = "우댕"; toName = "꼼이"
        case "kkomi": meName = "꼼이"; toName = "우댕"
        default: completionHandler(); return
        }

        // 카톡급 텍스트 답장 — 채팅 메시지로 저장(Firestore) + 상대 푸시.
        // REPLY_YES = 워치에 비친 폰 알림에서 누른 「응!」(WatchPush 의 단추). 폰이 대신 받는 때가 있어 여기서도 톡으로 보낸다.
        let typed = (response as? UNTextInputNotificationResponse)?.userText
        if let raw = typed ?? (response.actionIdentifier == "REPLY_YES" ? "응!" : nil) {
            let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty else { completionHandler(); return }
            let reply = PendingReply(id: UUID().uuidString.lowercased(), from: meName, to: toName,
                                     text: String(text.prefix(2000)), at: Date().timeIntervalSince1970)
            storeReply(reply)   // 보내기 전에 먼저 적어 둔다 — 중간에 꺼져도 앱을 열면 다시 간다
            deliver(reply, notifyFailure: true, done: completionHandler)
            return
        }

        let kind: (path: String, bump: String?, label: String)
        switch response.actionIdentifier {
        case "REPLY_LOVE":  kind = ("/api/bump", "love", "사랑해")
        case "REPLY_HUG":   kind = ("/api/bump", "hug", "안아줘")
        case "REPLY_HEART": kind = ("/api/heart", nil, "하트")
        default: completionHandler(); return
        }
        var body: [String: Any] = ["from": meName, "to": toName]
        if let bump = kind.bump { body["kind"] = bump }
        Task {
            // 못 갔으면 못 갔다고 알린다 — 전엔 눌러도 조용히 사라져서 보낸 줄 알았다.
            if await self.post(kind.path, body, timeout: 12, tries: 2) == false {
                self.showFailure(title: "「\(kind.label)」를 못 보냈어요", body: "인터넷이 되면 꼼모닝에서 다시 눌러 주세요", id: "quick-failed")
            }
            completionHandler()
        }
    }

    /// 우리 서버로 보내기 — 2xx 면 true. 두 번째 시도는 「연결 자체가 안 됐을 때」만(답을 늦게 들은 것이면 이미 갔을 수 있어 두 번 가지 않게).
    private func post(_ path: String, _ body: [String: Any], timeout: TimeInterval, tries: Int = 1) async -> Bool {
        guard let url = URL(string: "\(WEB_BASE)\(path)") else { return false }
        var req = URLRequest(url: url); req.httpMethod = "POST"; req.timeoutInterval = timeout
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        req = await KkomAuth.authorized(req)
        for n in 1...max(1, tries) {
            do {
                let (_, resp) = try await URLSession.shared.data(for: req)
                return (resp as? HTTPURLResponse).map { (200..<300).contains($0.statusCode) } ?? false
            } catch {
                let never: [URLError.Code] = [.notConnectedToInternet, .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed]
                guard n < tries, let e = error as? URLError, never.contains(e.code) else { return false }
                try? await Task.sleep(nanoseconds: 1_500_000_000)
            }
        }
        return false
    }

    private func showFailure(title: String, body: String, id: String) {
        let content = UNMutableNotificationContent()
        content.title = title; content.body = body; content.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
    }

    // ── 잠금화면 글자 답장 ── 톡 하나로 저장(웹 꼼톡과 같은 모양) + 상대 알림.
    // 보내기 전에 앱그룹에 적어 두고, 서버가 받으면 지운다. 못 간 것은 앱을 열 때 다시 간다(flushPendingReplies).
    private struct PendingReply: Codable { var id: String; var from: String; var to: String; var text: String; var at: Double }
    private let REPLIES = "pendingReplies"
    private let storeLock = NSLock()
    private var sending: Set<String> = []
    private func pendingReplies() -> [PendingReply] {
        guard let d = UserDefaults(suiteName: APP_GROUP)?.data(forKey: REPLIES) else { return [] }
        return (try? JSONDecoder().decode([PendingReply].self, from: d)) ?? []
    }
    private func editReplies(_ change: (inout [PendingReply]) -> Void) {
        storeLock.lock(); defer { storeLock.unlock() }
        var list = pendingReplies(); change(&list)
        UserDefaults(suiteName: APP_GROUP)?.set(try? JSONEncoder().encode(list), forKey: REPLIES)
    }
    private func storeReply(_ r: PendingReply) { editReplies { $0.append(r) } }

    /// 못 보낸 답장을 다시 — 앱을 열 때·로그인 열쇠가 생겼을 때(메인에서).
    func flushPendingReplies() {
        let me = user == "udaeng" ? "우댕" : (user == "kkomi" ? "꼼이" : "")
        let week = Date().timeIntervalSince1970 - 7 * 86400
        editReplies { $0.removeAll { $0.at < week || (!me.isEmpty && $0.from != me) } }
        guard !me.isEmpty else { return }
        for r in pendingReplies() { deliver(r, notifyFailure: false, done: {}) }
    }

    private func deliver(_ r: PendingReply, notifyFailure: Bool, done: @escaping () -> Void) {
        storeLock.lock(); let fresh = sending.insert(r.id).inserted; storeLock.unlock()
        guard fresh else { done(); return }   // 지금 가는 중
        Task {
            let saved = await self.saveMessage(r)
            if saved {
                self.editReplies { $0.removeAll { $0.id == r.id } }
                UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["reply-failed-\(r.id)"])
                // 톡 id 를 같이 — 같은 톡 알림이 두 번 가도 서버가 잠금화면에서 한 칸으로 겹친다. 그래서 한 번만, 넉넉히 기다린다.
                if await self.post("/api/message", ["from": r.from, "to": r.to, "text": r.text, "id": r.id], timeout: 9, tries: 2) == false {
                    NSLog("잠금화면 답장은 저장됐지만 푸시 실패: \(r.id)")
                }
            } else if notifyFailure {
                self.showFailure(title: "답장이 아직 안 갔어요 · 꼼모닝을 열면 다시 보내요", body: r.text, id: "reply-failed-\(r.id)")
            }
            _ = self.storeLock.withLock { self.sending.remove(r.id) }
            done()
        }
    }

    /// messages/{id} 로 저장. 「없을 때만」 만들고, 이미 있으면(답을 못 들었을 뿐 저장은 됐던 것) 성공으로 본다 —
    /// 덮어쓰면 그사이 상대가 단 공감이 지워진다.
    private func saveMessage(_ r: PendingReply) async -> Bool {
        let apiKey = "AIzaSyBaIIIwJ5x19svwkmUvVtuQSio0VPcRkQg"   // 공개값(웹 번들에도 노출)
        guard let url = URL(string: "https://firestore.googleapis.com/v1/projects/kkom-morning/databases/(default)/documents/messages/\(r.id)?currentDocument.exists=false&key=\(apiKey)") else { return false }
        let iso = ISO8601DateFormatter(); iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        // 늦게 다시 보내는 것이면 지금 시각으로 — 옛 시각으로 넣으면 지난 대화 사이에 끼어 상대가 못 본다.
        let now = Date(), at = now.timeIntervalSince1970 - r.at > 60 ? now : Date(timeIntervalSince1970: r.at)
        var req = URLRequest(url: url); req.httpMethod = "PATCH"; req.timeoutInterval = 4
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["fields": [
            "from": ["stringValue": r.from], "text": ["stringValue": r.text], "createdAt": ["timestampValue": iso.string(from: at)],
        ]])
        req = await KkomAuth.authorized(req)
        for wait in [0, 350, 700] as [UInt64] {
            if wait > 0 { try? await Task.sleep(nanoseconds: wait * 1_000_000) }
            guard let (_, resp) = try? await URLSession.shared.data(for: req) else { continue }
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            if (200..<300).contains(code) || code == 409 { return true }
        }
        return false
    }

    // 앱을 켜고 있을 때(포그라운드)도 상단 배너 + 소리로 알림 표시.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }

    // 알림 주소(토큰) — 서버에 닿을 때까지 기억한다. 한 번 못 올리면 이 폰엔 알림이 계속 안 온다.
    private var tokenHex: String?
    private var tokenSaved = false
    func saveToken(_ deviceToken: Data) {
        tokenHex = deviceToken.map { String(format: "%02x", $0) }.joined()
        tokenSaved = false
        uploadToken()
    }
    /// 아직 안 올라갔으면 올린다(메인에서) — 토큰을 받았을 때·사람이 바뀌었을 때·로그인 열쇠가 생겼을 때.
    func uploadToken() {
        guard !tokenSaved, let hex = tokenHex, let u = user, !u.isEmpty else { return }
        let body: [String: Any] = ["token": hex, "platform": "ios", "t": Int(Date().timeIntervalSince1970 * 1000)]
        Task {
            let ok = await KkomAuth.putRTDB("\(RTDB_URL)/pushTokens/\(u).json", body) { await MainActor.run { self.tokenHex == hex && self.user == u } }
            await MainActor.run { if ok && self.tokenHex == hex && self.user == u { self.tokenSaved = true } }
        }
    }
}

@objc(PushBridgePlugin)
public class PushBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PushBridgePlugin"
    public let jsName = "PushBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "register", returnType: CAPPluginReturnPromise)
    ]
    @objc func register(_ call: CAPPluginCall) {
        PushManager.shared.register(user: call.getString("user") ?? "")
        call.resolve()
    }
}
