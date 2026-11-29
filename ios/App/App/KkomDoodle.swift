import SwiftUI
import UIKit

struct DoodleStroke {
    let color: Color
    let width: CGFloat
    let points: [CGPoint]
}

struct DecodedDoodle {
    let strokes: [DoodleStroke]
    let aspect: CGFloat
}

private let doodleDigits = Array("0123456789abcdefghijklmnopqrstuvwxyz")

private func base36(_ value: Int, width: Int = 1) -> String {
    var n = max(0, value), chars: [Character] = []
    repeat { chars.append(doodleDigits[n % 36]); n /= 36 } while n > 0
    while chars.count < width { chars.append("0") }
    return String(chars.reversed())
}

private func from36(_ value: Substring) -> Int? { Int(value, radix: 36) }

private func colorHex(_ color: Color) -> String {
    var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
    guard UIColor(color).getRed(&r, green: &g, blue: &b, alpha: &a) else { return "334155" }
    return String(format: "%02x%02x%02x", Int(r * 255), Int(g * 255), Int(b * 255))
}

private func colorFromHex(_ hex: Substring) -> Color? {
    guard hex.count == 6, let n = Int(hex, radix: 16) else { return nil }
    return Color(red: Double((n >> 16) & 255) / 255,
                 green: Double((n >> 8) & 255) / 255,
                 blue: Double(n & 255) / 255)
}

private func distanceToLine(_ p: CGPoint, _ a: CGPoint, _ b: CGPoint) -> CGFloat {
    let dx = b.x - a.x, dy = b.y - a.y
    if abs(dx) + abs(dy) < 0.000001 { return hypot(p.x - a.x, p.y - a.y) }
    let t = max(0, min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)))
    return hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

// Ramer–Douglas–Peucker — 잠금화면 크기에서 안 보이는 잔점을 덜어 1800자 안에 넣는다.
private func simplify(_ points: [CGPoint], tolerance: CGFloat = 0.0025) -> [CGPoint] {
    guard points.count > 2 else { return points }
    var best = 0, distance: CGFloat = 0
    for i in 1 ..< points.count - 1 {
        let d = distanceToLine(points[i], points[0], points[points.count - 1])
        if d > distance { distance = d; best = i }
    }
    if distance <= tolerance { return [points[0], points[points.count - 1]] }
    let left = simplify(Array(points[0 ... best]), tolerance: tolerance)
    let right = simplify(Array(points[best ..< points.count]), tolerance: tolerance)
    return left.dropLast() + right
}

/**
 * 1:<aspect36>;<rrggbb>,<width36>,<x36><y36>... 형식.
 * 좌표는 그린 부분 테두리 상자로 잘라 0...1295에 양자화하고, 넘치면 오래된 획부터 뺀다.
 */
func encodeDoodle(_ input: [DoodleStroke]) -> String? {
    let usable = input.filter { !$0.points.isEmpty }
    guard !usable.isEmpty else { return nil }
    let all = usable.flatMap(\.points)
    var minX = all.map(\.x).min() ?? 0, maxX = all.map(\.x).max() ?? 1
    var minY = all.map(\.y).min() ?? 0, maxY = all.map(\.y).max() ?? 1
    let widest = max(maxX - minX, maxY - minY, 0.01)
    let pad = max(usable.map(\.width).max() ?? 0, 0.004) * 0.6
    minX -= pad; maxX += pad; minY -= pad; maxY += pad
    let boxW = max(maxX - minX, 0.01), boxH = max(maxY - minY, 0.01)
    let aspect = max(0.1, min(10, boxW / boxH))

    var encoded: [String] = usable.map { stroke in
        let normalized = simplify(stroke.points.map {
            CGPoint(x: ($0.x - minX) / boxW, y: ($0.y - minY) / boxH)
        })
        let points = normalized.map {
            base36(Int(max(0, min(1, $0.x)) * 1295), width: 2) +
            base36(Int(max(0, min(1, $0.y)) * 1295), width: 2)
        }.joined()
        let relativeWidth = Int(max(1, min(1295, stroke.width / widest * 1000)))
        return "\(colorHex(stroke.color)),\(base36(relativeWidth, width: 2)),\(points)"
    }
    let prefix = "1:\(base36(Int(aspect * 1000)));"
    while !encoded.isEmpty {
        let result = prefix + encoded.joined(separator: ";")
        if result.count <= 1800 { return result }
        encoded.removeFirst()
    }
    return nil
}

func decodeDoodle(_ value: String?) -> DecodedDoodle? {
    guard let value = value, value.hasPrefix("1:") else { return nil }
    let body = value.dropFirst(2).split(separator: ";", omittingEmptySubsequences: false)
    guard let aspectRaw = body.first, let aspectInt = from36(aspectRaw), aspectInt > 0 else { return nil }
    var strokes: [DoodleStroke] = []
    for raw in body.dropFirst() where !raw.isEmpty {
        let fields = raw.split(separator: ",", omittingEmptySubsequences: false)
        guard fields.count == 3, let color = colorFromHex(fields[0]),
              let widthInt = from36(fields[1]), fields[2].count >= 4, fields[2].count % 4 == 0 else { continue }
        let chars = Array(fields[2])
        var points: [CGPoint] = []
        for i in stride(from: 0, to: chars.count, by: 4) {
            guard let x = Int(String(chars[i ... i + 1]), radix: 36),
                  let y = Int(String(chars[i + 2 ... i + 3]), radix: 36) else { continue }
            points.append(CGPoint(x: CGFloat(x) / 1295, y: CGFloat(y) / 1295))
        }
        if !points.isEmpty {
            strokes.append(DoodleStroke(color: color, width: CGFloat(widthInt) / 1000, points: points))
        }
    }
    return strokes.isEmpty ? nil : DecodedDoodle(strokes: strokes, aspect: CGFloat(aspectInt) / 1000)
}
