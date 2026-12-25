import Foundation

// 웹 Firebase Auth의 refresh token을 앱·위젯·워치가 함께 쓰는 작은 REST 열쇠 보관함.
// ID token은 만료 5분 전에 securetoken API로 갱신한다. 열쇠가 없으면 1단계 호환을 위해 원래 요청을 그대로 보낸다.
enum KkomAuth {
    private static let appGroup = "group.com.tonbonami.kkommorning"
    private static let refreshKey = "firebaseRefreshToken"
    private static let uidKey = "firebaseAuthUid"
    private static let apiKeyKey = "firebaseAuthApiKey"
    private static let idTokenKey = "firebaseIdToken"
    private static let expiryKey = "firebaseIdTokenExpiry"

    private static var defaults: UserDefaults {
        guard let group = UserDefaults(suiteName: appGroup) else { return .standard }
        #if os(watchOS)
        // 빌드 94까지 워치는 열쇠를 워치 앱 안에만 뒀다 → 문자판도 쓰게 한 번 옮긴다.
        let old = UserDefaults.standard
        if old.string(forKey: refreshKey) != nil {
            for key in [refreshKey, uidKey, apiKeyKey, idTokenKey, expiryKey] {
                if group.object(forKey: key) == nil, let v = old.object(forKey: key) { group.set(v, forKey: key) }
                old.removeObject(forKey: key)
            }
        }
        #endif
        return group
    }

    static func save(refreshToken: String, uid: String, apiKey: String) {
        guard !refreshToken.isEmpty, !uid.isEmpty, !apiKey.isEmpty else { return }
        let d = defaults
        if d.string(forKey: refreshKey) != refreshToken {
            d.removeObject(forKey: idTokenKey)
            d.removeObject(forKey: expiryKey)
        }
        d.set(refreshToken, forKey: refreshKey)
        d.set(uid, forKey: uidKey)
        d.set(apiKey, forKey: apiKeyKey)
    }

    static func clear() {
        let d = defaults
        [refreshKey, uidKey, apiKeyKey, idTokenKey, expiryKey].forEach { d.removeObject(forKey: $0) }
    }

    static func payload() -> [String: String]? {
        let d = defaults
        guard let refreshToken = d.string(forKey: refreshKey),
              let uid = d.string(forKey: uidKey),
              let apiKey = d.string(forKey: apiKeyKey) else { return nil }
        return ["refreshToken": refreshToken, "uid": uid, "apiKey": apiKey]
    }

    static func idToken() async -> String? {
        let d = defaults
        let now = Date().timeIntervalSince1970
        let cached = d.string(forKey: idTokenKey), expiry = d.double(forKey: expiryKey)
        if let cached = cached, expiry - 300 > now { return cached }
        let stillGood = expiry - 10 > now ? cached : nil   // 새로 못 받아도 아직 살아 있는 열쇠면 그걸 쓴다
        guard let refresh = d.string(forKey: refreshKey),
              let apiKey = d.string(forKey: apiKeyKey),
              let url = URL(string: "https://securetoken.googleapis.com/v1/token?key=\(apiKey)") else { return stillGood }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        #if os(watchOS)
        req.timeoutInterval = 12
        #else
        req.timeoutInterval = 6    // 잠금화면 답장은 30초 안에 끝나야 한다 — 열쇠에서 다 쓰지 않게
        #endif
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var form = URLComponents()
        form.queryItems = [
            URLQueryItem(name: "grant_type", value: "refresh_token"),
            URLQueryItem(name: "refresh_token", value: refresh),
        ]
        req.httpBody = form.percentEncodedQuery?.data(using: .utf8)
        guard let (data, response) = try? await URLSession.shared.data(for: req),
              let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let token = json["id_token"] as? String else { return stillGood }

        let expires: Double
        if let s = json["expires_in"] as? String { expires = Double(s) ?? 3600 }
        else if let n = json["expires_in"] as? NSNumber { expires = n.doubleValue }
        else { expires = 3600 }
        d.set(token, forKey: idTokenKey)
        d.set(now + expires, forKey: expiryKey)
        if let rotated = json["refresh_token"] as? String, !rotated.isEmpty { d.set(rotated, forKey: refreshKey) }
        return token
    }

    static func authorized(_ request: URLRequest) async -> URLRequest {
        guard let token = await idToken() else { return request }
        var req = request
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        return req
    }

    /// 실시간DB 한 자리에 쓰기 — 서버가 받았을 때만 true. 알림 주소(토큰)처럼 한 번 못 쓰면 알림이 계속 안 오는 것에 쓴다.
    static func putRTDB(_ raw: String, _ body: [String: Any], stillWanted: @escaping () async -> Bool = { true }) async -> Bool {
        for wait in [0, 3, 12] as [UInt64] {
            if wait > 0 { try? await Task.sleep(nanoseconds: wait * 1_000_000_000) }
            guard await stillWanted(), let url = await authenticatedRTDBURL(raw) else { continue }
            var req = URLRequest(url: url); req.httpMethod = "PUT"; req.timeoutInterval = 12
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try? JSONSerialization.data(withJSONObject: body)
            if let (_, resp) = try? await URLSession.shared.data(for: req),
               let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) { return true }
        }
        return false
    }

    static func authenticatedRTDBURL(_ raw: String) async -> URL? {
        guard let base = URL(string: raw) else { return nil }
        guard let token = await idToken(), var parts = URLComponents(url: base, resolvingAgainstBaseURL: false) else { return base }
        var items = parts.queryItems ?? []
        items.removeAll { $0.name == "auth" }
        items.append(URLQueryItem(name: "auth", value: token))
        parts.queryItems = items
        return parts.url
    }
}
