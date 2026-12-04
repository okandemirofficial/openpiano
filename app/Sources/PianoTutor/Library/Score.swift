import Foundation

/// Kütüphanedeki bir nota. Diskte: <libraryRoot>/<id>/{meta.json, score.musicxml|score.mxl, source.<ext>}
struct Score: Identifiable, Hashable, Codable {
    var id: String
    var title: String
    var createdAt: Date
    /// Klasör içindeki MusicXML dosya adı
    var scoreFile: String
    /// OMR'a verilen orijinal görsel (varsa)
    var sourceFile: String?
    var engine: String?

    var folder: URL { Paths.libraryRoot.appendingPathComponent(id, isDirectory: true) }
    var scoreURL: URL { folder.appendingPathComponent(scoreFile) }
    var sourceURL: URL? { sourceFile.map { folder.appendingPathComponent($0) } }
}
