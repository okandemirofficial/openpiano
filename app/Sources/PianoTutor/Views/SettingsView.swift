import SwiftUI

struct SettingsView: View {
    @ObservedObject private var loc = Localizer.shared // dil değişince yeniden çiz
    @EnvironmentObject private var model: AppModel
    @AppStorage(SettingsKeys.repoPath) private var repoPath = ""
    @AppStorage(SettingsKeys.omrEngine) private var engine = "homr"
    @AppStorage(SettingsKeys.appLanguage) private var language = AppLanguage.system.rawValue

    var body: some View {
        Form {
            Section {
                Picker(L("settings.language"), selection: $language) {
                    ForEach(AppLanguage.allCases) { Text($0.label).tag($0.rawValue) }
                }
            } footer: {
                Text(L("settings.language.footer")).font(.caption).foregroundStyle(.secondary)
            }
            Section("OMR") {
                TextField(L("settings.omr.repoPath"), text: $repoPath, prompt: Text(Paths.defaultRepoRoot.path))
                LabeledContent("Python") { Text(Paths.omrPython.path).textSelection(.enabled) }
                LabeledContent(L("settings.omr.status")) {
                    let ok = FileManager.default.isExecutableFile(atPath: Paths.omrPython.path)
                    Text(ok ? L("settings.omr.ready") : L("settings.omr.notInstalled"))
                        .foregroundStyle(ok ? .green : .red)
                }
                TextField(L("settings.omr.engine"), text: $engine)
            }
            Section(L("settings.library")) {
                LabeledContent(L("settings.library.location")) { Text(Paths.libraryRoot.path).textSelection(.enabled) }
                Button(L("settings.library.open")) { NSWorkspace.shared.open(Paths.libraryRoot) }
            }
            Section("MIDI") {
                Button(L("settings.midi.rescan")) { model.midi.connectAll() }
            }
            PracticeSettingsSection()
            DrillSettingsSection()
        }
        .formStyle(.grouped)
        .frame(width: 520)
        .padding()
    }
}
