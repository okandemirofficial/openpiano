import SwiftUI

/// Ayarlar > "Pratik": ilerleme modu, tempo, metronom, temiz turda tempo artışı.
/// Değerler UserDefaults'ta; AppModel+Flow değişiklikleri izleyip web'e (PT.app.setPracticeOptions) iletir.
struct PracticeSettingsSection: View {
    @ObservedObject private var loc = Localizer.shared // dil değişince yeniden çiz
    @AppStorage(SettingsKeys.progressMode) private var progress = ProgressMode.wait.rawValue
    @AppStorage(SettingsKeys.flowTempo) private var tempo = 60
    @AppStorage(SettingsKeys.flowMetronome) private var metronome = false
    @AppStorage(SettingsKeys.flowAutoTempo) private var autoTempo = false

    var body: some View {
        Section {
            Picker(L("progress.picker"), selection: $progress) {
                ForEach(ProgressMode.allCases) { Text($0.label).tag($0.rawValue) }.id(loc.lang) // segment etiketleri dil değişince yenilensin (Picker'a .id verilirse pencere genişliği kısıtlanıyor)
            }
            .pickerStyle(.segmented)
            LabeledContent(L("settings.practice.tempo")) {
                HStack {
                    Slider(value: Binding(get: { Double(tempo) }, set: { tempo = Int($0.rounded()) }),
                           in: Double(AppModel.tempoRange.lowerBound)...Double(AppModel.tempoRange.upperBound), step: 1)
                        .frame(width: 200)
                    Stepper(value: $tempo, in: AppModel.tempoRange) { Text("\(tempo)").monospacedDigit().frame(width: 32, alignment: .trailing) }
                }
            }
            Toggle(L("settings.practice.metronome"), isOn: $metronome)
            Toggle(L("settings.practice.autoTempo"), isOn: $autoTempo)
        } header: {
            Text(L("settings.practice"))
        } footer: {
            Text(L("settings.practice.footer"))
                .font(.caption).foregroundStyle(.secondary)
        }
    }
}

/// Toolbar: Bekle/Akış hızlı geçişi ve tempo (akışta) ±5.
struct FlowToolbarControls: View {
    @ObservedObject private var loc = Localizer.shared // dil değişince yeniden çiz
    @EnvironmentObject private var model: AppModel
    @AppStorage(SettingsKeys.progressMode) private var progress = ProgressMode.wait.rawValue
    @AppStorage(SettingsKeys.flowTempo) private var tempo = 60

    var body: some View {
        HStack(spacing: 6) {
            Picker(L("progress.picker"), selection: $progress) {
                ForEach(ProgressMode.allCases) { Text($0.label).tag($0.rawValue) }.id(loc.lang) // segment etiketleri dil değişince yenilensin (Picker'a .id verilirse pencere genişliği kısıtlanıyor)
            }
            .pickerStyle(.segmented)
            .frame(width: 120)
            .help(L("progress.help"))
            if progress == ProgressMode.flow.rawValue {
                ControlGroup {
                    Button { model.nudgeTempo(-5) } label: { Label(L("tempo.slower"), systemImage: "minus") }
                        .disabled(tempo <= AppModel.tempoRange.lowerBound)
                        .help(L("tempo.slower.help"))
                    Button { model.bridge.call("toggleFlow"); model.bridge.focus() } label: {
                        Text("♩=\(tempo)").monospacedDigit().frame(minWidth: 48)
                    }
                    .help(L("tempo.toggle.help"))
                    Button { model.nudgeTempo(5) } label: { Label(L("tempo.faster"), systemImage: "plus") }
                        .disabled(tempo >= AppModel.tempoRange.upperBound)
                        .help(L("tempo.faster.help"))
                } label: { Label(L("tempo.label"), systemImage: "metronome") }
            }
        }
    }
}
