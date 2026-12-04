import Foundation

/// Klasör tabanlı nota kütüphanesi.
@MainActor
final class ScoreLibrary: ObservableObject {
    @Published private(set) var scores: [Score] = []

    private let fm = FileManager.default
    private let encoder: JSONEncoder = {
        let e = JSONEncoder(); e.outputFormatting = [.prettyPrinted, .sortedKeys]; e.dateEncodingStrategy = .iso8601; return e
    }()
    private let decoder: JSONDecoder = {
        let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d
    }()

    init() { reload() }

    func reload() {
        try? fm.createDirectory(at: Paths.libraryRoot, withIntermediateDirectories: true)
        let dirs = (try? fm.contentsOfDirectory(at: Paths.libraryRoot, includingPropertiesForKeys: nil)) ?? []
        scores = dirs.compactMap { dir in
            guard let data = try? Data(contentsOf: dir.appendingPathComponent("meta.json")),
                  let score = try? decoder.decode(Score.self, from: data),
                  fm.fileExists(atPath: score.scoreURL.path) else { return nil }
            return score
        }
        .sorted { $0.createdAt > $1.createdAt }
    }

    /// Yeni boş kayıt klasörü oluşturur (OMR çıktısı buraya yazılır).
    func makeFolder() throws -> (id: String, url: URL) {
        let id = UUID().uuidString
        let url = Paths.libraryRoot.appendingPathComponent(id, isDirectory: true)
        try fm.createDirectory(at: url, withIntermediateDirectories: true)
        return (id, url)
    }

    func save(_ score: Score) throws {
        try encoder.encode(score).write(to: score.folder.appendingPathComponent("meta.json"))
        reload()
    }

    /// Hazır bir MusicXML/MXL dosyasını içe aktarır.
    func importMusicXML(from url: URL) throws -> Score {
        let (id, folder) = try makeFolder()
        let ext = url.pathExtension.lowercased() == "mxl" ? "mxl" : "musicxml"
        let name = "score.\(ext)"
        try fm.copyItem(at: url, to: folder.appendingPathComponent(name))
        let title = MusicXMLInfo.title(of: folder.appendingPathComponent(name)) ?? url.deletingPathExtension().lastPathComponent
        let score = Score(id: id, title: title, createdAt: Date(), scoreFile: name, sourceFile: nil, engine: nil)
        try save(score)
        return score
    }

    func rename(_ score: Score, to title: String) {
        var s = score; s.title = title
        try? save(s)
    }

    func delete(_ score: Score) {
        try? fm.trashItem(at: score.folder, resultingItemURL: nil)
        reload()
    }

    func discardFolder(_ url: URL) { try? fm.removeItem(at: url) }
}

enum MusicXMLInfo {
    /// <work-title> veya <movement-title> (sadece düz .musicxml için)
    static func title(of url: URL) -> String? {
        guard url.pathExtension.lowercased() != "mxl",
              let text = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        for tag in ["work-title", "movement-title"] {
            if let r = text.range(of: "<\(tag)>"), let e = text.range(of: "</\(tag)>", range: r.upperBound..<text.endIndex) {
                let t = text[r.upperBound..<e.lowerBound].trimmingCharacters(in: .whitespacesAndNewlines)
                if !t.isEmpty { return t }
            }
        }
        return nil
    }
}
