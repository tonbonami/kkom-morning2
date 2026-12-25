import SwiftUI
import PhotosUI

// 낙서 → 상대 잠금화면 칸·위젯으로 보내는 일 + 그 상태(DoodleSendPhase, 겉모습은 DoodleSendStatus.swift Antigravity 시안).
// 우댕 11/29 「전송되는 시점이 언제야? 저장 버튼도 없는데 긴가민가」 → 저장·전송을 사실대로 보여 준다(GPT 검토 반영):
//   · 손을 멈추면 8초 뒤 자동 전송(직전 전송 30초 안이면 30초 채워서), 닫으면 바로 — 규칙은 그대로.
//   · 「보냈어 ✓」는 서버가 실제로 잠금화면 칸을 보냈다고(apns true) 답했을 때만. 서버가 20초 쉼(throttled)이면 다시 기다린다.
//   · 페이지를 바꾸면 앞 페이지 획을 먼저 보내고 새로 모은다(전엔 여러 페이지 획이 한 그림으로 섞였다).
@MainActor
final class DoodleLiveReporter: ObservableObject {
    @Published private(set) var phase: DoodleSendPhase = .hidden
    private let me: String
    private let sessionId = UUID().uuidString
    private var page: String = ""
    private var strokes: [DoodleStroke] = []
    private var dirty = false
    private var inFlight = false
    private var lastSent = Date.distantPast
    private var pending: DispatchWorkItem?
    private var throttledInRow = 0
    private static var sendNo = 0      // 마지막으로 보낸 낙서의 번호 — 늦은 재전송이 새 그림을 덮지 않게

    init(me: String) { self.me = me }

    func add(_ stroke: DoodleStroke, page: String) {
        if page != self.page {
            if dirty && !self.page.isEmpty { sendLast() }   // 앞 페이지 것은 앞 페이지 그림으로
            strokes = []
            self.page = page
        }
        strokes.append(stroke)
        dirty = true
        if !inFlight { phase = .saving }
        schedule(after: 8)
    }

    /// 획 저장 결과(Sync.onCommitResult)
    func strokeSaved(_ ok: Bool) {
        if !ok { phase = .saveFailed; return }
        switch phase {
        case .saving, .saveFailed: phase = dirty ? .waiting : .hidden
        default: break
        }
    }

    func sendNow() { flush(force: true) }

    func retrySend() {
        dirty = true
        flush(force: true)
    }

    private func schedule(after seconds: TimeInterval) {
        pending?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.flush() }
        pending = work
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: work)
    }

    func flush(force: Bool = false) {
        pending?.cancel(); pending = nil
        guard dirty, !inFlight else { return }
        let elapsed = Date().timeIntervalSince(lastSent)
        if !force && elapsed < 30 {
            schedule(after: 30 - elapsed)
            return
        }
        guard let doodle = encodeDoodle(strokes) else { return }
        dirty = false
        inFlight = true
        lastSent = Date()
        phase = .sending
        Self.sendNo += 1
        let from = fromName, session = sessionId
        Self.inBackground {
            let r = await Self.post(from: from, doodle: doodle, sessionId: session)
            await MainActor.run { [weak self] in self?.finish(ok: r.ok, json: r.json) }
        }
    }

    /// 페이지를 넘기거나 낙서장을 닫을 때 — 앞 그림을 보내는 중이어도 마지막 그림을 따로 보낸다(전엔 보내는 중이면 버려졌다).
    /// 화면이 닫혀도 끝까지 간다. 서버가 20초 쉬는 중이라고 하면 한 번 더 — 그사이 새 그림을 보냈으면 그만둔다.
    func sendLast() {
        pending?.cancel(); pending = nil
        guard dirty, let doodle = encodeDoodle(strokes) else { return }
        dirty = false
        lastSent = Date()
        Self.sendNo += 1
        let no = Self.sendNo, from = fromName, session = sessionId
        Self.inBackground {
            for wait in [0, 5, 21] as [UInt64] {
                if wait > 0 {
                    try? await Task.sleep(nanoseconds: wait * 1_000_000_000)
                    let newer = await MainActor.run { Self.sendNo != no }
                    if newer { return }
                }
                let r = await Self.post(from: from, doodle: doodle, sessionId: session)
                if r.ok && (r.json?["throttled"] as? Bool) != true { return }
            }
        }
    }

    private var fromName: String { me == "udaeng" ? "우댕" : "꼼이" }

    /// 앱을 내려도 iOS 가 주는 시간(약 30초) 동안은 마저 보낸다.
    private static func inBackground(_ work: @escaping () async -> Void) {
        var bg = UIBackgroundTaskIdentifier.invalid
        let end = { if bg != .invalid { UIApplication.shared.endBackgroundTask(bg); bg = .invalid } }
        bg = UIApplication.shared.beginBackgroundTask(withName: "doodle", expirationHandler: end)
        Task { await work(); await MainActor.run { end() } }
    }

    nonisolated private static func post(from: String, doodle: String, sessionId: String) async -> (ok: Bool, json: [String: Any]?) {
        guard let url = URL(string: "https://kkommorning-v2.vercel.app/api/live-activity/event") else { return (false, nil) }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["from": from, "kind": "doodle", "doodle": doodle, "sessionId": sessionId])
        guard let (data, response) = try? await URLSession.shared.data(for: await KkomAuth.authorized(request)) else { return (false, nil) }
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        return ((response as? HTTPURLResponse)?.statusCode == 200 && (json?["ok"] as? Bool) == true, json)
    }

    private func finish(ok: Bool, json: [String: Any]?) {
        inFlight = false
        guard ok else {
            dirty = true
            phase = .failed
            return
        }
        if (json?["throttled"] as? Bool) == true {
            // 서버가 20초 안에 또 온 걸 쉬게 했다 — 잠금화면 칸은 안 바뀜(위젯엔 갔다). 조금 뒤 다시 보낸다.
            // 하루 40번을 넘기면 계속 쉬라고만 한다 → 세 번까지만.
            throttledInRow += 1
            if throttledInRow > 3 { phase = .sentWidgetOnly(at: Date()); return }
            dirty = true
            phase = .waiting
            schedule(after: 21)
            return
        }
        throttledInRow = 0
        phase = (json?["apns"] as? Bool) == true ? .sentLock(at: Date()) : .sentWidgetOnly(at: Date())
        if dirty { schedule(after: 8) }   // 보내는 사이에 더 그렸으면 그것도 이어서
    }
}

