import SwiftUI
import ActivityKit
import WidgetKit
import UIKit

// 꼼모닝 Live Activity — 오래된 값·빈 값을 현재 정보처럼 보이지 않게 구분하고, 낙서·선물·공기 캐릭터를 한눈에 담는다.

// MARK: - Color Tokens (라이트/다크 대응)
extension Color {
    static let cCream = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#272522") : UIColor(hexW: "#FBF8F2") })
    static let cInk = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#E8E2D8") : UIColor(hexW: "#334155") })
    static let cInkSoft = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#B4AA9A") : UIColor(hexW: "#64748B") })
    static let cRose = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#D94C7A") : UIColor(hexW: "#FB7BA8") })
    // 어두운 잠금화면에서도 어두운 펜 색상이 묻히지 않도록 따뜻한 종이 톤을 유지한다.
    static let cDoodlePaper = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#EFE9DD") : UIColor(hexW: "#FFFDF8") })

    // 꼼TX 열차 칸(A안, GPT 회의 색) — 민트 = 오는 중, 앰버 = 나갈 시간·늦음. 빨강은 안 쓴다.
    //   듀엣 12/24: 크림 바탕 위 글자는 같은 계열의 진한 색(대비 5 안팎), 점·선·아일랜드는 밝은 색.
    static let txMint = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#8CC2B1") : UIColor(hexW: "#79A99A") })
    static let txMintText = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#8CC2B1") : UIColor(hexW: "#3F7766") })
    static let txAmberText = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#E8AE66") : UIColor(hexW: "#9A5B12") })
    /// 「지금 나가요」 앰버 바탕(글자는 진한 먹색)
    static let txAmberFill = Color(UIColor { _ in UIColor(hexW: "#EDB066") })
    static let txOnAmber = Color(UIColor { _ in UIColor(hexW: "#2A1C0C") })
    static let txIslandMint = Color(UIColor { _ in UIColor(hexW: "#8CC2B1") })
    static let txIslandAmber = Color(UIColor { _ in UIColor(hexW: "#E8AE66") })

    static func airColor(grade: String?) -> Color {
        switch kkomAirFamily(grade) {
        case "좋음": return Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hexW: "#34D399") : UIColor(hexW: "#10B981") })
        case "보통": return Color(UIColor { _ in UIColor(hexW: "#0EA5E9") })
        case "나쁨": return Color(UIColor { _ in UIColor(hexW: "#FB923C") })
        case "매우 나쁨": return Color(UIColor { _ in UIColor(hexW: "#EF4444") })
        default: return Color(UIColor { _ in UIColor.gray })
        }
    }
}

private extension String {
    var nonEmptyTrimmed: String? {
        let value = trimmingCharacters(in: .whitespacesAndNewlines)
        return value.isEmpty ? nil : value
    }

    var withSubjectParticle: String {
        guard let last = nonEmptyTrimmed?.unicodeScalars.last else { return self }
        let v = last.value
        guard v >= 0xAC00 && v <= 0xD7A3 else { return "\(self)가" }
        let hasBatchim = (v - 0xAC00) % 28 != 0
        return hasBatchim ? "\(self)이" : "\(self)가"
    }
}

// MARK: - Scene Resolution (낙서 > 선물 > 피부방패)
private enum KkomScene {
    case doodle(decoded: DecodedDoodle, from: String, at: Double)
    case gift(ids: [String], owner: String, from: String, msg: String?)
    case air(assetName: String, caption: String, tint: Color)
    case none
}

/// 꼼TX 아침 열차(우댕 12/24 시안 A안 + 듀엣 검수) — 서버가 tr* 를 채워 보낸다. trUntil 지나면 nil.
private struct KkomTrain {
    let title: String
    let big: String
    let min: Int?
    /// 앞으로 설 역 수(내 역 포함). nil = 열차 위치를 아직 못 받음(시간표만, 큰 글씨 회색)
    let stops: Int?
    let stations: [String]
    let my: Int
    let pos: Double?
    let detail: String?
    let note: String?
    let go: Bool         // 「지금 나가요」 — 앰버 바탕
    let late: Bool       // 맨 위 줄 앰버
    let dep: String?
    let at: Double?

    var waiting: Bool { stops == nil }
    /// 잠금화면 「약 11분 뒤」
    var minText: String? { min.map { "약 \($0)분 뒤" } }
    /// 아일랜드 작은 칸 — 10분 넘으면 「18분」(좁아서), 아니면 「약 5분」
    var minShort: String? { min.map { $0 >= 10 ? "\($0)분" : "약 \($0)분" } }
    /// 소식이 끊겼을 때 큰 글씨 — 「7:35 예정」
    var staleBig: String { dep.map { "\($0) 예정" } ?? big }
    /// 소식이 끊겼을 때 아래 줄 — 「7:31 뒤로 열차 소식 없음」(듀엣: 앰버 말고 회색)
    var staleLine: String {
        guard let at = at else { return "열차 소식 없음" }
        let f = DateFormatter()
        f.dateFormat = "H:mm"
        f.timeZone = TimeZone(identifier: "Asia/Seoul")
        return "\(f.string(from: Date(timeIntervalSince1970: at / 1000))) 뒤로 열차 소식 없음"
    }
}

private struct KkomPresentation {
    let owner: String
    let train: KkomTrain?
    let isAirBetter: Bool
    let freshDoodle: (decoded: DecodedDoodle, from: String, at: Double)?
    let giftIds: [String]
    let newestGiftId: String?
    let airAsset: (name: String, caption: String, tint: Color)?
    /// 아침 7:10·저녁 5:50 날씨 칸(우댕 11/30 시안) — 굵은 줄·작은 줄·동네 줄. wxUntil 지나면 nil.
    let weatherLine: (main: String?, sub: String?, loc: String?)?
    let weatherAsset: (name: String, caption: String, tint: Color)?
    /// 슈퍼 꿀됑 미션(우댕 폰에만, 12/15) — 남은 게 있을 때만. 칸 왼쪽을 미션이 차지한다.
    let mission: (left: Int, done: Int, title: String, due: String?)?
    let primaryScene: KkomScene

