import Foundation

/// Görsel -> MusicXML dönüştürücü. Başka bir motor/servis eklemek için bu protokolü uygula.
protocol OMRConverter {
    func convert(image: URL, outDir: URL, log: @escaping @Sendable (String) -> Void) async throws -> URL
}

struct OMRError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

/// omr/omr_convert.py'yi (repo içindeki venv ile) alt süreç olarak çalıştırır.
struct PythonOMRConverter: OMRConverter {
    var python: URL = Paths.omrPython
    var script: URL = Paths.omrScript
    var engine: String = UserDefaults.standard.string(forKey: SettingsKeys.omrEngine) ?? "homr"

    func convert(image: URL, outDir: URL, log: @escaping @Sendable (String) -> Void) async throws -> URL {
        guard FileManager.default.isExecutableFile(atPath: python.path) else {
            throw OMRError(message: L("omr.envMissing", python.path))
        }
        let process = Process()
        process.executableURL = python
        process.arguments = ["-u", script.path, image.path, "--out-dir", outDir.path, "--engine", engine]
        var env = ProcessInfo.processInfo.environment
        env["PT_LANG"] = Localizer.shared.lang // omr_convert.py ilerleme/hata metinlerinin dili
        process.environment = env
        let out = Pipe(), err = Pipe()
        process.standardOutput = out
        process.standardError = err

        let lineBuffer = LineBuffer(emit: log)
        err.fileHandleForReading.readabilityHandler = { h in
            let data = h.availableData
            if data.isEmpty { h.readabilityHandler = nil } else { lineBuffer.append(data) }
        }

        let status: Int32 = try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { cont in
                process.terminationHandler = { p in cont.resume(returning: p.terminationStatus) }
                do { try process.run() } catch { cont.resume(throwing: error) }
            }
        } onCancel: {
            process.terminate()
        }
        if Task.isCancelled { throw CancellationError() }
        err.fileHandleForReading.readabilityHandler = nil
        lineBuffer.flush()

        let stdout = String(data: out.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""
        guard let line = stdout.split(separator: "\n").last,
              let json = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] else {
            throw OMRError(message: L("omr.unexpectedOutput", Int(status), stdout))
        }
        if json["ok"] as? Bool == true, let path = json["musicxml"] as? String {
            return URL(fileURLWithPath: path)
        }
        throw OMRError(message: (json["error"] as? String) ?? L("omr.failedCode", Int(status)))
    }
}

/// stderr'den gelen parçaları satırlara böler.
private final class LineBuffer: @unchecked Sendable {
    private var buffer = Data()
    private let lock = NSLock()
    private let emit: @Sendable (String) -> Void
    init(emit: @escaping @Sendable (String) -> Void) { self.emit = emit }

    func append(_ data: Data) {
        lock.lock(); defer { lock.unlock() }
        buffer.append(data)
        while let nl = buffer.firstIndex(of: 0x0A) {
            let line = buffer[buffer.startIndex..<nl]
            buffer.removeSubrange(buffer.startIndex...nl)
            if let s = String(data: line, encoding: .utf8), !s.isEmpty { emit(s) }
        }
    }

    func flush() {
        lock.lock(); defer { lock.unlock() }
        if !buffer.isEmpty, let s = String(data: buffer, encoding: .utf8) { emit(s) }
        buffer.removeAll()
    }
}
