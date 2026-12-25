import SwiftUI
import WatchKit

// ── SwiftUI Color(hex) ──
extension Color {
    init(hexW: String) {
        var s = hexW; if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0; Scanner(string: s).scanHexInt64(&v)
        self.init(.sRGB,
                  red:   Double((v & 0xFF0000) >> 16) / 255,
                  green: Double((v & 0x00FF00) >> 8) / 255,
                  blue:  Double(v & 0x0000FF) / 255,
                  opacity: 1)
    }
}

private let cBgTop = Color(hexW: "#2A1520")
private let cBg    = Color(hexW: "#17110F")
private let cRose  = Color(hexW: "#FB7BA8")
private let cMint  = Color(hexW: "#34D399")

// 폰 QuickReplyBar와 동일한 범프 5종 (그림은 워치 애셋에 PNG로 내장 — webp가 watchOS AsyncImage에서 안 그려짐. 옛 포차코 miss·love… 는 안 씀)
let BUMP_ITEMS: [(kind: String, label: String)] = [
    ("miss", "보고싶어"), ("love", "사랑해"), ("hug", "안아줘"), ("kiss", "뽀뽀"), ("whitening", "화이트닝"),
]
func bumpLabel(_ kind: String?) -> String { BUMP_ITEMS.first { $0.kind == kind }?.label ?? "" }
// 범프 그림 = 보내는 사람의 캐릭터 — 우댕은 꿀됑(kkul_), 꼼이는 강아지 꼼이(kkomi_). 포차코(산리오)에서 바꿈(2026-11-27 우댕 「워치 범프를 이 기회에 바꿔 꼼이나 꿀됑으로」).
//   고르는 판·「보냈어!」는 내 캐릭터, 「왔어 💗」는 보낸 상대 캐릭터. 역할을 아직 안 골랐으면 꿀됑.
func bumpImage(_ kind: String, sender: String?) -> String { (sender == "꼼이" ? "kkomi_" : "kkul_") + kind }

struct ContentView: View {
    @EnvironmentObject var store: WatchStore
    @Environment(\.scenePhase) private var phase
    var body: some View {
        Group {
            if store.role == nil {
                RolePicker()
            } else {
                ZStack {
                    TabView {
                        PresenceView()    // 접속 + D-day + 하트
                        ChatPage()        // 꼼톡 — 최근 대화 + 답장(받아쓰기/프리셋/미니)
                        BumpPalette()     // 범프 (폰 그대로 재현)
                        MoodPicker()      // 기분
                        AirView()         // 미세먼지
                    }
                    .tabViewStyle(.page)
                    // 상대가 날린 이모지 — 어느 페이지에서도 위로 크게 떴다 사라짐
                    if store.heartFlash > 0 {
                        ReceivedHeart(trigger: store.heartFlash, emoji: store.lastReceivedEmoji)
                    }
                    // 내가 범프 보낸 확인 (폰 QuickReplyBar 재현: 내 캐릭터가 크게 떠오름)
                    if store.bumpFlash > 0, let k = store.bumpKind {
                        BumpConfirm(trigger: store.bumpFlash, kind: k, sender: store.role)
                    }
                    // 하트가 정말 간 뒤에만 「하트 보냈어!」 — 예전엔 눌러도 아무 표시가 없었다.
                    if store.flingFlash > 0 { SentHeart(trigger: store.flingFlash) }
                    // 상대가 보낸 범프 수신 — 보낸 상대의 캐릭터로, 무슨 범프인지 또렷이.
                    if store.recvBumpFlash > 0, let k = store.recvBumpKind {
                        ReceivedBump(trigger: store.recvBumpFlash, kind: k, sender: store.role == nil ? nil : store.partner)
                    }
                    // 연결 상태 배지(B) — 오프라인/보내는 중/전송 대기일 때만 상단에 작게.
                    if !store.connected || store.inFlight > 0 || store.pendingCount > 0 {
                        VStack {
                            ConnBadge(connected: store.connected, inFlight: store.inFlight, pending: store.pendingCount)
                                .padding(.top, 2)
                            Spacer()
                        }
                        .allowsHitTesting(false)
                    }
                    // 전송 실패 토스트(A) — '안 갔어, 다시 보낼게'.
                    if store.sendFailedFlash > 0 {
                        SendFailedToast(trigger: store.sendFailedFlash, label: store.lastFailLabel)
                    }
                }
            }
        }
        .onChange(of: phase) { _, newPhase in
            if newPhase == .active { store.start() } else { store.stop() }
        }
    }
}