    init(state: KkomActivityAttributes.ContentState, now: Date = Date()) {
        let nowMs = now.timeIntervalSince1970 * 1000.0
        let partner = state.partnerName.nonEmptyTrimmed ?? "상대"
        let resolvedOwner = (partner == "우댕") ? "꼼이" : "우댕"
        self.owner = resolvedOwner

        if let until = state.trUntil, nowMs < until, let big = state.trBig?.nonEmptyTrimmed {
            let st = (state.trStations ?? []).compactMap { $0.nonEmptyTrimmed }
            self.train = KkomTrain(
                title: state.trTitle?.nonEmptyTrimmed ?? "꼼TX",
                big: big,
                min: state.trMin,
                stops: state.trStops,
                stations: st,
                my: min(max(state.trMy ?? (st.count - 1), 0), max(st.count - 1, 0)),
                pos: state.trPos,
                detail: state.trDetail?.nonEmptyTrimmed,
                note: state.trNote?.nonEmptyTrimmed,
                go: state.trTone == "go",
                late: state.trLate == true,
                dep: state.trDep?.nonEmptyTrimmed,
                at: state.trAt
            )
        } else {
            self.train = nil
        }

        if let until = state.airBetterUntil, nowMs < until {
            self.isAirBetter = true
        } else {
            self.isAirBetter = false
        }

        // A. 잠금 낙서 (12시간 이내)
        let twelveHoursMs: Double = 12 * 60 * 60 * 1000
        if let at = state.doodleAt,
           nowMs - at <= twelveHoursMs,
           let decoded = decodeDoodle(state.doodle),
           !decoded.strokes.isEmpty {
            let sender = state.doodleFrom?.nonEmptyTrimmed ?? partner
            self.freshDoodle = (decoded, sender, at)
        } else {
            self.freshDoodle = nil
        }

        // B. 선물 입고 외출 (최대 3개, 마지막이 최신)
        let cleanedGifts = (state.giftIds ?? [])
            .compactMap { $0.nonEmptyTrimmed }
            .suffix(3)
        self.giftIds = Array(cleanedGifts)
        self.newestGiftId = self.giftIds.last

        // C. 피부방패 (배너 주인의 캐릭터)
        let grade = state.airGrade?.nonEmptyTrimmed
        // 12/1부터 WHO 8단계 — 마스크 장면은 「나쁨」부터(나쁨·상당히 나쁨·매우 나쁨·최악), 맑은 장면은 최고·좋음.
        let isBadAir = ["나쁨", "매우 나쁨"].contains(kkomAirFamily(grade) ?? "")
        let isGoodAir = (kkomAirFamily(grade) == "좋음")

        if resolvedOwner == "꼼이" {
            if isBadAir {
                self.airAsset = ("air_kkom_mask", "마스크 꼭 챙겨", Color.airColor(grade: grade))
            } else if self.isAirBetter {
                self.airAsset = ("air_kkom_clear", "지금 공기 나아졌어", Color.airColor(grade: "좋음"))
            } else if isGoodAir {
                self.airAsset = ("air_kkom_clear", "숨 쉬기 좋은 날", Color.airColor(grade: "좋음"))
            } else {
                self.airAsset = nil
            }
        } else {
            // 꿀됑은 나쁨 이미지만 존재하며, 좋을 때는 추가 이미지를 표시하지 않는다.
            if isBadAir {
                self.airAsset = ("air_kkul_bad", "마스크 꼭 챙겨", Color.airColor(grade: grade))
            } else {
                self.airAsset = nil
            }
        }

        // D. 날씨 칸 — 서버(notify-morning·notify-air-commute)가 wx* 를 채워 보낸다. 비 > 미세먼지 나쁨 > 맑음.
        //   꿀됑은 맑은 날·비 오는 날 그림이 아직 없어(새로 그리면 우댕 OK 뒤) 맑음은 꼼이 그림, 비는 둘이 우산 그림을 같이 쓴다.
        if let until = state.wxUntil, nowMs < until,
           state.wxMain?.nonEmptyTrimmed != nil || state.wxSub?.nonEmptyTrimmed != nil {
            self.weatherLine = (state.wxMain?.nonEmptyTrimmed, state.wxSub?.nonEmptyTrimmed, state.wxLoc?.nonEmptyTrimmed)
            let caption = state.wxCaption?.nonEmptyTrimmed
            switch state.wxScene {
            case "rain":
                self.weatherAsset = ("wx_umbrella", caption ?? "우산 챙겨", Color.airColor(grade: "보통"))
            case "mask":
                self.weatherAsset = (resolvedOwner == "꼼이" ? "air_kkom_mask" : "air_kkul_bad", caption ?? "마스크 꼭 챙겨", Color.airColor(grade: grade ?? "나쁨"))
            case "clear":
                self.weatherAsset = ("air_kkom_clear", caption ?? "숨 쉬기 좋은 날", Color.airColor(grade: grade ?? "좋음"))
            default:
                self.weatherAsset = nil
            }
        } else {
            self.weatherLine = nil
            self.weatherAsset = nil
        }

        if let left = state.msnLeft, left > 0, let title = state.msnTitle?.nonEmptyTrimmed {
            self.mission = (left, max(0, state.msnDone ?? 0), title, state.msnDue?.nonEmptyTrimmed)
        } else {
            self.mission = nil
        }

        // 우선순위: 낙서 > 선물 > 날씨 칸 > 공기 캐릭터
        if let doodle = self.freshDoodle {
            self.primaryScene = .doodle(decoded: doodle.decoded, from: doodle.from, at: doodle.at)
        } else if !self.giftIds.isEmpty {
            let sender = state.giftFrom?.nonEmptyTrimmed ?? partner
            self.primaryScene = .gift(
                ids: self.giftIds,
                owner: resolvedOwner,
                from: sender,
                msg: state.giftMsg?.nonEmptyTrimmed
            )
        } else if let wx = self.weatherAsset {
            self.primaryScene = .air(assetName: wx.name, caption: wx.caption, tint: wx.tint)
        } else if let air = self.airAsset {
            self.primaryScene = .air(assetName: air.name, caption: air.caption, tint: air.tint)
        } else {
            self.primaryScene = .none
        }
    }
}

