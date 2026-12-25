import Foundation
import UIKit

// 웹·네이티브 통일 동기화. Firebase SDK 없이 RTDB REST(PUT/POST/DELETE) + SSE(text/event-stream).
// 스키마(웹과 공용):
//   canvas/book/currentPage              = 현재 페이지 id (둘이 공유)
//   canvas/book/pages/{id}               = { t }
//   canvas/{page}/strokes/{user}/{id}    = { color, size, points:[{x,y,p}], by, t }  (확정 획)
//   canvas/{page}/live/{user}            = { id, color, size, points:[{x,y,p}] }      (생중계)
//   canvas/{page}/meta/passageUrl        = String
// 좌표·필압 정규화(0~1). 확정 획은 "전체(양쪽)"를 구독해 렌더 → 페이지 넘겨도 내 획 복원됨.

let RTDB_URL = "https://kkom-morning-default-rtdb.asia-southeast1.firebasedatabase.app"

struct NetPoint: Codable { var x: Double; var y: Double; var p: Double }
// t = 그린 순서(서버 시각 ms). 화면은 t 순으로 겹쳐 그린다 — 늦게 그은 선이 위.
// b·sd = 붓(nil=펜 · pencil · crayon · hl · erase)·질감 시드. 다이어리(11/21)에 이어 낙서장 RTDB 에도 b·sd 를 쓴다(11/29).
struct NetStroke: Codable { var color: String; var size: Double; var points: [NetPoint]; var t: Double? = nil; var b: String? = nil; var sd: Int? = nil }

// ── 낙서장 보관함(12/25) ──
// 내 획·지우기·댓글·하트를 서버가 받았다고 할 때까지 들고 있다. 화면을 닫아도, 앱을 껐다 켜도 남아 있다가 다시 보낸다.
// 전엔 실패한 획이 화면 안 목록에만 있어서, 다음 획이 성공하면 「저장됐어」로 덮이고 닫으면 사라졌다.
//   · 주소(url) 하나에 할 일 하나 — 나중 것이 앞의 것을 대신한다(그렸다 지우면 지우기만 간다).
//   · 같은 주소로는 한 번에 하나씩만 보낸다 — 지우기가 그리기를 앞질러 지운 획이 되살아나지 않게.
final class CanvasOutbox {
    static let shared = CanvasOutbox()
    struct Item: Codable {
        var seq: Int
        var method: String      // PUT · DELETE · PATCH(전체 지우기: 획 id 들을 null 로)
        var path: String        // canvas/{page}/… (.json 뺀 주소)
        var body: Data?
        var page: String
        var me: String
        var failed = false
        var restored = false    // 앱을 껐다 켜서 되살린 것 — 그사이 없어진 페이지면 버린다
    }

    private let q = DispatchQueue(label: "com.tonbonami.kkommorning.canvas-outbox")
    private var items: [String: Item] = [:]
    private var inFlight: Set<String> = []
    private var seqNo = 0
    private var retryIn: TimeInterval = 5
    private var retryArmed = false
    private var saveArmed = false
    private let file: URL?
    private let root: String
    /// 낙서장 화면이 열려 있는 동안의 저장 결과(메인큐). true=남은 것 없이 다 저장, false=못 간 것이 있음.
    var onResult: ((Bool) -> Void)?

    init(root: String = RTDB_URL, file: URL? = CanvasOutbox.defaultFile) {
        self.root = root; self.file = file
        if let file = file, let d = try? Data(contentsOf: file), let list = try? JSONDecoder().decode([Item].self, from: d) {
            for var it in list.sorted(by: { $0.seq < $1.seq }) {
                seqNo += 1; it.seq = seqNo; it.failed = true; it.restored = true; items[it.path] = it
            }
        }
    }
    private static var defaultFile: URL? {
        guard let dir = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else { return nil }
        return dir.appendingPathComponent("kk-canvas-unsent.json")
    }

    // ── 넣기 ──
    func put(_ path: String, body: Data?, page: String, me: String) { q.async { self.add("PUT", path, body, page, me) } }
    func delete(_ path: String, page: String, me: String) { q.async { self.add("DELETE", path, nil, page, me) } }

