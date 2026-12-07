import AppKit
import Combine
import SwiftUI
import UniformTypeIdentifiers

enum Hand: String, CaseIterable, Identifiable {
    case both, right, left
    var id: String { rawValue }
    var label: String {
        switch self { case .both: L("hand.both"); case .right: L("hand.right"); case .left: L("hand.left") }
    }
}

/// OMR içe aktarma işinin durumu (ilerleme sayfasında gösterilir).
@MainActor
final class ImportJob: ObservableObject, Identifiable {
    enum State: Equatable { case running, failed(String) }
    let id = UUID()
    let fileName: String
    @Published var log: [String] = []
    @Published var state: State = .running
    var task: Task<Void, Never>?
    init(fileName: String) { self.fileName = fileName }
}

@MainActor
final class AppModel: ObservableObject {
    let library = ScoreLibrary()
    let midi = MIDIInput()
    let bridge = WebBridge()
    var converter: OMRConverter { PythonOMRConverter() }

    @Published var selection: Score.ID? {
        didSet { if selection != oldValue { openSelected() } }
    }
    @Published var hand: Hand = .both {
        didSet { bridge.call("setHand", hand.rawValue) }
    }
    /// Nota görünümü boyutu (1 = %100). Kalıcıdır; varsayılan büyük başlar.
    @Published var zoom: Double = UserDefaults.standard.object(forKey: "scoreZoom") as? Double ?? AppModel.defaultZoom {
        didSet {
            UserDefaults.standard.set(zoom, forKey: "scoreZoom")
            bridge.call("setZoom", zoom)
        }
    }
    static let defaultZoom = 1.5
    static let zoomSteps: [Double] = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]
    var zoomLabel: String { L("unit.percent", Int((zoom * 100).rounded())) }
    var canZoomIn: Bool { zoom < Self.zoomSteps.last! }
    var canZoomOut: Bool { zoom > Self.zoomSteps.first! }
    func zoomIn() { if let z = Self.zoomSteps.first(where: { $0 > zoom + 0.001 }) { zoom = z } }
    func zoomOut() { if let z = Self.zoomSteps.last(where: { $0 < zoom - 0.001 }) { zoom = z } }

    // MARK: - Okuma egzersizi (bkz. AppModel+Drill.swift)
    @Published var mode: AppMode = AppMode(rawValue: UserDefaults.standard.string(forKey: SettingsKeys.appMode) ?? "") ?? .practice {
        didSet { if mode != oldValue { modeChanged() } }
    }

    @Published var showOriginal = false
    @Published var importJob: ImportJob?
    @Published var alertMessage: String?

    @AppStorage("lastScoreID") private var lastScoreID: String = ""
    private var languageSub: AnyCancellable?

    static let musicXMLTypes: [UTType] = ["musicxml", "mxl", "xml"].compactMap { UTType(filenameExtension: $0) }
    static let imageTypes: [UTType] = [.png, .jpeg, .tiff, .heic, .bmp, .gif]

    init() {
        midi.onNote = { [weak self] e in
            self?.bridge.call("midi", e.kind == .on ? "on" : "off", Int(e.note), Int(e.velocity))
        }
        // Web arayüzünün dili: ilk çağrı (kuyruğun başında), sonra her dil değişikliğinde
        languageSub = Localizer.shared.$lang.removeDuplicates().sink { [weak self] lang in
            self?.bridge.call("setLanguage", lang)
        }
        bridge.call("setZoom", zoom) // ilk loadScore'dan önce: ilk çizim doğru boyutta olsun
        setupDrill()
        setupFlow() // bkz. AppModel+Flow.swift
        if let last = library.scores.first(where: { $0.id == lastScoreID }) ?? library.scores.first {
            selection = last.id
            openSelected()
        }
    }

    var selectedScore: Score? { library.scores.first { $0.id == selection } }

    // MARK: - Nota açma

    func openSelected() {
        guard let score = selectedScore else { bridge.call("clear"); return }
        lastScoreID = score.id
        do {
            let data = try Data(contentsOf: score.scoreURL)
            bridge.call("loadScore", ["data": data.base64EncodedString()])
            bridge.call("setHand", hand.rawValue)
            pushFlowOptions()
            bridge.focus()
        } catch {
            alertMessage = L("alert.openFailed", error.localizedDescription)
        }
    }

    // MARK: - İçe aktarma

    func presentImportPanel() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = Self.imageTypes + Self.musicXMLTypes
        panel.allowsMultipleSelection = true
        panel.message = L("import.panelMessage")
        if panel.runModal() == .OK { importFiles(panel.urls) }
    }

    func importFiles(_ urls: [URL]) {
        for url in urls {
            let ext = url.pathExtension.lowercased()
            if ["musicxml", "mxl", "xml"].contains(ext) {
                do {
                    let score = try library.importMusicXML(from: url)
                    selection = score.id
                } catch {
                    alertMessage = L("alert.importFailed", error.localizedDescription)
                }
            } else if let type = UTType(filenameExtension: ext), type.conforms(to: .image) {
                runOMR(on: url)
                return // OMR işleri tek tek
            }
        }
    }

    func runOMR(on image: URL) {
        guard importJob == nil else { alertMessage = L("alert.omrBusy"); return }
        let job = ImportJob(fileName: image.lastPathComponent)
        importJob = job
        job.task = Task { [weak self] in
            guard let self else { return }
            var folder: URL?
            do {
                let (id, dir) = try library.makeFolder()
                folder = dir
                let source = try Self.prepareSource(image, in: dir)
                let converter = self.converter
                let result = try await converter.convert(image: source, outDir: dir) { line in
                    Task { @MainActor in job.log.append(line) }
                }
                let title = MusicXMLInfo.title(of: result) ?? image.deletingPathExtension().lastPathComponent
                let score = Score(id: id, title: title, createdAt: Date(), scoreFile: result.lastPathComponent,
                                  sourceFile: source.lastPathComponent, engine: (converter as? PythonOMRConverter)?.engine)
                try library.save(score)
                importJob = nil
                selection = score.id
            } catch is CancellationError {
                if let folder { library.discardFolder(folder) }
                importJob = nil
            } catch {
                if let folder { library.discardFolder(folder) }
                job.state = .failed(error.localizedDescription)
            }
        }
    }

    /// Görseli kayıt klasörüne kopyalar; OpenCV'nin okuyamadığı formatları (HEIC vb.) PNG'ye çevirir.
    private static func prepareSource(_ image: URL, in dir: URL) throws -> URL {
        let ext = image.pathExtension.lowercased()
        if ["png", "jpg", "jpeg"].contains(ext) {
            let dest = dir.appendingPathComponent("source.\(ext)")
            try FileManager.default.copyItem(at: image, to: dest)
            return dest
        }
        guard let img = NSImage(contentsOf: image), let tiff = img.tiffRepresentation,
              let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]) else {
            throw OMRError(message: L("omr.imageUnreadable", image.lastPathComponent))
        }
        let dest = dir.appendingPathComponent("source.png")
        try png.write(to: dest)
        return dest
    }

    func cancelImport() {
        guard let job = importJob else { return }
        if case .running = job.state { job.task?.cancel() } else { importJob = nil }
    }

    // MARK: - Kütüphane işlemleri

    func delete(_ score: Score) {
        if selection == score.id { selection = nil }
        library.delete(score)
    }

    func revealInFinder(_ score: Score) {
        NSWorkspace.shared.activateFileViewerSelecting([score.scoreURL])
    }
}
