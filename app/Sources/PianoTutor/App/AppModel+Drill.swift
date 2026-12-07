import Foundation

/// Uygulama modu: nota üzerinde pratik ya da tek notalık okuma egzersizi.
enum AppMode: String, CaseIterable, Identifiable {
    case practice, drill
    var id: String { rawValue }
    var label: String {
        switch self { case .practice: L("mode.practice"); case .drill: L("mode.drill") }
    }
}

/// Okuma egzersizinde notaların çekileceği porte.
enum DrillRange: String, CaseIterable, Identifiable {
    case treble, bass, both
    var id: String { rawValue }
    var label: String {
        switch self { case .treble: L("range.treble"); case .bass: L("range.bass"); case .both: L("range.both") }
    }
}

extension SettingsKeys {
    static let appMode = "appMode"
    static let drillTimeLimitOn = "drillTimeLimitOn"
    static let drillTimeLimit = "drillTimeLimit"
    static let drillRange = "drillRange"
    static let drillAccidentals = "drillAccidentals"
    static let drillBestStreak = "drillBestStreak"
}

// MARK: - Okuma egzersizi

extension AppModel {
    static let drillDefaults: [String: Any] = [
        SettingsKeys.drillTimeLimitOn: true,
        SettingsKeys.drillTimeLimit: 3.0,
        SettingsKeys.drillRange: DrillRange.treble.rawValue,
        SettingsKeys.drillAccidentals: false,
        SettingsKeys.drillBestStreak: 0,
    ]

    /// init'ten çağrılır: varsayılanları kaydeder, web'e ilk ayarları/modu gönderir, en iyi seriyi dinler.
    func setupDrill() {
        UserDefaults.standard.register(defaults: Self.drillDefaults)
        pushDrillOptions()
        bridge.call("setMode", mode.rawValue)
        // Başka biri de onMessage atamış olabilir: zincirle, ezme
        let previous = bridge.onMessage
        bridge.onMessage = { type, dict in
            previous?(type, dict)
            guard type == "drillBest", let best = (dict["best"] as? NSNumber)?.intValue else { return }
            let d = UserDefaults.standard
            if best > d.integer(forKey: SettingsKeys.drillBestStreak) { d.set(best, forKey: SettingsKeys.drillBestStreak) }
        }
    }

    /// UserDefaults'taki okuma egzersizi ayarlarını web'e iletir (Ayarlar'da her değişiklikte çağrılır).
    func pushDrillOptions() {
        let d = UserDefaults.standard
        bridge.call("setDrillOptions", [
            "timeLimitOn": d.bool(forKey: SettingsKeys.drillTimeLimitOn),
            "timeLimit": d.double(forKey: SettingsKeys.drillTimeLimit),
            "range": d.string(forKey: SettingsKeys.drillRange) ?? DrillRange.treble.rawValue,
            "accidentals": d.bool(forKey: SettingsKeys.drillAccidentals),
            "best": d.integer(forKey: SettingsKeys.drillBestStreak),
        ] as [String: Any])
    }

    func modeChanged() {
        UserDefaults.standard.set(mode.rawValue, forKey: SettingsKeys.appMode)
        bridge.call("setMode", mode.rawValue)
        if mode == .drill { showOriginal = false }
        bridge.focus()
    }
}