    /// 내 획 전부 지우기 — 지금 있는 획 id 만 골라 지운다(폴더째 지우면, 늦게 다시 보낼 때 그 뒤에 그린 획까지 지워진다).
    func clearStrokes(ids: [String], page: String, me: String) {
        q.async {
            let folder = "canvas/\(page)/strokes/\(me)"
            var all = Set(ids)
            for (path, it) in self.items where path.hasPrefix(folder + "/") {
                all.insert(String(path.dropFirst(folder.count + 1)))
                if self.inFlight.contains(path) { self.add("DELETE", path, nil, it.page, it.me) }   // 가는 중인 획은 도착한 뒤 지운다
                else { self.items[path] = nil }
            }
            if let old = self.items[folder] { all.formUnion(Self.clearedIds(old)) }
            guard !all.isEmpty else { return }
            let nulls = Dictionary(uniqueKeysWithValues: all.map { ($0, NSNull()) })
            self.add("PATCH", folder, try? JSONSerialization.data(withJSONObject: nulls), page, me)
        }
    }
    static func clearedIds(_ it: Item) -> [String] {
        guard it.method == "PATCH", let b = it.body, let m = try? JSONSerialization.jsonObject(with: b) as? [String: Any] else { return [] }
        return Array(m.keys)
    }

    /// 페이지를 지웠으면 그 페이지로 갈 것도 버린다.
    func dropPage(_ page: String) {
        q.async { self.items = self.items.filter { $0.value.page != page }; self.saveSoon() }
    }

    /// 아직 서버에 안 닿은 내 일(보낸 순서대로) — 화면에 겹쳐 그린다.
    func waiting(page: String) -> [Item] { q.sync { items.values.filter { $0.page == page }.sorted { $0.seq < $1.seq } } }

    /// 다시 보내기 — 「다시 시도」, 앱을 다시 열 때, 낙서장을 열 때.
    func resume(me: String? = nil) {
        q.async {
            if let me = me { self.items = self.items.filter { $0.value.me == me } }   // 다른 사람으로 로그인했으면 앞사람 것은 버린다
            self.retryIn = 5
            if self.items.isEmpty { self.report(); return }
            self.sendWaiting()
        }
    }

    // ── 보내기(전부 q 안) ──
    private func add(_ method: String, _ path: String, _ body: Data?, _ page: String, _ me: String) {
        seqNo += 1
        items[path] = Item(seq: seqNo, method: method, path: path, body: body, page: page, me: me)
        saveSoon()
        send(path)
    }
    private func sendWaiting() {
        for it in items.values.sorted(by: { $0.seq < $1.seq }) { send(it.path) }
    }
    private func send(_ path: String) {
        guard !inFlight.contains(path), let it = items[path] else { return }
        inFlight.insert(path)
        Task {
            let code: Int
            if it.restored, await self.pageIsGone(it.page) { code = 410 } else { code = await self.request(it) }
            self.q.async { self.finish(it, code) }
        }
    }
    private func finish(_ sent: Item, _ code: Int) {
        inFlight.remove(sent.path)
        let ok = (200..<300).contains(code)
        if let now = items[sent.path] {
            if now.seq != sent.seq { send(sent.path); return }        // 보내는 사이 할 일이 바뀌었다 → 바뀐 것을 보낸다
            // 400·410 = 다시 보내도 안 되는 것(모양이 틀림·없어진 페이지) — 붙들고 있으면 「저장이 안 됐어」가 영영 안 꺼진다
            if ok || code == 400 || code == 410 { items[sent.path] = nil } else { items[sent.path]?.failed = true }
        }
        saveSoon()
        report()
        if ok {
            retryIn = 5
            if items.values.contains(where: { $0.failed }) { sendWaiting() }   // 하나가 갔으면 연결된 것 — 밀린 것도 바로
        } else if !items.isEmpty { armRetry() }
    }
    private func report() {
        let bad = items.values.contains { $0.failed }
        guard bad || items.isEmpty else { return }                     // 아직 가는 중이면 말하지 않는다
        DispatchQueue.main.async { self.onResult?(!bad) }
    }
    private func armRetry() {
        guard !retryArmed else { return }
        retryArmed = true
        q.asyncAfter(deadline: .now() + retryIn) {
            self.retryArmed = false
            self.retryIn = min(60, self.retryIn * 2)
            if self.items.values.contains(where: { $0.failed }) { self.sendWaiting() }
        }
    }
    private func request(_ it: Item) async -> Int {
        guard let url = await KkomAuth.authenticatedRTDBURL("\(root)/\(it.path).json") else { return 0 }
        var req = URLRequest(url: url); req.httpMethod = it.method; req.httpBody = it.body; req.timeoutInterval = 15
        if it.body != nil { req.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        guard let (_, resp) = try? await URLSession.shared.data(for: req) else { return 0 }
        return (resp as? HTTPURLResponse)?.statusCode ?? 0
    }
    private func pageIsGone(_ page: String) async -> Bool {
        guard page != "main", let url = await KkomAuth.authenticatedRTDBURL("\(root)/canvas/book/pages/\(page).json") else { return false }
        var req = URLRequest(url: url); req.timeoutInterval = 10
        guard let (data, resp) = try? await URLSession.shared.data(for: req), (resp as? HTTPURLResponse)?.statusCode == 200 else { return false }
        return String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines) == "null"
    }
    private func saveSoon() {
        guard !saveArmed else { return }
        saveArmed = true
        q.asyncAfter(deadline: .now() + 0.2) {
            self.saveArmed = false
            guard let file = self.file else { return }
            if self.items.isEmpty { try? FileManager.default.removeItem(at: file); return }
            if let d = try? JSONEncoder().encode(Array(self.items.values)) { try? d.write(to: file, options: .atomic) }
        }
    }
}
// ── 낙서장 보관함 끝 ──

