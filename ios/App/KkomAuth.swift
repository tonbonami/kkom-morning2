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
        #if os(watchOS)
        return .standard
        #else
        return UserDefaults(suiteName: appGroup) ?? .standard
        #endif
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
        if let cached = d.string(forKey: idTokenKey), d.double(forKey: expiryKey) - 300 > now {
            return cached
        }
        guard let refresh = d.string(forKey: refreshKey),
              let apiKey = d.string(forKey: apiKeyKey),
              let url = URL(string: "https://securetoken.googleapis.com/v1/token?key=\(apiKey)") else { return nil }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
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
              let token = json["id_token"] as? String else { return nil }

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
