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
                    // 12/25 우댕 「1안」(상대 중심) — 위아래로 넘기는 네 쪽. 첫 화면 → 보내기 → 꼼톡 → 미세먼지.
                    NavigationStack {
                        TabView(selection: $store.page) {
                            HomePage().containerBackground(cBg, for: .tabView).tag(0)
                            SendPage().containerBackground(cBg, for: .tabView).tag(1)
                            ChatPage().containerBackground(cBg, for: .tabView).tag(2)
                            AirPage().containerBackground(cBg, for: .tabView).tag(3)
                        }
                        .tabViewStyle(.verticalPage)
                        .navigationTitle { StatusTitle(store: store) }
                        .navigationBarTitleDisplayMode(.inline)
                    }
                    // 상대가 날린 이모지 — 어느 페이지에서도 위로 크게 떴다 사라짐
                    if store.heartFlash > 0 {
                        ReceivedHeart(trigger: store.heartFlash, emoji: store.lastReceivedEmoji)
                    }
                    // 내가 범프 보낸 확인 (폰 QuickReplyBar 재현: 내 캐릭터가 크게 떠오름)
                    if store.bumpFlash > 0, let k = store.bumpKind {
                        BumpConfirm(trigger: store.bumpFlash, kind: k, sender: store.role)
                    }
                    // 상대가 보낸 범프 수신 — 보낸 상대의 캐릭터로, 무슨 범프인지 또렷이.
                    if store.recvBumpFlash > 0, let k = store.recvBumpKind {
                        ReceivedBump(trigger: store.recvBumpFlash, kind: k, sender: store.role == nil ? nil : store.partner)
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

/// 시계 옆 한 줄 — 첫 화면은 상대 접속, 나머지는 쪽 이름. 끊겼거나 보내는 중이면 어느 쪽이든 그것부터.
//   (전엔 화면 위에 따로 띄운 딱지라 접속 글자를 덮었다)
struct StatusTitle: View {
    @ObservedObject var store: WatchStore
    private var line: (dot: Color?, text: String) {
        if !store.connected { return (Color(hexW: "#F87171"), store.pendingCount > 0 ? "오프라인 · \(store.pendingCount)개" : "오프라인") }
        if store.inFlight > 0 || store.sending { return (Color(hexW: "#FBBF24"), "보내는 중") }
        if store.pendingCount > 0 { return (Color(hexW: "#FBBF24"), "\(store.pendingCount)개 기다림") }
        switch store.page {
        case 1: return (nil, "보내기")
        case 2: return (nil, "꼼톡")
        case 3: return (nil, "미세먼지")
        default:
            guard store.lastSeenMs != nil else { return (Color.gray, store.partner) }
            return store.online ? (cMint, "지금 함께") : (Color.gray, "\(store.agoText()) 다녀감")
        }
    }
    var body: some View {
        HStack(spacing: 5) {
            if let dot = line.dot { Circle().fill(dot).frame(width: 7, height: 7) }
            Text(line.text).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white)
                .lineLimit(1).minimumScaleFactor(0.75)
        }
    }
}

/// 기분 얼굴 — 우댕은 꿀됑, 꼼이는 강아지 꼼이.
func moodFace(_ id: String, of name: String?) -> String { (name == "꼼이" ? "mood_kkomi_" : "mood_kkul_") + id }

