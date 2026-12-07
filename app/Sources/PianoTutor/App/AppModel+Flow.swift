import Foundation

/// Pratikte imlecin ilerleme biçimi.
enum ProgressMode: String, CaseIterable, Identifiable {
    case wait, flow
    var id: String { rawValue }
    var label: String {
        switch self { case .wait: L("progress.wait"); case .flow: L("progress.flow") }
    }
}

extension SettingsKeys {
    static let progressMode = "progressMode"
    static let flowTempo = "flowTempo"
    static let flowMetronome = "flowMetronome"
    static let flowAutoTempo = "flowAutoTempo"
}

// MARK: - Akış

extension AppModel {
    static let tempoRange = 20...200
    static let flowDefaults: [String: Any] = [
        SettingsKeys.progressMode: ProgressMode.wait.rawValue,
        SettingsKeys.flowTempo: 60,
        SettingsKeys.flowMetronome: false,
        SettingsKeys.flowAutoTempo: false,
    ]

    /// init'ten çağrılır: varsayılanları kaydeder, ayarları web'e gönderir; Ayarlar/toolbar'daki
    /// @AppStorage değişikliklerini (UserDefaults) izler, web'den gelen tempo güncellemesini kaydeder.
    func setupFlow() {
        UserDefaults.standard.register(defaults: Self.flowDefaults)
        pushFlowOptions()
        FlowSync.shared.observer = NotificationCenter.default.addObserver(
            forName: UserDefaults.didChangeNotification, object: nil, queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated { self?.pushFlowOptions(onlyIfChanged: true) }
        }
        // Başka biri de onMessage atamış olabilir: zincirle, ezme
        let previous = bridge.onMessage
        bridge.onMessage = { type, dict in
            previous?(type, dict)
            // Temiz turda tempo artışı (main.js lap): ayarı güncelle
            guard type == "tempo", let bpm = (dict["bpm"] as? NSNumber)?.intValue else { return }
            let clamped = min(max(bpm, Self.tempoRange.lowerBound), Self.tempoRange.upperBound)
            UserDefaults.standard.set(clamped, forKey: SettingsKeys.flowTempo)
        }
    }

    /// UserDefaults'taki pratik ayarlarını web'e iletir (PT.app.setPracticeOptions).
    func pushFlowOptions(onlyIfChanged: Bool = false) {
        let d = UserDefaults.standard
        let opts: [String: Any] = [
            "mode": d.string(forKey: SettingsKeys.progressMode) ?? ProgressMode.wait.rawValue,
            "bpm": d.integer(forKey: SettingsKeys.flowTempo),
            "metronome": d.bool(forKey: SettingsKeys.flowMetronome),
            "autoTempo": d.bool(forKey: SettingsKeys.flowAutoTempo),
        ]
        let key = opts.keys.sorted().map { "\($0)=\(opts[$0]!)" }.joined(separator: ";")
        if onlyIfChanged && key == FlowSync.shared.last { return }
        FlowSync.shared.last = key
        bridge.call("setPracticeOptions", opts)
    }

    /// Toolbar: tempoyu ±delta değiştir (sınırlar içinde).
    func nudgeTempo(_ delta: Int) {
        let d = UserDefaults.standard
        let bpm = min(max(d.integer(forKey: SettingsKeys.flowTempo) + delta, Self.tempoRange.lowerBound), Self.tempoRange.upperBound)
        d.set(bpm, forKey: SettingsKeys.flowTempo)
    }
}

/// Uzantıda saklı özellik olamadığı için gözlemci ve son gönderilen ayar burada tutulur.
@MainActor
private final class FlowSync {
    static let shared = FlowSync()
    var observer: NSObjectProtocol?
    var last: String?
}
