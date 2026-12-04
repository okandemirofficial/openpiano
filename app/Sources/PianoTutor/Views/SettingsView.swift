import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var model: AppModel
    @AppStorage(SettingsKeys.repoPath) private var repoPath = ""
    @AppStorage(SettingsKeys.omrEngine) private var engine = "homr"

    var body: some View {
        Form {
            Section("OMR") {
                TextField("Repo yolu", text: $repoPath, prompt: Text(Paths.defaultRepoRoot.path))
                LabeledContent("Python") { Text(Paths.omrPython.path).textSelection(.enabled) }
                LabeledContent("Durum") {
                    let ok = FileManager.default.isExecutableFile(atPath: Paths.omrPython.path)
                    Text(ok ? "Hazır" : "Kurulu değil — repo kökünde `make setup`")
                        .foregroundStyle(ok ? .green : .red)
                }
                TextField("Motor", text: $engine)
            }
            Section("Kütüphane") {
                LabeledContent("Konum") { Text(Paths.libraryRoot.path).textSelection(.enabled) }
                Button("Finder'da Aç") { NSWorkspace.shared.open(Paths.libraryRoot) }
            }
            Section("MIDI") {
                Button("Cihazları Yeniden Tara") { model.midi.connectAll() }
            }
            PracticeSettingsSection()
            DrillSettingsSection()
        }
        .formStyle(.grouped)
        .frame(width: 520)
        .padding()
    }
}
