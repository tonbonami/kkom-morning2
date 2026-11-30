import UIKit
import Capacitor
import LocalAuthentication
import UserNotifications
import WidgetKit
import SwiftUI

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        AppLock.shared.showCover()   // 콘텐츠 보이기 전 커버
        // 알림으로 콜드 스타트할 때 본문 탭을 놓치지 않게 런치 전에 먼저 잡는다.
        // Capacitor 로드 후 register()가 다시 잡으므로 포그라운드 배너 정책도 기존과 같다.
        UNUserNotificationCenter.current().delegate = PushManager.shared
        return true
    }

    // ── APNs 등록 콜백 ──
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushManager.shared.saveToken(deviceToken)
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NSLog("APNs 등록 실패: \(error.localizedDescription)")
    }

    func applicationWillResignActive(_ application: UIApplication) {
        AppLock.shared.showCover()   // 앱 스위처 프라이버시 커버
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        AppLock.shared.markBackground()
    }

    func applicationWillEnterForeground(_ application: UIApplication) {}

    func applicationDidBecomeActive(_ application: UIApplication) {
        AppLock.shared.authenticateIfNeeded()
    }

    // 낙서는 잠금화면 알림이 이미 있어, 조용한 푸시로 사진 위젯만 바로 다시 읽는다.
    func application(_ application: UIApplication,
                     didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                     fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        guard userInfo["widgetReload"] as? String == "1" else {
            completionHandler(.noData)
            return
        }
        if #available(iOS 14.0, *) {
            WidgetCenter.shared.reloadTimelines(ofKind: "KkomPhotoWidget")
        }
        completionHandler(.newData)
    }

    func applicationWillTerminate(_ application: UIApplication) {}

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // 잠금화면 낙서 칸·위젯 낙서를 누르면 kkommorning://canvas → 낙서장을 바로 연다(받고 바로 그림으로 답하기, 11/29 GPT 검토).
        if url.scheme == "kkommorning", url.host == "canvas" {
            DoodleDeepLink.openCanvas()
            return true
        }
        // 위젯 사진을 누르면 kkommorning://widget-photo → 「우리 사진」 모아 보기(/photos). 옛 빌드는 앱만 열렸다.
        if url.scheme == "kkommorning", url.host == "widget-photo" {
            DeepLink.openAlbum()
            return true
        }
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
}

// ── FaceID 잠금 (우리만의 앱) ──
// 콜드 런치 + 백그라운드 30초 이상 후 복귀 시 FaceID(없으면 패스코드). 실패 시 커버 유지.
final class AppLock {
    static let shared = AppLock()
    // 설정 › 앱 잠금(11/29 우댕 「앱 잠금 켜고 끄기도 진행해」) — 앱그룹 UserDefaults. 정한 적 없으면 켬(지금까지와 같게).
    private static let LOCK_KEY = "appLockOn"
    private static let SUITE = "group.com.tonbonami.kkommorning"
    static var isEnabled: Bool {
        get { (UserDefaults(suiteName: SUITE)?.object(forKey: LOCK_KEY) as? Bool) ?? true }
        set {
            UserDefaults(suiteName: SUITE)?.set(newValue, forKey: LOCK_KEY)
            if !newValue { DispatchQueue.main.async { AppLock.shared.isUnlocked = true; AppLock.shared.hideCover() } }
        }
    }
    private var cover: UIView?
    private var isUnlocked = false
    private var isAuthenticating = false
    private var backgroundedAt: Date?
    private let graceSeconds: TimeInterval = 30