// ── 접속 + D-day + 하트 ──
// ── 첫 화면 — Gemini 디자인 (D-day + 하단 미세먼지 요약, 중구 강조) ──
struct PresenceView: View {
    @EnvironmentObject var store: WatchStore

    let bgColor = Color(hexW: "#17110F")

    var body: some View {
        ZStack {
            bgColor.ignoresSafeArea()

            VStack(spacing: 0) {
                // 1. 접속 상태 (Top)
                HStack(spacing: 4) {
                    Circle()
                        .fill(store.online ? Color(hexW: "#34D399") : Color.gray)
                        .frame(width: 8, height: 8)
                        // 온라인일 때 가벼운 맥동(Glow) 효과를 위한 그림자
                        .shadow(color: store.online ? Color(hexW: "#34D399").opacity(0.6) : .clear, radius: 2)

                    Text("\(store.partner) \(store.online ? "" : "· ")\(store.agoText())")
                        .font(.system(size: 13, weight: .medium))
                        .foregroundColor(store.online ? .white : .white.opacity(0.6))
                }
                .padding(.top, 4)

                Spacer(minLength: 8)

                // 2. 메인 D-day & 하트 버튼 (Center)
                VStack(spacing: 6) {
                    Text(store.ddayText())
                        .font(.system(size: 38, weight: .bold, design: .rounded))
                        .foregroundStyle(
                            LinearGradient(
                                colors: [Color(hexW: "#FB7BA8"), Color.white],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )

                    Button(action: {
                        // 가벼운 햅틱 후 하트 발송
                        WKInterfaceDevice.current().play(.click)
                        store.fling("❤️")
                    }) {
                        Image(systemName: "heart.fill")
                            .font(.system(size: 18))
                            .foregroundColor(.white)
                            .frame(width: 44, height: 44)
                            .background(
                                Circle().fill(
                                    LinearGradient(
                                        colors: [Color(hexW: "#FB7BA8"), Color(hexW: "#F87171")],
                                        startPoint: .top,
                                        endPoint: .bottom
                                    )
                                )
                            )
                            .shadow(color: Color(hexW: "#FB7BA8").opacity(0.3), radius: 5, y: 3)
                    }
                    .buttonStyle(PlainButtonStyle()) // watchOS 기본 회색 배경 제거
                }

                Spacer(minLength: 12)

                // 3. 미세먼지 요약 (Bottom)
                HStack(spacing: 6) {
                    // 우댕 지역 (Home)
                    compactAirBadge(info: store.airHome, fallbackName: "호평", isEmphasized: false)

                    // 꼼이 지역 (Work - 미세먼지 관심도 높으므로 살짝 강조)
                    compactAirBadge(info: store.airWork, fallbackName: "중구", isEmphasized: true)
                }
                .padding(.bottom, 6)
            }
            .padding(.horizontal, 8)
        }
    }

    // MARK: - 미세먼지 미니 배지 컴포넌트
    @ViewBuilder
    private func compactAirBadge(info: AirInfo?, fallbackName: String, isEmphasized: Bool) -> some View {
        let grade = info?.grade ?? "정보 없음"
        let color = airColor(for: grade)

        // 라벨이 길면(예: "서울 중구") 앞 2글자("서울" 또는 "중구")만 쓰거나, 폴백 이름 사용
        let rawLabel = info?.label ?? fallbackName
        let shortLabel = String(rawLabel.split(separator: " ").last ?? Substring(rawLabel)).prefix(2)

        // 「상당히 나쁨」처럼 긴 등급은 제 너비를 먼저 갖고 옆 칸이 남은 자리를 쓴다 — 반반으로 나누면 작은 워치에서
        //   두 줄로 깨졌다. 색 점은 뺐다(글자·바탕·테두리가 이미 그 색).
        let long = grade.count > 3
        let bothLong = long && (store.airHome?.grade.count ?? 0) > 3 && (store.airWork?.grade.count ?? 0) > 3

        HStack(spacing: bothLong ? 2 : 4) {
            Text(shortLabel)
                .font(.system(size: 11, weight: isEmphasized ? .bold : .medium))
                .foregroundColor(isEmphasized ? .white : .white.opacity(0.7))
                .lineLimit(1).fixedSize()

            Text(grade)
                .font(.system(size: 11, weight: .bold))
                .foregroundColor(color)
                .lineLimit(1).minimumScaleFactor(0.7)
        }
        .padding(.horizontal, bothLong ? 2 : 5)
        .padding(.vertical, 6)
        .frame(maxWidth: long && !bothLong ? nil : .infinity)
        .background(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(color.opacity(0.15))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                // 꼼이 지역(Emphasized)은 테두리를 조금 더 진하고 두껍게 처리
                .stroke(color.opacity(isEmphasized ? 0.4 : 0.1), lineWidth: isEmphasized ? 1 : 0.5)
        )
        .layoutPriority(long ? 1 : 0)
    }

    // MARK: - 미세먼지 색상 헬퍼
    private func airColor(for grade: String) -> Color {
        switch watchAirFamily(grade) {
        case "좋음": return Color(hexW: "#34D399")
        case "보통": return Color(hexW: "#60A5FA")
        case "나쁨": return Color(hexW: "#FB923C")
        case "매우 나쁨": return Color(hexW: "#F87171")
        default: return Color.gray
        }
    }
}

// 상대가 날린 이모지 — 커졌다 사라지는 오버레이
struct ReceivedHeart: View {
    let trigger: Int
    let emoji: String
    @State private var show = false
    var body: some View {
        Text(emoji)
            .font(.system(size: 88))
            .opacity(show ? 0 : 1)
            .scaleEffect(show ? 1.7 : 0.5)
            .allowsHitTesting(false)
            .onChange(of: trigger) { _, _ in
                show = false
                withAnimation(.easeOut(duration: 0.9)) { show = true }
            }
            .onAppear { withAnimation(.easeOut(duration: 0.9)) { show = true } }
    }
}

// ── 꼼톡 — 최근 대화 훑기 + 답장(받아쓰기/프리셋/미니 토큰). (단어)는 폰에서 꼼이미니 그림으로 렌더 ──
struct ChatPage: View {
    @EnvironmentObject var store: WatchStore
    // 직장에서 몰래 툭 보내는 안부 톤 (우댕 확정)
    private let presets = ["사랑해", "보고싶어", "응!", "ㅇㅋ", "뭐해?", "밥 먹었어?", "잘 있어?", "바빠?", "생각나서 💭", "고마워"]
    private let miniTokens: [(token: String, label: String)] = [
        ("(사랑해)", "💗"), ("(안아줘)", "🤗"), ("(뽀뽀)", "😘"), ("(고마워)", "🙇"),
    ]
    private let cols = [GridItem(.adaptive(minimum: 62), spacing: 6)]
    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text("꼼톡 💬").font(.system(size: 13, weight: .bold))
                    .foregroundStyle(.white.opacity(0.55)).padding(.top, 2)