// ── 첫 화면 — 상대 중심(듀엣 시안 1안, 2026-12-25) ──
//   얼굴·기분 → 두고 간 한마디 → 온 톡 → 하트·답. 며칠씩 안 열던 까닭이 「열어도 새 소식이 없다」여서 상대 소식을 앞에 둔다.
struct HomePage: View {
    @EnvironmentObject var store: WatchStore
    var body: some View {
        GeometryReader { geo in
            // 워치마다(40~49mm) 쓸 수 있는 높이가 달라서 남는 자리를 재고 얼굴 크기·톡 줄 수를 정한다.
            let tight = geo.size.height < 182
            let air = badAir
            let face: CGFloat = tight ? 50 : 60
            let room = geo.size.height - face - 44 - 10 - (air == nil ? 0 : 18)     // 톡 칸이 쓸 수 있는 높이
            VStack(spacing: 0) {
                HStack(spacing: tight ? 6 : 8) {
                    Image(moodFace(store.partnerMood ?? "happy", of: store.partner))
                        .resizable().scaledToFit().frame(width: face, height: face)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(moodLabel(store.partnerMood).map { "\(store.partner) · \($0)" } ?? store.partner)
                            .font(.system(size: tight ? 16 : 18, weight: .bold)).foregroundStyle(Color(hexW: "#FFA9C6"))
                            .lineLimit(1).minimumScaleFactor(0.75)
                        let line = keepTail(store.partnerLine ?? store.ddayText())
                        // 한 줄에 들어가면 한 줄로, 안 되면 조금 작게 두 줄.
                        ViewThatFits(in: .horizontal) {
                            Text(line).font(.system(size: tight ? 14 : 15, weight: .semibold)).lineLimit(1)
                            Text(line).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                            Text(line).font(.system(size: 13, weight: .semibold)).lineLimit(2).minimumScaleFactor(0.85)
                        }
                        .foregroundStyle(.white)
                    }
                    Spacer(minLength: 0)
                }
                .frame(height: face)
                Spacer(minLength: 4)
                message(lines: room >= 84 ? 3 : room >= 66 ? 2 : 1, clock: room >= 48)
                if let air {
                    Text("\(air.label) \(air.grade) · 마스크")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(watchAirFamily(air.grade) == "나쁨" ? Color(hexW: "#FB923C") : Color(hexW: "#F87171"))
                        .lineLimit(1).minimumScaleFactor(0.75).padding(.top, 3)
                }
                Spacer(minLength: 4)
                HStack(spacing: 6) {
                    Button { store.fling("❤️") } label: {
                        SendLabel(icon: "heart.fill", text: "하트", fill: Color(hexW: "#BE2D5B"), flash: store.flingFlash)
                    }
                    .buttonStyle(.plain)
                    TextFieldLink(prompt: Text("\(store.partner)에게")) {
                        SendLabel(icon: "mic.fill", text: "답", fill: Color(hexW: "#6B3549"), flash: store.chatFlash)
                    } onSubmit: { store.sendChat($0) }
                    .buttonStyle(.plain)
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .padding(.horizontal, 8).padding(.bottom, 8)
        .ignoresSafeArea(edges: .bottom)
    }
    // 끝에 붙은 그림 글자(🍊)는 앞말과 같이 다닌다 — 혼자 다음 줄로 떨어지지 않게 끊기지 않는 빈칸으로 잇는다.
    private func keepTail(_ s: String) -> String {
        guard let i = s.lastIndex(of: " "), s[s.index(after: i)...].allSatisfy({ !$0.isLetter && !$0.isNumber }) else { return s }
        return s.replacingCharacters(in: i...i, with: "\u{00A0}")
    }
    // 내가 있는 동네가 「나쁨」 이상일 때만 한 줄 — 좋은 날엔 자리를 안 쓴다.
    private var badAir: AirInfo? {
        guard let a = store.myAir, ["나쁨", "매우 나쁨"].contains(watchAirFamily(a.grade)) else { return nil }
        return AirInfo(label: String(a.label.split(separator: " ").last ?? ""), grade: a.grade, pm10: nil, pm25: nil)
    }
    // 온 톡 — 누르면 꼼톡 쪽으로.
    private func message(lines: Int, clock: Bool) -> some View {
        Button { withAnimation { store.page = 2 } } label: {
            VStack(alignment: .leading, spacing: 1) {
                if let m = store.lastFromPartner {
                    Text(m.text).font(.system(size: 15, weight: .semibold)).foregroundStyle(.white)
                        .lineLimit(lines).multilineTextAlignment(.leading)
                    if clock { Text("\(store.clockText(m.atMs))에 온 톡").font(.system(size: 12)).foregroundStyle(.white.opacity(0.65)) }
                } else {
                    Text("꼼톡 열기").font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.8))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 11).padding(.vertical, 7)
            .background(Color.white.opacity(0.12)).clipShape(RoundedRectangle(cornerRadius: 15, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

/// 보내기 단추 — 정말 간 뒤 2초쯤 「갔어」로 바뀐다(2안에서 가져온 것).
struct SendLabel: View {
    let icon: String, text: String, fill: Color, flash: Int
    @State private var done = false
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: done ? "checkmark" : icon).font(.system(size: 16, weight: .bold))
            Text(done ? "갔어" : text).font(.system(size: 16, weight: .bold))
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity).frame(height: 44)
        .background(done ? Color(hexW: "#24443A") : fill).clipShape(Capsule())
        .overlay(Capsule().strokeBorder(cMint, lineWidth: done ? 2 : 0))
        .onChange(of: flash) { _, now in
            withAnimation(.easeOut(duration: 0.15)) { done = true }
            Task {
                try? await Task.sleep(nanoseconds: 2_200_000_000)
                if flash == now { withAnimation(.easeOut(duration: 0.3)) { done = false } }
            }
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

// ── 꼼톡 — 최근 대화 + 답장. (단어)는 폰에서 꼼이미니 그림으로 렌더 ──
struct ChatPage: View {
    @EnvironmentObject var store: WatchStore
    // 직장에서 몰래 툭 보내는 안부 톤 (우댕 확정). 앞의 넷은 온 톡에 바로 하는 대답이라 맨 위에 크게.
    private let quick = ["응!", "ㅇㅋ", "고마워", "뭐해?"]
    private let more = ["사랑해", "보고싶어", "밥 먹었어?", "잘 있어?", "바빠?", "생각나서 💭"]
    private let miniTokens: [(token: String, label: String)] = [
        ("(사랑해)", "💗"), ("(안아줘)", "🤗"), ("(뽀뽀)", "😘"), ("(고마워)", "🙇"),
    ]
    private let cols = [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)]
    var body: some View {
        ScrollViewReader { scroll in
        ScrollView {
            VStack(spacing: 6) {
                // 최근 석 줄 — 손목은 훑는 물건, 과거는 안 뒤짐. 마지막으로 온 톡은 다 보이게 네 줄까지.
                let recent = Array(store.recentMessages.suffix(3))
                if recent.isEmpty {
                    Text("아직 대화가 없어요").font(.system(size: 13)).foregroundStyle(.white.opacity(0.6)).padding(.vertical, 6)
                }
                ForEach(Array(recent.enumerated()), id: \.offset) { i, m in
                    VStack(alignment: m.mine ? .trailing : .leading, spacing: 1) {
                        Text(m.text).font(.system(size: 14)).foregroundStyle(.white)
                            .lineLimit(i == recent.count - 1 ? 4 : 2)
                            .padding(.horizontal, 10).padding(.vertical, 5)
                            .background(m.mine ? Color(hexW: "#BE2D5B") : Color.white.opacity(0.14))
                            .clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                        Text(store.clockText(m.atMs)).font(.system(size: 11)).foregroundStyle(.white.opacity(0.6)).padding(.horizontal, 6)
                    }
                    .frame(maxWidth: .infinity, alignment: m.mine ? .trailing : .leading)
                    .padding(m.mine ? .leading : .trailing, 20)
                    .id(i == recent.count - 1 ? "last" : "m\(i)")
                }
                grid(quick, height: 40, size: 15)
                // 받아쓰기 (watchOS 한국어는 키보드/스크리블 미지원 → 받아쓰기만)
                TextFieldLink(prompt: Text("답장")) {
                    Label("받아쓰기", systemImage: "mic.fill")
                        .font(.system(size: 14, weight: .semibold)).foregroundStyle(.white)
                        .frame(maxWidth: .infinity).frame(height: 40)
                        .background(Color(hexW: "#6B3549")).clipShape(Capsule())
                } onSubmit: { store.sendChat($0) }
                .buttonStyle(.plain)
                grid(more, height: 38, size: 13)
                // 미니 이모지 — (단어) 토큰 전송 → 폰에서 꼼이미니 그림
                HStack(spacing: 6) {
                    ForEach(miniTokens, id: \.token) { m in
                        Button { store.sendChat(m.token) } label: {
                            Text(m.label).font(.system(size: 22))
                                .frame(maxWidth: .infinity).frame(height: 40)
                                .background(Color.white.opacity(0.08)).clipShape(Capsule())
                        }.buttonStyle(.plain)
                    }
                }
            }
            .padding(.horizontal, 8).padding(.bottom, 8)
        }
        // 열면 마지막 톡과 대답 단추부터 — 앞의 톡은 위로 올려 본다.
        .onAppear { DispatchQueue.main.async { scroll.scrollTo("last", anchor: .top) } }
        .onChange(of: store.recentMessages) { _, _ in withAnimation { scroll.scrollTo("last", anchor: .top) } }
        }
    }
    private func grid(_ words: [String], height: CGFloat, size: CGFloat) -> some View {
        LazyVGrid(columns: cols, spacing: 6) {
            ForEach(words, id: \.self) { p in
                Button { store.sendChat(p) } label: {
                    Text(p).font(.system(size: size, weight: .semibold)).foregroundStyle(.white)
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity).frame(height: height)
                        .background(Color.white.opacity(0.14)).clipShape(Capsule())
                }.buttonStyle(.plain)
            }
        }
    }
}

// ── 보내기 — 내 캐릭터 범프 다섯 + 내 기분. 작은 워치에서도 여섯 칸이 한 화면에 들어간다(전엔 「화이트닝」이 숨었다) ──
struct SendPage: View {
    @EnvironmentObject var store: WatchStore
    @State private var picking = false
    var body: some View {
        GeometryReader { geo in
            let w = (geo.size.width - 8) / 3, h = (geo.size.height - 4) / 2
            VStack(spacing: 4) {
                ForEach([0, 3], id: \.self) { from in
                    HStack(spacing: 4) {
                        ForEach(from..<from + 3, id: \.self) { i in
                            if i < BUMP_ITEMS.count {
                                let b = BUMP_ITEMS[i]
                                Button { store.sendBump(b.kind) } label: { cell(bumpImage(b.kind, sender: store.role), b.label, w, h) }
                                    .buttonStyle(.plain)
                            } else {
                                Button { picking = true } label: {
                                    cell(moodFace(store.moodSent ?? "calm", of: store.role), "내 기분", w, h)
                                        .overlay(alignment: .topTrailing) {
                                            // 오늘 골랐으면 초록 표시 — 안 골랐으면 「＋」
                                            Image(systemName: store.moodSent == nil ? "plus.circle.fill" : "checkmark.circle.fill")
                                                .font(.system(size: 15)).symbolRenderingMode(.palette)
                                                .foregroundStyle(.white, store.moodSent == nil ? cRose : Color(hexW: "#1E9E70")).padding(3)
                                        }
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
        }
        .padding(.horizontal, 6).padding(.bottom, 8)
        .ignoresSafeArea(edges: .bottom)
        .sheet(isPresented: $picking) { MoodPicker { picking = false }.environmentObject(store) }
    }
    private func cell(_ image: String, _ label: String, _ w: CGFloat, _ h: CGFloat) -> some View {
        VStack(spacing: 2) {
            Image(image).resizable().scaledToFit().frame(width: min(w - 6, h - 24), height: min(w - 6, h - 24))
            Text(label).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white)
                .lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(width: w, height: h)
        .background(Color.white.opacity(0.07)).clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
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

// 전송 실패 토스트 — 큐에 넣었다는 안내('안 갔어, 다시 보낼게'). 잠깐 떴다 사라짐.
struct SendFailedToast: View {
    let trigger: Int
    let label: String
    @State private var show = false
    var body: some View {
        VStack {
            Spacer()
            Text("\(label) 못 갔어 · 연결되면 갈게")
                .font(.system(size: 12, weight: .bold)).foregroundStyle(.white)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .lineLimit(1).minimumScaleFactor(0.8)
                .background(Color(hexW: "#A3302F")).clipShape(Capsule())
                .padding(.horizontal, 8).padding(.bottom, 56)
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

// ── 내 기분 고르기 — 폰과 같은 얼굴·이름(전엔 이름 없는 이모지라 🙏·🙇 뜻이 헷갈렸다) ──
struct MoodPicker: View {
    @EnvironmentObject var store: WatchStore
    var close: () -> Void
    private let cols = [GridItem(.flexible(), spacing: 4), GridItem(.flexible(), spacing: 4), GridItem(.flexible(), spacing: 4)]
    var body: some View {
        ScrollView {
            LazyVGrid(columns: cols, spacing: 6) {
                ForEach(WATCH_MOODS, id: \.id) { m in
                    Button { store.sendMood(m.id); close() } label: {
                        VStack(spacing: 1) {
                            Image(moodFace(m.id, of: store.role)).resizable().scaledToFit().frame(width: 46, height: 46)
                            Text(m.label).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white)
                                .lineLimit(1).minimumScaleFactor(0.8)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 4)
                        .background(store.moodSent == m.id ? cMint.opacity(0.3) : Color.white.opacity(0.07))
                        .clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 13, style: .continuous).strokeBorder(cMint, lineWidth: store.moodSent == m.id ? 2 : 0))
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 4).padding(.bottom, 6)
        }
        .background(cBg.ignoresSafeArea())
    }
}

// ── 미세먼지 — 두 동네를 한 화면에, 공기가 더 나쁜 쪽을 위로 ──
struct AirPage: View {
    @EnvironmentObject var store: WatchStore
    private static let order = ["최고", "좋음", "양호", "보통", "나쁨", "상당히 나쁨", "매우 나쁨", "최악"]
    private func rank(_ a: AirInfo?) -> Int { a.flatMap { Self.order.firstIndex(of: $0.grade) } ?? -1 }
    var body: some View {
        let list = rank(store.airWork) > rank(store.airHome) ? [store.airWork, store.airHome] : [store.airHome, store.airWork]
        VStack(spacing: 6) { card(list[0]); card(list[1]) }
            .padding(.horizontal, 8).padding(.bottom, 8)
            .ignoresSafeArea(edges: .bottom)
    }
    private func card(_ a: AirInfo?) -> some View {
        let look = look(a?.grade ?? "")
        return VStack(alignment: .leading, spacing: 1) {
            HStack {
                Text(a?.label ?? "불러오는 중").font(.system(size: 14, weight: .bold)).foregroundStyle(.white.opacity(0.9))
                Spacer()
                Image(systemName: look.icon).font(.system(size: 17, weight: .medium)).foregroundStyle(look.color)
            }
            let grade = Text(a?.grade ?? "…").font(.system(size: 21, weight: .black)).foregroundStyle(look.color)
            // 문구까지 다 안 들어가는 작은 워치에선 문구를 뺀다 — 「마스크…」로 잘리는 것보다 낫다.
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    grade
                    if a != nil { Text(look.copy).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white.opacity(0.8)) }
                }
                grade
            }
            .lineLimit(1)
            Text("미세 \(a?.pm10.map(String.init) ?? "-") · 초미세 \(a?.pm25.map(String.init) ?? "-")")
                .font(.system(size: 13, weight: .medium)).foregroundStyle(.white.opacity(0.75)).monospacedDigit()
        }
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(look.color.opacity(0.16)).clipShape(RoundedRectangle(cornerRadius: 17, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 17, style: .continuous).strokeBorder(look.color.opacity(0.35), lineWidth: 1))
    }
    private func look(_ grade: String) -> (color: Color, icon: String, copy: String) {
        switch watchAirFamily(grade) {
        case "좋음":     return (Color(hexW: "#34D399"), "face.smiling", "숨쉬기 좋아요")
        case "보통":     return (Color(hexW: "#60A5FA"), "sun.max", "괜찮아요")
        case "나쁨":     return (Color(hexW: "#FB923C"), "cloud.fog", "마스크 챙겨요")
        case "매우 나쁨": return (Color(hexW: "#F87171"), "exclamationmark.triangle", "밖은 위험해요")
        default:        return (Color.gray, "aqi.medium", "")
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