final class SyncClient: NSObject, URLSessionDataDelegate {
    let me: String       // "udaeng" | "kkomi"
    let partner: String

    // 현재 페이지 (book에서 옴). 기본 main.
    private(set) var page: String = "main"

    // 콜백 (모두 메인큐)
    var onCurrentPage: ((String) -> Void)?
    var onPages: (([String]) -> Void)?
    var onCommitted: (([(String, NetStroke)]) -> Void)?   // 현재 페이지 확정 획 전체(양쪽), key="user/id"
    var onRemoteLive: ((NetStroke?) -> Void)?
    var onPassage: ((String?) -> Void)?
    var onReact: (([String], [(String, String, String, Double)]) -> Void)?  // likedBy(names), comments[(id,by,text,t ms)]
    // 내 획 저장 결과(서버가 200으로 받았나) — 낙서장 「저장됐어 / 저장이 안 됐어」 표시용(메인큐). 우댕 11/29 「저장 버튼도 없는데 긴가민가」.
    var onCommitResult: ((Bool) -> Void)?
    /// 페이지 넘기기·만들기·지우기·배경 사진 빼기가 안 됐을 때 한 줄(메인큐)
    var onActionFailed: ((String) -> Void)?

    // 모든 상태 접근을 이 serial 큐로 직렬화(레이스 제거). 델리게이트 콜백도 이 큐에서 옴.
    private let q = DispatchQueue(label: "com.tonbonami.kkommorning.sync")
    private var stopped = false
    private lazy var delegateQueue: OperationQueue = {
        let oq = OperationQueue()
        oq.underlyingQueue = q
        oq.maxConcurrentOperationCount = 1
        return oq
    }()