                // 최근 대화 (최근 2줄만 — 손목은 훑는 물건, 과거는 안 뒤짐)
                let recent = Array(store.recentMessages.suffix(2))
                if recent.isEmpty {
                    Text("아직 대화가 없어요")
                        .font(.system(size: 12)).foregroundStyle(.white.opacity(0.4))
                        .padding(.vertical, 6)
                } else {
                    ForEach(Array(recent.enumerated()), id: \.offset) { _, m in
                        HStack(spacing: 0) {
                            if m.mine { Spacer(minLength: 24) }
                            Text(m.text)
                                .font(.system(size: 13)).lineLimit(3)
                                .padding(.horizontal, 9).padding(.vertical, 5)
                                .background(m.mine ? cRose.opacity(0.85) : Color.white.opacity(0.12))
                                .foregroundStyle(.white)
                                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                            if !m.mine { Spacer(minLength: 24) }
                        }
                    }
                }

                // 받아쓰기 (watchOS 한국어는 키보드/스크리블 미지원 → 받아쓰기만)
                TextFieldLink(prompt: Text("답장")) {
                    Label("받아쓰기", systemImage: "mic.fill")
                        .font(.system(size: 13, weight: .semibold)).foregroundStyle(.white)
                        .frame(maxWidth: .infinity).padding(.vertical, 7)
                        .background(cRose.opacity(0.35)).clipShape(Capsule())
                } onSubmit: { text in
                    store.sendChat(text)
                }
                .buttonStyle(.plain).padding(.top, 2)

