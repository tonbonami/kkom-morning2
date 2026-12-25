import Foundation

// 꼼모닝 워치 — Firestore REST 클라이언트 (Firebase SDK 없이 URLSession).
// presence·liveHearts는 Firestore에 있음(낙서장만 RTDB). 인증 없음 → apiKey만으로 접근.
// apiKey·projectId는 공개값(웹 번들에도 그대로 노출됨).
//   presence/{이름}      = { lastSeenAt: timestamp, active: bool }
//   liveHearts/{받는이}  = { from, nonce, at }   (nonce 바뀌면 하트 도착)
// 워치가 훑는 대화 한 줄. 짧게 보기용(스크롤로 과거 안 뒤짐).
struct WatchMsg: Equatable { var text: String; var mine: Bool; var atMs: Double }

enum Fire {
    static let projectId = "kkom-morning"
    static let apiKey = "AIzaSyBaIIIwJ5x19svwkmUvVtuQSio0VPcRkQg"
    static let webBase = "https://kkommorning-v2.vercel.app"   // 미세먼지 /api/air 호출용
    static var base: String {
        "https://firestore.googleapis.com/v1/projects/\(projectId)/databases/(default)/documents"
    }

    static func enc(_ s: String) -> String {
        s.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? s
    }

    // HTTP 2xx 여부 — 보내기 성공/실패 판정용(낙관적 '보냈어' 거짓말 방지).
    static func isOK(_ resp: URLResponse) -> Bool {
        (resp as? HTTPURLResponse).map { (200..<300).contains($0.statusCode) } ?? false
    }

    struct PresenceResult { var lastSeenMs: Double?; var active: Bool; var serverNowMs: Double }

    // 상대 접속 상태 읽기. 응답 Date 헤더로 서버 현재시각도 함께 얻어 시계오차 보정.
    static func fetchPresence(of name: String, timeout: TimeInterval = 60) async -> PresenceResult? {
        guard let url = URL(string: "\(base)/presence/\(enc(name))?key=\(apiKey)") else { return nil }
        do {
            var req = URLRequest(url: url); req.timeoutInterval = timeout
            req = await KkomAuth.authorized(req)
            let (data, resp) = try await URLSession.shared.data(for: req)
            let serverNow = serverDateMs(resp) ?? Date().timeIntervalSince1970 * 1000
            // 「기록 없음」은 404 뿐이다. 401·403(열쇠 없음)·500 을 「한 번도 안 들어옴」으로 읽으면 안 된다.
            guard let code = (resp as? HTTPURLResponse)?.statusCode, code == 200 || code == 404 else { return nil }
            guard code == 200,
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let fields = obj["fields"] as? [String: Any] else {
                // 404 → 아직 기록 없음(하지만 서버시각은 확보)
                return PresenceResult(lastSeenMs: nil, active: false, serverNowMs: serverNow)
            }
            let active = ((fields["active"] as? [String: Any])?["booleanValue"] as? Bool) ?? false
            var lastSeen: Double? = nil
            if let ts = (fields["lastSeenAt"] as? [String: Any])?["timestampValue"] as? String {
                lastSeen = parseTS(ts)
            }
            return PresenceResult(lastSeenMs: lastSeen, active: active, serverNowMs: serverNow)
        } catch { return nil }
    }

    // 미세먼지 — 웹 /api/air 공개 라우트 호출 (data.go.kr 키는 서버가 처리)
    struct AirResult { var grade: String; var pm10: Int?; var pm25: Int? }
    static func fetchAir(station: String, region: String) async -> AirResult? {
        let s = station.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? station
        let r = region.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? region
        guard let url = URL(string: "\(webBase)/api/air?station=\(s)&region=\(r)"),
              let (data, _) = try? await URLSession.shared.data(from: url),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        let grade = obj["grade"] as? String ?? "정보 없음"
        let pm10 = (obj["pm10"] as? NSNumber)?.intValue
        let pm25 = (obj["pm25"] as? NSNumber)?.intValue
        return AirResult(grade: grade, pm10: pm10, pm25: pm25)
    }