// 네이티브 낙서장 화면. me는 꼼모닝 로그인에서 전달. 데이터·페이지·지문 전부 웹과 공유(RTDB).
private let cream = Color(red: 1.0, green: 0.988, blue: 0.961)
private let rose = Color(red: 0.98, green: 0.48, blue: 0.66)
private let blue = Color(red: 0.49, green: 0.83, blue: 0.99)
private let inkColor = Color(red: 0.20, green: 0.25, blue: 0.33)
private let warmShadow = Color(red: 0.47, green: 0.39, blue: 0.31)

struct CanvasScreen: View {
    let me: String
    let onClose: () -> Void
    @StateObject private var controller = CanvasController()
    @StateObject private var doodleReporter: DoodleLiveReporter
    @Environment(\.horizontalSizeClass) private var hSize

    @State private var passageImage: UIImage?
    @State private var opacity: Double = 0.5
    @State private var showClearConfirm = false
    @State private var showDeletePageConfirm = false
    @State private var showComments = false
    @State private var showRemovePassageConfirm = false
    @State private var panDragBase: CGSize? = nil
    @State private var pinchBaseZoom: CGFloat? = nil
    // 대고 그리기 — 내 폰에만 까는 밑그림 사진. 상대에겐 안 보이고 어디에도 저장 안 됨.
    // 위치는 보드 좌표라 확대·이동해도 획과 같이 움직인다(잠그면 사진만 따로 안 움직임).
    @State private var tracePhoto: UIImage?
    @State private var traceOpacity: Double = 0.45
    @State private var traceLocked = false
    @State private var traceOffset: CGSize = .zero
    @State private var traceScale: CGFloat = 1
    @State private var showTracePicker = false
    @State private var tracePickItem: PhotosPickerItem?
    @State private var traceDragBase: CGSize? = nil
    @State private var tracePinchBase: CGFloat? = nil
    private var traceAdjusting: Bool { tracePhoto != nil && !traceLocked }
    private var myName: String { me == "udaeng" ? "우댕" : "꼼이" }
    private var iLiked: Bool { controller.likedBy.contains(myName) }

    private var isPad: Bool { hSize == .regular }
    private var partnerName: String { me == "udaeng" ? "꼼이" : "우댕" }
    private var partnerColor: Color { me == "udaeng" ? rose : blue }
    private var myColor: Color { me == "udaeng" ? blue : rose }

    init(me: String, onClose: @escaping () -> Void) {
        self.me = me
        self.onClose = onClose
        _doodleReporter = StateObject(wrappedValue: DoodleLiveReporter(me: me))
    }

