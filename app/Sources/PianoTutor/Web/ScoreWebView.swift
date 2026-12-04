import SwiftUI
import WebKit

struct ScoreWebView: NSViewRepresentable {
    let bridge: WebBridge
    func makeNSView(context: Context) -> WKWebView { bridge.webView }
    func updateNSView(_ nsView: WKWebView, context: Context) {}
}