                // 프리셋 답장
                LazyVGrid(columns: cols, spacing: 6) {
                    ForEach(presets, id: \.self) { p in
                        Button { store.sendChat(p) } label: {
                            Text(p).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white)
                                .frame(maxWidth: .infinity).padding(.vertical, 6)
                                .background(Color.white.opacity(0.1)).clipShape(Capsule())
                        }.buttonStyle(.plain)
                    }
                }

                // 미니 이모지 — (단어) 토큰 전송 → 폰에서 꼼이미니 그림
                HStack(spacing: 8) {
                    ForEach(miniTokens, id: \.token) { m in
                        Button { store.sendChat(m.token) } label: {
                            Text(m.label).font(.system(size: 22))
                                .frame(width: 40, height: 40)
                                .background(Color.white.opacity(0.08)).clipShape(Circle())
                        }.buttonStyle(.plain)
                    }
                }
                .padding(.top, 2)
            }
            .padding(.horizontal, 6).padding(.bottom, 8)
        }
        .background(cBg.ignoresSafeArea())
    }
}

// ── 범프 — 폰 QuickReplyBar 그대로: 내 캐릭터(꿀됑·꼼이) 그림 탭하면 /api/bump 푸시 ──
struct BumpPalette: View {
    @EnvironmentObject var store: WatchStore
    private let cols = [GridItem(.adaptive(minimum: 58), spacing: 8)]
    var body: some View {
        ScrollView {
            Text("범프 💌").font(.system(size: 13, weight: .bold))
                .foregroundStyle(.white.opacity(0.55)).padding(.top, 4).padding(.bottom, 2)
            LazyVGrid(columns: cols, spacing: 10) {
                ForEach(BUMP_ITEMS, id: \.kind) { b in
                    Button { store.sendBump(b.kind) } label: {
                        VStack(spacing: 3) {
                            Image(bumpImage(b.kind, sender: store.role)).resizable().scaledToFit().frame(width: 52, height: 52)
                            Text(b.label).font(.system(size: 10, weight: .semibold)).foregroundStyle(.white.opacity(0.6))
                        }
                        .padding(.vertical, 2)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 4)
        }
        .background(cBg.ignoresSafeArea())
    }
}

// 범프 보낸 확인 — 내 캐릭터가 크게 떠오르며 "라벨 보냈어!"
struct BumpConfirm: View {
    let trigger: Int
    let kind: String
    var sender: String? = nil
    @State private var show = false
    var body: some View {
        VStack(spacing: 6) {
            Image(bumpImage(kind, sender: sender)).resizable().scaledToFit().frame(width: 96, height: 96)
            Text("\(bumpLabel(kind)) 보냈어!")
                .font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
                .padding(.horizontal, 12).padding(.vertical, 5)
                .background(.ultraThinMaterial).clipShape(Capsule())
        }
        .opacity(show ? 0 : 1)
        .scaleEffect(show ? 1.15 : 0.5)
        .offset(y: show ? -28 : 18)
        .allowsHitTesting(false)
        .onChange(of: trigger) { _, _ in
            show = false
            withAnimation(.easeOut(duration: 1.0)) { show = true }
        }
        .onAppear { withAnimation(.easeOut(duration: 1.0)) { show = true } }
    }
}

// 하트 보낸 확인 — BumpConfirm 과 같은 움직임.
struct SentHeart: View {
    let trigger: Int
    @State private var show = false
    var body: some View {
        VStack(spacing: 6) {
            Text("❤️").font(.system(size: 64))
            Text("하트 보냈어!")
                .font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
                .padding(.horizontal, 12).padding(.vertical, 5)
                .background(.ultraThinMaterial).clipShape(Capsule())
        }
        .opacity(show ? 0 : 1)
        .scaleEffect(show ? 1.15 : 0.5)
        .offset(y: show ? -28 : 18)
        .allowsHitTesting(false)
        .onChange(of: trigger) { _, _ in
            show = false
            withAnimation(.easeOut(duration: 1.0)) { show = true }
        }
        .onAppear { withAnimation(.easeOut(duration: 1.0)) { show = true } }
    }
}

// 상대가 보낸 범프 수신 표시 — BumpConfirm과 같은 모션, 문구만 '왔어'(무슨 범프인지 또렷이).
struct ReceivedBump: View {
    let trigger: Int
    let kind: String
    var sender: String? = nil
    @State private var show = false
    var body: some View {
        VStack(spacing: 6) {
            Image(bumpImage(kind, sender: sender)).resizable().scaledToFit().frame(width: 96, height: 96)
            Text("\(bumpLabel(kind)) 왔어 💗")
                .font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
                .padding(.horizontal, 12).padding(.vertical, 5)
                .background(.ultraThinMaterial).clipShape(Capsule())
        }
        .opacity(show ? 0 : 1)
        .scaleEffect(show ? 1.15 : 0.5)
        .offset(y: show ? -28 : 18)
        .allowsHitTesting(false)
        .onChange(of: trigger) { _, _ in
            show = false
            withAnimation(.easeOut(duration: 1.0)) { show = true }
        }
        .onAppear { withAnimation(.easeOut(duration: 1.0)) { show = true } }
    }
}

// 연결 상태 배지 — 오프라인이면 '오프라인', 보내는 중이면 스피너, 밀린 게 있으면 '대기 N'.
struct ConnBadge: View {
    let connected: Bool
    let inFlight: Int
    let pending: Int
    var body: some View {
        HStack(spacing: 4) {
            if !connected {
                Image(systemName: "wifi.slash").font(.system(size: 10, weight: .bold))
                Text(pending > 0 ? "오프라인 · 대기 \(pending)" : "오프라인").font(.system(size: 10, weight: .semibold))
            } else if inFlight > 0 {
                ProgressView().scaleEffect(0.5).frame(width: 10, height: 10)
                Text("보내는 중").font(.system(size: 10, weight: .semibold))
            } else if pending > 0 {
                Image(systemName: "arrow.clockwise").font(.system(size: 10, weight: .bold))
                Text("대기 \(pending) 재전송").font(.system(size: 10, weight: .semibold))
            }
        }
        .foregroundStyle(.white.opacity(0.9))
        .padding(.horizontal, 8).padding(.vertical, 3)
        // 비치지 않는 바탕 — 비치면 밑에 있는 접속 글자와 겹쳐 둘 다 못 읽는다.
        .background(Color(hexW: connected ? "#9A5B16" : "#A3302F"))
        .clipShape(Capsule())
    }
}

// 전송 실패 토스트 — 큐에 넣었다는 안내('안 갔어, 다시 보낼게'). 잠깐 떴다 사라짐.
struct SendFailedToast: View {
    let trigger: Int
    let label: String
    @State private var show = false
    var body: some View {
        VStack {
            Spacer()
            Text("\(label.isEmpty ? "전송" : label) 안 갔어 · 다시 보낼게")
                .font(.system(size: 12, weight: .bold)).foregroundStyle(.white)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(Color.red.opacity(0.8)).clipShape(Capsule())
                .padding(.bottom, 30)
        }
        .opacity(show ? 1 : 0)
        .allowsHitTesting(false)
        .onAppear { flash() }                     // 첫 실패 때 이 칸이 처음 생긴다 — onChange 만으론 첫 번은 안 보였다
        .onChange(of: trigger) { _, _ in flash() }
    }
    private func flash() {
        withAnimation(.easeIn(duration: 0.15)) { show = true }
        Task {
            try? await Task.sleep(nanoseconds: 1_800_000_000)
            withAnimation(.easeOut(duration: 0.4)) { show = false }
        }
    }
}

// ── 기분 보내기 — 오늘 내 기분 (웹 MOOD_OPTIONS와 동일 이모지) ──
struct MoodPicker: View {
    @EnvironmentObject var store: WatchStore
    private let moods = ["😊", "🥰", "😄", "😌", "😴", "😢", "😠", "🥺", "🤒", "🙏", "🙇", "😤"]
    private let cols = [GridItem(.adaptive(minimum: 44), spacing: 8)]
    var body: some View {
        ScrollView {
            Text(store.moodSent.map { "오늘 \($0) 보냄" } ?? "오늘 내 기분")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(.white.opacity(0.55)).padding(.top, 4).padding(.bottom, 2)
            LazyVGrid(columns: cols, spacing: 8) {
                ForEach(moods, id: \.self) { e in
                    Button { store.sendMood(e) } label: {
                        Text(e).font(.system(size: 26))
                            .frame(width: 46, height: 46)
                            .background(store.moodSent == e ? cMint.opacity(0.3) : Color.white.opacity(0.08))
                            .clipShape(Circle())
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 4)
        }
        .background(cBg.ignoresSafeArea())
    }
}

// ── 미세먼지 — Gemini 디자인 (미세미세 스타일: 등급 카피 + 표정 + 수치 캡슐) ──
struct AirView: View {
    @EnvironmentObject var store: WatchStore

    // 다크 배경색 지정
    let bgColor = Color(hexW: "#17110F")

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                // 우댕 (호평동) 카드
                airCard(store.airHome)

                // 꼼이 (서울 중구) 카드
                airCard(store.airWork)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 12)
        }
        .background(bgColor.ignoresSafeArea())
    }

    // MARK: - Air Card
    @ViewBuilder
    func airCard(_ a: AirInfo?) -> some View {
        if let info = a {
            // 데이터가 있을 때
            let attr = gradeAttributes(for: info.grade)

            VStack(alignment: .leading, spacing: 8) {
                // 상단: 지역 이름 & 날씨 아이콘
                HStack {
                    Text(info.label)
                        .font(.system(size: 15, weight: .bold))
                        .foregroundColor(.white.opacity(0.9))

                    Spacer()

                    Image(systemName: attr.icon)
                        .font(.system(size: 24, weight: .medium))
                        .foregroundColor(attr.color)
                }

                // 중단: 등급 & 친근한 카피
                VStack(alignment: .leading, spacing: 2) {
                    Text(info.grade)
                        .font(.system(size: 28, weight: .black))
                        .foregroundColor(attr.color)

                    Text(attr.copy)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundColor(.white.opacity(0.8))
                }
                .padding(.vertical, 4)

                // 하단: 구체적 수치 (PM10, PM2.5)
                HStack(spacing: 6) {
                    pmCapsule(title: "미세", value: info.pm10)
                    pmCapsule(title: "초미세", value: info.pm25)
                }
            }
            .padding(14)
            .background(
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .fill(attr.color.opacity(0.15)) // 은은한 카드 배경
            )
            .overlay(
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .stroke(attr.color.opacity(0.3), lineWidth: 1) // 은은한 테두리
            )

        } else {
            // 로딩 중일 때 (Skeleton UI)
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    RoundedRectangle(cornerRadius: 6)
                        .fill(Color.white.opacity(0.1))
                        .frame(width: 50, height: 16)
                    Spacer()
                    Circle()
                        .fill(Color.white.opacity(0.1))
                        .frame(width: 24, height: 24)
                }

                VStack(alignment: .leading, spacing: 6) {
                    RoundedRectangle(cornerRadius: 6)
                        .fill(Color.white.opacity(0.1))
                        .frame(width: 80, height: 28)
                    RoundedRectangle(cornerRadius: 6)
                        .fill(Color.white.opacity(0.1))
                        .frame(width: 110, height: 14)
                }
                .padding(.vertical, 4)

                RoundedRectangle(cornerRadius: 10)
                    .fill(Color.white.opacity(0.1))
                    .frame(width: 130, height: 24)
            }
            .padding(14)
            .background(
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .fill(Color.white.opacity(0.05))
            )
        }
    }

    // MARK: - 미세먼지 수치 캡슐
    @ViewBuilder
    private func pmCapsule(title: String, value: Int?) -> some View {
        HStack(spacing: 4) {
            Text(title)
                .font(.system(size: 11, weight: .medium))
                .foregroundColor(.white.opacity(0.6))
            Text(value != nil ? "\(value!)" : "-")
                .font(.system(size: 12, weight: .bold))
                .foregroundColor(.white.opacity(0.9))
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .background(Capsule().fill(Color.white.opacity(0.1)))
    }

    // MARK: - 등급별 속성 매핑 로직
    private func gradeAttributes(for grade: String) -> (color: Color, icon: String, copy: String) {
        switch watchAirFamily(grade) {
        case "좋음":
            return (Color(hexW: "#34D399"), "face.smiling", "숨쉬기 좋아요")
        case "보통":
            return (Color(hexW: "#60A5FA"), "sun.max", "공기 괜찮아요")
        case "나쁨":
            return (Color(hexW: "#FB923C"), "cloud.fog", "마스크 챙겨요")
        case "매우 나쁨":
            return (Color(hexW: "#F87171"), "exclamationmark.triangle", "밖은 위험해요")
        default: // "정보 없음" 또는 예기치 못한 값
            return (Color.gray, "aqi.medium", "정보가 없어요")
        }
    }
}

