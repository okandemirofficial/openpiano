import AppKit
import WebKit

/// Tek WKWebView örneğini ve Swift <-> JS mesajlaşmasını yönetir.
/// JS tarafı API: window.PT.app (bkz. Resources/web/js/main.js)
@MainActor
final class WebBridge: NSObject, ObservableObject {
    let webView: WKWebView
    @Published private(set) var isReady = false
    @Published var lastError: String?

    var onMessage: ((String, [String: Any]) -> Void)?

    private var pending: [String] = []

    override init() {
        let config = WKWebViewConfiguration()
        let controller = WKUserContentController()
        config.userContentController = controller
        config.mediaTypesRequiringUserActionForPlayback = [] // akış metronomu (WebAudio) MIDI ile başlayınca da çalsın
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        controller.add(WeakHandler(self), name: "pt")
        webView.isInspectable = true // Safari > Develop ile hata ayıklama
        webView.setValue(false, forKey: "drawsBackground")
        load()
    }

    func load() {
        isReady = false
        let root = Paths.webRoot
        webView.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
    }

    /// PT.app.<fn>(args...) çağırır; sayfa hazır değilse kuyruğa alır.
    func call(_ fn: String, _ args: Any...) {
        let encoded = args.map { arg -> String in
            if let data = try? JSONSerialization.data(withJSONObject: arg, options: [.fragmentsAllowed]),
               let s = String(data: data, encoding: .utf8) { return s }
            return "null"
        }
        let js = "PT.app.\(fn)(\(encoded.joined(separator: ",")));"
        if isReady { run(js) } else { pending.append(js) }
    }

    private func run(_ js: String) {
        // Promise döndüren çağrılar için evaluateJavaScript "unsupported type" hatası vermesin diye sonucu yut
        webView.evaluateJavaScript("(() => { \(js) return true; })()") { [weak self] _, error in
            if let error {
                self?.lastError = error.localizedDescription
                Log.write("js call failed: \(error) :: \(js.prefix(120))")
            }
        }
    }

    fileprivate func receive(_ body: Any) {
        guard let dict = body as? [String: Any], let type = dict["type"] as? String else { return }
        Log.write("web: \(dict)")
        switch type {
        case "ready":
            isReady = true
            let queued = pending; pending.removeAll()
            queued.forEach(run)
        case "error":
            lastError = dict["message"] as? String
        default: break
        }
        onMessage?(type, dict)
    }

    func focus() { webView.window?.makeFirstResponder(webView) }
}

private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var bridge: WebBridge?
    init(_ bridge: WebBridge) { self.bridge = bridge }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        let body = message.body
        MainActor.assumeIsolated { bridge?.receive(body) }
    }
}