// MARK: - Doodle Draw-In Transition & Stroke Path
private struct DoodleTrimProgressKey: EnvironmentKey {
    static let defaultValue: CGFloat = 1.0
}

private extension EnvironmentValues {
    var doodleTrimProgress: CGFloat {
        get { self[DoodleTrimProgressKey.self] }
        set { self[DoodleTrimProgressKey.self] = newValue }
    }
}

private struct DoodleDrawModifier: ViewModifier, Animatable {
    var progress: CGFloat

    var animatableData: CGFloat {
        get { progress }
        set { progress = newValue }
    }

    func body(content: Content) -> some View {
        content.environment(\.doodleTrimProgress, progress)
    }
}

private extension AnyTransition {
    static var doodleDrawIn: AnyTransition {
        .asymmetric(
            insertion: .modifier(
                active: DoodleDrawModifier(progress: 0),
                identity: DoodleDrawModifier(progress: 1)
            ),
            removal: .opacity
        )
    }
}

private struct DoodleStrokesView: View {
    let decoded: DecodedDoodle
    @Environment(\.doodleTrimProgress) private var trimProgress

    private var safeAspect: CGFloat {
        guard decoded.aspect.isFinite, decoded.aspect > 0 else { return 1.0 }
        return min(max(decoded.aspect, 0.45), 2.4)
    }

    var body: some View {
        GeometryReader { geo in
            let size = geo.size
            let count = max(decoded.strokes.count, 1)
            let widthScale = max(0.35, min(size.width, size.height) / 180.0)

            ZStack {
                ForEach(Array(decoded.strokes.enumerated()), id: \.offset) { index, stroke in
                    let strokeTrim = min(1.0, max(0.0, trimProgress * CGFloat(count) - CGFloat(index)))
                    strokePath(for: stroke.points, in: size)
                        .trim(from: 0, to: strokeTrim)
                        .stroke(
                            stroke.color,
                            style: StrokeStyle(
                                lineWidth: max(1.6, min(stroke.width * widthScale, 4.8)),
                                lineCap: .round,
                                lineJoin: .round
                            )
                        )
                }
            }
        }
        .aspectRatio(safeAspect, contentMode: .fit)
    }

    private func strokePath(for points: [CGPoint], in size: CGSize) -> Path {
        Path { path in
            guard let first = points.first else { return }
            let map: (CGPoint) -> CGPoint = { pt in
                CGPoint(
                    x: min(max(pt.x, 0), 1) * size.width,
                    y: min(max(pt.y, 0), 1) * size.height
                )
            }
            let p0 = map(first)
            path.move(to: p0)
            if points.count == 1 {
                path.addLine(to: CGPoint(x: p0.x + 0.5, y: p0.y))
            } else {
                for pt in points.dropFirst() {
                    path.addLine(to: map(pt))
                }
            }
        }
    }
}

// MARK: - Reusable Components
private struct GiftItemBadge: View {
    let id: String
    let size: CGFloat

    var body: some View {
        let assetName = "gift_\(id)"
        if let uiImage = UIImage(named: assetName) {
            Image(uiImage: uiImage)
                .resizable()
                .scaledToFit()
                .frame(width: size, height: size)
                .shadow(color: Color.black.opacity(0.16), radius: 2, y: 1)
        } else {
            Image(systemName: "gift.fill")
                .resizable()
                .scaledToFit()
                .padding(size * 0.16)
                .frame(width: size, height: size)
                .foregroundColor(.cRose)
                .background(Circle().fill(Color.cCream))
                .shadow(color: Color.black.opacity(0.12), radius: 2, y: 1)
        }
    }
}

private struct HuggingGiftView: View {
    let owner: String
    let giftIds: [String]
    let characterSize: CGFloat

    private var hugAssetName: String {
        owner == "꼼이" ? "hug_kkom" : "hug_kkul"
    }

    private var itemSize: CGFloat {
        giftIds.count <= 1 ? characterSize * 0.40 : characterSize * 0.34
    }

    private func rotation(at index: Int, total: Int) -> Double {
        guard total > 1 else { return 0 }
        if total == 2 { return index == 0 ? -7 : 7 }
        return index == 0 ? -9 : (index == 1 ? 0 : 9)
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            Image(hugAssetName)
                .resizable()
                .scaledToFit()
                .frame(width: characterSize, height: characterSize)

            HStack(spacing: -itemSize * 0.28) {
                ForEach(Array(giftIds.enumerated()), id: \.offset) { index, id in
                    GiftItemBadge(id: id, size: itemSize)
                        .rotationEffect(.degrees(rotation(at: index, total: giftIds.count)))
                        .zIndex(Double(index))
                }
            }
            .offset(y: -characterSize * 0.04)
        }
        .frame(width: characterSize, height: characterSize)
    }
}

private struct DoodleSceneCard: View {
    let decoded: DecodedDoodle
    let doodleAt: Double
    let maxWidth: CGFloat
    let maxHeight: CGFloat