    var body: some View {
        GeometryReader { geo in
            let pad: CGFloat = isPad ? 40 : 12
            let aspect: CGFloat = 3.0 / 4.0
            let bw = min(geo.size.width - pad * 2, (geo.size.height - pad * 2) * aspect)
            let bh = bw / aspect

            ZStack {
                cream.ignoresSafeArea()
                board(width: bw, height: bh)
                    .frame(width: bw, height: bh)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)

                // 손바닥(이동) 모드에서만 뜨는 투명 캐처 — 드래그=이동, 핀치=확대, 그리기 차단
                if controller.panMode { panCatcher(width: bw, height: bh) }
                // 대고 그리기 위치 맞추는 중 — 밀기=사진 이동, 핀치=사진 크기, 그리기 차단
                if traceAdjusting { traceAdjustCatcher }

                VStack {
                    // 상단: 닫기 + 페이지 넘기기 + presence + 나 배지
                    HStack(alignment: .center, spacing: 8) {
                        Button {
                            doodleReporter.sendLast()
                            onClose()
                        } label: {
                            Image(systemName: "xmark").font(.system(size: 15, weight: .bold))
                                .foregroundStyle(inkColor).frame(width: 34, height: 34)
                                .background(.ultraThinMaterial).clipShape(Circle())
                        }
                        pageNav
                        if controller.partnerActive { presenceTag }
                        Spacer()
                        meBadge
                    }
                    .padding(.horizontal, 16).padding(.top, 6)
                    // 저장·전송 상태(우댕 「저장 버튼도 없는데 긴가민가」) — 위쪽 바 바로 아래 가운데
                    DoodleSendStatusPill(
                        phase: doodleReporter.phase,
                        partnerName: partnerName,
                        onSendNow: { doodleReporter.sendNow() },
                        onRetry: {
                            if case .saveFailed = doodleReporter.phase { controller.retrySave() }
                            else { doodleReporter.retrySend() }
                        }
                    )
                    .padding(.top, 6)
                    Spacer()
                }
                toolbarLayer
            }
        }
        .onChange(of: controller.passageUrl) { url in loadPassage(url) }
        .onAppear {
            controller.onDoodleStroke = { [controller] stroke in doodleReporter.add(stroke, page: controller.currentPage) }
            controller.onStrokeSaved = { ok in doodleReporter.strokeSaved(ok) }
            loadPassage(controller.passageUrl)
        }
        .onDisappear {
            doodleReporter.sendLast()
            controller.onDoodleStroke = nil
            controller.onStrokeSaved = nil
        }
        .photosPicker(isPresented: $showTracePicker, selection: $tracePickItem, matching: .images)
        .onChange(of: tracePickItem) { item in loadTracePhoto(item) }
        .alert("이 페이지를 전부 지울까?", isPresented: $showClearConfirm) {
            Button("취소", role: .cancel) {}
            Button("지우기", role: .destructive) { controller.clear() }
        } message: { Text("이 페이지의 낙서가 둘 다에게서 사라져요.") }
        .alert("이 페이지를 삭제할까?", isPresented: $showDeletePageConfirm) {
            Button("취소", role: .cancel) {}
            Button("삭제", role: .destructive) { controller.deleteCurrentPage() }
        } message: { Text("페이지와 그 안의 낙서가 영구히 사라져요. 되돌릴 수 없어요.") }
        .alert("배경 사진을 뺄까?", isPresented: $showRemovePassageConfirm) {
            Button("취소", role: .cancel) {}
            Button("빼기", role: .destructive) { controller.clearPassage() }
        } message: { Text("\(partnerName) 화면에서도 빠져요. 그린 선은 그대로 남아요.") }
        .alert(controller.notice ?? "", isPresented: Binding(get: { controller.notice != nil }, set: { if !$0 { controller.notice = nil } })) {
            Button("알겠어", role: .cancel) {}
        } message: { Text("인터넷을 확인하고 다시 눌러 줘.") }
        .sheet(isPresented: $showComments) { CommentSheet(controller: controller, myName: myName) }
        // 낙서장은 흰 종이·크림 배경의 라이트 디자인이라 다크모드를 강제로 끈다.
        // (안 그러면 다크모드에서 시스템 시트·머티리얼이 어두워져 잉크색 글씨가 안 보임 = 댓글 투명글씨 버그)
        .preferredColorScheme(.light)
    }

    // 하트 + 댓글 버튼 (좌하단 알약)
    private var reactionBar: some View {
        HStack(spacing: 14) {
            Button { controller.toggleLike(!iLiked) } label: {
                HStack(spacing: 4) {
                    Image(systemName: iLiked ? "heart.fill" : "heart").foregroundStyle(iLiked ? rose : Color.secondary)
                    if !controller.likedBy.isEmpty { Text("\(controller.likedBy.count)").font(.system(size: 13, weight: .bold)).foregroundStyle(inkColor) }
                }
            }
            Button { showComments = true } label: {
                HStack(spacing: 4) {
                    Image(systemName: "bubble.left").foregroundStyle(Color.secondary)
                    if !controller.comments.isEmpty { Text("\(controller.comments.count)").font(.system(size: 13, weight: .bold)).foregroundStyle(inkColor) }
                }
            }
        }
        .font(.system(size: 20, weight: .medium))
        .padding(.horizontal, 14).padding(.vertical, 8)
        .background(.ultraThinMaterial).clipShape(Capsule())
        .shadow(color: warmShadow.opacity(0.14), radius: 10, y: 6)
    }

    // 페이지 넘기기 ‹ n/N › + 새 페이지 (공유 — 상대도 같이 이동)
    private var pageNav: some View {
        let idx = controller.pageIndex
        let total = max(controller.pages.count, 1)
        return HStack(spacing: 2) {
            Button { controller.goPrev() } label: {
                Image(systemName: "chevron.left").font(.system(size: 13, weight: .bold))
                    .foregroundStyle(idx <= 0 ? Color.secondary.opacity(0.35) : inkColor)
                    .frame(width: 26, height: 30)
            }.disabled(idx <= 0)
            Text("\(idx + 1)/\(total)")
                .font(.system(size: 13, weight: .heavy)).monospacedDigit()
                .foregroundStyle(inkColor).frame(minWidth: 34)
            Button { controller.goNext() } label: {
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold))
                    .foregroundStyle(idx >= total - 1 ? Color.secondary.opacity(0.35) : inkColor)
                    .frame(width: 26, height: 30)
            }.disabled(idx >= total - 1)
            Button { controller.newPage() } label: {
                HStack(spacing: 4) {
                    Image(systemName: "doc.badge.plus").font(.system(size: 12, weight: .bold))
                    Text("새 페이지").font(.system(size: 12, weight: .bold))
                }
                .foregroundStyle(.white).padding(.horizontal, 10).frame(height: 30)
                .background(inkColor).clipShape(Capsule())
            }
            if controller.canDeletePage {
                Button { showDeletePageConfirm = true } label: {
                    Image(systemName: "trash").font(.system(size: 12, weight: .bold))
                        .foregroundStyle(Color(red: 0.87, green: 0.35, blue: 0.47))
                        .frame(width: 30, height: 30)
                }
            }
        }
        .padding(.horizontal, 6).frame(height: 34)
        .background(.ultraThinMaterial).clipShape(Capsule())
    }

    private func board(width: CGFloat, height: CGFloat) -> some View {
        ZStack {
            RoundedRectangle(cornerRadius: 16).fill(Color.white)
            CanvasDotGrid()
            if let img = passageImage {
                Image(uiImage: img).resizable().scaledToFit().opacity(opacity).allowsHitTesting(false)
            }
            if let tp = tracePhoto {
                Image(uiImage: tp).resizable().scaledToFit()
                    .scaleEffect(traceScale).offset(traceOffset)
                    .opacity(traceOpacity).allowsHitTesting(false)
            }
            InkCanvasRepresentable(controller: controller, me: me)
        }
        .frame(width: width, height: height)
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .shadow(color: warmShadow.opacity(0.12), radius: 16, y: 8)
        .scaleEffect(controller.zoom)
        .offset(controller.panOffset)
        .onTapGesture(count: 2) { withAnimation(.easeOut(duration: 0.2)) { controller.resetView() } }
    }

    // 손바닥(이동) 모드 캐처 (손버튼) — 폰용/보조. 드래그=이동, 핀치=확대. iPad는 손가락 제스처가 알아서 처리.
    private func panCatcher(width w: CGFloat, height h: CGFloat) -> some View {
        Color.clear
            .frame(width: w, height: h)
            .contentShape(Rectangle())
            .gesture(
                DragGesture()
                    .onChanged { v in
                        if panDragBase == nil { panDragBase = controller.panOffset }
                        controller.nudgePan(CGSize(width: v.translation.width, height: v.translation.height), base: panDragBase ?? .zero)
                    }
                    .onEnded { _ in panDragBase = nil }
            )
            .simultaneousGesture(
                MagnificationGesture()
                    .onChanged { v in
                        if pinchBaseZoom == nil { pinchBaseZoom = controller.zoom }
                        controller.setZoom((pinchBaseZoom ?? 1) * v)
                    }
                    .onEnded { _ in pinchBaseZoom = nil }
            )
            .onTapGesture(count: 2) { withAnimation(.easeOut(duration: 0.2)) { controller.resetView() } }
    }

    private var presenceTag: some View {
        HStack(spacing: 5) {
            Circle().fill(partnerColor).frame(width: 8, height: 8)
            Text("\(partnerName)가 끄적이는 중 ✍️").font(.system(size: 12, weight: .bold))
        }
        .foregroundStyle(inkColor).padding(.horizontal, 12).padding(.vertical, 6)
        .background(.ultraThinMaterial).clipShape(Capsule()).rotationEffect(.degrees(-2))
    }

    private var meBadge: some View {
        Text(me == "udaeng" ? "나: 우댕" : "나: 꼼이")
            .font(.system(size: 12, weight: .bold)).foregroundStyle(.white)
            .padding(.horizontal, 12).padding(.vertical, 6)
            .background(myColor).clipShape(Capsule())
    }

    @ViewBuilder private var toolbarLayer: some View {
        if isPad {
            HStack {
                VStack { Spacer(); reactionBar; traceButton; panButton }.padding(.leading, 16).padding(.bottom, 26)
                Spacer()
                VStack(spacing: 12) {
                    Spacer()
                    if tracePhoto != nil { if traceLocked { traceBar } else { traceAdjustPanel } }
                    if passageImage != nil { passageBar }
                    CanvasToolbar(controller: controller, axis: .vertical, onClear: { showClearConfirm = true })
                    Spacer()
                }.padding(.trailing, 16)
            }
        } else {
            VStack(spacing: 10) {
                Spacer()
                // 하트·댓글(좌) + 손바닥 이동(우) — 툴바 '위'라 색상 안 가림
                if traceAdjusting { traceAdjustPanel }
                HStack { reactionBar; Spacer(); traceButton; panButton }.padding(.horizontal, 8)
                if passageImage != nil { passageBar }
                if tracePhoto != nil && traceLocked { traceBar }
                CanvasToolbar(controller: controller, axis: .horizontal, onClear: { showClearConfirm = true }).padding(.bottom, 18)
            }
        }
    }

    // 손바닥(이동) 모드 토글 — 켜면 밀어서 이동/핀치 확대, 그리기 잠금
    private var panButton: some View {
        Button { controller.panMode.toggle() } label: {
            Image(systemName: controller.panMode ? "hand.raised.fill" : "hand.raised")
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(controller.panMode ? .white : inkColor)
                .frame(width: 42, height: 42)
                .background {
                    if controller.panMode { Circle().fill(inkColor) }
                    else { Circle().fill(.ultraThinMaterial) }
                }
                .shadow(color: warmShadow.opacity(0.14), radius: 8, y: 4)
        }
    }

    // ── 대고 그리기 ──
    // 사진 버튼: 없으면 앨범 열기, 있으면 메뉴(위치 다시 맞추기·다른 사진·빼기)
    @ViewBuilder private var traceButton: some View {
        if tracePhoto == nil {
            Button { showTracePicker = true } label: { TraceButtonLabel(active: false) }
        } else {
            Menu {
                Button { traceLocked = false; controller.panMode = false } label: {
                    Label("위치 다시 맞추기", systemImage: "arrow.up.and.down.and.arrow.left.and.right")
                }
                Button { showTracePicker = true } label: { Label("다른 사진으로", systemImage: "photo.on.rectangle") }
                Button(role: .destructive) { removeTrace() } label: { Label("사진 빼기", systemImage: "xmark.circle") }
            } label: { TraceButtonLabel(active: true) }
        }
    }

    // 위치 맞추는 중에만 깔리는 전체 화면 캐처 (툴바·상단바는 위에 있어 그대로 눌림)
    private var traceAdjustCatcher: some View {
        Color.clear
            .contentShape(Rectangle())
            .ignoresSafeArea()
            .gesture(
                DragGesture()
                    .onChanged { v in
                        if traceDragBase == nil { traceDragBase = traceOffset }
                        let z = max(controller.zoom, 0.01), b = traceDragBase ?? .zero
                        traceOffset = CGSize(width: b.width + v.translation.width / z, height: b.height + v.translation.height / z)
                    }
                    .onEnded { _ in traceDragBase = nil }
            )
            .simultaneousGesture(
                MagnificationGesture()
                    .onChanged { v in
                        if tracePinchBase == nil { tracePinchBase = traceScale }
                        traceScale = min(6, max(0.2, (tracePinchBase ?? 1) * v))
                    }
                    .onEnded { _ in tracePinchBase = nil }
            )
    }

    // 위치 맞추기 패널 / 잠근 뒤 막대 — 겉모습은 CanvasUI.swift(제미나이 시안)
    private var traceAdjustPanel: some View {
        TraceAdjustPanel(opacity: $traceOpacity, onCancel: removeTrace, onLock: { traceLocked = true })
    }
    // 잠근 뒤엔 「사진 빼기」를 막대 옆에 바로 보이게 (사진 버튼 메뉴 안에만 있으면 못 찾음 — 우댕)
    private var traceBar: some View {
        HStack(spacing: 8) {
            TraceBar(opacity: $traceOpacity, onUnlock: { traceLocked = false; controller.panMode = false })
            removePhotoChip { removeTrace() }
        }
    }

    // 「✕ 사진 빼기」 알약 — 대고 그리기 사진·공유 지문 둘 다 같은 모양
    private func removePhotoChip(_ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Image(systemName: "xmark")
                Text("사진 빼기")
            }
            .font(.system(size: 14, weight: .bold))
            .foregroundColor(.themeInk)
            .padding(.horizontal, 14)
            .frame(height: 44)
            .background(.ultraThinMaterial)
            .clipShape(Capsule())
            .shadow(color: .themeShadow, radius: 10, x: 0, y: 6)
        }
    }

    // 웹 「지문」(둘이 같이 보는 배경 사진) — 진하기 + 빼기 (앱엔 빼기가 없었음, 우댕)
    private var passageBar: some View {
        HStack(spacing: 8) {
            opacitySlider
            removePhotoChip { showRemovePassageConfirm = true }
        }
    }

    private func loadTracePhoto(_ item: PhotosPickerItem?) {
        guard let item = item else { return }
        item.loadTransferable(type: Data.self) { result in
            guard case .success(let data?) = result, let img = UIImage(data: data) else { return }
            let small = traceDownscaled(img)
            DispatchQueue.main.async {
                tracePhoto = small; traceOffset = .zero; traceScale = 1
                traceLocked = false; controller.panMode = false
                tracePickItem = nil
            }
        }
    }

    private func removeTrace() {
        tracePhoto = nil; traceLocked = false; traceOffset = .zero; traceScale = 1
    }

    private var opacitySlider: some View {
        HStack(spacing: 8) {
            Image(systemName: "sun.max").font(.system(size: 13)).foregroundStyle(.secondary)
            Slider(value: $opacity, in: 0 ... 1).frame(width: 150)
            Image(systemName: "sun.max.fill").font(.system(size: 13)).foregroundStyle(.secondary)
        }
        .padding(.horizontal, 14).padding(.vertical, 8)
        .background(.ultraThinMaterial).clipShape(Capsule())
        .overlay(Capsule().stroke(Color.black.opacity(0.05), lineWidth: 1))
    }

    private func loadPassage(_ url: String?) {
        guard let url = url, let u = URL(string: url) else { passageImage = nil; return }
        URLSession.shared.dataTask(with: u) { data, _, _ in
            guard let data = data, let img = UIImage(data: data) else { return }
            // 받는 사이 페이지를 넘겼으면(지문이 바뀌었거나 없어졌으면) 버린다 — 안 그러면 늦게 온 1쪽 교재 사진이
            // 지문 없는 페이지에 깔리고, 그 뒤 페이지들도 지문이 계속 nil이라 안 지워졌다(2026-10-27 우댕 「모든 그림에 교재 표지」)
            DispatchQueue.main.async { if self.controller.passageUrl == url { self.passageImage = img } }
        }.resume()
    }
}

