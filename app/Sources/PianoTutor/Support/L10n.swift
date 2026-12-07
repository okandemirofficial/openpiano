import Foundation
import SwiftUI

/// Arayüz dili ayarı: sistem dili (Türkçe ise Türkçe, değilse İngilizce) ya da elle seçilen dil.
enum AppLanguage: String, CaseIterable, Identifiable {
    case system, en, tr
    var id: String { rawValue }
    /// Seçici etiketi: dil adları her dilde kendi adıyla gösterilir.
    var label: String {
        switch self { case .system: L("language.system"); case .en: "English"; case .tr: "Türkçe" }
    }
}

/// Arayüz metinleri. Çeviriler `Resources/Localization/<dil>.lproj/Localizable.strings` içinde;
/// .app'te `Contents/Resources/<dil>.lproj`, `swift run` ile repo kaynağından okunur.
/// Dil değişince `@Published lang` yayınlanır: metin kullanan görünümler `Localizer.shared`'ı izler.
/// Ana iş parçacığında kullanılır (görünümler, AppModel); yalnız okuma yapan çağrılar da güvenlidir.
final class Localizer: ObservableObject, @unchecked Sendable {
    static let shared = Localizer()
    static let supported = ["en", "tr"]

    /// Etkin dil kodu ("en" | "tr").
    @Published private(set) var lang: String
    private var tables: [String: [String: String]] = [:]
    private var observer: NSObjectProtocol?

    private init() {
        lang = Self.resolve()
        tables = Dictionary(uniqueKeysWithValues: Self.supported.map { ($0, Self.loadTable($0)) })
        // Ayarlar'daki seçim (@AppStorage) değişince dili güncelle
        observer = NotificationCenter.default.addObserver(forName: UserDefaults.didChangeNotification, object: nil, queue: .main) { _ in
            Localizer.shared.refresh()
        }
    }

    func refresh() {
        let new = Self.resolve()
        if new != lang { lang = new }
        Self.applyAppleLanguages()
    }

    func string(_ key: String) -> String {
        tables[lang]?[key] ?? tables["en"]?[key] ?? key
    }

    static var setting: AppLanguage {
        AppLanguage(rawValue: UserDefaults.standard.string(forKey: SettingsKeys.appLanguage) ?? "") ?? .system
    }

    /// Sistem dili: genel alandaki AppleLanguages (uygulamanın kendi geçersiz kılması hariç).
    static var systemLanguage: String {
        let global = UserDefaults(suiteName: UserDefaults.globalDomain)?.stringArray(forKey: "AppleLanguages")
        let first = (global ?? Locale.preferredLanguages).first ?? "en"
        return first.lowercased().hasPrefix("tr") ? "tr" : "en"
    }

    static func resolve() -> String {
        let s = setting
        return s == .system ? systemLanguage : s.rawValue
    }

    /// AppKit'in kendi menü öğeleri (Çık, Gizle, Pencere…) uygulama açılırken AppleLanguages'a göre seçilir.
    /// Elle seçilen dili buraya yazarız; etkisi bir sonraki açılışta görülür.
    static func applyAppleLanguages() {
        let s = setting
        let d = UserDefaults.standard
        // Yalnız gerçekten değişince yaz: her yazma didChangeNotification üretir (sonsuz döngü olmasın)
        if s == .system {
            if d.persistentDomain(forName: Bundle.main.bundleIdentifier ?? "")?["AppleLanguages"] != nil { d.removeObject(forKey: "AppleLanguages") }
        } else if d.stringArray(forKey: "AppleLanguages")?.first != s.rawValue || d.stringArray(forKey: "AppleLanguages")?.count != 1 {
            d.set([s.rawValue], forKey: "AppleLanguages")
        }
    }

    private static func loadTable(_ lang: String) -> [String: String] {
        let candidates = [
            Bundle.main.resourceURL?.appendingPathComponent("\(lang).lproj/Localizable.strings"),
            Paths.repoRoot.appendingPathComponent("app/Resources/Localization/\(lang).lproj/Localizable.strings"),
        ].compactMap { $0 }
        for url in candidates {
            if let dict = NSDictionary(contentsOf: url) as? [String: String] { return dict }
        }
        Log.write("çeviri tablosu bulunamadı: \(lang)")
        return [:]
    }
}

/// Çevrilmiş metin. Biçim argümanları `String(format:)` ile yerleştirilir (%@, %d, %.1f).
func L(_ key: String, _ args: CVarArg...) -> String {
    let s = Localizer.shared.string(key)
    return args.isEmpty ? s : String(format: s, locale: Locale(identifier: Localizer.shared.lang), arguments: args)
}