    var body: some View {
        Group {
            if #available(iOS 17.0, *) {
                DoodleStrokesView(decoded: decoded)
                    .id(doodleAt)
                    .transition(.doodleDrawIn)
                    .animation(.easeOut(duration: 1.8), value: doodleAt)
            } else {
                DoodleStrokesView(decoded: decoded)
            }
        }
        .padding(7)
        .frame(maxWidth: maxWidth, maxHeight: maxHeight)
        .background(
            RoundedRectangle(cornerRadius: 13, style: .continuous)
                .fill(Color.cDoodlePaper)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 13, style: .continuous)
                .stroke(Color.cInk.opacity(0.08), lineWidth: 1)
        )
        .shadow(color: Color.black.opacity(0.05), radius: 3, y: 1)
    }
}

// MARK: - 꼼TX 작은 노선 띠(A안 + 듀엣 12/24) — 내 역이 오른쪽 끝, 이름은 내 역·열차가 막 떠난(서 있는) 역 둘만,
//   지나온 길 민트, 꿀됑 기관사가 실제 자리에(띠보다 멀면 왼쪽 끝에 흐리게)
private struct TrainRouteBar: View {
    let stations: [String]
    let my: Int
    let pos: Double?
    let dim: Bool
    var onDark: Bool = false

    var body: some View {
        GeometryReader { g in
            let n = max(stations.count, 2)
            let padL: CGFloat = 18
            let padR: CGFloat = 30   // 내 역 이름(「○○○○」+깃발)이 칸 밖으로 안 나가게
            let w = max(1, g.size.width - padL - padR)
            let lineY: CGFloat = 13
            let far = (pos ?? -1) < 0
            let clamped = min(max(pos ?? 0, 0), Double(n - 1))
            let labelAt = pos.map { Int(($0 + 0.3).rounded(.down)) }
            let xAt: (Double) -> CGFloat = { padL + w * CGFloat($0) / CGFloat(n - 1) }
            let ink: Color = onDark ? .white : .cInk
            let mint: Color = onDark ? .txIslandMint : .txMint
            let mintText: Color = onDark ? .txIslandMint : .txMintText
            ZStack(alignment: .topLeading) {
                Capsule()
                    .fill(ink.opacity(0.14))
                    .frame(width: w, height: 3)
                    .position(x: padL + w / 2, y: lineY)
                if pos != nil && !far {
                    Capsule()
                        .fill(mint.opacity(dim ? 0.35 : 0.85))
                        .frame(width: max(0, xAt(clamped) - padL), height: 3)
                        .position(x: padL + max(0, xAt(clamped) - padL) / 2, y: lineY)
                }
                ForEach(Array(stations.enumerated()), id: \.offset) { i, name in
                    Circle()
                        .fill(i == my ? ink : (pos != nil && !far && Double(i) <= clamped ? mint : ink.opacity(0.28)))
                        .frame(width: i == my ? 8 : 6, height: i == my ? 8 : 6)
                        .position(x: xAt(Double(i)), y: lineY)
                    if i == my || (!far && labelAt == i) {
                        HStack(spacing: 1.5) {
                            Text(name)
                            if i == my {
                                Image(systemName: "flag.fill")
                                    .font(.system(size: 8, weight: .bold))
                                    .foregroundColor(mintText)
                            }
                        }
                        .font(.system(size: 11, weight: i == my ? .bold : .semibold))
                        .foregroundColor(i == my ? ink : ink.opacity(0.75))
                        .lineLimit(1)
                        .fixedSize()
                        .position(x: xAt(Double(i)), y: lineY + 14)
                    }
                }
                if pos != nil {
                    Image("kkomtx_driver")
                        .resizable()
                        .scaledToFit()
                        .frame(height: 20)
                        .opacity(dim || far ? 0.45 : 1)
                        .position(x: far ? padL - 8 : xAt(clamped), y: lineY - 6)
                }
            }
        }
        .frame(height: 34)
    }
}

// MARK: - Lock Screen Banner View
@available(iOS 16.2, *)
struct LockLiveView: View {
    let state: KkomActivityAttributes.ContentState
    let isStale: Bool

    private var airGrade: String? { state.airGrade?.nonEmptyTrimmed }
    private var airLocation: String? { state.airLoc?.nonEmptyTrimmed }
    private var mood: String? { state.partnerMood?.nonEmptyTrimmed }
    private var partnerName: String { state.partnerName.nonEmptyTrimmed ?? "상대" }
    private var agoText: String? { state.agoText.nonEmptyTrimmed }

    // 왜: stale(마지막 갱신 150초 뒤)은 상대가 더 이상 신호를 안 보낸다는 뜻 → 접속만 꺼진 것으로 본다.
    //   날씨·미세먼지는 아침 크론·앱 열 때 값이라 그대로 보여 준다(우리가 다 지우면 거의 늘 빈 화면).
    private var isOnline: Bool { !isStale && state.online }