// 큰 사진은 긴 변 2048px로 줄여서 메모리 아낌 (방향 정보는 draw가 반영)
private func traceDownscaled(_ img: UIImage, maxSide: CGFloat = 2048) -> UIImage {
    let side = max(img.size.width, img.size.height)
    guard side > maxSide else { return img }
    let r = maxSide / side
    let size = CGSize(width: img.size.width * r, height: img.size.height * r)
    let fmt = UIGraphicsImageRendererFormat.default(); fmt.scale = 1
    return UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
}

struct CanvasDotGrid: View {
    var body: some View {
        Canvas { ctx, size in
            let gap: CGFloat = 24, dot: CGFloat = 1.6
            let color = Color(red: 0.886, green: 0.91, blue: 0.941).opacity(0.6)
            var y: CGFloat = gap
            while y < size.height {
                var x: CGFloat = gap
                while x < size.width {
                    ctx.fill(Path(ellipseIn: CGRect(x: x, y: y, width: dot, height: dot)), with: .color(color))
                    x += gap
                }
                y += gap
            }
        }
    }
}

// 도구 줄 — 붓 고르기는 Antigravity 시안 그대로(briefs/ag-brush-toolbar.md → ag-brush-toolbar-answer.md, 11/29)
struct CanvasToolbar: View {
    @ObservedObject var controller: CanvasController
    let axis: Axis
    var onClear: () -> Void = {}

