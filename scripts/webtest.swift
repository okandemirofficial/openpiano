// Web katmanını offscreen WKWebView'da çalıştırıp JS ifadelerini değerlendiren geliştirici aracı.
// Kullanım: swift scripts/webtest.swift <score.musicxml> '<js ifadesi>' ['<js ifadesi>' ...]
// Her ifadenin sonucu JSON olarak yazdırılır. Ör: 'PT.app.midi("on",64,90)' 'PT.app.state()'
// 'sleep:500' gibi bir ifade sonraki ifadeden önce 500 ms bekler.
import AppKit
import WebKit

let args = CommandLine.arguments
guard args.count >= 2 else { print("kullanım: webtest.swift score.musicxml [js...]"); exit(1) }
let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
let web = root.appendingPathComponent("app/Resources/web")
let score = try! Data(contentsOf: URL(fileURLWithPath: args[1])).base64EncodedString()
let exprs = Array(args.dropFirst(2))

final class Handler: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    var onReady: (() -> Void)?
    var onLoaded: (() -> Void)?
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        let d = m.body as? [String: Any] ?? [:]
        let type = d["type"] as? String ?? ""
        FileHandle.standardError.write("[web] \(d)\n".data(using: .utf8)!)
        if type == "ready" { onReady?() }
        if type == "loaded" || type == "error" { onLoaded?() }
    }
}

let app = NSApplication.shared
let handler = Handler()
let config = WKWebViewConfiguration()
config.userContentController.add(handler, name: "pt")
if #available(macOS 14.0, *) { config.preferences.inactiveSchedulingPolicy = .none } // arka plandaki pencerede zamanlayıcılar kısılmasın
let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1200, height: 900), styleMask: [.borderless], backing: .buffered, defer: false)
let view = WKWebView(frame: window.contentView!.bounds, configuration: config)
window.contentView = view
window.orderBack(nil)

func run(_ i: Int) {
    guard i < exprs.count else {
        if let out = ProcessInfo.processInfo.environment["SNAPSHOT"] {
            view.takeSnapshot(with: nil) { img, _ in
                if let img, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff) {
                    try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: out))
                }
                exit(0)
            }
        } else { exit(0) }
        return
    }
    // "sleep:<ms>" ifadesi: bir sonraki ifadeden önce bekle (zamanlayıcıya bağlı akışları test etmek için)
    if exprs[i].hasPrefix("sleep:"), let ms = Double(exprs[i].dropFirst(6)) {
        print("> \(exprs[i])")
        DispatchQueue.main.asyncAfter(deadline: .now() + ms / 1000) { run(i + 1) }
        return
    }
    view.evaluateJavaScript("JSON.stringify((() => { return \(exprs[i]); })())") { r, e in
        print("> \(exprs[i])\n  \(e.map { "ERROR \($0)" } ?? (r as? String ?? "undefined"))")
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { run(i + 1) }
    }
}
handler.onReady = { view.evaluateJavaScript("PT.app.loadScore({data: '\(score)'}); 1") { _, _ in } }
handler.onLoaded = { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { run(0) } }
view.loadFileURL(web.appendingPathComponent("index.html"), allowingReadAccessTo: web)
DispatchQueue.main.asyncAfter(deadline: .now() + 60) { print("timeout"); exit(2) }
app.run()
