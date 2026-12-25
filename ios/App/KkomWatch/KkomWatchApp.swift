import SwiftUI
import WatchConnectivity

final class WatchAuthReceiver: NSObject, WCSessionDelegate {
    static let shared = WatchAuthReceiver()
    private override init() {
        super.init()
        if WCSession.isSupported() { WCSession.default.delegate = self; WCSession.default.activate() }
    }
    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        receive(session.receivedApplicationContext)
    }
    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String : Any]) {
        receive(applicationContext)
    }
    private func receive(_ values: [String: Any]) {
        if values["clear"] as? String == "1" { KkomAuth.clear(); return }
        guard let refresh = values["refreshToken"] as? String,
              let uid = values["uid"] as? String,
              let apiKey = values["apiKey"] as? String else { return }
        KkomAuth.save(refreshToken: refresh, uid: uid, apiKey: apiKey)
        WatchPush.shared.syncToken()
    }
}

@main
struct KkomWatchApp: App {
    // 워치 독립 푸시(C) — 워치 App ID에 Push capability 등록 후 되살림.
    //   ⚠️ 이 어댑터만으론 크래시 안 남(엔타이틀먼트 없으면 토큰 등록이 실패할 뿐).
    //   진짜 조건: 워치 App ID에 Push 등록 + entitlements aps-environment. 그래야 토큰이 나온다.
    @WKApplicationDelegateAdaptor(WatchAppDelegate.self) private var appDelegate
    @StateObject private var store = WatchStore.shared
    private let authReceiver = WatchAuthReceiver.shared
    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .onAppear { store.start() }
        }
    }
}