    // 팝오버 상태
    @State private var showColors = false
    @State private var showBrushes = false

    // 디자인 토큰 컬러
    let cInk = Color(UIColor(red: 51/255, green: 65/255, blue: 85/255, alpha: 1))  // #334155
    let cRose = Color(UIColor(red: 251/255, green: 123/255, blue: 168/255, alpha: 1)) // #FB7BA8
    let cCream = Color(UIColor(red: 251/255, green: 248/255, blue: 242/255, alpha: 1)) // #FBF8F2

    private var currentColor: Color {
        Color(CanvasController.palette[controller.colorIndex])
    }

    private var previewDotSize: CGFloat {
        min(26, sqrt(controller.brushSize) * 3.7)
    }

    private var widthLabel: String {
        switch controller.sizeLevel {
        case 0: return "얇게"
        case 1: return "보통"
        default: return "굵게"
        }
    }

    var body: some View {
        Group {
            if axis == .horizontal {
                HStack(spacing: 14) { toolbarContent }
            } else {
                VStack(spacing: 14) { toolbarContent }
            }
        }
        .padding(.horizontal, axis == .horizontal ? 20 : 12)
        .padding(.vertical, axis == .vertical ? 20 : 12)
        .background(
            Capsule()
                .fill(.ultraThinMaterial)
                .shadow(color: Color.black.opacity(0.08), radius: 10, x: 0, y: 4)
        )
    }

    @ViewBuilder
    private var toolbarContent: some View {
        // 1. 현재 색상 스와치 (탭 시 팔레트 팝오버)
        Button(action: {
            controller.eraser = false
            showBrushes = false
            showColors.toggle()
        }) {
            Circle()
                .fill(currentColor)
                .frame(width: 28, height: 28)
                .overlay(Circle().stroke(Color.white.opacity(0.8), lineWidth: 2))
                .shadow(color: Color.black.opacity(0.1), radius: 2)
        }
        .accessibilityLabel("색상 선택")
        .popover(isPresented: $showColors) {
            if #available(iOS 16.4, *) {
                colorPaletteView.presentationCompactAdaptation(.popover)
            } else {
                colorPaletteView
            }
        }