// ── 첫 실행: 나는 우댕/꼼이? ──
struct RolePicker: View {
    @EnvironmentObject var store: WatchStore
    var body: some View {
        VStack(spacing: 10) {
            Text("💚").font(.system(size: 28))
            Text("나는 누구?").font(.system(size: 15, weight: .semibold)).foregroundStyle(.white)
            HStack(spacing: 10) {
                roleButton("우댕"); roleButton("꼼이")
            }
        }
        .padding()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(cBg.ignoresSafeArea())
    }
    private func roleButton(_ n: String) -> some View {
        Button { store.setRole(n) } label: {
            Text(n).font(.system(size: 16, weight: .bold)).foregroundStyle(.white)
                .frame(maxWidth: .infinity).padding(.vertical, 10)
                .background(cRose.opacity(0.3)).clipShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
    }
}

/// 미세먼지 WHO 8단계 이름 → 색·문구용 네 묶음(웹 lib/airGrade.ts airFamily 와 같다). 12/1 우댕 「WHO 기준으로 보여줘」.
func watchAirFamily(_ grade: String) -> String {
    switch grade.trimmingCharacters(in: .whitespaces) {
    case "최고", "좋음": return "좋음"
    case "양호", "보통": return "보통"
    case "나쁨", "상당히 나쁨": return "나쁨"
    case "매우 나쁨", "매우나쁨", "최악": return "매우 나쁨"
    default: return grade
    }
}
