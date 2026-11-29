import Foundation
import ImageIO
import SwiftUI
import UIKit
import WidgetKit

private let photoAppGroup = "group.com.tonbonami.kkommorning"
private let photoWidgetKind = "KkomPhotoWidget"

enum PhotoEntryKind {
    case photo
    case doodle
    case empty
}

struct PhotoEntry: TimelineEntry {
    let date: Date
    let kind: PhotoEntryKind
    let image: UIImage?
    let doodle: DecodedDoodle?
    let from: String?
    let caption: String?
    let sentAt: Date?
    /// 보낸 사람 캐릭터(브이)를 사진 위에 얹을지 — 없으면(옛 문서) 얹는다. 우댕 11/29 「찍으면 꿀됑이 브이」.
    var withChar: Bool? = nil

    static func empty(at date: Date = Date()) -> PhotoEntry {
        PhotoEntry(date: date, kind: .empty, image: nil, doodle: nil,
                   from: nil, caption: nil, sentAt: nil)
    }
}

private struct CachedPhotoMeta: Codable {
    let kind: String
    let url: String?
    let doodle: String?
    let caption: String?
    let from: String?
    let atMs: Double
    var withChar: Bool? = nil
}

private enum PhotoWidgetStore {
    static let metaKey = "kkomPhotoWidgetMeta"
    static let fileName = "kkom-photo-widget.jpg"
    static var defaults: UserDefaults { UserDefaults(suiteName: photoAppGroup) ?? .standard }
    static var imageURL: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: photoAppGroup)?
            .appendingPathComponent(fileName)
    }

    static func loadMeta() -> CachedPhotoMeta? {
        #if DEBUG
        // 시뮬레이터 견본 — 맥에서 앱그룹 폴더에 kkom-photo-widget-demo.json 을 넣으면 그걸 보여 준다(앱 실행·실계정 없이 모양만). 출시 빌드엔 없음.
        if let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: photoAppGroup)?
            .appendingPathComponent("kkom-photo-widget-demo.json"),
           let data = try? Data(contentsOf: url),
           let demo = try? JSONDecoder().decode(CachedPhotoMeta.self, from: data) { return demo }
        #endif
        guard let data = defaults.data(forKey: metaKey) else { return nil }
        return try? JSONDecoder().decode(CachedPhotoMeta.self, from: data)
    }

    static func save(meta: CachedPhotoMeta) {
        if let data = try? JSONEncoder().encode(meta) { defaults.set(data, forKey: metaKey) }
    }

    static func loadImage() -> UIImage? {
        guard let url = imageURL, let data = try? Data(contentsOf: url) else { return nil }
        return downsample(data, maxPixel: 700)
    }

    static func saveImage(_ image: UIImage) -> UIImage? {
        guard let data = image.jpegData(compressionQuality: 0.86), let url = imageURL else { return image }
        try? data.write(to: url, options: .atomic)
        return downsample(data, maxPixel: 700) ?? image
    }

    static func downsample(_ data: Data, maxPixel: CGFloat) -> UIImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: Int(maxPixel),
        ]
        guard let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        return UIImage(cgImage: cgImage)
    }
}

private enum PhotoWidgetLoader {
    static let projectId = "kkom-morning"

    static func myName() -> String? {
        switch PhotoWidgetStore.defaults.string(forKey: "pushUser") {
        case "udaeng": return "우댕"
        case "kkomi": return "꼼이"
        default: return nil
        }
    }

    static func cachedEntry(at date: Date = Date()) -> PhotoEntry {
        guard let meta = PhotoWidgetStore.loadMeta() else { return .empty(at: date) }
        return entry(meta: meta, image: meta.kind == "photo" ? PhotoWidgetStore.loadImage() : nil, date: date)
    }

    static func load(at date: Date = Date()) async -> PhotoEntry {
        guard let name = myName() else { return cachedEntry(at: date) }
        guard let remote = await fetchMeta(name: name) else { return cachedEntry(at: date) }

        if let cached = PhotoWidgetStore.loadMeta(), cached.atMs == remote.atMs, cached.kind == remote.kind {
            let hit = entry(meta: cached, image: cached.kind == "photo" ? PhotoWidgetStore.loadImage() : nil, date: date)
            if hit.kind != .empty { return hit }
        }

        if remote.kind == "doodle", decodeDoodle(remote.doodle) != nil {
            PhotoWidgetStore.save(meta: remote)
            return entry(meta: remote, image: nil, date: date)
        }
        if remote.kind == "photo", let raw = remote.url, let url = URL(string: raw),
           let (data, response) = try? await URLSession.shared.data(from: url),
           let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
           let image = PhotoWidgetStore.downsample(data, maxPixel: 700) {
            let cachedImage = PhotoWidgetStore.saveImage(image)
            PhotoWidgetStore.save(meta: remote)
            return entry(meta: remote, image: cachedImage, date: date)
        }
        return cachedEntry(at: date)
    }