        // 2. 현재 붓 선택 버튼 (탭 시 4종 붓 팝오버)
        Button(action: {
            showColors = false
            showBrushes.toggle()
        }) {
            currentBrushIcon
                .scaleEffect(0.85)
                .opacity(controller.eraser ? 0.45 : 1.0)
                .frame(width: 32, height: 32)
        }
        .accessibilityLabel("붓: \(controller.brush.label)")
        .popover(isPresented: $showBrushes) {
            if #available(iOS 16.4, *) {
                brushPaletteView.presentationCompactAdaptation(.popover)
            } else {
                brushPaletteView
            }
        }

        // 3. 지우개 켜기/끄기 토글
        Button(action: { controller.eraser.toggle() }) {
            Image(systemName: controller.eraser ? "eraser.fill" : "eraser")
                .font(.system(size: 20))
                .foregroundColor(controller.eraser ? cRose : cInk)
                .frame(width: 32, height: 32)
        }
        .accessibilityLabel(controller.eraser ? "지우개 끄기" : "지우개 켜기")

        // 4. 선 굵기 사이클 버튼 (붓별 실제 굵기 반영 프리뷰)
        Button(action: cycleWidth) {
            ZStack {
                Circle()
                    .stroke(cInk.opacity(0.15), lineWidth: 1)
                    .frame(width: 32, height: 32)
                Circle()
                    .fill(cInk.opacity(controller.brush == .highlighter ? 0.5 : 1.0))
                    .frame(width: previewDotSize, height: previewDotSize)
            }
        }
        .accessibilityLabel("선 굵기: \(widthLabel)")

        // 5. 되돌리기 (Undo)
        Button(action: { controller.undo() }) {
            Image(systemName: "arrow.uturn.backward")
                .font(.system(size: 20, weight: .medium))
                .foregroundColor(cInk)
                .frame(width: 32, height: 32)
        }
        .accessibilityLabel("되돌리기")

        // 6. 오버플로우 메뉴 (펜슬 전용 토글, 전체 지우기)
        Menu {
            Toggle(isOn: $controller.pencilOnly) {
                Label("애플펜슬만 사용", systemImage: controller.pencilOnly ? "pencil.and.outline" : "hand.draw")
            }
            Button(role: .destructive, action: onClear) {
                Label("전체 지우기", systemImage: "trash")
            }
        } label: {
            Image(systemName: "ellipsis.circle")
                .font(.system(size: 20))
                .foregroundColor(cInk.opacity(0.5))
                .frame(width: 32, height: 32)
        }
        .accessibilityLabel("더보기")
    }

    @ViewBuilder
    private var currentBrushIcon: some View {
        let isActive = !controller.eraser
        switch controller.brush {
        case .pen:
            PenIcon(color: currentColor, isSelected: isActive)
        case .pencil:
            PencilIcon(color: currentColor, isSelected: isActive)
        case .crayon:
            CrayonIcon(color: currentColor, isSelected: isActive)
        case .highlighter:
            HighlighterIcon(color: currentColor, isSelected: isActive)
        }
    }

    private func brushType(for brush: DiaryBrush) -> DiaryInkTools.BrushType {
        switch brush {
        case .pen: return .pen
        case .pencil: return .pencil
        case .crayon: return .crayon
        case .highlighter: return .highlighter
        }
    }

    private func cycleWidth() {
        if controller.lineWidth == 4 { controller.lineWidth = 7 }
        else if controller.lineWidth == 7 { controller.lineWidth = 13 }
        else { controller.lineWidth = 4 }
    }

    private var brushPaletteView: some View {
        HStack(spacing: 12) {
            ForEach(DiaryBrush.allCases, id: \.self) { brush in
                BrushToolButton(
                    brush: brushType(for: brush),
                    isSelected: !controller.eraser && controller.brush == brush,
                    currentColor: currentColor,
                    textColor: cInk,
                    accentColor: cRose
                ) {
                    controller.brush = brush
                    controller.eraser = false
                    showBrushes = false
                }
            }
        }
        .padding(20)
        .background(cCream.ignoresSafeArea())
    }

    private var colorPaletteView: some View {
        let columns = Array(repeating: GridItem(.fixed(36), spacing: 14), count: 5)
        return LazyVGrid(columns: columns, spacing: 14) {
            ForEach(0..<10, id: \.self) { i in
                Button(action: {
                    controller.colorIndex = i
                    controller.eraser = false
                    showColors = false
                }) {
                    Circle()
                        .fill(Color(CanvasController.palette[i]))
                        .frame(width: 36, height: 36)
                        .overlay(Circle().stroke(Color.white, lineWidth: controller.colorIndex == i && !controller.eraser ? 3 : 0))
                        .shadow(color: Color.black.opacity(0.1), radius: 2)
                }
            }
        }
        .padding(20)
        .background(cCream.ignoresSafeArea())
    }
}

// 댓글 시트 — 겉모습은 CanvasUI.swift의 CanvasCommentSheet(제미나이 시안), 여기선 데이터만 연결
struct CommentSheet: View {
    @ObservedObject var controller: CanvasController
    let myName: String
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        CanvasCommentSheet(
            comments: controller.comments,
            myName: myName,
            onSend: { controller.addComment($0) },
            onDelete: { controller.deleteComment($0) },
            onClose: { dismiss() }
        )
        .presentationDetents([.medium, .large])
        // 시트는 프레젠터의 컬러스킴을 항상 물려받진 않으므로 여기서도 라이트로 못박는다.
        .preferredColorScheme(.light)
    }
}

// ── 저장·전송 상태 알약 — Antigravity 시안 그대로(briefs/ag-doodle-status.md → ag-doodle-status-answer.md, 11/29) ──