    private var particleSummary: String? {
        var parts: [String] = []
        if let pm10 = state.pm10 { parts.append("미세 \(pm10)") }
        if let pm25 = state.pm25 { parts.append("초미세 \(pm25)") }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    var body: some View {
        let presentation = KkomPresentation(state: state)
        let hasScene = {
            if case .none = presentation.primaryScene { return false }
            return true
        }()

        if let t = presentation.train {
            trainBody(t)
        } else if let m = presentation.mission {
            missionBody(m, presentation: presentation, hasScene: hasScene)
        } else {
            plainBody(presentation: presentation, hasScene: hasScene)
        }
    }

    // MARK: 꼼TX 아침 열차 칸(우댕 12/24 A안 + 듀엣 검수) — 맨 위 「꼼TX · 7:35 열차」(늦으면 「7:35 → 7:38」 앰버),
    //   큰 「n정거장 전 · 약 n분 뒤」, 작은 노선 띠, 아래 「7:17 청평역 떠남 | 7:20에 나가요」. 소식이 끊기면 회색 「7:35 예정」.
    private func trainBody(_ t: KkomTrain) -> some View {
        let gray = isStale || t.waiting
        return VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 6) {
                Circle()
                    .fill(gray ? Color.gray.opacity(0.6) : (t.late ? Color.txAmberText : Color.txMint))
                    .frame(width: 7, height: 7)
                Text(t.title)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundColor(t.late ? .txAmberText : .cInkSoft)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
                Spacer(minLength: 0)
            }
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(isStale ? t.staleBig : t.big)
                    .font(.system(size: 28, weight: .bold))
                    .foregroundColor(gray ? .cInkSoft : .cInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Spacer(minLength: 6)
                if !isStale, let m = t.minText {
                    Text(m)
                        .font(.system(size: 22, weight: .semibold))
                        .monospacedDigit()
                        .foregroundColor(.txMintText)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
            }
            if !t.stations.isEmpty {
                TrainRouteBar(stations: t.stations, my: t.my, pos: t.pos, dim: gray)
            }
            Rectangle()
                .fill(Color.cInk.opacity(0.08))
                .frame(height: 1)
            HStack(spacing: 6) {
                Text(isStale ? t.staleLine : (t.detail ?? ""))
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundColor(.cInkSoft)
                    .lineLimit(1)
                Spacer(minLength: 6)
                if let note = t.note {
                    if t.go {
                        Text(note)
                            .font(.system(size: 12, weight: .bold))
                            .foregroundColor(.txOnAmber)
                            .lineLimit(1)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 2.5)
                            .background(Capsule().fill(Color.txAmberFill))
                    } else {
                        Text(note)
                            .font(.system(size: 11.5, weight: .semibold))
                            .foregroundColor(.cInk)
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                    }
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(maxHeight: 160)
        .background(Color.cCream)
    }

    // MARK: 슈퍼 꿀됑 미션 칸(우댕 12/15) — 왼쪽: 미션 세 줄 + 작은 날씨 줄, 오른쪽: 낙서·선물·날씨 그림, 없으면 날아가는 꿀됑
    private func missionBody(_ m: (left: Int, done: Int, title: String, due: String?), presentation: KkomPresentation, hasScene: Bool) -> some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text("슈퍼 꿀됑 미션")
                        .font(.system(size: 12.5, weight: .heavy))
                        .foregroundColor(.cRose)
                    Text(m.done > 0 ? "\(m.done)/\(m.done + m.left) 완료" : "\(m.left)개 남음")
                        .font(.system(size: 11, weight: .bold))
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(Color.cRose.opacity(0.13))
                        .foregroundColor(.cRose)
                        .clipShape(Capsule())
                        .lineLimit(1)
                }
                Text(m.title)
                    .font(.system(size: 21, weight: .heavy))
                    .foregroundColor(.cInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                HStack(spacing: 6) {
                    if let due = m.due {
                        Text(due)
                            .font(.system(size: 12.5, weight: .bold))
                            .foregroundColor(due.hasPrefix("기한 지남") ? Color(red: 0.76, green: 0.44, blue: 0.05) : .cInkSoft)
                            .lineLimit(1)
                    }
                    if m.left > 1 {
                        Text("외 \(m.left - 1)개")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(.cInkSoft)
                    }
                }
                Spacer(minLength: 2)
                missionWeatherRow(presentation)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            if hasScene {
                sceneSlotView(presentation.primaryScene)
                    .frame(width: 118)
            } else {
                Image("kkul_superfly")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 104, height: 104)
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 14)
        .frame(maxHeight: 156)
        .background(Color.cCream)
    }

    /// 미션 칸 아래 작은 날씨 줄 — 「⛅ 3° · 보통 · 서울 중구」
    private func missionWeatherRow(_ p: KkomPresentation) -> some View {
        HStack(spacing: 5) {
            if let temp = state.temp {
                Text("\(state.skyEmoji) \(temp)°")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(.cInk)
            }
            if let grade = airGrade {
                Text(grade)
                    .font(.system(size: 12, weight: .heavy))
                    .foregroundColor(.airColor(grade: grade))
            }
            if let location = p.weatherLine?.loc ?? airLocation {
                Text(location)
                    .font(.system(size: 11, weight: .medium))
                    .foregroundColor(.cInkSoft)
            }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }

    private func plainBody(presentation: KkomPresentation, hasScene: Bool) -> some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                // 1. 날씨
                if let temp = state.temp {
                    HStack(spacing: 4) {
                        Text(state.skyEmoji).font(.system(size: 22))
                        Text("\(temp)°")
                            .font(.system(size: 32, weight: .black, design: .rounded))
                            .foregroundColor(.cInk)
                            .tracking(-1)
                        if let rain = state.rainEmoji?.nonEmptyTrimmed {
                            Text(rain).font(.system(size: 19))
                        }
                    }
                } else {
                    Label("날씨 정보 없음", systemImage: "cloud.slash")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundColor(.cInkSoft)
                }

                // 2. 미세먼지 + "지금 공기 나아졌어" 순간 배지
                if let grade = airGrade {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(grade)
                            .font(.system(size: 20, weight: .heavy))
                            .foregroundColor(.airColor(grade: grade))
                        if let summary = particleSummary {
                            Text(summary)
                                .font(.system(size: 11.5, weight: .semibold))
                                .foregroundColor(.cInkSoft)
                                .lineLimit(1)
                        }
                    }

                    weatherLineView(presentation)

                    HStack(spacing: 6) {
                        if let location = presentation.weatherLine?.loc ?? airLocation {
                            Text(location)
                                .font(.system(size: 11.5, weight: .medium))
                                .foregroundColor(.cInkSoft)
                                .lineLimit(1)
                        }
                        if presentation.isAirBetter {
                            Text("지금 공기 나아졌어")
                                .font(.system(size: 10.5, weight: .bold))
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(Color.airColor(grade: "좋음").opacity(0.16))
                                .foregroundColor(Color.airColor(grade: "좋음"))
                                .clipShape(Capsule())
                                .lineLimit(1)
                        }
                    }
                } else {
                    weatherLineView(presentation)

                    HStack(spacing: 6) {
                        Text("미세먼지 정보 없음")
                            .font(.system(size: 12.5, weight: .semibold))
                            .foregroundColor(.cInkSoft)
                        if presentation.isAirBetter {
                            Text("지금 공기 나아졌어")
                                .font(.system(size: 10.5, weight: .bold))
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(Color.airColor(grade: "좋음").opacity(0.16))
                                .foregroundColor(Color.airColor(grade: "좋음"))
                                .clipShape(Capsule())
                                .lineLimit(1)
                        }
                    }
                }