    private lazy var streamSession: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 300
        c.timeoutIntervalForResource = 86400
        c.httpMaximumConnectionsPerHost = 8
        // delegateQueue를 전용 serial 큐로 → didReceive/didComplete가 q에서 실행 = 쓰기와 자동 직렬화.
        return URLSession(configuration: c, delegate: self, delegateQueue: delegateQueue)
    }()

    private enum Kind { case book, strokes, live, meta, react }
    private var tasks: [Int: URLSessionDataTask] = [:]
    private var kindOf: [Int: Kind] = [:]
    private var buffer: [Int: Data] = [:]      // 글자가 아니라 바이트로 모은다 — 한글 한 자가 두 조각으로 나뉘어 오면 깨졌다
    private var refused: Set<Int> = []         // 서버가 거절한 연결(열쇠 만료 등) — 조금 쉬었다 다시 연다
    private var evName: [Int: String] = [:]
    private var evData: [Int: String] = [:]

    // 로컬 상태
    private var bookObj: [String: Any] = [:]
    private var reactObj: [String: Any] = [:]
    private var committed: [String: NetStroke] = [:]   // key "user/id"

    init(me: String) {
        self.me = me
        self.partner = (me == "udaeng") ? "kkomi" : "udaeng"
        super.init()
    }

    // 페이지 스트림은 책(currentPage)을 받은 뒤에 연다 — 전엔 'main'(1쪽)부터 열어 1쪽 획·교재 사진을 잠깐 받았다가
    // 원래 페이지로 넘어갔다(늦게 온 1쪽 사진이 남는 버그의 출발점). 책이 3초 안에 안 오면 그냥 지금 페이지로 연다.
    private var pageStreamsOpened = false
    func start() {
        CanvasOutbox.shared.onResult = { [weak self] ok in self?.onCommitResult?(ok) }
        CanvasOutbox.shared.resume(me: me)   // 지난번에 못 보낸 획부터
        q.async { [weak self] in
            guard let self = self, !self.stopped else { return }
            self.openStream("\(RTDB_URL)/canvas/book.json", kind: .book)
        }
        q.asyncAfter(deadline: .now() + 3) { [weak self] in
            guard let self = self, !self.stopped, !self.pageStreamsOpened else { return }
            self.pageStreamsOpened = true
            self.openPageStreams()
        }
    }

    // 낙서장 닫을 때 호출 — SSE 전부 취소 + 델리게이트 강참조 해제(누수 방지). 이후 재접속 안 함.
    func stop() {
        q.async { [weak self] in
            guard let self = self else { return }
            self.stopped = true
            for (_, t) in self.tasks { t.cancel() }
            self.tasks.removeAll(); self.kindOf.removeAll()
            self.buffer.removeAll(); self.evName.removeAll(); self.evData.removeAll()
        }
        streamSession.invalidateAndCancel()   // self(델리게이트) 강참조 끊김 → SyncClient 해제됨
    }

    private func openPageStreams() {
        openStream("\(RTDB_URL)/canvas/\(page)/strokes.json", kind: .strokes)
        openStream("\(RTDB_URL)/canvas/\(page)/live/\(partner).json", kind: .live)
        openStream("\(RTDB_URL)/canvas/\(page)/meta/passageUrl.json", kind: .meta)
        openStream("\(RTDB_URL)/canvas/\(page)/react.json", kind: .react)
    }

    private func openStream(_ urlStr: String, kind: Kind) {
        guard !stopped else { return }
        Task { [weak self] in
            guard let self = self, let url = await KkomAuth.authenticatedRTDBURL(urlStr) else { return }
            self.q.async { [weak self] in
                guard let self = self, !self.stopped else { return }
                var req = URLRequest(url: url)
                req.setValue("text/event-stream", forHTTPHeaderField: "Accept")
                let task = self.streamSession.dataTask(with: req)
                let id = task.taskIdentifier
                self.tasks[id] = task; self.kindOf[id] = kind; self.buffer[id] = Data()
                task.resume()
            }
        }
    }

    // 페이지 전환: 확정/라이브/지문 스트림만 교체(book 스트림은 유지)
    private func switchPage(to newPage: String) {
        guard newPage != page else { return }
        page = newPage
        committed.removeAll()
        reactObj.removeAll()
        DispatchQueue.main.async {
            self.onCommitted?([])
            self.onRemoteLive?(nil)
            self.onPassage?(nil)
            self.onReact?([], [])
        }
        for (id, k) in kindOf where k == .strokes || k == .live || k == .meta || k == .react {
            kindOf[id] = nil
            tasks[id]?.cancel(); tasks[id] = nil
            buffer[id] = nil; evName[id] = nil; evData[id] = nil
        }
        openPageStreams()
    }

    // ── 쓰기 ── 남아야 하는 것(획·지우기·댓글·하트)은 보관함으로, 순간인 것(생중계)만 바로.
    private var strokeNo = 0
    private static let pendingT = 1e15   // 서버 시각이 오기 전 획의 자리 — 늘 맨 위, 그중에선 그린 순서대로
    func commit(id: String, _ s: NetStroke) {
        q.async { [weak self] in
            guard let self = self else { return }
            // t는 서버 시각(.sv) — 둘이 같이 그릴 때 기기 시계가 어긋나도 순서가 안 뒤집히게(사이담 대조 2026-10-27)
            var dict: [String: Any] = ["color": s.color, "size": s.size,
                                       "points": s.points.map { ["x": $0.x, "y": $0.y, "p": $0.p] },
                                       "by": self.me == "udaeng" ? "우댕" : "꼼이", "t": [".sv": "timestamp"]]
            if let b = s.b { dict["b"] = b }      // 붓(pencil·crayon·hl) — 없으면 펜
            if let sd = s.sd { dict["sd"] = sd }  // 연필·크레파스 질감 시드
            CanvasOutbox.shared.put("canvas/\(self.page)/strokes/\(self.me)/\(id)", body: self.jsonData(dict), page: self.page, me: self.me)
            var pending = s
            self.strokeNo += 1
            pending.t = Self.pendingT + Double(self.strokeNo)
            self.committed["\(self.me)/\(id)"] = pending   // 낙관적 로컬 반영(에코 오면 동일 id로 덮임)
        }
    }
    func deleteMine(id: String) {
        q.async { [weak self] in
            guard let self = self else { return }
            CanvasOutbox.shared.delete("canvas/\(self.page)/strokes/\(self.me)/\(id)", page: self.page, me: self.me)
            self.committed["\(self.me)/\(id)"] = nil
        }
    }
    func clearMine() {
        q.async { [weak self] in
            guard let self = self else { return }
            let mine = self.committed.keys.filter { $0.hasPrefix("\(self.me)/") }
            CanvasOutbox.shared.clearStrokes(ids: mine.map { String($0.dropFirst(self.me.count + 1)) }, page: self.page, me: self.me)
            self.write("PUT", "\(RTDB_URL)/canvas/\(self.page)/live/\(self.me).json", body: "null".data(using: .utf8))
            for k in mine { self.committed[k] = nil }
        }
    }
    func publishLive(_ s: NetStroke?, id: String) {
        q.async { [weak self] in
            guard let self = self else { return }
            guard let s = s else {
                self.write("PUT", "\(RTDB_URL)/canvas/\(self.page)/live/\(self.me).json", body: "null".data(using: .utf8)); return
            }
            var dict: [String: Any] = ["id": id, "color": s.color, "size": s.size,
                                       "points": s.points.map { ["x": $0.x, "y": $0.y, "p": $0.p] }]
            if let b = s.b { dict["b"] = b }
            if let sd = s.sd { dict["sd"] = sd }
            self.write("PUT", "\(RTDB_URL)/canvas/\(self.page)/live/\(self.me).json", body: self.jsonData(dict))
        }
    }

    // 페이지 만들기/이동 (book)
    func createPage() {
        let id = "p_\(Int(Date().timeIntervalSince1970 * 1000))"
        // 목록에 들어간 뒤에 넘어간다 — 목록엔 없고 「지금 페이지」만 바뀌는 일이 없게
        write("PUT", "\(RTDB_URL)/canvas/book/pages/\(id).json",
              body: jsonData(["t": Int(Date().timeIntervalSince1970 * 1000)])) { [weak self] ok in
            guard let self = self else { return }
            guard ok else { self.tellFailed("새 페이지를 못 만들었어"); return }
            self.setCurrentPage(id)
        }
    }
    func setCurrentPage(_ id: String) {
        write("PUT", "\(RTDB_URL)/canvas/book/currentPage.json", body: "\"\(id)\"".data(using: .utf8)) { [weak self] ok in
            if !ok { self?.tellFailed("페이지를 못 넘겼어") }
        }
    }
    // 페이지 삭제: 먼저 다른 페이지(next)로 넘어간 뒤 그 페이지 데이터(획·지문·라이브) + 목록 항목 제거.
    func deletePage(_ id: String, next: String) {
        write("PUT", "\(RTDB_URL)/canvas/book/currentPage.json", body: "\"\(next)\"".data(using: .utf8)) { [weak self] ok in
            guard let self = self else { return }
            guard ok else { self.tellFailed("페이지를 못 지웠어"); return }
            CanvasOutbox.shared.dropPage(id)
            self.write("DELETE", "\(RTDB_URL)/canvas/book/pages/\(id).json", body: nil) { [weak self] ok in
                guard let self = self else { return }
                guard ok else { self.tellFailed("페이지를 못 지웠어"); return }
                self.write("DELETE", "\(RTDB_URL)/canvas/\(id).json", body: nil)  // 획·지문·라이브·리액션 통째로
            }
        }
    }
    func setPassage(_ url: String?) {
        q.async { [weak self] in
            guard let self = self else { return }
            let path = "\(RTDB_URL)/canvas/\(self.page)/meta/passageUrl.json"
            self.write(url == nil ? "DELETE" : "PUT", path, body: url.flatMap { "\"\($0)\"".data(using: .utf8) }) { [weak self] ok in
                if !ok { self?.tellFailed(url == nil ? "배경 사진을 못 뺐어" : "배경 사진을 못 넣었어") }
            }
        }
    }
    private func tellFailed(_ text: String) { DispatchQueue.main.async { self.onActionFailed?(text) } }

    // 하트/댓글 — 보관함으로 보내고, 아직 안 간 것도 화면엔 바로 보인다(emitReact)
    func toggleLike(_ on: Bool) {
        q.async { [weak self] in
            guard let self = self else { return }
            let path = "canvas/\(self.page)/react/likes/\(self.me)"
            if on { CanvasOutbox.shared.put(path, body: "true".data(using: .utf8), page: self.page, me: self.me) }
            else { CanvasOutbox.shared.delete(path, page: self.page, me: self.me) }
            self.emitReact()
        }
    }
    func addComment(_ text: String) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        q.async { [weak self] in
            guard let self = self else { return }
            let id = "c_\(Int(Date().timeIntervalSince1970 * 1000))"
            let by = self.me == "udaeng" ? "우댕" : "꼼이"
            CanvasOutbox.shared.put("canvas/\(self.page)/react/comments/\(id)",
                                    body: self.jsonData(["by": by, "text": String(t.prefix(500)), "t": Int(Date().timeIntervalSince1970 * 1000)]),
                                    page: self.page, me: self.me)
            self.emitReact()
        }
    }
    func deleteComment(_ id: String) {
        q.async { [weak self] in
            guard let self = self else { return }
            CanvasOutbox.shared.delete("canvas/\(self.page)/react/comments/\(id)", page: self.page, me: self.me)
            self.emitReact()
        }
    }

    /// 저장이 안 된 것을 지금 다시 보낸다(「다시 시도」). 결과는 onCommitResult 로 다시 알린다.
    func retryFailedCommits() { CanvasOutbox.shared.resume() }

    private func jsonData(_ obj: Any) -> Data? { try? JSONSerialization.data(withJSONObject: obj) }
    /// done: 서버가 2xx 로 받았으면 true(인증 주소를 못 만들었거나 네트워크 실패면 false). 메인큐 보장 안 함.
    private func write(_ method: String, _ urlStr: String, body: Data?, done: ((Bool) -> Void)? = nil) {
        Task {
            guard let url = await KkomAuth.authenticatedRTDBURL(urlStr) else { done?(false); return }
            var req = URLRequest(url: url); req.httpMethod = method; req.httpBody = body; req.timeoutInterval = 15
            if body != nil { req.setValue("application/json", forHTTPHeaderField: "Content-Type") }
            URLSession.shared.dataTask(with: req) { _, response, error in
                let code = (response as? HTTPURLResponse)?.statusCode ?? 0
                done?(error == nil && (200..<300).contains(code))
            }.resume()
        }
    }

    // ── SSE 수신 ──
    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        let id = dataTask.taskIdentifier
        guard kindOf[id] != nil else { return }   // 이미 닫은 연결
        if let code = (dataTask.response as? HTTPURLResponse)?.statusCode, code != 200 { refused.insert(id); return }
        var buf = buffer[id] ?? Data()
        buf.append(data)
        var from = buf.startIndex
        while let nl = buf[from...].firstIndex(of: 0x0A) {
            let line = String(decoding: buf[from ..< nl], as: UTF8.self)
            from = buf.index(after: nl)
            processLine(id, line)
            guard kindOf[id] != nil else { return }   // 읽는 중에 페이지가 바뀌어 닫혔다
        }
        buffer[id] = Data(buf[from...])
    }

    private func processLine(_ id: Int, _ raw: String) {
        let line = raw.hasSuffix("\r") ? String(raw.dropLast()) : raw
        if line.isEmpty {
            if let ev = evName[id], let d = evData[id] { dispatch(id, ev, d) }
            evName[id] = nil; evData[id] = nil
            return
        }
        if line.hasPrefix("event:") {
            evName[id] = line.dropFirst(6).trimmingCharacters(in: .whitespaces)
        } else if line.hasPrefix("data:") {
            evData[id, default: ""] += line.dropFirst(5).trimmingCharacters(in: .whitespaces)
        }
    }

    private func dispatch(_ id: Int, _ event: String, _ dataJSON: String) {
        // 열쇠가 만료됐거나(한 시간) 서버가 끊겠다고 한 것 — 연결은 살아 있는데 소식만 안 오는 상태가 된다 → 닫고 새 열쇠로 다시 연다
        if event == "auth_revoked" || event == "cancel" {
            if event == "cancel" { refused.insert(id) }
            tasks[id]?.cancel()
            return
        }
        guard event == "put" || event == "patch" else { return }
        guard let d = dataJSON.data(using: .utf8), let kind = kindOf[id],
              let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        let path = obj["path"] as? String ?? "/"
        // patch = 그 아래 이름들만 바뀐 것 — 통째로 바꾸면 안 된다. 하나씩 put 처럼 넣는다.
        if event == "patch", let many = obj["data"] as? [String: Any] {
            for (k, v) in many { apply(kind, path: (path == "/" ? "" : path) + "/" + k, value: Self.nonNull(v)) }
        } else {
            apply(kind, path: path, value: Self.nonNull(obj["data"]))
        }
    }
    /// JSON null 은 NSNull 로 온다 — 그대로 넣으면 지운 페이지가 목록에 빈 칸으로 남는다.
    private static func nonNull(_ v: Any?) -> Any? { v is NSNull ? nil : v }

    private func apply(_ kind: Kind, path: String, value: Any?) {
        switch kind {
        case .book:   applyBook(path: path, value: value)
        case .strokes: applyStrokes(path: path, value: value)
        case .live:
            let s = Self.decodeStroke(value)
            DispatchQueue.main.async { self.onRemoteLive?(s) }
        case .meta:
            let url = value as? String
            DispatchQueue.main.async { self.onPassage?(url) }
        case .react: applyReact(path: path, value: value)
        }
    }

    // book: currentPage + pages 파싱
    private func applyBook(path: String, value: Any?) {
        let comps = path.split(separator: "/").map(String.init)
        if path == "/" {
            bookObj = (value as? [String: Any]) ?? [:]
        } else if comps.count == 1 {
            if let v = value { bookObj[comps[0]] = v } else { bookObj.removeValue(forKey: comps[0]) }
        } else if comps.count == 2 {
            var sub = bookObj[comps[0]] as? [String: Any] ?? [:]
            if let v = value { sub[comps[1]] = v } else { sub.removeValue(forKey: comps[1]) }
            bookObj[comps[0]] = sub
        }
        let cp = (bookObj["currentPage"] as? String) ?? "main"
        let pagesMap = bookObj["pages"] as? [String: Any] ?? [:]
        let pageList = pagesMap.sorted { a, b in tOf(a.value) < tOf(b.value) }.map { $0.key }
        DispatchQueue.main.async {
            self.onPages?(pageList.isEmpty ? ["main"] : pageList)
            self.onCurrentPage?(cp)
        }
        if !pageStreamsOpened {
            pageStreamsOpened = true
            page = cp
            openPageStreams()
        } else if cp != page { switchPage(to: cp) }
    }
    private func tOf(_ v: Any) -> Double { ((v as? [String: Any])?["t"] as? NSNumber)?.doubleValue ?? 0 }

    // react: canvas/{page}/react = { likes:{user:true}, comments:{id:{by,text,t}} }
    private func applyReact(path: String, value: Any?) {
        let comps = path.split(separator: "/").map(String.init)
        if path == "/" {
            reactObj = (value as? [String: Any]) ?? [:]
        } else if comps.count == 1 {
            if let v = value { reactObj[comps[0]] = v } else { reactObj.removeValue(forKey: comps[0]) }
        } else if comps.count == 2 {
            var sub = reactObj[comps[0]] as? [String: Any] ?? [:]
            if let v = value { sub[comps[1]] = v } else { sub.removeValue(forKey: comps[1]) }
            reactObj[comps[0]] = sub
        } else if comps.count == 3 {
            var sub = reactObj[comps[0]] as? [String: Any] ?? [:]
            var sub2 = sub[comps[1]] as? [String: Any] ?? [:]
            if let v = value { sub2[comps[2]] = v } else { sub2.removeValue(forKey: comps[2]) }
            sub[comps[1]] = sub2
            reactObj[comps[0]] = sub
        }
        emitReact()
    }
    /// 서버가 아는 하트·댓글 + 아직 안 간 내 것을 합쳐 화면에 알린다.
    private func emitReact() {
        let likesMap = reactObj["likes"] as? [String: Any] ?? [:]
        var likes = Set(likesMap.filter { ($0.value as? Bool) == true }.keys)
        var commentsMap = reactObj["comments"] as? [String: Any] ?? [:]
        let base = "canvas/\(page)/react/"
        for it in CanvasOutbox.shared.waiting(page: page) where it.path.hasPrefix(base) {
            let rest = it.path.dropFirst(base.count).split(separator: "/").map(String.init)
            guard rest.count == 2 else { continue }
            if rest[0] == "likes" { if it.method == "PUT" { likes.insert(rest[1]) } else { likes.remove(rest[1]) } }
            if rest[0] == "comments" {
                commentsMap[rest[1]] = it.method == "PUT" ? it.body.flatMap { try? JSONSerialization.jsonObject(with: $0) } : nil
            }
        }
        var likedBy: [String] = []
        if likes.contains("udaeng") { likedBy.append("우댕") }
        if likes.contains("kkomi") { likedBy.append("꼼이") }
        let comments: [(String, String, String, Double)] = commentsMap.compactMap { (id, v) -> (String, String, String, Double)? in
            guard let c = v as? [String: Any], let by = c["by"] as? String, let text = c["text"] as? String else { return nil }
            return (id, by, text, tOf(c))
        }.sorted { a, b in a.3 < b.3 }
        DispatchQueue.main.async { self.onReact?(likedBy, comments) }
    }

    // strokes: canvas/{page}/strokes 전체(양쪽) → committed 갱신
    private func applyStrokes(path: String, value: Any?) {
        let comps = path.split(separator: "/").map(String.init)
        if path == "/" {
            committed.removeAll()
            if let byUser = value as? [String: Any] {
                for (user, byId) in byUser {
                    if let m = byId as? [String: Any] {
                        for (sid, s) in m { if let st = Self.decodeStroke(s) { committed["\(user)/\(sid)"] = st } }
                    }
                }
            }
        } else if comps.count == 1 {   // /{user}
            for k in committed.keys where k.hasPrefix("\(comps[0])/") { committed[k] = nil }
            if let m = value as? [String: Any] {
                for (sid, s) in m { if let st = Self.decodeStroke(s) { committed["\(comps[0])/\(sid)"] = st } }
            }
        } else if comps.count == 2 {   // /{user}/{id}
            let key = "\(comps[0])/\(comps[1])"
            if let st = Self.decodeStroke(value) { committed[key] = st } else { committed[key] = nil }
        }
        // ⚠️ committed는 Dictionary라 꺼내는 순서가 뒤죽박죽(실행마다 달라짐) → 그대로 그리면 나중에 그은 선이
        //    먼저 그은 칠 밑에 깔린다(10/26 꿀벌: 노란 칠 위 검은 선이 아래로). 반드시 t 순, 같으면 key 순으로.
        // 다시 연결되면 서버 것으로 통째로 바뀐다 → 아직 안 간 내 획·지우기를 다시 얹는다(안 그러면 방금 그린 선이 사라져 보인다)
        for it in CanvasOutbox.shared.waiting(page: page) {
            let mine = "canvas/\(page)/strokes/\(me)"
            if it.path == mine { for id in CanvasOutbox.clearedIds(it) { committed["\(me)/\(id)"] = nil }; continue }
            guard it.path.hasPrefix(mine + "/") else { continue }
            let key = "\(me)/\(it.path.dropFirst(mine.count + 1))"
            if it.method == "DELETE" { committed[key] = nil }
            else if committed[key] == nil, let b = it.body, var st = Self.decodeStroke(try? JSONSerialization.jsonObject(with: b)) {
                st.t = Self.pendingT + Double(it.seq); committed[key] = st
            }
        }
        let list = committed.map { ($0.key, $0.value) }.sorted { a, b in
            let ta = a.1.t ?? 0, tb = b.1.t ?? 0
            return ta != tb ? ta < tb : a.0 < b.0
        }
        DispatchQueue.main.async { self.onCommitted?(list) }
    }

    static func decodeStroke(_ any: Any?) -> NetStroke? {
        guard let dict = any as? [String: Any], let color = dict["color"] as? String else { return nil }
        let size = (dict["size"] as? NSNumber)?.doubleValue ?? 6
        guard let ptsAny = dict["points"] as? [[String: Any]] else { return nil }
        let pts = ptsAny.compactMap { p -> NetPoint? in
            guard let x = (p["x"] as? NSNumber)?.doubleValue, let y = (p["y"] as? NSNumber)?.doubleValue else { return nil }
            let pr = (p["p"] as? NSNumber)?.doubleValue ?? 0.5
            return NetPoint(x: x, y: y, p: pr)
        }
        guard pts.count >= 1 else { return nil }
        // b·sd: 낙서장 붓(11/29). 지우개 획(erase)은 낙서장에 없는 형식이라 펜으로 읽는다(그려지지 않게 할 이유가 없음).
        var b = dict["b"] as? String
        if b == "erase" { b = nil }
        return NetStroke(color: color, size: size, points: pts, t: (dict["t"] as? NSNumber)?.doubleValue,
                         b: b, sd: (dict["sd"] as? NSNumber)?.intValue)
    }

    // 재접속 (현재 page 기준으로 다시 열기)
    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        let id = task.taskIdentifier
        guard let kind = kindOf[id] else { return }
        kindOf[id] = nil; tasks[id] = nil; buffer[id] = nil; evName[id] = nil; evData[id] = nil
        let wasRefused = refused.remove(id) != nil || ((task.response as? HTTPURLResponse).map { $0.statusCode != 200 } ?? false)
        guard !stopped else { return }   // 닫는 중이면 재접속 안 함
        q.asyncAfter(deadline: .now() + (wasRefused ? 10 : 2)) { [weak self] in
            guard let self = self, !self.stopped else { return }
            switch kind {
            case .book:    self.openStream("\(RTDB_URL)/canvas/book.json", kind: .book)
            case .strokes: self.openStream("\(RTDB_URL)/canvas/\(self.page)/strokes.json", kind: .strokes)
            case .live:    self.openStream("\(RTDB_URL)/canvas/\(self.page)/live/\(self.partner).json", kind: .live)
            case .meta:    self.openStream("\(RTDB_URL)/canvas/\(self.page)/meta/passageUrl.json", kind: .meta)
            case .react:   self.openStream("\(RTDB_URL)/canvas/\(self.page)/react.json", kind: .react)
            }
        }
    }
}

// ── UIColor ↔ hex ──
extension UIColor {
    func toHex() -> String {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        return String(format: "#%02X%02X%02X", Int(round(r * 255)), Int(round(g * 255)), Int(round(b * 255)))
    }
    convenience init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(
            red: CGFloat((v & 0xFF0000) >> 16) / 255,
            green: CGFloat((v & 0x00FF00) >> 8) / 255,
            blue: CGFloat(v & 0x0000FF) / 255,
            alpha: 1
        )
    }
}