    // 하트 푸시 — 상대 잠금 기기에도 알림(연타 쿨다운은 서버). 라이브 하트와 별개.
    @discardableResult
    static func notifyHeart(from: String, to: String) async -> Bool {
        guard let url = URL(string: "\(webBase)/api/heart") else { return false }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["from": from, "to": to])
        req = await KkomAuth.authorized(req)
        guard let (_, resp) = try? await URLSession.shared.data(for: req) else { return false }
        return isOK(resp)
    }

    // 범프 — 폰 QuickReplyBar와 동일: /api/bump로 상대에게 푸시. from/to는 한글 이름(우댕/꼼이).
    @discardableResult
    static func sendBump(from: String, to: String, kind: String) async -> Bool {
        guard let url = URL(string: "\(webBase)/api/bump") else { return false }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["from": from, "to": to, "kind": kind])
        req = await KkomAuth.authorized(req)
        guard let (_, resp) = try? await URLSession.shared.data(for: req) else { return false }
        return isOK(resp)
    }

    // 하트/스티커 던지기 — 상대 liveHearts doc을 덮어씀(nonce 매번 새로). 웹 throwHeart와 동일 스키마 + emoji.
    @discardableResult
    static func fling(from: String, to: String, emoji: String) async -> Bool {
        guard let url = URL(string: "\(base)/liveHearts/\(enc(to))?key=\(apiKey)") else { return false }
        // ⚠️ 애플워치(arm64_32)는 Int가 32비트 → 밀리초(≈1.75조)를 Int로 넣으면 오버플로 크래시. Int64 필수.
        let nonce = "\(Int64(Date().timeIntervalSince1970 * 1000))_w\(Int.random(in: 100000...999999))"
        let body: [String: Any] = ["fields": [
            "from":  ["stringValue": from],
            "nonce": ["stringValue": nonce],
            "at":    ["timestampValue": formatTS(Date())],
            "emoji": ["stringValue": emoji],
        ]]
        return await patch(url, body)
    }

    // 내(워치) 접속을 presenceWatch/{name}에 기록 — 폰 presence(presence/{name})와 별개.
    //   폰/웹이 "폰 켜짐=지금 함께 / 워치만 켜짐=워치로 보는 중"을 구분하게 한다. atMs는 시계보정된 서버시각.
    //   워치는 입력이 제한이라, 상대가 '길게 답장은 못 하지만 여기 있다'를 알 수 있게 하는 신호.
    @discardableResult
    static func writeWatchPresence(name: String, atMs: Double) async -> Bool {
        guard let url = URL(string: "\(base)/presenceWatch/\(enc(name))?key=\(apiKey)") else { return false }
        // authed = 워치가 로그인 열쇠를 들고 있나(폰 presence 와 같은 뜻, docs/lock-runbook.md)
        let authed = await KkomAuth.idToken() != nil
        let body: [String: Any] = ["fields": [
            "name":       ["stringValue": name],
            "authed":     ["booleanValue": authed],
            "active":     ["booleanValue": true],
            "lastSeenAt": ["timestampValue": formatTS(Date(timeIntervalSince1970: atMs / 1000))],
        ]]
        return await patch(url, body)
    }

    // 오늘 내 기분 저장 — moods/{name}_{day}. 웹 setMyMood와 동일 스키마.
    @discardableResult
    static func setMood(name: String, emoji: String, day: String) async -> Bool {
        guard let url = URL(string: "\(base)/moods/\(enc("\(name)_\(day)"))?key=\(apiKey)") else { return false }
        let body: [String: Any] = ["fields": [
            "name":      ["stringValue": name],
            "day":       ["stringValue": day],
            "emoji":     ["stringValue": emoji],
            "note":      ["stringValue": ""],
            "updatedAt": ["timestampValue": formatTS(Date())],
        ]]
        return await patch(url, body)
    }

    // 오늘 고른 기분 읽기 — 폰에서 골랐거나 워치 앱을 다시 열어도 고른 얼굴이 보이게.
    //   바깥 nil = 못 읽음(그대로 둔다), 안쪽 nil = 아직 안 고름.
    static func fetchMood(name: String, day: String) async -> String?? {
        guard let url = URL(string: "\(base)/moods/\(enc("\(name)_\(day)"))?key=\(apiKey)"),
              let (data, resp) = try? await URLSession.shared.data(for: await KkomAuth.authorized(URLRequest(url: url))) else { return nil }
        if (resp as? HTTPURLResponse)?.statusCode == 404 { return .some(nil) }
        guard isOK(resp), let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let fields = obj["fields"] as? [String: Any] else { return nil }
        return .some((fields["emoji"] as? [String: Any])?["stringValue"] as? String)
    }

    // 꼼이나우에 상대가 두고 간 선물 — gifts/{나}.items 의 마지막 것(웹 lib/gifts.ts 와 같은 모양, 옛 단일 모양도 읽는다).
    //   바깥 nil = 못 읽음, 안쪽 nil = 두고 간 것이 없음(내가 고맙다고 눌러 치웠음).
    static func fetchGift(for me: String) async -> String?? {
        guard let url = URL(string: "\(base)/gifts/\(enc(me))?key=\(apiKey)"),
              let (data, resp) = try? await URLSession.shared.data(for: await KkomAuth.authorized(URLRequest(url: url))) else { return nil }
        if (resp as? HTTPURLResponse)?.statusCode == 404 { return .some(nil) }
        guard isOK(resp), let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        let fields = obj["fields"] as? [String: Any] ?? [:]
        let items = ((fields["items"] as? [String: Any])?["arrayValue"] as? [String: Any])?["values"] as? [[String: Any]] ?? []
        let last = (items.last?["mapValue"] as? [String: Any])?["fields"] as? [String: Any] ?? fields
        return .some((last["item"] as? [String: Any])?["stringValue"] as? String)
    }

    @discardableResult
    private static func patch(_ url: URL, _ body: [String: Any]) async -> Bool {
        var req = URLRequest(url: url)
        req.httpMethod = "PATCH"
        req.timeoutInterval = 20
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        req = await KkomAuth.authorized(req)
        guard let (_, resp) = try? await URLSession.shared.data(for: req) else { return false }
        return isOK(resp)
    }

    // 받은 하트·범프 — 상대가 덮어쓰는 문서 하나를 훑는다. 「문서가 없음」과 「못 읽음」을 나눈다
    //   (못 읽은 것을 없음으로 치면, 다음에 읽혔을 때 지난 하트가 방금 온 것처럼 다시 날아온다).
    enum Nonce { case failed, none, found(nonce: String, what: String) }
    static func fetchHeartNonce(for me: String) async -> Nonce { await fetchNonce("liveHearts/\(enc(me))", field: "emoji", fallback: "❤️") }
    // 범프는 messages에 안 남아 이게 없으면 워치에 안 뜬다. kind로 '보고싶어' 라벨을 그린다.
    static func fetchBumpNonce(for me: String) async -> Nonce { await fetchNonce("liveBumps/\(enc(me))", field: "kind", fallback: "") }
    private static func fetchNonce(_ path: String, field: String, fallback: String) async -> Nonce {
        guard let url = URL(string: "\(base)/\(path)?key=\(apiKey)"),
              let (data, resp) = try? await URLSession.shared.data(for: await KkomAuth.authorized(URLRequest(url: url))) else { return .failed }
        if (resp as? HTTPURLResponse)?.statusCode == 404 { return .none }
        guard isOK(resp), let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let fields = obj["fields"] as? [String: Any],
              let nonce = (fields["nonce"] as? [String: Any])?["stringValue"] as? String else { return .failed }
        return .found(nonce: nonce, what: (fields[field] as? [String: Any])?["stringValue"] as? String ?? fallback)
    }

    // ── 채팅 (꼼톡) ── messages 컬렉션 직접. 폰 채팅과 같은 스키마({from,text,createdAt}).
    // 워치는 최근 몇 줄만 훑고, 답장은 받아쓰기/프리셋/꼼이미니 토큰. (단어) 토큰은 폰이 그림으로 렌더.
    // nowMs(서버 시각)보다 뒤인 톡은 뺀다 — 타임캡슐은 도착할 때가 저장 시각이라, 안 거르면 도착 전에 워치에만 먼저 보인다.
    static func fetchRecentMessages(me: String, nowMs: Double, limit: Int = 8) async -> [WatchMsg]? {
        guard let url = URL(string: "\(base):runQuery?key=\(apiKey)") else { return nil }
        let q: [String: Any] = ["structuredQuery": [
            "from": [["collectionId": "messages"]],
            "where": ["fieldFilter": [
                "field": ["fieldPath": "createdAt"], "op": "LESS_THAN_OR_EQUAL",
                "value": ["timestampValue": formatTS(Date(timeIntervalSince1970: nowMs / 1000 + 5))],   // 5초 = 방금 온 톡을 놓치지 않을 여유
            ]],
            "orderBy": [["field": ["fieldPath": "createdAt"], "direction": "DESCENDING"]],
            "limit": limit,
        ]]
        var req = URLRequest(url: url); req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: q)
        req = await KkomAuth.authorized(req)
        guard let (data, resp) = try? await URLSession.shared.data(for: req), isOK(resp),
              let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return nil }
        var out: [WatchMsg] = []
        for item in arr {
            guard let doc = item["document"] as? [String: Any],
                  let fields = doc["fields"] as? [String: Any] else { continue }
            if (fields["deleted"] as? [String: Any])?["booleanValue"] as? Bool == true { continue }
            let from = (fields["from"] as? [String: Any])?["stringValue"] as? String ?? ""
            let text = (fields["text"] as? [String: Any])?["stringValue"] as? String ?? ""
            let hasSticker = fields["sticker"] != nil
            let hasImg = fields["imageUrl"] != nil
            let hasVid = fields["videoUrl"] != nil
            let hasAud = fields["audioUrl"] != nil
            let display = !text.isEmpty ? text
                : hasSticker ? "🐶 이모티콘"
                : hasImg ? "📷 사진"
                : hasVid ? "🎬 동영상"
                : hasAud ? "🎤 음성" : ""
            if display.isEmpty { continue }
            var atMs: Double = 0
            if let ts = (fields["createdAt"] as? [String: Any])?["timestampValue"] as? String { atMs = parseTS(ts) ?? 0 }
            out.append(WatchMsg(text: display, mine: from == me, atMs: atMs))
        }
        return out.reversed()   // 오래된 → 최신 순
    }

    // 답장 보내기 — messages doc 생성(폰 addDoc과 동일) + /api/message로 상대 푸시.
    // ⚠️ createdAt은 워치 로컬시각이 아니라 **서버 보정시각(atMs)**을 쓴다 — open rules라 request.time
    //    강제가 없어서, 시계 오차가 크면 폰이 보낸 것과 순서가 뒤집힌다. WatchStore가 serverNow()를 넘긴다.
    // 성공 판정 = messages doc 기록(2xx). 기록만 되면 상대 앱에 뜨고 대화에 남는다. 알림(/api/message)은 기록된 뒤에만 —
    //   전엔 저장이 안 돼도 알림부터 나가, 상대 폰에 알림만 오고 톡은 없었다(4초마다 되풀이).
    // id = 보내기 하나의 이름표. 「없을 때만」 만들고 이미 있으면(답을 못 들었을 뿐 저장은 됨) 성공 → 같은 톡이 두 번 안 남는다.
    @discardableResult
    static func sendChat(id: String, from: String, to: String, text: String, atMs: Double) async -> Bool {
        guard let url = URL(string: "\(base)/messages/\(id)?currentDocument.exists=false&key=\(apiKey)") else { return false }
        let ts = formatTS(Date(timeIntervalSince1970: (atMs > 0 ? atMs : Date().timeIntervalSince1970 * 1000) / 1000))
        var req = URLRequest(url: url); req.httpMethod = "PATCH"; req.timeoutInterval = 20
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["fields": [
            "from":      ["stringValue": from],
            "text":      ["stringValue": text],
            "createdAt": ["timestampValue": ts],
        ]])
        req = await KkomAuth.authorized(req)
        guard let (_, resp) = try? await URLSession.shared.data(for: req),
              isOK(resp) || (resp as? HTTPURLResponse)?.statusCode == 409 else { return false }
        if let url = URL(string: "\(webBase)/api/message") {
            var push = URLRequest(url: url); push.httpMethod = "POST"; push.timeoutInterval = 15
            push.setValue("application/json", forHTTPHeaderField: "Content-Type")
            push.httpBody = try? JSONSerialization.data(withJSONObject: ["from": from, "to": to, "text": text, "id": id])
            _ = try? await URLSession.shared.data(for: await KkomAuth.authorized(push))
        }
        return true
    }

    // ── 시각 헬퍼 ──
    static func serverDateMs(_ resp: URLResponse) -> Double? {
        guard let http = resp as? HTTPURLResponse, let ds = http.value(forHTTPHeaderField: "Date") else { return nil }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "GMT")
        f.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
        return f.date(from: ds).map { $0.timeIntervalSince1970 * 1000 }
    }
    // Firestore 타임스탬프(가변 소수부) → ms. 소수부는 버리고 초 단위로 파싱(‘N분 전’엔 충분).
    static func parseTS(_ s: String) -> Double? {
        var str = s
        if let dot = str.firstIndex(of: "."), let z = str.firstIndex(of: "Z") {
            str.removeSubrange(dot..<z)
        }
        let iso = ISO8601DateFormatter(); iso.formatOptions = [.withInternetDateTime]
        return iso.date(from: str).map { $0.timeIntervalSince1970 * 1000 }
    }
    static func formatTS(_ d: Date) -> String {
        let iso = ISO8601DateFormatter(); iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return iso.string(from: d)
    }
}