                // 무대 슬롯이 있을 때는 파트너 상태와 D-day를 왼쪽 하단에 컴팩트하게 배치한다.
                if hasScene {
                    Spacer(minLength: 4)
                    partnerFooterRow
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            // 오른쪽: 장식 무대 슬롯 또는 기본 파트너 상태
            if hasScene {
                sceneSlotView(presentation.primaryScene)
                    .frame(width: 128)
            } else {
                partnerTrailingColumn
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 14)
        .frame(maxHeight: 156)
        .background(Color.cCream)
    }

    /// 날씨 칸의 한 줄 — 「**낮 17°** 오후 3시 · 비 소식 없음」(우댕 11/30 시안). 없으면 아무것도 안 그린다.
    @ViewBuilder
    private func weatherLineView(_ p: KkomPresentation) -> some View {
        if let wx = p.weatherLine {
            (Text(wx.main.map { $0 + (wx.sub != nil ? " " : "") } ?? "").font(.system(size: 11.5, weight: .bold)).foregroundColor(.cInk)
             + Text(wx.sub ?? "").font(.system(size: 11.5, weight: .semibold)).foregroundColor(.cInkSoft))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
    }

    private var partnerFooterRow: some View {
        HStack(spacing: 5) {
            Circle()
                .fill(isOnline ? Color.airColor(grade: "좋음") : Color.gray)
                .frame(width: 7, height: 7)
                .shadow(color: isOnline ? Color.airColor(grade: "좋음").opacity(0.5) : Color.clear, radius: 2)
            Text(partnerName)
                .font(.system(size: 12.5, weight: .bold))
                .foregroundColor(.cInk)
            if let mood = mood {
                Text(mood).font(.system(size: 12.5))
            }
            Text(isOnline ? "지금 함께" : (isStale ? "오프라인" : (agoText ?? "오프라인")))
                .font(.system(size: 11, weight: .medium))
                .foregroundColor(.cInkSoft)
                .lineLimit(1)

            if let dday = state.dday.nonEmptyTrimmed {
                Text(dday)
                    .font(.system(size: 10.5, weight: .bold))
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(Color.cRose.opacity(0.15))
                    .foregroundColor(.cRose)
                    .clipShape(Capsule())
                    .lineLimit(1)
            }
        }
        .minimumScaleFactor(0.85)
    }

    private var partnerTrailingColumn: some View {
        VStack(alignment: .trailing, spacing: 4) {
            HStack(spacing: 4) {
                Circle()
                    .fill(isOnline ? Color.airColor(grade: "좋음") : Color.gray)
                    .frame(width: 8, height: 8)
                    .shadow(color: isOnline ? Color.airColor(grade: "좋음").opacity(0.5) : Color.clear, radius: 2)
                Text(partnerName)
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(.cInk)
                if let mood = mood {
                    Text(mood).font(.system(size: 14))
                }
            }

            Text(isOnline ? "지금 함께" : (isStale ? "오프라인" : (agoText ?? "오프라인")))
                .font(.system(size: 12, weight: .medium))
                .foregroundColor(.cInkSoft)

            if let dday = state.dday.nonEmptyTrimmed {
                Text(dday)
                    .font(.system(size: 11, weight: .bold))
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(Color.cRose.opacity(0.15))
                    .foregroundColor(.cRose)
                    .clipShape(Capsule())
            }
        }
    }

    @ViewBuilder
    private func sceneSlotView(_ scene: KkomScene) -> some View {
        switch scene {
        case let .doodle(decoded, from, at):
            VStack(spacing: 4) {
                DoodleSceneCard(decoded: decoded, doodleAt: at, maxWidth: 126, maxHeight: 92)
                Text("\(from.withSubjectParticle) 그린 낙서")
                    .font(.system(size: 10.5, weight: .semibold))
                    .foregroundColor(.cInkSoft)
                    .lineLimit(1)
            }

        case let .gift(ids, owner, from, msg):
            VStack(spacing: 3) {
                HuggingGiftView(owner: owner, giftIds: ids, characterSize: 78)
                Text(msg.map { "\"\($0)\"" } ?? "\(from.withSubjectParticle) 두고 간 선물")
                    .font(.system(size: 10.5, weight: msg != nil ? .bold : .semibold))
                    .foregroundColor(msg != nil ? .cRose : .cInkSoft)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }

        case let .air(assetName, caption, tint):
            VStack(spacing: 3) {
                Image(assetName)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 78, height: 78)
                Text(caption)
                    .font(.system(size: 10.5, weight: .bold))
                    .foregroundColor(tint)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }

        case .none:
            EmptyView()
        }
    }
}

