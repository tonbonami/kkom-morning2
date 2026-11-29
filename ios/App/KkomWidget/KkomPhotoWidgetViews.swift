import SwiftUI
import WidgetKit

struct KkomPhotoWidgetView: View {
  let entry: PhotoEntry

  @Environment(\.widgetFamily) private var family
  @Environment(\.colorScheme) private var colorScheme

  private var theme: KkomWidgetTheme {
    KkomWidgetTheme(isDark: colorScheme == .dark)
  }

  private var characterAssetName: String? {
    guard entry.kind == .photo,
          entry.image != nil,
          (entry.withChar ?? true) else {
      return nil
    }
    switch entry.from?.trimmingCharacters(in: .whitespacesAndNewlines) {
    case "우댕": return "vpose_kkul"
    case "꼼이": return "vpose_kkom"
    default: return nil
    }
  }

  private var hasCharacter: Bool {
    characterAssetName != nil
  }

  var body: some View {
    KkomWidgetContainer(
      background: { widgetBackground },
      content: { widgetContent }
    )
    // 낙서를 누르면 낙서장(바로 답하기), 사진은 앱.
    .widgetURL(URL(string: entry.kind == .doodle ? "kkommorning://canvas" : "kkommorning://widget-photo"))
  }

  @ViewBuilder
  private var widgetBackground: some View {
    switch entry.kind {
    case .photo:
      if let image = entry.image {
        ZStack(alignment: .bottomTrailing) {
          if family != .systemMedium {
            ZStack(alignment: .bottom) {
              Color.clear
                .overlay {
                  Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                }
                .clipped()

              LinearGradient(
                colors: [
                  .clear,
                  Color.black.opacity(0.18),
                  Color.black.opacity(0.68),
                ],
                startPoint: .center,
                endPoint: .bottom
              )
            }
          } else {
            theme.cream
          }

          if let assetName = characterAssetName {
            characterOverlay(assetName: assetName)
          }
        }
      } else {
        theme.cream
      }
    case .doodle:
      if entry.doodle != nil {
        theme.doodlePaper
      } else {
        theme.cream
      }
    case .empty:
      theme.cream
    }
  }

  @ViewBuilder
  private var widgetContent: some View {
    switch entry.kind {
    case .photo:
      if let image = entry.image {
        photoContent(image: image)
      } else {
        emptyContent
      }
    case .doodle:
      if let doodle = entry.doodle {
        doodleContent(doodle: doodle)
      } else {
        emptyContent
      }
    case .empty:
      emptyContent
    }
  }

  // MARK: - Photo