    private func keyWindow() -> UIWindow? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap { $0.windows }.first { $0.isKeyWindow } ?? scenes.flatMap { $0.windows }.first
    }

    func showCover() {
        // 잠금을 꺼 두면 가리지도 않는다(사이담: 잠그지도 않으면서 앱 전환기에서 💚 만 보이는 건 이유 없는 불편).
        guard AppLock.isEnabled else { return }
        guard let win = keyWindow() else { return }
        if cover == nil || cover?.superview == nil {
            let v = UIVisualEffectView(effect: UIBlurEffect(style: .systemThickMaterial))
            v.frame = win.bounds
            v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            let label = UILabel()
            label.text = "💚"
            label.font = .systemFont(ofSize: 64)
            label.textAlignment = .center
            label.frame = win.bounds
            label.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            v.contentView.addSubview(label)
            win.addSubview(v)
            cover = v
        }
        cover?.isHidden = false
        if let c = cover { win.bringSubviewToFront(c) }
    }

    private func hideCover() {
        cover?.isHidden = true
        if isUnlocked { drainUnlockWaiters() }
    }

    // 잠금이 풀린 뒤에 할 일(딥링크로 낙서장 열기 등) — 잠금 화면보다 먼저 내용이 보이면 안 된다.
    private var unlockWaiters: [() -> Void] = []
    func whenUnlocked(_ work: @escaping () -> Void) {
        if isUnlocked && (cover == nil || cover?.isHidden == true) { work(); return }
        unlockWaiters.append(work)
    }
    private func drainUnlockWaiters() {
        let list = unlockWaiters; unlockWaiters.removeAll()
        list.forEach { $0() }
    }

    func markBackground() { backgroundedAt = Date(); showCover() }

    func authenticateIfNeeded() {
        if !AppLock.isEnabled { isUnlocked = true; hideCover(); return }
        #if DEBUG
        // 시뮬레이터 필기 견본(-diaryInkDemo)은 잠금 없이 — 출시 빌드엔 없음
        if ProcessInfo.processInfo.arguments.contains("-diaryInkDemo") || ProcessInfo.processInfo.arguments.contains("-mediaSaveDemo") || ProcessInfo.processInfo.arguments.contains("-boardBrushDemo") || ProcessInfo.processInfo.arguments.contains("-skipAppLock") { isUnlocked = true; hideCover(); return }
        #endif
        // 유예: 잠깐 나갔다 온 거면 통과
        if isUnlocked, let bg = backgroundedAt, Date().timeIntervalSince(bg) < graceSeconds {
            hideCover(); return
        }
        if isUnlocked, backgroundedAt == nil { hideCover(); return }
        guard !isAuthenticating else { return }
        isUnlocked = false
        showCover()

        let ctx = LAContext()
        var err: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else {
            // 생체·패스코드 설정 없으면 잠금 무의미 → 통과
            isUnlocked = true; hideCover(); return
        }
        isAuthenticating = true
        ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "꼼모닝 잠금 해제") { ok, _ in
            DispatchQueue.main.async {
                self.isAuthenticating = false
                if ok {
                    self.isUnlocked = true
                    self.backgroundedAt = nil
                    self.hideCover()
                }
                // 실패 시 커버 유지 — 다음 활성화 때 재시도
            }
        }
    }
}

// 잠금화면 낙서 칸·위젯에서 낙서장으로 바로 들어가기. me 는 앱그룹 pushUser(udaeng|kkomi) — 로그인 전이면 그냥 앱만 연다.
enum DoodleDeepLink {
    static func openCanvas() {
        AppLock.shared.whenUnlocked {
            // 첫 실행(콜드 스타트)이면 웹 화면이 자리 잡을 틈을 준다.
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { present() }
        }
    }

    private static func present() {
        guard let me = UserDefaults(suiteName: "group.com.tonbonami.kkommorning")?.string(forKey: "pushUser"), me == "udaeng" || me == "kkomi" else { return }
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap { $0.windows }.first { $0.isKeyWindow } ?? scenes.flatMap { $0.windows }.first
        guard var top = window?.rootViewController else { return }
        while let next = top.presentedViewController { top = next }
        if top is UIHostingController<CanvasScreen> { return }   // 이미 낙서장
        let presenter = top
        let screen = CanvasScreen(me: me, onClose: { presenter.dismiss(animated: true) })
        let host = UIHostingController(rootView: screen)
        host.modalPresentationStyle = .fullScreen
        presenter.present(host, animated: true)
    }
}