@available(iOS 16.2, *)
private func kkomTapURL(_ state: KkomActivityAttributes.ContentState) -> URL? {
    if case .doodle = KkomPresentation(state: state).primaryScene { return URL(string: "kkommorning://canvas") }
    return nil
}

// MARK: - Live Activity Widget Configuration
@available(iOS 16.2, *)
struct KkomLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: KkomActivityAttributes.self) { context in
            LockLiveView(state: context.state, isStale: context.isStale)
                .activityBackgroundTint(Color.cCream)
                // 낙서가 보이는 칸을 누르면 낙서장을 바로 연다(받고 바로 그림으로 답하기). 다른 장면은 그냥 앱.
                .widgetURL(kkomTapURL(context.state))
        } dynamicIsland: { context in
            // 오래됨(150초 동안 신호 없음) = 상대 접속만 꺼진 것. 날씨·미세먼지는 그대로.
            let online = !context.isStale && context.state.online
            let presentation = KkomPresentation(state: context.state)
            let statusText = online
                ? "지금 함께"
                : (context.isStale ? "오프라인" : (context.state.agoText.nonEmptyTrimmed ?? "오프라인"))

            // 꼼TX 아침 열차가 오는 동안은 아일랜드도 열차(A안 「2역 전 · 약 5분」)
            if let t = presentation.train {
                return trainIsland(t, stale: context.isStale)
            }

            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(alignment: .center, spacing: 4) {
                        if let temp = context.state.temp {
                            Text(context.state.skyEmoji).font(.title3)
                            Text("\(temp)°")
                                .font(.system(size: 22, weight: .bold, design: .rounded))
                                .foregroundColor(.white)
                        } else {
                            Image(systemName: "cloud.slash").foregroundColor(.gray)
                        }
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    HStack(spacing: 4) {
                        Circle()
                            .fill(online ? Color.airColor(grade: "좋음") : Color.gray)
                            .frame(width: 8, height: 8)
                        if online, let mood = context.state.partnerMood?.nonEmptyTrimmed {
                            Text(mood).font(.body)
                        } else {
                            Text(online ? "함께" : "오프라인")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(.gray)
                        }
                    }
                    .padding(.top, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    switch presentation.primaryScene {
                    case let .doodle(decoded, from, at):
                        VStack(spacing: 3) {
                            DoodleSceneCard(decoded: decoded, doodleAt: at, maxWidth: 150, maxHeight: 64)
                            Text("\(from.withSubjectParticle) 그린 낙서")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundColor(.gray)
                                .lineLimit(1)
                        }

                    case let .gift(ids, owner, from, msg):
                        VStack(spacing: 2) {
                            HuggingGiftView(owner: owner, giftIds: ids, characterSize: 64)
                            Text(msg.map { "\"\($0)\"" } ?? "\(from.withSubjectParticle) 두고 간 선물")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundColor(msg != nil ? .cRose : .gray)
                                .lineLimit(1)
                        }

                    case .air, .none:
                        if let m = presentation.mission {
                            VStack(spacing: 2) {
                                Text(m.title)
                                    .font(.system(size: 16, weight: .heavy))
                                    .foregroundColor(.white)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.75)
                                Text([m.due, m.left > 1 ? "외 \(m.left - 1)개" : nil].compactMap { $0 }.joined(separator: " · "))
                                    .font(.system(size: 11.5, weight: .semibold))
                                    .foregroundColor(.gray)
                                    .lineLimit(1)
                            }
                        } else {
                        VStack(spacing: 2) {
                            if let grade = context.state.airGrade?.nonEmptyTrimmed {
                                HStack(spacing: 6) {
                                    Text(grade)
                                        .font(.system(size: 24, weight: .heavy))
                                        .foregroundColor(.airColor(grade: grade))
                                    if let air = presentation.airAsset {
                                        Image(air.name)
                                            .resizable()
                                            .scaledToFit()
                                            .frame(width: 34, height: 34)
                                    }
                                }
                                if presentation.isAirBetter {
                                    Text("지금 공기 나아졌어")
                                        .font(.system(size: 11, weight: .bold))
                                        .foregroundColor(Color.airColor(grade: "좋음"))
                                } else if let location = context.state.airLoc?.nonEmptyTrimmed {
                                    Text(location)
                                        .font(.system(size: 12, weight: .medium))
                                        .foregroundColor(.gray)
                                }
                            } else {
                                Text("미세먼지 정보 없음")
                                    .font(.system(size: 15, weight: .bold))
                                    .foregroundColor(.gray)
                            }
                        }
                        }
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(spacing: 8) {
                        if let m = presentation.mission {
                            Text(m.done > 0 ? "슈퍼 꿀됑 미션 · \(m.done)/\(m.done + m.left)" : "슈퍼 꿀됑 미션 · \(m.left)개")
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.cRose)
                        } else if let dday = context.state.dday.nonEmptyTrimmed {
                            Text(dday)
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.cRose)
                        }
                        if case .doodle = presentation.primaryScene, let grade = context.state.airGrade?.nonEmptyTrimmed {
                            Text(grade)
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.airColor(grade: grade))
                        } else if case .gift = presentation.primaryScene, let grade = context.state.airGrade?.nonEmptyTrimmed {
                            Text(grade)
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.airColor(grade: grade))
                        }
                        Spacer()
                        Text(statusText)
                            .font(.system(size: 12, weight: .medium))
                            .foregroundColor(.gray)
                    }
                    .padding(.horizontal, 8)
                }
            } compactLeading: {
                compactLeadView(presentation: presentation, online: online)
            } compactTrailing: {
                compactTrailView(presentation: presentation, online: online)
            } minimal: {
                compactLeadView(presentation: presentation, online: online)
            }
            .widgetURL(kkomTapURL(context.state))
        }
    }

    /// 꼼TX 열차 아일랜드 — 작게: 「2역 전 | 약 5분」(10분 넘으면 「18분」), 크게: 잠금화면과 같은 말 + 노선 띠, 최소: 「5분」
    private func trainIsland(_ t: KkomTrain, stale: Bool) -> DynamicIsland {
        let gray = stale || t.waiting
        let shortRight: String = {
            if stale { return t.dep ?? "–" }
            if let m = t.minShort { return m }
            if t.waiting { return t.dep ?? "" }
            if t.big.contains("곧") { return "곧 와요" }
            if t.big.contains("떠났") { return "떠났어요" }
            return "왔어요"
        }()
        return DynamicIsland {
            DynamicIslandExpandedRegion(.leading) {
                Text(stale ? t.staleBig : t.big)
                    .font(.system(size: 20, weight: .bold))
                    .foregroundColor(gray ? .gray : .white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .padding(.leading, 4)
            }
            DynamicIslandExpandedRegion(.trailing) {
                if !stale, let m = t.minText {
                    Text(m)
                        .font(.system(size: 17, weight: .semibold))
                        .monospacedDigit()
                        .foregroundColor(.txIslandMint)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .padding(.trailing, 4)
                }
            }
            DynamicIslandExpandedRegion(.center) {
                Text(t.title)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundColor(t.late ? .txIslandAmber : .gray)
                    .lineLimit(1)
            }
            DynamicIslandExpandedRegion(.bottom) {
                VStack(spacing: 3) {
                    if !t.stations.isEmpty {
                        TrainRouteBar(stations: t.stations, my: t.my, pos: t.pos, dim: gray, onDark: true)
                    }
                    HStack(spacing: 6) {
                        Text(stale ? t.staleLine : (t.detail ?? ""))
                            .foregroundColor(.gray)
                        Spacer(minLength: 4)
                        if let note = t.note {
                            Text(note)
                                .foregroundColor(t.go ? .txIslandAmber : .white)
                                .minimumScaleFactor(0.75)
                        }
                    }
                    .font(.system(size: 11, weight: .semibold))
                    .lineLimit(1)
                }
                .padding(.horizontal, 8)
            }
        } compactLeading: {
            if !stale, let s = t.stops, s > 0 {
                Text("\(s)역 전")
                    .font(.system(size: 12, weight: .heavy))
                    .foregroundColor(Color(UIColor(hexW: "#F4D98B")))
            } else {
                Image("kkomtx_driver_s")   // 작은 아일랜드는 큰 그림을 못 그린다 — 66px 따로
                    .resizable()
                    .scaledToFit()
                    .frame(width: 22, height: 22)
            }
        } compactTrailing: {
            Text(shortRight)
                .font(.system(size: 12, weight: .heavy))
                .monospacedDigit()
                .foregroundColor(gray ? .gray : (t.late ? .txIslandAmber : .txIslandMint))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        } minimal: {
            // 듀엣: 가장 작은 동그라미에도 새 정보 — 「5분」, 없으면 꿀됑 기관사
            if !stale, let m = t.min {
                Text("\(m)분")
                    .font(.system(size: 11, weight: .heavy))
                    .monospacedDigit()
                    .foregroundColor(.txIslandMint)
                    .minimumScaleFactor(0.7)
            } else {
                Image("kkomtx_driver_s")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 22, height: 22)
            }
        }
    }

    @ViewBuilder
    private func compactLeadView(presentation: KkomPresentation, online: Bool) -> some View {
        if presentation.freshDoodle != nil {
            Image(systemName: "pencil")
                .font(.system(size: 13, weight: .bold))
                .foregroundColor(.cRose)
        } else if let newestId = presentation.newestGiftId {
            GiftItemBadge(id: newestId, size: 17)
        } else if presentation.mission != nil {
            Image("kkul_superfly_s")   // 작은 아일랜드는 큰 그림을 못 그린다(회색 네모) — 66px 따로
                .resizable()
                .scaledToFit()
                .frame(width: 22, height: 22)
        } else {
            // 왜: 새로운 이벤트가 없을 때는 둘의 접속 상태를 가장 먼저 보여 준다.
            Image(systemName: online ? "heart.fill" : "heart")
                .foregroundColor(online ? Color.airColor(grade: "좋음") : Color.cRose)
        }
    }

    @ViewBuilder
    private func compactTrailView(presentation: KkomPresentation, online: Bool) -> some View {
        if presentation.freshDoodle != nil {
            Text("낙서")
                .font(.system(size: 12, weight: .heavy))
                .foregroundColor(.cRose)
        } else if presentation.newestGiftId != nil {
            Text("선물")
                .font(.system(size: 12, weight: .heavy))
                .foregroundColor(.cRose)
        } else if let m = presentation.mission {
            Text("미션 \(m.left)")
                .font(.system(size: 12, weight: .heavy))
                .foregroundColor(.cRose)
        } else {
            Text(online ? "함께" : "오프라인")
                .font(.system(size: 12, weight: .heavy))
                .foregroundColor(online ? Color.airColor(grade: "좋음") : Color.cRose)
        }
    }
}

/// 미세먼지 WHO 8단계 이름 → 색·그림용 네 묶음(웹 lib/airGrade.ts airFamily 와 같다).
/// 최고·좋음 → 좋음, 양호·보통 → 보통, 나쁨·상당히 나쁨 → 나쁨, 매우 나쁨·최악 → 매우 나쁨. 12/1 우댕 「WHO 기준으로 보여줘」.
func kkomAirFamily(_ grade: String?) -> String? {
    switch grade?.trimmingCharacters(in: .whitespaces) {
    case "최고", "좋음": return "좋음"
    case "양호", "보통": return "보통"
    case "나쁨", "상당히 나쁨": return "나쁨"
    case "매우 나쁨", "매우나쁨", "최악": return "매우 나쁨"
    default: return nil
    }
}
