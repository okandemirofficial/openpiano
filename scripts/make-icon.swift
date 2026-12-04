// Uygulama ikonunu çizer: swift scripts/make-icon.swift <çıktı.icns>
import AppKit

func draw(_ s: CGFloat) -> NSBitmapImageRep {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(s), pixelsHigh: Int(s),
                               bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                               colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let ctx = NSGraphicsContext.current!.cgContext
    ctx.scaleBy(x: s / 1024, y: s / 1024)

    // Gövde (macOS ikon ızgarası: 824pt, 100pt kenar boşluğu)
    let body = CGRect(x: 100, y: 100, width: 824, height: 824)
    let bodyPath = CGPath(roundedRect: body, cornerWidth: 185, cornerHeight: 185, transform: nil)
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: -12), blur: 28, color: NSColor.black.withAlphaComponent(0.35).cgColor)
    ctx.addPath(bodyPath); ctx.setFillColor(NSColor.black.cgColor); ctx.fillPath()
    ctx.restoreGState()

    ctx.saveGState()
    ctx.addPath(bodyPath); ctx.clip()
    let cs = CGColorSpaceCreateDeviceRGB()
    let bg = CGGradient(colorsSpace: cs, colors: [
        NSColor(srgbRed: 0.98, green: 0.45, blue: 0.42, alpha: 1).cgColor,
        NSColor(srgbRed: 0.55, green: 0.24, blue: 0.78, alpha: 1).cgColor,
        NSColor(srgbRed: 0.16, green: 0.12, blue: 0.42, alpha: 1).cgColor] as CFArray,
        locations: [0, 0.55, 1])!
    ctx.drawLinearGradient(bg, start: CGPoint(x: 200, y: 924), end: CGPoint(x: 820, y: 100), options: [])

    // Yumuşak parıltı
    let glow = CGGradient(colorsSpace: cs, colors: [NSColor.white.withAlphaComponent(0.28).cgColor,
                                                     NSColor.white.withAlphaComponent(0).cgColor] as CFArray, locations: [0, 1])!
    ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 360, y: 760), startRadius: 0,
                           endCenter: CGPoint(x: 360, y: 760), endRadius: 420, options: [])

    // Piyano tuşları (alt kısım)
    let keysTop: CGFloat = 400, keysBottom: CGFloat = 100
    let n = 7, kw = body.width / CGFloat(n)
    ctx.setShadow(offset: CGSize(width: 0, height: 10), blur: 24, color: NSColor.black.withAlphaComponent(0.35).cgColor)
    ctx.setFillColor(NSColor(white: 0.98, alpha: 1).cgColor)
    ctx.fill(CGRect(x: body.minX, y: keysBottom, width: body.width, height: keysTop - keysBottom))
    ctx.setShadow(offset: .zero, blur: 0, color: nil)
    let keyShade = CGGradient(colorsSpace: cs, colors: [NSColor(white: 1, alpha: 1).cgColor,
                                                         NSColor(white: 0.86, alpha: 1).cgColor] as CFArray, locations: [0, 1])!
    for i in 0..<n {
        let r = CGRect(x: body.minX + CGFloat(i) * kw + 3, y: keysBottom, width: kw - 6, height: keysTop - keysBottom - 4)
        ctx.saveGState(); ctx.clip(to: r)
        ctx.drawLinearGradient(keyShade, start: CGPoint(x: 0, y: keysTop), end: CGPoint(x: 0, y: keysBottom), options: [])
        ctx.restoreGState()
    }
    // Siyah tuşlar: C# D# _ F# G# A#
    let blacks = [1, 2, 4, 5, 6]
    let bw = kw * 0.58, bh: CGFloat = 175
    let blackShade = CGGradient(colorsSpace: cs, colors: [NSColor(white: 0.28, alpha: 1).cgColor,
                                                           NSColor(white: 0.06, alpha: 1).cgColor] as CFArray, locations: [0, 1])!
    for b in blacks {
        let x = body.minX + CGFloat(b) * kw - bw / 2
        let r = CGRect(x: x, y: keysTop - bh, width: bw, height: bh)
        let p = CGPath(roundedRect: r, cornerWidth: 10, cornerHeight: 10, transform: nil)
        ctx.saveGState(); ctx.addPath(p); ctx.clip()
        ctx.drawLinearGradient(blackShade, start: CGPoint(x: 0, y: keysTop), end: CGPoint(x: 0, y: keysTop - bh), options: [])
        ctx.restoreGState()
    }
    // Tuşların üst gölge çizgisi
    ctx.setFillColor(NSColor.black.withAlphaComponent(0.25).cgColor)
    ctx.fill(CGRect(x: body.minX, y: keysTop - 6, width: body.width, height: 6))
    ctx.restoreGState()

    // Çift sekizlik nota (kirişli)
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: -8), blur: 20, color: NSColor.black.withAlphaComponent(0.3).cgColor)
    ctx.setFillColor(NSColor.white.cgColor)
    func head(_ c: CGPoint) {
        ctx.saveGState()
        ctx.translateBy(x: c.x, y: c.y); ctx.rotate(by: 0.42)
        ctx.fillEllipse(in: CGRect(x: -62, y: -44, width: 124, height: 88))
        ctx.restoreGState()
    }
    let h1 = CGPoint(x: 395, y: 500), h2 = CGPoint(x: 645, y: 560)
    let stemW: CGFloat = 24
    let s1x = h1.x + 52, s2x = h2.x + 52
    let top1: CGFloat = 830, top2: CGFloat = 890
    let bt: CGFloat = 70
    ctx.beginTransparencyLayer(auxiliaryInfo: nil)
    ctx.fill(CGRect(x: s1x - stemW, y: h1.y + 10, width: stemW, height: top1 - bt / 2 - h1.y - 10))
    ctx.fill(CGRect(x: s2x - stemW, y: h2.y + 10, width: stemW, height: top2 - bt / 2 - h2.y - 10))
    let path = CGMutablePath()
    // Kiriş (eğimli paralelkenar)
    path.move(to: CGPoint(x: s1x - stemW, y: top1)); path.addLine(to: CGPoint(x: s2x, y: top2))
    path.addLine(to: CGPoint(x: s2x, y: top2 - bt)); path.addLine(to: CGPoint(x: s1x - stemW, y: top1 - bt))
    path.closeSubpath()
    ctx.addPath(path); ctx.fillPath()
    head(h1); head(h2)
    ctx.endTransparencyLayer()
    ctx.restoreGState()

    NSGraphicsContext.restoreGraphicsState()
    return rep
}

let out = CommandLine.arguments[1]
let set = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("AppIcon-\(getpid()).iconset")
try? FileManager.default.removeItem(at: set)
try! FileManager.default.createDirectory(at: set, withIntermediateDirectories: true)
for base in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let name = scale == 1 ? "icon_\(base)x\(base).png" : "icon_\(base)x\(base)@2x.png"
        try! draw(CGFloat(base * scale)).representation(using: .png, properties: [:])!.write(to: set.appendingPathComponent(name))
    }
}
let p = Process()
p.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
p.arguments = ["-c", "icns", set.path, "-o", out]
try! p.run(); p.waitUntilExit()
try? FileManager.default.removeItem(at: set)
print("İkon: \(out)")