enum DoodleSendPhase: Equatable {
  case hidden                   // nothing drawn yet in this visit
  case saving                   // a stroke is being written (usually < 1 s)
  case saveFailed               // last stroke failed to save (offline etc.)
  case waiting                  // saved; will auto-send when the person stops drawing
  case sending                  // request in flight
  case sentLock(at: Date)       // server confirmed: partner's lock screen updated
  case sentWidgetOnly(at: Date) // saved to partner's widget, but the lock-screen card could not be shown (partner has it off)
  case failed                   // send failed
}

struct DoodleSendStatusPill: View {
  let phase: DoodleSendPhase
  let partnerName: String       // "꼼이" or "우댕"
  let onSendNow: () -> Void     // shown in .waiting
  let onRetry: () -> Void       // shown in .failed and .saveFailed

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  private enum Palette {
    static let ink = Color(red: 0.20, green: 0.255, blue: 0.333)       // #334155
    static let rose = Color(red: 0.984, green: 0.482, blue: 0.659)     // #FB7BA8
    static let udaengBlue = Color(red: 0.490, green: 0.827, blue: 0.988) // #7DD3FC
    static let shadow = Color(red: 0.47, green: 0.39, blue: 0.31).opacity(0.14)
    static let border = Color(red: 0.47, green: 0.39, blue: 0.31).opacity(0.10)
  }

  private var partnerColor: Color {
    partnerName == "우댕" ? Palette.udaengBlue : Palette.rose
  }

  private var transitionAnimation: Animation? {
    reduceMotion ? nil : .easeInOut(duration: 0.22)
  }

  private var pillTransition: AnyTransition {
    reduceMotion
      ? .opacity
      : .opacity.combined(with: .scale(scale: 0.94))
  }

  var body: some View {
    Group {
      if phase != .hidden {
        pillContent
          .id(phaseIdentity)
          .transition(pillTransition)
      }
    }
    .animation(transitionAnimation, value: phase)
    .environment(\.colorScheme, .light)
  }

  @ViewBuilder
  private var pillContent: some View {
    switch phase {
    case .hidden:
      EmptyView()

    case .saving:
      pillShell(hasButton: false) {
        statusGroup(accessibilityText: "저장 중") {
          ProgressView()
            .controlSize(.mini)
            .tint(Palette.ink)
          statusText("저장 중…")
        }
      }

    case .saveFailed:
      pillShell(hasButton: true) {
        statusGroup(accessibilityText: "저장이 안 됐어. 인터넷을 확인해 줘") {
          statusDot(Palette.rose)
          statusText("저장이 안 됐어 · 인터넷을 확인해 줘")
        }
        actionButton("다시 시도", action: onRetry)
      }

    case .waiting:
      pillShell(hasButton: true) {
        statusGroup(accessibilityText: "저장됐어. 그리기를 멈추면 \(partnerName) 잠금화면에 가요") {
          statusDot(partnerColor)
          statusText("저장됐어 · 그리기를 멈추면 \(partnerName) 잠금화면에 가요")
        }
        actionButton("지금 보내기", action: onSendNow)
      }

    case .sending:
      pillShell(hasButton: false) {
        statusGroup(accessibilityText: "\(partnerName) 잠금화면에 보내는 중") {
          ProgressView()
            .controlSize(.mini)
            .tint(partnerColor)
          statusText("\(partnerName) 잠금화면에 보내는 중…")
        }
      }

    case .sentLock(let sentAt):
      sentTimelinePill(
        sentAt: sentAt,
        fullText: "\(partnerName) 잠금화면에 보냈어 ✓",
        fullAccessibility: "\(partnerName) 잠금화면에 보냈어",
        collapsedAccessibility: "\(partnerName) 잠금화면에 보냄"
      )

    case .sentWidgetOnly(let sentAt):
      sentTimelinePill(
        sentAt: sentAt,
        fullText: "\(partnerName) 위젯에 보냈어 · 잠금화면 칸은 꺼져 있어",
        fullAccessibility: "\(partnerName) 위젯에 보냈어. 잠금화면 칸은 꺼져 있어",
        collapsedAccessibility: "\(partnerName) 위젯에 보냄. 잠금화면 칸은 꺼져 있어"
      )

    case .failed:
      pillShell(hasButton: true) {
        statusGroup(accessibilityText: "못 보냈어") {
          statusDot(Palette.rose)
          statusText("못 보냈어")
        }
        actionButton("다시 보내기", action: onRetry)
      }
    }
  }

  private func sentTimelinePill(
    sentAt: Date,
    fullText: String,
    fullAccessibility: String,
    collapsedAccessibility: String
  ) -> some View {
    let collapseDate = sentAt.addingTimeInterval(3.0)

    // 일정에 보낸 시각도 넣는다 — 접는 시각만 있으면 처음부터 「✓ 보냄」으로 접혀 보였다(맥 렌더로 확인, 11/29 통합 때 고침).
    return TimelineView(.explicit([sentAt, collapseDate])) { context in
      let isCollapsed = context.date >= collapseDate

      Group {
        if isCollapsed {
          pillShell(hasButton: false, isCompact: true) {
            statusGroup(accessibilityText: collapsedAccessibility) {
              statusText("✓ 보냄")
            }
          }
          .transition(pillTransition)
        } else {
          pillShell(hasButton: false) {
            statusGroup(accessibilityText: fullAccessibility) {
              statusDot(partnerColor)
              statusText(fullText)
            }
          }
          .transition(pillTransition)
        }
      }
      .animation(transitionAnimation, value: isCollapsed)
    }
  }

  private func pillShell<Content: View>(
    hasButton: Bool,
    isCompact: Bool = false,
    @ViewBuilder content: () -> Content
  ) -> some View {
    HStack(spacing: 6) {
      content()
    }
    .padding(.leading, isCompact ? 11 : 12)
    .padding(.trailing, hasButton ? 3 : (isCompact ? 11 : 12))
    .frame(height: isCompact ? 28 : (hasButton ? 36 : 34))
    .frame(maxWidth: 340)
    .background(.ultraThinMaterial, in: Capsule())
    .overlay(
      Capsule()
        .strokeBorder(Palette.border, lineWidth: 0.75)
    )
    .shadow(color: Palette.shadow, radius: 10, x: 0, y: 6)
    .accessibilityElement(children: .contain)
  }

