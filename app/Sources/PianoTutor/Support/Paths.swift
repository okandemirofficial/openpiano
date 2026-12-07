import Foundation

/// Uygulamanın kullandığı dosya yolları.
enum Paths {
    /// Repo kökü: Ayarlar'daki değer > PIANO_REPO env > derleme anındaki kaynak konumu.
    static var repoRoot: URL {
        if let custom = UserDefaults.standard.string(forKey: SettingsKeys.repoPath), !custom.isEmpty {
            return URL(fileURLWithPath: (custom as NSString).expandingTildeInPath)
        }
        if let env = ProcessInfo.processInfo.environment["PIANO_REPO"] {
            return URL(fileURLWithPath: env)
        }
        return defaultRepoRoot
    }

    /// app/Sources/PianoTutor/Support/Paths.swift -> repo kökü
    static let defaultRepoRoot: URL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent() // Support
        .deletingLastPathComponent() // PianoTutor
        .deletingLastPathComponent() // Sources
        .deletingLastPathComponent() // app
        .deletingLastPathComponent() // repo

    static var omrPython: URL { repoRoot.appendingPathComponent("omr/.venv/bin/python") }
    static var omrScript: URL { repoRoot.appendingPathComponent("omr/omr_convert.py") }

    /// Web arayüzü: .app içinde Contents/Resources/web, `swift run` ile kaynaktaki klasör.
    static var webRoot: URL {
        if let bundled = Bundle.main.resourceURL?.appendingPathComponent("web"),
           FileManager.default.fileExists(atPath: bundled.appendingPathComponent("index.html").path) {
            return bundled
        }
        return repoRoot.appendingPathComponent("app/Resources/web")
    }

    static var libraryRoot: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("PianoTutor/Scores", isDirectory: true)
    }
}

enum SettingsKeys {
    static let repoPath = "repoPath"
    static let omrEngine = "omrEngine"
}

extension SettingsKeys {
    /// Arayüz dili: "system" | "en" | "tr" (bkz. L10n.swift)
    static let appLanguage = "appLanguage"
}
