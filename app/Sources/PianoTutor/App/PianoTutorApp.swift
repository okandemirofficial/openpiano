import AppKit
import SwiftUI

@main
struct PianoTutorApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var model = AppModel()

    var body: some Scene {
        // Tek WKWebView kullandığımız için tek pencere.
        Window("PianoTutor", id: "main") {
            ContentView()
                .environmentObject(model)
                .environmentObject(model.library)
                .environmentObject(model.midi)
                .frame(minWidth: 900, minHeight: 600)
                .onAppear { AppDelegate.openHandler = { [weak model] urls in model?.importFiles(urls) } }
        }
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("İçe Aktar…") { model.presentImportPanel() }
                    .keyboardShortcut("o")
            }
            CommandGroup(before: .toolbar) {
                Button("Notayı Büyüt") { model.zoomIn() }
                    .keyboardShortcut("+")
                    .disabled(!model.canZoomIn)
                Button("Notayı Küçült") { model.zoomOut() }
                    .keyboardShortcut("-")
                    .disabled(!model.canZoomOut)
                Button("Varsayılan Boyut") { model.zoom = AppModel.defaultZoom }
                    .keyboardShortcut("0")
                Divider()
            }
            CommandMenu("Pratik") {
                Button("Baştan Başla") { model.bridge.call("restart") }
                    .keyboardShortcut("r", modifiers: [.command, .shift])
                    .disabled(model.mode == .drill)
                Button("Sonraki Adım") { model.bridge.call("next") }
                    .keyboardShortcut(.rightArrow, modifiers: .command)
                    .disabled(model.mode == .drill)
                Button("Önceki Adım") { model.bridge.call("prev") }
                    .keyboardShortcut(.leftArrow, modifiers: .command)
                    .disabled(model.mode == .drill)
                Divider()
                Picker("El", selection: $model.hand) {
                    ForEach(Hand.allCases) { Text($0.label).tag($0) }
                }
                Button("MIDI Cihazlarını Yeniden Tara") { model.midi.connectAll() }
            }
        }

        Settings {
            SettingsView().environmentObject(model)
        }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    /// Finder'dan / `open -a PianoTutor dosya` ile gelen dosyalar. Model hazır olmadan gelirse bekletilir.
    static var openHandler: (([URL]) -> Void)? {
        didSet { if let h = openHandler, !pendingURLs.isEmpty { h(pendingURLs); pendingURLs = [] } }
    }
    private static var pendingURLs: [URL] = []

    func application(_ application: NSApplication, open urls: [URL]) {
        if let h = Self.openHandler { h(urls) } else { Self.pendingURLs += urls }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        // `swift run` ile .app paketi olmadan çalışınca da normal uygulama gibi davransın
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