    private static func fetchMeta(name: String) async -> CachedPhotoMeta? {
        let encoded = name.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? name
        let apiKey = KkomAuth.payload()?["apiKey"] ?? ""
        let suffix = apiKey.isEmpty ? "" : "?key=\(apiKey)"
        guard let url = URL(string: "https://firestore.googleapis.com/v1/projects/\(projectId)/databases/(default)/documents/widgetPhoto/\(encoded)\(suffix)") else { return nil }
        var request = URLRequest(url: url)
        request.timeoutInterval = 8
        request = await KkomAuth.authorized(request)
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let fields = json["fields"] as? [String: Any],
              let kind = string(fields, "kind"), (kind == "photo" || kind == "doodle"),
              let from = string(fields, "from"),
              let atMs = number(fields, "atMs") else { return nil }
        return CachedPhotoMeta(
            kind: kind,
            url: string(fields, "url"),
            doodle: string(fields, "doodle"),
            caption: string(fields, "caption"),
            from: from,
            atMs: atMs,
            withChar: bool(fields, "withChar")
        )
    }

    private static func string(_ fields: [String: Any], _ key: String) -> String? {
        (fields[key] as? [String: Any])?["stringValue"] as? String
    }

    private static func bool(_ fields: [String: Any], _ key: String) -> Bool? {
        (fields[key] as? [String: Any])?["booleanValue"] as? Bool
    }

    private static func number(_ fields: [String: Any], _ key: String) -> Double? {
        guard let value = fields[key] as? [String: Any] else { return nil }
        if let raw = value["integerValue"] as? String { return Double(raw) }
        if let raw = value["integerValue"] as? NSNumber { return raw.doubleValue }
        if let raw = value["doubleValue"] as? NSNumber { return raw.doubleValue }
        return nil
    }

    private static func entry(meta: CachedPhotoMeta, image: UIImage?, date: Date) -> PhotoEntry {
        let sentAt = Date(timeIntervalSince1970: meta.atMs / 1000)
        if meta.kind == "photo", let image {
            return PhotoEntry(date: date, kind: .photo, image: image, doodle: nil,
                              from: meta.from, caption: meta.caption, sentAt: sentAt, withChar: meta.withChar)
        }
        if meta.kind == "doodle", let doodle = decodeDoodle(meta.doodle) {
            return PhotoEntry(date: date, kind: .doodle, image: nil, doodle: doodle,
                              from: meta.from, caption: meta.caption, sentAt: sentAt)
        }
        return .empty(at: date)
    }
}

struct KkomPhotoProvider: TimelineProvider {
    func placeholder(in context: Context) -> PhotoEntry { .empty() }

    func getSnapshot(in context: Context, completion: @escaping (PhotoEntry) -> Void) {
        completion(PhotoWidgetLoader.cachedEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PhotoEntry>) -> Void) {
        Task {
            let now = Date()
            let entry = await PhotoWidgetLoader.load(at: now)
            // 같은 사진으로 5분 간격 항목 6개 — 「N분 전」 글자만 새로 그린다(새 사진 확인은 30분마다·알림 때).
            let entries = (0..<6).map { i in
                PhotoEntry(date: now.addingTimeInterval(Double(i) * 300), kind: entry.kind, image: entry.image,
                           doodle: entry.doodle, from: entry.from, caption: entry.caption, sentAt: entry.sentAt,
                           withChar: entry.withChar)
            }
            completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(30 * 60))))
        }
    }
}

struct KkomPhotoWidget: Widget {
    let kind = photoWidgetKind

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: KkomPhotoProvider()) { entry in
            KkomPhotoWidgetView(entry: entry)
        }
        .configurationDisplayName("우리 사진")
        .description("서로 보낸 사진과 낙서를 홈 화면에서 바로 봐요.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