  private func statusGroup<Content: View>(
    accessibilityText: String,
    @ViewBuilder content: () -> Content
  ) -> some View {
    HStack(spacing: 5) {
      content()
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(accessibilityText)
    .accessibilityAddTraits(.isStaticText)
  }

  private func statusText(_ text: String) -> some View {
    Text(text)
      .font(.system(size: 12, weight: .bold))
      .foregroundStyle(Palette.ink)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
      .allowsTightening(true)
  }

  private func statusDot(_ color: Color) -> some View {
    Circle()
      .fill(color)
      .frame(width: 6, height: 6)
      .accessibilityHidden(true)
  }

  private func actionButton(_ title: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Text(title)
        .font(.system(size: 12, weight: .bold))
        .foregroundStyle(.white)
        .lineLimit(1)
        .padding(.horizontal, 9)
        .padding(.vertical, 5)
        .background(Palette.ink, in: Capsule())
    }
    .buttonStyle(PillActionButtonStyle(reduceMotion: reduceMotion))
    .frame(minHeight: 32)
    .contentShape(Capsule())
  }

  private var phaseIdentity: String {
    switch phase {
    case .hidden: return "hidden"
    case .saving: return "saving"
    case .saveFailed: return "saveFailed"
    case .waiting: return "waiting"
    case .sending: return "sending"
    case .sentLock(let date): return "sentLock-\(date.timeIntervalSinceReferenceDate)"
    case .sentWidgetOnly(let date): return "sentWidgetOnly-\(date.timeIntervalSinceReferenceDate)"
    case .failed: return "failed"
    }
  }
}

private struct PillActionButtonStyle: ButtonStyle {
  let reduceMotion: Bool

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .opacity(configuration.isPressed ? 0.82 : 1.0)
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.96 : 1.0)
      .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: configuration.isPressed)
  }
}

#Preview("All Phases") {
  let cream = Color(red: 1.0, green: 0.988, blue: 0.961) // #FFFCF5
  let now = Date()

  ScrollView {
    VStack(spacing: 14) {
      previewRow("hidden (비표시)") {
        DoodleSendStatusPill(phase: .hidden, partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("saving") {
        DoodleSendStatusPill(phase: .saving, partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("saveFailed") {
        DoodleSendStatusPill(phase: .saveFailed, partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("waiting (꼼이)") {
        DoodleSendStatusPill(phase: .waiting, partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("waiting (우댕)") {
        DoodleSendStatusPill(phase: .waiting, partnerName: "우댕", onSendNow: {}, onRetry: {})
      }
      previewRow("sending") {
        DoodleSendStatusPill(phase: .sending, partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("sentLock (방금 → 3초 후 축소)") {
        DoodleSendStatusPill(phase: .sentLock(at: now), partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("sentLock (3초 경과 후)") {
        DoodleSendStatusPill(phase: .sentLock(at: now.addingTimeInterval(-5)), partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("sentWidgetOnly (방금 → 3초 후 축소)") {
        DoodleSendStatusPill(phase: .sentWidgetOnly(at: now), partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("sentWidgetOnly (3초 경과 후)") {
        DoodleSendStatusPill(phase: .sentWidgetOnly(at: now.addingTimeInterval(-5)), partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
      previewRow("failed") {
        DoodleSendStatusPill(phase: .failed, partnerName: "꼼이", onSendNow: {}, onRetry: {})
      }
    }
    .padding(20)
    .frame(maxWidth: .infinity)
  }
  .background(cream.ignoresSafeArea())
  .preferredColorScheme(.light)
}

private func previewRow<Content: View>(
  _ label: String,
  @ViewBuilder content: () -> Content
) -> some View {
  VStack(spacing: 6) {
    Text(label)
      .font(.caption2)
      .foregroundStyle(Color(red: 0.20, green: 0.255, blue: 0.333).opacity(0.6))
    content()
  }
}

#if DEBUG
// 시뮬레이터 확인용(-boardBrushDemo) — 서버 없이 낙서장 도구 줄 + 붓 4종 견본 획 + 상태 알약. 출시 빌드엔 없음.
struct BoardBrushDemoView: View {
    @StateObject private var c = CanvasController()
    var body: some View {
        ZStack {
            cream.ignoresSafeArea()
            VStack(spacing: 14) {
                DoodleSendStatusPill(phase: .waiting, partnerName: "꼼이", onSendNow: {}, onRetry: {})
                BoardDemoCanvas(controller: c)
                    .frame(width: 340, height: 453)
                    .background(Color.white)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                CanvasToolbar(controller: c, axis: .horizontal)
            }
        }
        .preferredColorScheme(.light)
    }
}

private struct BoardDemoCanvas: UIViewRepresentable {
    @ObservedObject var controller: CanvasController
    func makeUIView(context: Context) -> StrokeCanvasView {
        let v = StrokeCanvasView()
        v.controller = controller
        v.localMe = "udaeng"          // 서버 없이
        controller.canvas = v
        func line(_ y: Double, _ b: String?, _ c: String, _ size: Double, sd: Int? = nil) -> NetStroke {
            let pts = (0 ... 40).map { i -> NetPoint in let x = 0.12 + Double(i) * 0.019; return NetPoint(x: x, y: y + sin(Double(i) / 4) * 0.025, p: 0.5) }
            return NetStroke(color: c, size: size, points: pts, b: b, sd: sd)
        }
        v.loadLocalStrokes([
            line(0.16, nil, "#334155", 7),
            line(0.36, "pencil", "#3b82f6", 8, sd: 17),
            line(0.56, "crayon", "#f43f5e", 22, sd: 41),
            line(0.76, "hl", "#facc15", 32),
        ])
        return v
    }
    func updateUIView(_ uiView: StrokeCanvasView, context: Context) { uiView.controller = controller }
}
#endif
