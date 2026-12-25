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
        // 푸시가 잠금화면 칸을 띄우면 iOS 가 앱을 뒤에서만 깨운다(화면 없음) — 여기서 듣고 있어야 칸의 갱신 주소를 서버에 넘긴다.
        LiveActivityManager.shared.startObservers()
        return true
    }

    // ── APNs 등록 콜백 ──
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushManager.shared.saveToken(deviceToken)
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NSLog("APNs 등록 실패: \(error.localizedDescription)")
    }

    // 앱 활성·백그라운드(잠금 커버)와 링크 열기는 SceneDelegate 로 옮김 — 장면 방식에선 여기 콜백이 안 불린다.

    // 장면 방식(UIScene) — Xcode 27(iOS 27 SDK)부터 안 쓰면 앱이 켜지자마자 꺼진다(빌드 86·87, 2026-12-08).
    // 설정은 Info.plist 의 UIApplicationSceneManifest(SceneDelegate + 스토리보드 Main).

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

    // 링크로 열기 — 장면 방식에선 SceneDelegate 가 받아 여기로 넘긴다.
    static func openURL(_ url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) {
        // 잠금화면 낙서 칸·위젯 낙서를 누르면 kkommorning://canvas → 낙서장을 바로 연다(받고 바로 그림으로 답하기, 11/29 GPT 검토).
        if url.scheme == "kkommorning", url.host == "canvas" {
            DoodleDeepLink.openCanvas()
            return
        }
        // 위젯 사진을 누르면 kkommorning://widget-photo → 「우리 사진」 모아 보기(/photos). 옛 빌드는 앱만 열렸다.
        if url.scheme == "kkommorning", url.host == "widget-photo" {
            DeepLink.openAlbum()
            return
        }
        // 위젯의 다음 일정을 누르면 kkommorning://calendar → 달력(전엔 앱만 열렸다).
        if url.scheme == "kkommorning", url.host == "calendar" {
            DeepLink.open("/calendar")
            return
        }
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: url, options: options)
    }
}

// ── 장면(창) 하나 — 스토리보드 Main 이 창과 MainViewController 를 만든다 ──
class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        AppLock.shared.showCover()   // 콘텐츠 보이기 전 커버(창이 이제 생겼으니 여기서)
        // 꺼진 상태에서 위젯·잠금화면 낙서 칸·링크로 켜진 경우
        for ctx in connectionOptions.urlContexts { open(ctx) }
        if let activity = connectionOptions.userActivities.first {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: activity, restorationHandler: { _ in })
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for ctx in URLContexts { open(ctx) }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
    }

    private func open(_ ctx: UIOpenURLContext) {
        var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
        if let source = ctx.options.sourceApplication { options[.sourceApplication] = source }
        AppDelegate.openURL(ctx.url, options: options)
    }

    func sceneWillResignActive(_ scene: UIScene) {
        AppLock.shared.showCover()   // 앱 스위처 프라이버시 커버
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        AppLock.shared.markBackground()
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        AppLock.shared.authenticateIfNeeded()
        PushManager.shared.flushPendingReplies()   // 잠금화면에서 못 보낸 답장
        CanvasOutbox.shared.resume()               // 낙서장에서 못 보낸 획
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
        if isUnlocked {
            drainUnlockWaiters()
            LiveActivityManager.shared.endOnAppOpen()   // 열어 봤으면 끝나는 칸(낙서·날씨)은 여기서 닫는다
        }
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
            backgroundedAt = nil   // 안 지우면 30초 뒤 알림 센터만 내렸다 올려도 또 잠긴다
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