  @ViewBuilder
  private func photoContent(image: UIImage) -> some View {
    if family == .systemMedium {
      HStack(spacing: 14) {
        Color.clear
          .aspectRatio(1, contentMode: .fit)
          .overlay {
            Image(uiImage: image)
              .resizable()
              .scaledToFill()
          }
          .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
          .overlay {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
              .strokeBorder(theme.ink.opacity(0.08), lineWidth: 1)
          }
          .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.28 : 0.08), radius: 6, x: 0, y: 2)

        polaroidMetaColumn
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      }
      .kkomWidgetPadding(14)
    } else {
      VStack(alignment: .leading, spacing: 4) {
        Spacer(minLength: 0)
        overlayMetaLabel
          .padding(.trailing, overlayTrailingClearance)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
      .kkomWidgetPadding(family == .systemLarge ? 16 : 13)
    }
  }

  private func characterOverlay(assetName: String) -> some View {
    GeometryReader { geo in
      let charSize = geo.size.height * characterHeightRatio
      Image(assetName)
        .resizable()
        .scaledToFit()
        .frame(width: charSize, height: charSize)
        .shadow(color: Color.black.opacity(0.16), radius: 4, x: 0, y: 2)
        .offset(y: charSize * 0.04)
        .padding(.trailing, characterTrailingInset)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
    }
  }

  private var characterHeightRatio: CGFloat {
    switch family {
    case .systemSmall: return 0.40
    case .systemMedium: return 0.52
    case .systemLarge: return 0.32
    default: return 0.40
    }
  }

  private var characterTrailingInset: CGFloat {
    switch family {
    case .systemSmall: return 4
    case .systemMedium: return 6
    case .systemLarge: return 8
    default: return 4
    }
  }

  private var overlayTrailingClearance: CGFloat {
    guard hasCharacter else { return 0 }
    switch family {
    case .systemSmall: return 54
    case .systemLarge: return 114
    default: return 0
    }
  }

  // MARK: - Doodle

  @ViewBuilder
  private func doodleContent(doodle: DecodedDoodle) -> some View {
    if family == .systemMedium {
      HStack(spacing: 14) {
        KkomDoodleArtwork(doodle: doodle)
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .padding(8)
          .background(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
              .fill(theme.doodlePaper)
              .shadow(color: Color.black.opacity(colorScheme == .dark ? 0.22 : 0.06), radius: 5, x: 0, y: 2)
          )
          .overlay {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
              .strokeBorder(theme.doodleInkBorder, lineWidth: 1)
          }
          .aspectRatio(1, contentMode: .fit)

        polaroidMetaColumn
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      }
      .kkomWidgetPadding(14)
    } else {
      VStack(alignment: .leading, spacing: 8) {
        KkomDoodleArtwork(doodle: doodle)
          .frame(maxWidth: .infinity, maxHeight: .infinity)

        paperMetaLabel
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .kkomWidgetPadding(family == .systemLarge ? 16 : 13)
    }
  }

  // MARK: - Empty

  @ViewBuilder
  private var emptyContent: some View {
    Group {
      if family == .systemMedium {
        HStack(spacing: 14) {
          emptyFrameIcon(size: 68, cornerRadius: 16, iconSize: 22)
          VStack(alignment: .leading, spacing: 4) {
            Text("아직 받은 사진이 없어요")
              .font(.system(size: 14, weight: .semibold))
              .foregroundStyle(theme.ink)
              .lineLimit(2)
            Text("꼼모닝 홈에서 보내 보세요")
              .font(.system(size: 12, weight: .regular))
              .foregroundStyle(theme.ink.opacity(0.62))
              .lineLimit(2)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      } else {
        VStack(spacing: family == .systemLarge ? 12 : 8) {
          emptyFrameIcon(
            size: family == .systemLarge ? 72 : 46,
            cornerRadius: family == .systemLarge ? 18 : 13,
            iconSize: family == .systemLarge ? 24 : 17
          )
          VStack(spacing: 3) {
            Text("아직 받은 사진이 없어요")
              .font(.system(size: family == .systemLarge ? 15 : 12.5, weight: .semibold))
              .foregroundStyle(theme.ink)
              .multilineTextAlignment(.center)
              .lineLimit(2)
            Text("꼼모닝 홈에서 보내 보세요")
              .font(.system(size: family == .systemLarge ? 13 : 11, weight: .regular))
              .foregroundStyle(theme.ink.opacity(0.6))
              .multilineTextAlignment(.center)
              .lineLimit(2)
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .kkomWidgetPadding(family == .systemLarge ? 18 : 14)
  }

  private func emptyFrameIcon(size: CGFloat, cornerRadius: CGFloat, iconSize: CGFloat) -> some View {
    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
      .fill(theme.rose.opacity(colorScheme == .dark ? 0.16 : 0.12))
      .frame(width: size, height: size)
      .overlay {
        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
          .strokeBorder(theme.rose.opacity(0.35), style: StrokeStyle(lineWidth: 1.2, dash: [4, 3]))
      }
      .overlay {
        Image(systemName: "photo.on.rectangle.angled")
          .font(.system(size: iconSize, weight: .medium))
          .foregroundStyle(theme.rose)
      }
  }

  // MARK: - Labels

  @ViewBuilder
  private var overlayMetaLabel: some View {
    VStack(alignment: .leading, spacing: 2) {
      if let caption = trimmedCaption {
        Text(caption)
          .font(.system(size: family == .systemLarge ? 15 : 12.5, weight: .semibold))
          .foregroundStyle(Color.white)
          // 작은 위젯에 캐릭터가 서면 글자 칸이 좁아 「케이크 반 남…」으로 잘렸다(시뮬 확인) → 두 줄까지.
          .lineLimit(family == .systemSmall && hasCharacter ? 2 : 1)
          .minimumScaleFactor(family == .systemSmall && hasCharacter ? 0.85 : 1.0)
          .shadow(color: .black.opacity(0.55), radius: 2, x: 0, y: 1)
      }

      if hasSenderOrTime {
        HStack(spacing: 5) {
          if let from = entry.from, !from.isEmpty {
            Circle()
              .fill(theme.rose)
              .frame(width: 5.5, height: 5.5)
            Text(from)
              .fontWeight(.semibold)
          }
          if let sentAt = entry.sentAt {
            if let from = entry.from, !from.isEmpty {
              Text("·")
                .opacity(0.75)
            }
            relativeTimeText(sentAt)
          }
        }
        .font(.system(size: family == .systemLarge ? 12 : 10.5, weight: .medium))
        .foregroundStyle(Color.white.opacity(0.92))
        .lineLimit(1)
        .minimumScaleFactor(family == .systemSmall && hasCharacter ? 0.7 : 1.0)   // 「꼼이 · 3시간 전」이 「3시간…」으로 잘리던 것
        .shadow(color: .black.opacity(0.5), radius: 2, x: 0, y: 1)
      }
    }
  }

  @ViewBuilder
  private var paperMetaLabel: some View {
    VStack(alignment: .leading, spacing: 2) {
      if let caption = trimmedCaption {
        Text(caption)
          .font(.system(size: family == .systemLarge ? 14 : 12, weight: .semibold))
          .foregroundStyle(theme.doodleInk)
          .lineLimit(1)
      }

      if hasSenderOrTime {
        HStack(spacing: 5) {
          if let from = entry.from, !from.isEmpty {
            Circle()
              .fill(theme.rose)
              .frame(width: 5.5, height: 5.5)
            Text(from)
              .fontWeight(.semibold)
          }
          if let sentAt = entry.sentAt {
            if let from = entry.from, !from.isEmpty {
              Text("·")
                .opacity(0.6)
            }
            relativeTimeText(sentAt)
          }
        }
        .font(.system(size: family == .systemLarge ? 12 : 10.5, weight: .medium))
        .foregroundStyle(theme.doodleInk.opacity(0.65))
        .lineLimit(1)
      }
    }
  }

  @ViewBuilder
  private var polaroidMetaColumn: some View {
    VStack(alignment: .leading, spacing: hasCharacter ? 4 : 6) {
      if let from = entry.from, !from.isEmpty {
        HStack(spacing: 6) {
          Circle()
            .fill(theme.rose)
            .frame(width: 6.5, height: 6.5)
          Text(from)
            .font(.system(size: 13, weight: .semibold))
            .foregroundStyle(metaPrimaryInk)
            .lineLimit(1)
        }
      }

      if let caption = trimmedCaption {
        Text(caption)
          .font(.system(size: 14, weight: .medium))
          .foregroundStyle(metaPrimaryInk)
          .lineLimit(2)
          .fixedSize(horizontal: false, vertical: true)
      }

      Spacer(minLength: 0)

      if let sentAt = entry.sentAt {
        relativeTimeText(sentAt)
          .font(.system(size: 11, weight: .medium))
          .foregroundStyle(metaPrimaryInk.opacity(0.55))
          .lineLimit(1)
          .padding(.trailing, hasCharacter ? 78 : 0)
      }
    }
    .padding(.vertical, hasCharacter ? 0 : 4)
  }

  private var metaPrimaryInk: Color {
    entry.kind == .doodle ? theme.doodleInk : theme.ink
  }

  private var trimmedCaption: String? {
    guard let raw = entry.caption?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else {
      return nil
    }
    return raw
  }

  private var hasSenderOrTime: Bool {
    (entry.from?.isEmpty == false) || entry.sentAt != nil
  }

  // 왜: .relative 는 기기 지역 설정을 따라 「3 min, 36 sec 전」처럼 영어·초 단위로 움직였다(시뮬레이터 확인).
  //   항목 시각(entry.date) 기준으로 「방금 / N분 전 / N시간 전 / 어제 / N일 전」만 — 타임라인이 5분마다 새 항목을 준다.
  private func relativeTimeText(_ date: Date) -> Text {
    let minutes = max(0, Int(entry.date.timeIntervalSince(date) / 60))
    let label: String
    if minutes < 1 { label = "방금" }
    else if minutes < 60 { label = "\(minutes)분 전" }
    else if minutes < 60 * 24 { label = "\(minutes / 60)시간 전" }
    else if minutes < 60 * 48 { label = "어제" }
    else { label = "\(minutes / (60 * 24))일 전" }
    return Text(label)
  }
}

// MARK: - Doodle Renderer

private struct KkomDoodleArtwork: View {
  let doodle: DecodedDoodle

  private var safeAspect: CGFloat {
    doodle.aspect > 0.1 ? doodle.aspect : 1.0
  }

  var body: some View {
    GeometryReader { geo in
      let scale = max(geo.size.width / 300.0, 0.45)
      ZStack {
        ForEach(Array(doodle.strokes.enumerated()), id: \.offset) { _, stroke in
          Path { path in
            guard let first = stroke.points.first else { return }
            let start = CGPoint(x: first.x * geo.size.width, y: first.y * geo.size.height)
            path.move(to: start)
            if stroke.points.count == 1 {
              path.addLine(to: start)
            } else {
              for point in stroke.points.dropFirst() {
                path.addLine(to: CGPoint(x: point.x * geo.size.width, y: point.y * geo.size.height))
              }
            }
          }
          .stroke(
            stroke.color,
            style: StrokeStyle(
              lineWidth: max(1.25, stroke.width * scale),
              lineCap: .round,
              lineJoin: .round
            )
          )
        }
      }
    }
    .aspectRatio(safeAspect, contentMode: .fit)
  }
}

// MARK: - Theme & Compatibility Helpers

private struct KkomWidgetTheme {
  let isDark: Bool

  var cream: Color {
    isDark ? Color(hex: 0x272522) : Color(hex: 0xFBF8F2)
  }

  var ink: Color {
    isDark ? Color(hex: 0xE8E2D8) : Color(hex: 0x334155)
  }

  var rose: Color {
    isDark ? Color(hex: 0xD94C7A) : Color(hex: 0xFB7BA8)
  }

  var doodlePaper: Color {
    isDark ? Color(hex: 0xEFE9DD) : Color(hex: 0xFFFDF8)
  }

  var doodleInk: Color {
    Color(hex: 0x334155)
  }

  var doodleInkBorder: Color {
    Color(hex: 0x334155).opacity(isDark ? 0.14 : 0.08)
  }
}

private extension Color {
  init(hex: UInt32) {
    let r = Double((hex >> 16) & 0xFF) / 255.0
    let g = Double((hex >> 8) & 0xFF) / 255.0
    let b = Double(hex & 0xFF) / 255.0
    self.init(red: r, green: g, blue: b)
  }
}

private struct KkomWidgetContainer<Background: View, Content: View>: View {
  @ViewBuilder let background: () -> Background
  @ViewBuilder let content: () -> Content

  var body: some View {
    if #available(iOS 17.0, *) {
      content()
        .containerBackground(for: .widget) {
          background()
        }
    } else {
      ZStack {
        background()
        content()
      }
    }
  }
}

private extension View {
  func kkomWidgetPadding(_ amount: CGFloat) -> some View {
    modifier(KkomWidgetPaddingModifier(fallbackPadding: amount))
  }
}

private struct KkomWidgetPaddingModifier: ViewModifier {
  let fallbackPadding: CGFloat

  func body(content: Content) -> some View {
    if #available(iOS 17.0, *) {
      KkomIOS17PaddingView(fallbackPadding: fallbackPadding) {
        content
      }
    } else {
      content.padding(fallbackPadding)
    }
  }
}

@available(iOS 17.0, *)
private struct KkomIOS17PaddingView<Content: View>: View {
  @Environment(\.widgetContentMargins) private var margins
  let fallbackPadding: CGFloat
  @ViewBuilder let content: () -> Content

  var body: some View {
    content()
      .padding(.top, margins.top == 0 ? fallbackPadding : 0)
      .padding(.bottom, margins.bottom == 0 ? fallbackPadding : 0)
      .padding(.leading, margins.leading == 0 ? fallbackPadding : 0)
      .padding(.trailing, margins.trailing == 0 ? fallbackPadding : 0)
  }
}
